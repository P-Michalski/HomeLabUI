package com.example.backend.application.service.integrations.homebox;

import com.example.backend.application.dto.integrations.homebox.HomeboxDtos.Item;
import com.example.backend.application.dto.integrations.homebox.HomeboxDtos.Maintenance;
import com.example.backend.application.dto.integrations.homebox.HomeboxDtos.Overview;
import com.example.backend.application.dto.integrations.homebox.HomeboxDtos.Warranty;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.integrations.core.Versions;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.*;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Homebox: an inventory of the things at home, here the homelab's hardware, with what they cost, their warranties and
 * maintenance. Reads the API of Homebox 0.27 and later (items and locations are "entities") with an API key from
 * Profile → API keys, sent as a bearer token. The item list has no warranty dates, so they are read item by item,
 * for at most {@link #WARRANTY_ITEMS} items.
 */
@Service
@RequiredArgsConstructor
public class HomeboxService {
    private static final String SERVICE_NAME = "Homebox";
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() {
    };
    static final int ITEMS = 200;
    static final int WARRANTY_ITEMS = 100;
    static final int ENDING_DAYS = 30;
    static final int DUE_DAYS = 14;

    private final IntegrationHttpClientFactory httpClients;
    private Clock clock = Clock.systemDefaultZone();

    void useClock(Clock clock) {
        this.clock = clock;
    }

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).build();
    }

    private Map<String, Object> get(Integration integration, String path) {
        return ApiResponses.getObject(SERVICE_NAME, client(integration), path);
    }

    private List<Map<String, Object>> rawItems(Integration integration) {
        return children(get(integration, "/api/v1/entities?pageSize=" + ITEMS), "items");
    }

    private List<Map<String, Object>> rawMaintenance(Integration integration) {
        List<Map<String, Object>> list = ApiResponses.guarded(SERVICE_NAME, () ->
                client(integration).get().uri("/api/v1/maintenance?status=scheduled").retrieve().body(LIST));
        return list == null ? List.of() : list;
    }

    public void testConnection(Integration integration) {
        get(integration, "/api/v1/groups/statistics");
    }

    public Overview getOverview(Integration integration) {
        Map<String, Object> status = get(integration, "/api/v1/status");
        Map<String, Object> statistics = get(integration, "/api/v1/groups/statistics");
        String currency = text(get(integration, "/api/v1/groups"), "currency");
        LocalDate today = LocalDate.now(clock);
        long ending = getWarranties(integration).stream().filter(warranty -> "ENDING".equals(warranty.status())).count();
        long due = toMaintenance(rawMaintenance(integration), today).stream().filter(task -> !"LATER".equals(task.status())).count();
        String version = withoutV(text(child(status, "build"), "version"));
        String latest = withoutV(text(child(status, "latest"), "version"));
        return new Overview(ApiResponses.whole(statistics, "totalItems"), ApiResponses.whole(statistics, "totalLocations"),
                ApiResponses.decimal(statistics, "totalItemPrice"), currency, ApiResponses.whole(statistics, "totalWithWarranty"),
                ending, due, version, latest, Versions.isNewer(latest, version));
    }

    public List<Item> getItems(Integration integration) {
        return toItems(rawItems(integration));
    }

    public List<Warranty> getWarranties(Integration integration) {
        List<Map<String, Object>> details = new ArrayList<>();
        for (Map<String, Object> item : rawItems(integration).stream().limit(WARRANTY_ITEMS).toList()) {
            details.add(get(integration, "/api/v1/entities/" + text(item, "id")));
        }
        return toWarranties(details, LocalDate.now(clock));
    }

    public List<Maintenance> getMaintenance(Integration integration) {
        return toMaintenance(rawMaintenance(integration), LocalDate.now(clock));
    }

    static List<Item> toItems(List<Map<String, Object>> items) {
        return items.stream().filter(item -> !Boolean.TRUE.equals(item.get("archived")))
                .map(item -> new Item(text(item, "id"), text(item, "name"), text(child(item, "parent"), "name"),
                        blankToNull(text(item, "manufacturer")), ApiResponses.decimal(item, "purchasePrice"),
                        Math.max(1, ApiResponses.whole(item, "quantity")), date(text(item, "purchaseDate"))))
                .sorted(Comparator.comparing(Item::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    /** Items with a warranty, the soonest to end first; items without one are left out. */
    static List<Warranty> toWarranties(List<Map<String, Object>> details, LocalDate today) {
        return details.stream()
                .map(item -> {
                    boolean lifetime = Boolean.TRUE.equals(item.get("lifetimeWarranty"));
                    String expires = date(text(item, "warrantyExpires"));
                    if (!lifetime && expires == null) return null;
                    Long daysLeft = lifetime ? null : ChronoUnit.DAYS.between(today, LocalDate.parse(expires));
                    String status = lifetime ? "LIFETIME" : daysLeft < 0 ? "EXPIRED" : daysLeft <= ENDING_DAYS ? "ENDING" : "VALID";
                    return new Warranty(text(item, "id"), text(item, "name"), text(child(item, "parent"), "name"), expires, daysLeft, status);
                })
                .filter(Objects::nonNull)
                .sorted(Comparator.comparingInt((Warranty warranty) -> rank(warranty.status()))
                        .thenComparing(Warranty::daysLeft, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    static List<Maintenance> toMaintenance(List<Map<String, Object>> tasks, LocalDate today) {
        return tasks.stream()
                .filter(task -> date(text(task, "completedDate")) == null)
                .map(task -> {
                    String scheduled = date(text(task, "scheduledDate"));
                    Long daysLeft = scheduled == null ? null : ChronoUnit.DAYS.between(today, LocalDate.parse(scheduled));
                    String status = daysLeft == null ? "LATER" : daysLeft < 0 ? "OVERDUE" : daysLeft <= DUE_DAYS ? "DUE" : "LATER";
                    return new Maintenance(text(task, "id"), text(task, "itemName"), text(task, "name"), scheduled, daysLeft,
                            blankToNull(text(task, "cost")), status);
                })
                .sorted(Comparator.comparing(Maintenance::daysLeft, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    private static int rank(String status) {
        return switch (status) {
            case "ENDING" -> 0;
            case "EXPIRED" -> 1;
            case "VALID" -> 2;
            default -> 3;
        };
    }

    /** "2026-12-13" or "2026-12-13T00:00:00Z" as "2026-12-13"; empty values and Homebox's zero date as null. */
    static String date(String value) {
        if (value == null || value.isBlank()) return null;
        String day = value.length() >= 10 ? value.substring(0, 10) : value;
        try {
            LocalDate parsed = LocalDate.parse(day);
            return parsed.getYear() <= 1 ? null : parsed.toString();
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    /** Homebox reports "v0.27.1"; the app shows versions without the "v". */
    static String withoutV(String version) {
        return version == null ? null : version.replaceFirst("^v", "");
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
