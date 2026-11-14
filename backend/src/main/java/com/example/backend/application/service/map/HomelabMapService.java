package com.example.backend.application.service.map;

import com.example.backend.application.dto.map.HomelabMapDtos.MapGraph;
import com.example.backend.application.service.ProblemLogService;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.user.User;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.Pattern;

/**
 * Builds the homelab map of one user from the integrations they may read. Each integration's topology is kept for
 * a short while and shared by everyone who looks at the map, like widget data, and integrations are read in
 * parallel with a deadline, so one slow service delays the map by at most {@link #DEADLINE}.
 */
@Slf4j
@Service
public class HomelabMapService {
    /** How long a topology is reused. The map shows machines and containers, which change rarely. */
    static final Duration MAX_AGE = Duration.ofSeconds(30);
    /** A "refresh now" does not read an integration again sooner than this. */
    static final Duration MIN_GAP = Duration.ofSeconds(5);
    static final Duration DEADLINE = Duration.ofSeconds(20);
    private static final Duration NAME_TTL = Duration.ofMinutes(10);
    private static final Pattern IPV4 = Pattern.compile("\\d{1,3}(\\.\\d{1,3}){3}");

    private record Fetched(Topology topology, String error, Instant at) {
    }

    private record Name(String address, Instant at) {
    }

    private final IntegrationSecurityService securityService;
    private final ProblemLogService problemLog;
    private final Map<Object, IntegrationAdapter> adapters = new HashMap<>();
    private final Clock clock = Clock.systemUTC();
    private final Map<UUID, Fetched> cache = new ConcurrentHashMap<>();
    private final Map<UUID, Object> locks = new ConcurrentHashMap<>();
    private final Map<String, Name> names = new ConcurrentHashMap<>();
    private final ExecutorService pool = Executors.newFixedThreadPool(8, runnable -> {
        Thread thread = new Thread(runnable, "homelab-map");
        thread.setDaemon(true);
        return thread;
    });

    public HomelabMapService(IntegrationSecurityService securityService, ProblemLogService problemLog, List<IntegrationAdapter> adapters) {
        this.securityService = securityService;
        this.problemLog = problemLog;
        adapters.forEach(adapter -> this.adapters.putIfAbsent(adapter.getSupportedType(), adapter));
    }

    public MapGraph build(User user, boolean fresh) {
        List<Integration> integrations = securityService.getAllowedIntegrationsForUser(user);
        Map<Integration, Future<Fetched>> running = new LinkedHashMap<>();
        for (Integration integration : integrations) {
            running.put(integration, pool.submit(() -> topology(integration, fresh)));
        }
        Instant deadline = clock.instant().plus(DEADLINE);
        List<HomelabMapAssembler.Source> sources = new ArrayList<>();
        for (Map.Entry<Integration, Future<Fetched>> entry : running.entrySet()) {
            Integration integration = entry.getKey();
            Fetched fetched;
            try {
                fetched = entry.getValue().get(Math.max(1, Duration.between(clock.instant(), deadline).toMillis()), TimeUnit.MILLISECONDS);
            } catch (TimeoutException e) {
                // The read goes on in the background and its result is kept for the next look at the map.
                fetched = new Fetched(null, "The service did not answer in time.", clock.instant());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            } catch (ExecutionException e) {
                fetched = new Fetched(null, "The map data could not be read.", clock.instant());
            }
            sources.add(new HomelabMapAssembler.Source(integration.getId(), integration.getName(), integration.getType(),
                    integration.getUrl(), fetched.topology(), fetched.error()));
        }
        return HomelabMapAssembler.assemble(sources, problemLog.open(user.getId()), this::resolve, clock.instant());
    }

    private Fetched topology(Integration integration, boolean fresh) {
        IntegrationAdapter adapter = adapters.get(integration.getType());
        if (adapter == null) return new Fetched(null, null, clock.instant());
        Fetched cached = cache.get(integration.getId());
        if (isFresh(cached, fresh)) return cached;
        // One read per integration at a time; whoever waited gets the answer of the read before it.
        synchronized (locks.computeIfAbsent(integration.getId(), id -> new Object())) {
            cached = cache.get(integration.getId());
            if (isFresh(cached, fresh)) return cached;
            Fetched result;
            try {
                result = new Fetched(adapter.topology(integration), null, clock.instant());
            } catch (IllegalStateException e) {
                // Integration errors (IntegrationCallException is one) carry a message meant for the user.
                result = new Fetched(null, e.getMessage(), clock.instant());
            } catch (RuntimeException e) {
                log.debug("Map data of integration {} failed: {}", integration.getId(), e.toString());
                result = new Fetched(null, "The map data could not be read.", clock.instant());
            }
            cache.put(integration.getId(), result);
            return result;
        }
    }

    private boolean isFresh(Fetched cached, boolean fresh) {
        return cached != null && cached.at().plus(fresh ? MIN_GAP : MAX_AGE).isAfter(clock.instant());
    }

    /** The IPv4 address of a host name, remembered for a while; the name itself when it cannot be resolved. */
    String resolve(String host) {
        if (host == null || IPV4.matcher(host).matches()) return host;
        String key = host.toLowerCase(Locale.ROOT);
        Name known = names.get(key);
        if (known != null && known.at().plus(NAME_TTL).isAfter(clock.instant())) return known.address();
        String address = key;
        try {
            for (InetAddress candidate : InetAddress.getAllByName(key)) {
                if (candidate instanceof Inet4Address) {
                    address = candidate.isLoopbackAddress() ? key : candidate.getHostAddress();
                    break;
                }
            }
        } catch (UnknownHostException e) {
            // Unknown names stay names; the map then shows the host under its name.
        }
        names.put(key, new Name(address, clock.instant()));
        return address;
    }
}
