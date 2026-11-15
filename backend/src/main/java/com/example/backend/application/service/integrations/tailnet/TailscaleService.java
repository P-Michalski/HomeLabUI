package com.example.backend.application.service.integrations.tailnet;

import com.example.backend.application.dto.integrations.tailnet.TailnetDtos.Node;
import com.example.backend.application.dto.integrations.tailnet.TailnetDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Tailscale's own control server (tailscale.com), through its v2 API at {@code https://api.tailscale.com} with an
 * API access token. Unlike Headscale it knows each device's client version and whether an update is available, so
 * devices with an older client show up in the update center.
 * <p>
 * Written against the published API documentation; the test lab runs Headscale only.
 */
@Service
@RequiredArgsConstructor
public class TailscaleService {
    private static final String SERVICE_NAME = "Tailscale";
    /** Without connectedToControl (older API answers), a device seen in the last five minutes counts as online. */
    private static final Duration RECENTLY = Duration.ofMinutes(5);

    private final IntegrationHttpClientFactory httpClients;

    private List<Map<String, Object>> devices(Integration integration) {
        return children(ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(),
                "/api/v2/tailnet/-/devices?fields=all"), "devices");
    }

    public void testConnection(Integration integration) {
        devices(integration);
    }

    public Overview getOverview(Integration integration) {
        List<Node> nodes = getDevices(integration);
        int users = (int) nodes.stream().map(Node::user).filter(Objects::nonNull).distinct().count();
        return Tailnet.overview(null, nodes, users, Instant.now());
    }

    public List<Node> getDevices(Integration integration) {
        return toNodes(devices(integration), Instant.now());
    }

    static List<Node> toNodes(List<Map<String, Object>> devices, Instant now) {
        return Tailnet.sorted(devices.stream().map(device -> {
            Long lastSeen = ApiResponses.epochSeconds(Tailnet.realDate(text(device, "lastSeen")));
            boolean online = device.get("connectedToControl") instanceof Boolean connected ? connected
                    : lastSeen != null && lastSeen >= now.minus(RECENTLY).getEpochSecond();
            Long expires = Boolean.TRUE.equals(device.get("keyExpiryDisabled")) ? null : ApiResponses.epochSeconds(Tailnet.realDate(text(device, "expires")));
            // "name" is the MagicDNS name, such as nas.tail1234.ts.net; the first label reads best.
            String name = text(device, "name");
            return new Node(name == null ? text(device, "hostname") : name.split("\\.")[0], text(device, "hostname"), text(device, "user"),
                    device.get("addresses") instanceof List<?> addresses ? addresses.stream().map(String::valueOf).toList() : List.of(),
                    online, lastSeen, expires, text(device, "os"), text(device, "clientVersion"),
                    device.get("updateAvailable") instanceof Boolean update ? update : null,
                    device.get("tags") instanceof List<?> tags ? tags.stream().map(String::valueOf).toList() : List.of(),
                    device.get("authorized") instanceof Boolean authorized ? authorized : null);
        }).toList());
    }
}
