package com.example.backend.application.service.integrations.technitium;

import com.example.backend.application.dto.integrations.technitium.TechnitiumDtos.Overview;
import com.example.backend.application.dto.integrations.technitium.TechnitiumDtos.Ranked;
import com.example.backend.application.dto.integrations.technitium.TechnitiumDtos.UpdateStatus;
import com.example.backend.application.dto.integrations.technitium.TechnitiumDtos.Zone;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class TechnitiumService {
    private static final String SERVICE_NAME = "Technitium DNS";
    private static final String API = "/api";
    /** The daily figures left out queries from the current hour when tested, so they lag behind what is happening. */
    private static final String STATS_PERIOD = "LastHour";
    private static final int TOP_ENTRIES = 15;

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> call(Integration integration, String path, Object... variables) {
        return unwrap(ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path, variables));
    }

    /** Technitium reports errors, including a wrong token, in a normal response with a status field. */
    static Map<String, Object> unwrap(Map<String, Object> body) {
        String status = text(body, "status");
        if ("invalid-token".equals(status)) {
            throw new IllegalStateException("Technitium DNS rejected the token.");
        }
        if (!"ok".equals(status)) {
            throw new IllegalStateException("Technitium DNS could not answer the request.");
        }
        return child(body, "response");
    }

    public void testConnection(Integration integration) {
        call(integration, "/zones/list");
    }

    private Map<String, Object> statistics(Integration integration) {
        return call(integration, "/dashboard/stats/get?type={period}&utc=true", STATS_PERIOD);
    }

    public Overview getOverview(Integration integration) {
        return toOverview(version(integration), child(statistics(integration), "stats"));
    }

    private String version(Integration integration) {
        return text(child(ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + "/user/session/get"), "info"), "version");
    }

    private List<Ranked> top(Integration integration, String statsType, String field) {
        return toRanked(children(call(integration, "/dashboard/stats/getTop?type={period}&statsType={statsType}&limit={limit}", STATS_PERIOD, statsType, TOP_ENTRIES), field));
    }

    public List<Ranked> getTopDomains(Integration integration) {
        return top(integration, "TopDomains", "topDomains");
    }

    public List<Ranked> getTopBlocked(Integration integration) {
        return top(integration, "TopBlockedDomains", "topBlockedDomains");
    }

    public List<Ranked> getTopClients(Integration integration) {
        return top(integration, "TopClients", "topClients");
    }

    public List<Zone> getZones(Integration integration) {
        return toZones(children(call(integration, "/zones/list"), "zones"));
    }

    public UpdateStatus getUpdates(Integration integration) {
        Map<String, Object> update = call(integration, "/user/checkForUpdate");
        return new UpdateStatus(version(integration), flag(update, "updateAvailable"), text(update, "updateVersion"));
    }

    static Overview toOverview(String version, Map<String, Object> stats) {
        return new Overview(
                version,
                whole(stats, "totalQueries"),
                whole(stats, "totalBlocked"),
                whole(stats, "totalCached"),
                whole(stats, "totalServerFailure"),
                whole(stats, "totalClients"),
                whole(stats, "zones"),
                whole(stats, "blockedZones")
        );
    }

    /** A client's host name is more useful than its address when Technitium knows it. */
    static List<Ranked> toRanked(List<Map<String, Object>> entries) {
        return entries.stream()
                .map(entry -> new Ranked(entry.get("domain") != null ? text(entry, "domain") : text(entry, "name"), whole(entry, "hits")))
                .toList();
    }

    static List<Zone> toZones(List<Map<String, Object>> zones) {
        return zones.stream()
                .map(zone -> new Zone(text(zone, "name"), text(zone, "type"), flag(zone, "disabled"), text(zone, "dnssecStatus"), epochSeconds(text(zone, "lastModified"))))
                .sorted(Comparator.comparing(Zone::name))
                .toList();
    }
}
