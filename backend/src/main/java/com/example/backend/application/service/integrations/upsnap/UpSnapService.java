package com.example.backend.application.service.integrations.upsnap;

import com.example.backend.application.dto.integrations.upsnap.UpSnapDtos.Device;
import com.example.backend.application.dto.integrations.upsnap.UpSnapDtos.Overview;
import com.example.backend.application.dto.integrations.upsnap.UpSnapDtos.Port;
import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.map.Topology;
import com.example.backend.application.service.map.Topology.Item;
import com.example.backend.application.service.map.Topology.Kind;
import com.example.backend.application.service.map.Topology.Status;
import com.example.backend.domain.integrations.integration.Integration;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.net.SocketTimeoutException;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

/**
 * UpSnap is built on PocketBase: devices are records of its "devices" collection, and waking or shutting one down
 * goes through UpSnap's own /api/upsnap routes. PocketBase has no API keys, so the integration signs in with a
 * username and password and keeps the token until shortly before it expires.
 */
@Service
public class UpSnapService {
    private static final String SERVICE_NAME = "UpSnap";
    /** UpSnap 5 keeps its accounts in "users" and its administrators in "_superusers"; UpSnap 4 had "/api/admins". */
    private static final List<String> LOGIN_PATHS = List.of(
            "/api/collections/users/auth-with-password",
            "/api/collections/_superusers/auth-with-password",
            "/api/admins/auth-with-password");
    private static final String DEVICES = "/api/collections/devices/records?perPage={size}&sort=name&expand=ports,groups";
    private static final int PAGE_SIZE = 500;
    private static final Set<String> ACTIONS = Set.of("wake", "shutdown", "sleep", "reboot");
    /** PocketBase record IDs are 15 lowercase letters and digits; anything else never reaches the URL. */
    private static final Pattern DEVICE_ID = Pattern.compile("[a-z0-9]{1,50}");
    private static final Pattern EXPIRY = Pattern.compile("\"exp\"\\s*:\\s*(\\d+)");
    private static final long TOKEN_SAFETY_MARGIN_SECONDS = 60;
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };

    private record CachedToken(String token, long expires, int configuration) {
    }

    private final IntegrationHttpClientFactory httpClients;
    private final Clock clock;
    private final Map<UUID, CachedToken> tokens = new ConcurrentHashMap<>();

    @Autowired
    public UpSnapService(IntegrationHttpClientFactory httpClients) {
        this(httpClients, Clock.systemUTC());
    }

    UpSnapService(IntegrationHttpClientFactory httpClients, Clock clock) {
        this.httpClients = httpClients;
        this.clock = clock;
    }

    /** Editing an integration must not keep using a token issued for its old address or login. */
    private static int configurationOf(Integration integration) {
        return Objects.hash(integration.getUrl(), integration.getAuthCredentials(), integration.getSettings());
    }

    /** Tries the account kinds in turn, because the form does not ask whether the login is an administrator. */
    private String logIn(Integration integration) {
        Map<String, String> login = Map.of(
                "identity", Objects.toString(httpClients.getCredential(integration, "username"), ""),
                "password", Objects.toString(httpClients.getCredential(integration, "password"), ""));
        RestClient client = httpClients.getRestClientBuilder(integration).build();
        for (String path : LOGIN_PATHS) {
            Map<String, Object> response;
            try {
                response = client.post().uri(path).contentType(MediaType.APPLICATION_JSON).body(login).retrieve().body(OBJECT);
            } catch (HttpClientErrorException e) {
                // PocketBase answers 400 to a wrong login and 404 to a collection that does not exist: try the next kind.
                continue;
            } catch (ResourceAccessException e) {
                throw new IntegrationCallException("Cannot reach " + SERVICE_NAME + ".", IntegrationCallException.Reason.UNREACHABLE);
            }
            String token = response == null ? null : text(response, "token");
            if (token != null && !token.isBlank()) {
                if (integration.getId() != null) {
                    tokens.put(integration.getId(), new CachedToken(token, expiryOf(token), configurationOf(integration)));
                }
                return token;
            }
        }
        throw new IntegrationCallException(SERVICE_NAME + " rejected the username or password.", IntegrationCallException.Reason.AUTH);
    }

    /** The expiry written in the token, in epoch seconds. A token that cannot be read is used once and then replaced. */
    static long expiryOf(String token) {
        String[] parts = token.split("\\.");
        if (parts.length < 2) {
            return 0;
        }
        try {
            String payload = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
            Matcher expiry = EXPIRY.matcher(payload);
            return expiry.find() ? Long.parseLong(expiry.group(1)) : 0;
        } catch (IllegalArgumentException e) {
            return 0;
        }
    }

    /**
     * An expired PocketBase token is not refused: the request just runs as a guest and sees no devices.
     * So tokens are replaced before they expire instead of after a refusal.
     */
    private String token(Integration integration) {
        CachedToken cached = integration.getId() == null ? null : tokens.get(integration.getId());
        if (cached != null && cached.configuration() == configurationOf(integration)
                && cached.expires() - TOKEN_SAFETY_MARGIN_SECONDS > clock.instant().getEpochSecond()) {
            return cached.token();
        }
        return logIn(integration);
    }

    private RestClient client(Integration integration, String token) {
        return httpClients.getRestClientBuilder(integration).defaultHeader(HttpHeaders.AUTHORIZATION, token).build();
    }

    /** Runs a request with the current token, signing in again once if UpSnap no longer accepts it. Errors stay as they are. */
    private <T> T callUnguarded(Integration integration, Function<RestClient, T> request) {
        try {
            return request.apply(client(integration, token(integration)));
        } catch (HttpClientErrorException.Unauthorized e) {
            if (integration.getId() == null) {
                throw e;
            }
            tokens.remove(integration.getId());
            return request.apply(client(integration, logIn(integration)));
        }
    }

    private <T> T call(Integration integration, Function<RestClient, T> request) {
        return ApiResponses.guarded(SERVICE_NAME, () -> callUnguarded(integration, request));
    }

    /** Signs in and reads the devices, so a wrong address, a wrong login and missing read rights all show up. */
    public void testConnection(Integration integration) {
        if (integration.getId() != null) {
            tokens.remove(integration.getId());
        }
        devices(integration);
    }

    private List<Map<String, Object>> devices(Integration integration) {
        Map<String, Object> page = call(integration, client -> client.get().uri(DEVICES, PAGE_SIZE).retrieve().body(OBJECT));
        if (page == null || !(page.get("items") instanceof List<?>)) {
            throw new IntegrationCallException(SERVICE_NAME + " did not return a list of devices.", IntegrationCallException.Reason.BAD_RESPONSE);
        }
        return ApiResponses.children(page, "items");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(getDevices(integration));
    }

    public List<Device> getDevices(Integration integration) {
        return toDevices(devices(integration));
    }

    /** The devices UpSnap can wake, for the homelab map; the map recognises them in other integrations by IP or MAC. */
    public Topology getTopology(Integration integration) {
        return toTopology(getDevices(integration));
    }

    static Topology toTopology(List<Device> devices) {
        return new Topology(devices.stream().map(device -> Item.builder().key("device/" + device.id()).kind(Kind.DEVICE).label(device.name())
                .status(switch (Objects.toString(device.status(), "")) {
                    case "online" -> Status.OK;
                    case "offline" -> Status.OFF;
                    case "pending" -> Status.WARNING;
                    default -> Status.UNKNOWN;
                })
                .ips(device.ip() == null ? List.of() : List.of(device.ip())).macs(device.mac() == null ? List.of() : List.of(device.mac()))
                .facts(Topology.facts("wakeable", true, "power", device.status()))
                .build()).toList());
    }

    public Device getDevice(Integration integration, String id) {
        return getDevices(integration).stream().filter(device -> device.id().equals(id)).findFirst()
                .orElseThrow(() -> new IllegalStateException("UpSnap has no device with this ID any more, or this account cannot see it. Choose another device in the widget settings."));
    }

    public List<WidgetOptionDto> getDeviceOptions(Integration integration) {
        return getDevices(integration).stream()
                .map(device -> new WidgetOptionDto(device.id(), device.ip() == null ? device.name() : device.name() + " (" + device.ip() + ")"))
                .toList();
    }

    /**
     * Wakes, shuts down, puts to sleep or restarts a device. UpSnap waits until the device is up or down before it
     * answers, which can take minutes, so the request asks it not to wait. Older UpSnap versions ignore that, and
     * then the request times out while UpSnap carries on, which still counts as started.
     */
    public void runAction(Integration integration, String action, String deviceId) {
        if (!ACTIONS.contains(action) || deviceId == null || !DEVICE_ID.matcher(deviceId).matches()) {
            throw new IllegalStateException("That device action is not available.");
        }
        try {
            callUnguarded(integration, client -> client.get().uri("/api/upsnap/{action}/{id}?async=true", action, deviceId).retrieve().toBodilessEntity());
        } catch (ResourceAccessException e) {
            if (!timedOut(e)) {
                throw new IntegrationCallException("Cannot reach " + SERVICE_NAME + ".", IntegrationCallException.Reason.UNREACHABLE);
            }
        } catch (HttpClientErrorException.Unauthorized e) {
            throw new IntegrationCallException(SERVICE_NAME + " rejected the login details.", IntegrationCallException.Reason.AUTH);
        } catch (HttpClientErrorException.Forbidden e) {
            throw new IntegrationCallException(SERVICE_NAME + " does not let this account control that device. Give it the power permission for the device in UpSnap.",
                    IntegrationCallException.Reason.FORBIDDEN);
        } catch (HttpClientErrorException | HttpServerErrorException e) {
            throw new IntegrationCallException(SERVICE_NAME + " refused: " + messageOf(e), IntegrationCallException.Reason.SERVER_ERROR);
        }
    }

    private static boolean timedOut(Throwable error) {
        for (Throwable cause = error; cause != null; cause = cause.getCause()) {
            if (cause instanceof HttpTimeoutException || cause instanceof SocketTimeoutException) {
                return true;
            }
        }
        return false;
    }

    /** PocketBase explains errors in a "message" field. */
    private static String messageOf(HttpStatusCodeException e) {
        try {
            Map<String, Object> body = e.getResponseBodyAs(OBJECT);
            String message = body == null ? null : text(body, "message");
            if (message != null && !message.isBlank()) {
                return message;
            }
        } catch (RuntimeException ignored) {
            // Not JSON: fall back to the status.
        }
        return e.getStatusCode().toString();
    }

    static Overview toOverview(List<Device> devices) {
        return new Overview(
                devices.size(),
                devices.stream().filter(device -> "online".equals(device.status())).count(),
                devices.stream().filter(device -> "offline".equals(device.status())).count(),
                devices.stream().filter(device -> "pending".equals(device.status())).count());
    }

    static List<Device> toDevices(List<Map<String, Object>> records) {
        return records.stream()
                .map(UpSnapService::toDevice)
                .sorted(Comparator.comparing(Device::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private static Device toDevice(Map<String, Object> record) {
        Map<String, Object> expand = child(record, "expand");
        List<String> groups = expanded(expand, "groups").stream().map(group -> text(group, "name")).filter(Objects::nonNull).sorted().toList();
        List<Port> ports = expanded(expand, "ports").stream()
                .map(port -> new Port(text(port, "name"), whole(port, "number"), Boolean.TRUE.equals(port.get("status"))))
                .sorted(Comparator.comparingLong(Port::number))
                .toList();
        String name = text(record, "name");
        String shutdownCommand = text(record, "shutdown_cmd");
        String link = text(record, "link");
        return new Device(
                text(record, "id"),
                name == null || name.isBlank() ? text(record, "ip") : name,
                blankToNull(text(record, "ip")),
                blankToNull(text(record, "mac")),
                Objects.requireNonNullElse(blankToNull(text(record, "status")), "offline"),
                isWebLink(link) ? link : null,
                groups,
                ports,
                shutdownCommand != null && !shutdownCommand.isBlank(),
                Boolean.TRUE.equals(record.get("sol_enabled")));
    }

    /** PocketBase expands a single relation into an object and a multiple one into a list. */
    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> expanded(Map<String, Object> expand, String key) {
        Object value = expand.get(key);
        if (value instanceof Map<?, ?> single) {
            return List.of((Map<String, Object>) single);
        }
        return value instanceof List<?> ? ApiResponses.children(expand, key) : List.of();
    }

    /** The link opens from the dashboard, so only web addresses are passed on. */
    private static boolean isWebLink(String link) {
        return link != null && (link.startsWith("http://") || link.startsWith("https://"));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
