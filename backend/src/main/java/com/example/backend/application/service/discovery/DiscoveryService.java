package com.example.backend.application.service.discovery;

import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.discovery.ServiceProber.Finding;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.integration.IntegrationType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Finds services in a private network, for adding them as integrations: which addresses answer, which of the
 * usual ports are open, and what each one is. One scan runs at a time, in the background; the page asks for its
 * progress. Scans are kept in memory for an hour.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class DiscoveryService {
    /** How many connections are open at once across the whole scan. */
    static final int PARALLEL_CONNECTIONS = 24;
    /** How many addresses are looked at at once; each waits for connection slots anyway. */
    private static final int HOST_THREADS = 32;
    private static final Duration CONNECT_TIMEOUT = Duration.ofMillis(600);
    private static final Duration KEEP_FOR = Duration.ofHours(1);
    private static final int MAX_EXTRA_PORTS = 20;

    private final IntegrationRepository integrations;
    private final AuditService audit;

    private final Map<UUID, Scan> scans = new ConcurrentHashMap<>();

    public enum Status {RUNNING, DONE, CANCELLED}

    /** One found service, with the integration that already uses its address, if any. */
    public record Found(String host, int port, String url, IntegrationType type, String product, String title,
                        String existingIntegration) {
    }

    public record ScanView(UUID id, String target, Status status, int hostsTotal, int hostsDone, int hostsAlive,
                           List<Found> found, Instant startedAt, Instant finishedAt) {
    }

    private static final class Scan {
        final UUID id = UUID.randomUUID();
        final String target;
        final int total;
        final AtomicInteger done = new AtomicInteger();
        final AtomicInteger alive = new AtomicInteger();
        final List<Found> found = new CopyOnWriteArrayList<>();
        final AtomicBoolean cancelled = new AtomicBoolean();
        final Instant startedAt = Instant.now();
        volatile Instant finishedAt;
        volatile ExecutorService executor;

        Scan(String target, int total) {
            this.target = target;
            this.total = total;
        }

        Status status() {
            if (finishedAt == null) return Status.RUNNING;
            return cancelled.get() ? Status.CANCELLED : Status.DONE;
        }
    }

    /** Starts a scan; refused while another one runs. */
    public ScanView start(String targetText, List<Integer> extraPorts) {
        ScanTarget target;
        try {
            target = ScanTarget.parse(targetText);
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException(e.getMessage());
        }
        forgetOld();
        if (scans.values().stream().anyMatch(scan -> scan.status() == Status.RUNNING)) {
            throw new IllegalStateException("A scan is already running. Wait for it or stop it first.");
        }
        List<Integer> ports = ports(extraPorts);
        Scan scan = new Scan(target.text(), target.addresses().size());
        scans.put(scan.id, scan);
        audit.record(AuditAction.NETWORK_SCANNED, true, target.text(), ports.size() + " ports");

        Map<String, String> known = knownAddresses();
        ServiceProber prober = new ServiceProber(new Semaphore(PARALLEL_CONNECTIONS), CONNECT_TIMEOUT);
        AtomicInteger threadNumber = new AtomicInteger();
        ExecutorService executor = Executors.newFixedThreadPool(HOST_THREADS, runnable -> {
            Thread thread = new Thread(runnable, "discovery-" + threadNumber.incrementAndGet());
            thread.setDaemon(true);
            return thread;
        });
        scan.executor = executor;
        Thread coordinator = new Thread(() -> {
            try {
                for (String host : target.addresses()) {
                    executor.submit(() -> scanHost(scan, prober, host, ports, known));
                }
                executor.shutdown();
                executor.awaitTermination(1, java.util.concurrent.TimeUnit.HOURS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } catch (java.util.concurrent.RejectedExecutionException e) {
                // Stopped while the hosts were being queued.
            } finally {
                scan.finishedAt = Instant.now();
                log.info("Discovery of {} finished: {} of {} addresses answered, {} services", scan.target, scan.alive.get(),
                        scan.total, scan.found.size());
            }
        }, "discovery-" + scan.id);
        coordinator.setDaemon(true);
        coordinator.start();
        return view(scan);
    }

    private void scanHost(Scan scan, ServiceProber prober, String host, List<Integer> ports, Map<String, String> known) {
        try {
            if (scan.cancelled.get() || !prober.alive(host)) return;
            scan.alive.incrementAndGet();
            for (int port : prober.openPorts(host, ports)) {
                if (scan.cancelled.get()) return;
                prober.identify(host, port).ifPresent(finding -> scan.found.add(found(finding, known)));
            }
        } catch (RuntimeException e) {
            log.debug("Discovery of {} failed: {}", host, e.getMessage());
        } finally {
            scan.done.incrementAndGet();
        }
    }

    private static Found found(Finding finding, Map<String, String> known) {
        return new Found(finding.host(), finding.port(), finding.url(),
                finding.match() == null ? null : finding.match().type(),
                finding.match() == null ? null : finding.match().product(),
                finding.title(), known.get(finding.host() + ":" + finding.port()));
    }

    public ScanView get(UUID id) {
        Scan scan = scans.get(id);
        if (scan == null) throw new IllegalStateException("This scan is no longer available.");
        return view(scan);
    }

    public ScanView cancel(UUID id) {
        Scan scan = scans.get(id);
        if (scan == null) throw new IllegalStateException("This scan is no longer available.");
        scan.cancelled.set(true);
        ExecutorService executor = scan.executor;
        if (executor != null) executor.shutdownNow();
        return view(scan);
    }

    /**
     * Networks worth scanning: the /24 of each private address of this server, and of each integration's host
     * (the app usually runs in Docker, where its own network is not the homelab's).
     */
    public List<String> suggestedNetworks() {
        Set<String> networks = new LinkedHashSet<>();
        for (Integration integration : integrations.findAll()) {
            hostOf(integration.getUrl()).flatMap(DiscoveryService::slash24).ifPresent(networks::add);
        }
        try {
            for (NetworkInterface face : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!face.isUp() || face.isLoopback()) continue;
                for (InetAddress address : Collections.list(face.getInetAddresses())) {
                    if (address instanceof Inet4Address) slash24(address.getHostAddress()).ifPresent(networks::add);
                }
            }
        } catch (Exception e) {
            log.debug("Could not list network interfaces: {}", e.getMessage());
        }
        return networks.stream().limit(8).toList();
    }

    static Optional<String> slash24(String ip) {
        try {
            String network = ip.substring(0, ip.lastIndexOf('.')) + ".0/24";
            ScanTarget.parse(network);
            return Optional.of(network);
        } catch (RuntimeException e) {
            return Optional.empty();
        }
    }

    private static Optional<String> hostOf(String url) {
        try {
            return Optional.ofNullable(URI.create(url.trim()).getHost());
        } catch (RuntimeException e) {
            return Optional.empty();
        }
    }

    /** "host:port" of every integration's address, to mark services that are already added. */
    private Map<String, String> knownAddresses() {
        Map<String, String> known = new HashMap<>();
        for (Integration integration : integrations.findAll()) {
            try {
                URI uri = URI.create(integration.getUrl().trim());
                if (uri.getHost() == null) continue;
                int port = uri.getPort() != -1 ? uri.getPort() : "https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80;
                known.putIfAbsent(uri.getHost() + ":" + port, integration.getName());
            } catch (RuntimeException ignored) {
                // An address that is not a URL (it never matches a scan anyway).
            }
        }
        return known;
    }

    static List<Integer> ports(List<Integer> extra) {
        Set<Integer> ports = new LinkedHashSet<>(Fingerprints.DEFAULT_PORTS);
        if (extra != null) {
            if (extra.size() > MAX_EXTRA_PORTS) throw new IllegalStateException("Add at most " + MAX_EXTRA_PORTS + " extra ports.");
            for (Integer port : extra) {
                if (port == null || port < 1 || port > 65535) throw new IllegalStateException("Ports are numbers from 1 to 65535.");
                ports.add(port);
            }
        }
        return List.copyOf(ports);
    }

    private ScanView view(Scan scan) {
        List<Found> found = new ArrayList<>(scan.found);
        // Recognised services first, then by address and port.
        found.sort(Comparator.comparing((Found item) -> item.type() == null)
                .thenComparing(item -> ipKey(item.host()))
                .thenComparingInt(Found::port));
        return new ScanView(scan.id, scan.target, scan.status(), scan.total, scan.done.get(), scan.alive.get(), found,
                scan.startedAt, scan.finishedAt);
    }

    private static long ipKey(String ip) {
        long key = 0;
        for (String part : ip.split("\\.")) key = key * 256 + Long.parseLong(part);
        return key;
    }

    private void forgetOld() {
        Instant limit = Instant.now().minus(KEEP_FOR);
        scans.values().removeIf(scan -> scan.finishedAt != null && scan.finishedAt.isBefore(limit));
    }
}
