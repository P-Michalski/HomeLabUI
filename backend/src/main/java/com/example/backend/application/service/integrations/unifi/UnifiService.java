package com.example.backend.application.service.integrations.unifi;

import com.example.backend.application.dto.integrations.unifi.UnifiDtos.Client;
import com.example.backend.application.dto.integrations.unifi.UnifiDtos.Device;
import com.example.backend.application.dto.integrations.unifi.UnifiDtos.Overview;
import com.example.backend.application.dto.integrations.unifi.UnifiDtos.Subsystem;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.integrations.core.SessionCache;
import com.example.backend.application.service.map.Topology;
import com.example.backend.application.service.map.Topology.Item;
import com.example.backend.application.service.map.Topology.Kind;
import com.example.backend.application.service.map.Topology.Status;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * The UniFi Network controller's own API, signed in with a local account, as the controller's web interface does.
 * A self-hosted Network Application signs in at /api/login and serves /api/s/{site}/...; a UniFi OS console signs in
 * at /api/auth/login and serves the same paths under /proxy/network, with a CSRF token on changes. The first is tried
 * first, and whichever works is kept with the session.
 */
@Service
@RequiredArgsConstructor
public class UnifiService {
    private static final String SERVICE_NAME = "UniFi Network";
    private static final String DEFAULT_SITE = "default";
    private static final Pattern SITE = Pattern.compile("[A-Za-z0-9_-]{1,40}");
    private static final Pattern MAC = Pattern.compile("([0-9a-f]{2}:){5}[0-9a-f]{2}");
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };

    /** How to talk to one controller: the path prefix, the session cookie and, on UniFi OS, the CSRF token. */
    record Session(String prefix, String cookie, String csrf) {
        String encode() {
            return prefix + "\n" + cookie + "\n" + (csrf == null ? "" : csrf);
        }

        static Session decode(String value) {
            String[] parts = value.split("\n", -1);
            return new Session(parts[0], parts[1], parts.length > 2 && !parts[2].isEmpty() ? parts[2] : null);
        }
    }

    private final IntegrationHttpClientFactory httpClients;
    private final SessionCache sessions = new SessionCache();

    static String site(Integration integration) {
        Object site = integration.getSettings() == null ? null : integration.getSettings().get("site");
        String name = site == null || String.valueOf(site).isBlank() ? DEFAULT_SITE : String.valueOf(site).trim();
        if (!SITE.matcher(name).matches()) {
            throw new IllegalStateException("The UniFi site name may only have letters, digits, - and _.");
        }
        return name;
    }

    private String logIn(Integration integration) {
        Map<String, String> login = Map.of(
                "username", Objects.toString(httpClients.getCredential(integration, "username"), ""),
                "password", Objects.toString(httpClients.getCredential(integration, "password"), ""));
        RestClient client = httpClients.getRestClientBuilder(integration).build();
        try {
            for (String[] variant : new String[][]{{"/api/login", ""}, {"/api/auth/login", "/proxy/network"}}) {
                try {
                    ResponseEntity<Void> response = client.post().uri(variant[0]).contentType(MediaType.APPLICATION_JSON).body(login)
                            .retrieve().toBodilessEntity();
                    String cookie = cookies(response.getHeaders().get(HttpHeaders.SET_COOKIE));
                    if (cookie.isEmpty()) continue;
                    return new Session(variant[1], cookie, response.getHeaders().getFirst("X-CSRF-Token")).encode();
                } catch (HttpClientErrorException.NotFound e) {
                    // Not this kind of controller: try the other.
                }
            }
        } catch (HttpClientErrorException e) {
            throw new IntegrationCallException(SERVICE_NAME + " rejected the username or password.", IntegrationCallException.Reason.AUTH);
        } catch (ResourceAccessException e) {
            throw new IntegrationCallException("Cannot reach " + SERVICE_NAME + ".", IntegrationCallException.Reason.UNREACHABLE);
        }
        throw new IntegrationCallException(SERVICE_NAME + " did not accept the sign-in. Check that the address is the Network application.",
                IntegrationCallException.Reason.BAD_RESPONSE);
    }

    /** Every cookie the sign-in sets, as one Cookie header. */
    static String cookies(List<String> setCookies) {
        if (setCookies == null) return "";
        return setCookies.stream().map(cookie -> cookie.split(";", 2)[0]).filter(cookie -> cookie.contains("=") && !cookie.endsWith("="))
                .collect(Collectors.joining("; "));
    }

    private <T> T call(Integration integration, java.util.function.BiFunction<RestClient, Session, T> request) {
        return sessions.call(integration, () -> logIn(integration), encoded -> {
            Session session = Session.decode(encoded);
            RestClient.Builder builder = httpClients.getRestClientBuilder(integration).defaultHeader(HttpHeaders.COOKIE, session.cookie());
            if (session.csrf() != null) builder.defaultHeader("X-CSRF-Token", session.csrf());
            try {
                return request.apply(builder.build(), session);
            } catch (ResourceAccessException e) {
                throw new IntegrationCallException("Cannot reach " + SERVICE_NAME + ".", IntegrationCallException.Reason.UNREACHABLE);
            }
        });
    }

    /** UniFi wraps answers in {"meta": {"rc": "ok"}, "data": [...]}. */
    private List<Map<String, Object>> data(Integration integration, String path) {
        String site = site(integration);
        Map<String, Object> body;
        try {
            body = call(integration, (client, session) ->
                    client.get().uri(session.prefix() + "/api/s/{site}" + path, site).retrieve().body(OBJECT));
        } catch (HttpClientErrorException e) {
            // A site that does not exist is answered like a missing login, with "api.err.NoSiteContext".
            if (e.getResponseBodyAsString().contains("NoSiteContext")) {
                throw new IntegrationCallException(SERVICE_NAME + " has no site \"" + site + "\". Check the site name in the integration's settings.",
                        IntegrationCallException.Reason.NOT_FOUND);
            }
            throw e;
        }
        if (body == null || !"ok".equals(text(child(body, "meta"), "rc"))) {
            throw new IntegrationCallException(SERVICE_NAME + " answered with an error for site " + site + ". Check the site name.",
                    IntegrationCallException.Reason.BAD_RESPONSE);
        }
        return children(body, "data");
    }

    public void testConnection(Integration integration) {
        data(integration, "/stat/sysinfo");
    }

    public Overview getOverview(Integration integration) {
        List<Map<String, Object>> sysinfo = data(integration, "/stat/sysinfo");
        return toOverview(sysinfo.isEmpty() ? Map.of() : sysinfo.get(0), data(integration, "/stat/health"),
                getDevices(integration), getClients(integration));
    }

    public List<Device> getDevices(Integration integration) {
        return data(integration, "/stat/device").stream().map(UnifiService::toDevice)
                // Problems first, then by name.
                .sorted(Comparator.comparing((Device device) -> device.state() == 1).thenComparing(Device::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    public List<Client> getClients(Integration integration) {
        return data(integration, "/stat/sta").stream().map(UnifiService::toClient)
                .sorted(Comparator.comparing(Client::name, String.CASE_INSENSITIVE_ORDER)).toList();
    }

    /**
     * Gateways, switches and access points, wired to the device they are plugged into, and the clients, which let the
     * map show which machines are connected through which device. Clients are never shown on their own.
     */
    public Topology getTopology(Integration integration) {
        return toTopology(data(integration, "/stat/device"), data(integration, "/stat/sta"));
    }

    static Topology toTopology(List<Map<String, Object>> devices, List<Map<String, Object>> clients) {
        List<Item> items = new ArrayList<>();
        for (Map<String, Object> raw : devices) {
            Device device = toDevice(raw);
            String uplink = text(child(raw, "uplink"), "uplink_mac");
            items.add(Item.builder().key("device/" + device.mac()).kind(Kind.NETWORK_DEVICE).label(device.name())
                    .status(switch (device.state()) {
                        case 1 -> Status.OK;
                        case 0, 6 -> Status.ERROR;
                        default -> Status.WARNING;
                    })
                    .parent(uplink == null ? null : "device/" + uplink.toLowerCase())
                    .ips(device.ip() == null ? List.of() : List.of(device.ip())).macs(List.of(device.mac()))
                    .facts(Topology.facts("model", device.model(), "deviceType", device.type(), "firmware", device.version(),
                            "clients", device.clients(), "uptime", device.uptime()))
                    .build());
        }
        for (Map<String, Object> raw : clients) {
            Client client = toClient(raw);
            boolean wired = "wired".equals(client.connection());
            String via = text(raw, wired ? "sw_mac" : "ap_mac");
            items.add(Item.builder().key("client/" + client.mac()).kind(Kind.CLIENT).label(client.name())
                    .status(Status.OK).parent(via == null ? null : "device/" + via.toLowerCase())
                    .ips(client.ip() == null ? List.of() : List.of(client.ip())).macs(client.mac() == null ? List.of() : List.of(client.mac()))
                    .facts(Topology.facts("connection", client.connection(), "signal", client.signal()))
                    .build());
        }
        return new Topology(items);
    }

    /** Upgrades a device to the firmware the controller offers, as the controller's upgrade button does. */
    public void upgradeDevice(Integration integration, String mac) {
        devmgr(integration, "upgrade", mac);
    }

    /** Restarts a device through the device manager, as the controller's restart button does. */
    public void restartDevice(Integration integration, String mac) {
        devmgr(integration, "restart", mac);
    }

    private void devmgr(Integration integration, String command, String mac) {
        if (mac == null || !MAC.matcher(mac.toLowerCase()).matches()) {
            throw new IllegalStateException("That is not a device MAC address.");
        }
        String site = site(integration);
        ApiResponses.guarded(SERVICE_NAME, () -> call(integration, (client, session) ->
                client.post().uri(session.prefix() + "/api/s/{site}/cmd/devmgr", site).contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of("cmd", command, "mac", mac.toLowerCase())).retrieve().toBodilessEntity()));
    }

    static Overview toOverview(Map<String, Object> sysinfo, List<Map<String, Object>> health, List<Device> devices, List<Client> clients) {
        List<Subsystem> subsystems = health.stream().map(item -> new Subsystem(text(item, "subsystem"),
                Objects.requireNonNullElse(text(item, "status"), "unknown"),
                number(item.get("num_adopted")) == null ? 0 : number(item.get("num_adopted")),
                number(item.get("num_disconnected")) == null ? 0 : number(item.get("num_disconnected")),
                number(item.get("num_user")))).toList();
        return new Overview(text(sysinfo, "version"), Boolean.TRUE.equals(sysinfo.get("update_available")), subsystems,
                devices.size(), devices.stream().filter(device -> device.state() == 1).count(),
                clients.size(), clients.stream().filter(client -> !"wired".equals(client.connection())).count());
    }

    static Device toDevice(Map<String, Object> device) {
        Map<String, Object> stats = child(device, "system-stats");
        String name = text(device, "name");
        Long state = number(device.get("state"));
        return new Device(text(device, "mac"), name == null || name.isBlank() ? text(device, "mac") : name, text(device, "model"),
                text(device, "type"), text(device, "ip"), state == null ? 0 : state.intValue(), text(device, "version"),
                Boolean.TRUE.equals(device.get("upgradable")), number(device.get("uptime")), number(device.get("num_sta")),
                decimal(stats.get("cpu")), decimal(stats.get("mem")));
    }

    static Client toClient(Map<String, Object> client) {
        String name = text(client, "name");
        if (name == null || name.isBlank()) name = text(client, "hostname");
        if (name == null || name.isBlank()) name = text(client, "mac");
        Long signal = number(client.get("signal"));
        boolean wired = Boolean.TRUE.equals(client.get("is_wired"));
        return new Client(text(client, "mac"), name, text(client, "ip"), wired ? "wired" : Objects.requireNonNullElse(text(client, "essid"), "wireless"),
                wired || signal == null ? null : signal.intValue(), number(client.get("uptime")),
                number(client.get(wired ? "wired-rx_bytes" : "rx_bytes")), number(client.get(wired ? "wired-tx_bytes" : "tx_bytes")));
    }

    private static Long number(Object value) {
        if (value instanceof Number n) return n.longValue();
        try {
            return value == null ? null : (long) Double.parseDouble(String.valueOf(value));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static Double decimal(Object value) {
        if (value instanceof Number n) return n.doubleValue();
        try {
            return value == null ? null : Double.parseDouble(String.valueOf(value));
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
