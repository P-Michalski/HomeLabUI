package com.example.backend.application.service.integrations.netalertx;

import com.example.backend.application.dto.integrations.netalertx.NetAlertXDtos.Device;
import com.example.backend.application.dto.integrations.netalertx.NetAlertXDtos.Event;
import com.example.backend.application.dto.integrations.netalertx.NetAlertXDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.regex.Pattern;

import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * NetAlertX (formerly Pi.Alert): scans the network and keeps a list of every device it has seen, with events when
 * one connects, leaves or appears for the first time. Reads its REST API (the API port, 20212 by default) with the
 * API token from Settings → General, sent as a bearer token. NetAlertX stores times in UTC.
 */
@Service
@RequiredArgsConstructor
public class NetAlertXService {
    private static final String SERVICE_NAME = "NetAlertX";
    private static final ParameterizedTypeReference<List<Object>> LIST = new ParameterizedTypeReference<>() {
    };
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final Pattern MAC = Pattern.compile("[0-9a-fA-F]{2}(:[0-9a-fA-F]{2}){5}");
    /** What NetAlertX puts in the name field when it found none. */
    private static final Set<String> NO_NAME = Set.of("(name not found)", "(unknown)", "");
    static final int DEVICES = 300;
    static final int EVENTS = 60;

    private final IntegrationHttpClientFactory httpClients;

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).build();
    }

    private List<Map<String, Object>> rawDevices(Integration integration) {
        return children(ApiResponses.getObject(SERVICE_NAME, client(integration), "/devices"), "devices");
    }

    public void testConnection(Integration integration) {
        totals(integration);
    }

    private List<Long> totals(Integration integration) {
        List<Object> raw = ApiResponses.guarded(SERVICE_NAME, () -> client(integration).get().uri("/devices/totals").retrieve().body(LIST));
        return raw == null ? List.of() : raw.stream().map(value -> value instanceof Number number ? number.longValue() : 0L).toList();
    }

    public Overview getOverview(Integration integration) {
        return toOverview(totals(integration));
    }

    public List<Device> getDevices(Integration integration) {
        return toDevices(rawDevices(integration));
    }

    public List<Device> getNewDevices(Integration integration) {
        return toDevices(rawDevices(integration)).stream().filter(Device::isNew)
                .sorted(Comparator.comparing(Device::firstSeen, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    public List<Event> getEvents(Integration integration) {
        Map<String, String> names = new HashMap<>();
        for (Device device : toDevices(rawDevices(integration))) names.put(device.mac(), label(device));
        return toEvents(children(ApiResponses.getObject(SERVICE_NAME, client(integration), "/events/recent"), "events"), names);
    }

    /** Marks a device as known, so it is no longer listed as new. */
    public void markKnown(Integration integration, String mac) {
        if (mac == null || !MAC.matcher(mac).matches()) throw new IllegalStateException("That is not a MAC address.");
        boolean known = rawDevices(integration).stream().anyMatch(device -> mac.equalsIgnoreCase(text(device, "devMac")));
        if (!known) throw new IllegalStateException("NetAlertX has no such device.");
        ApiResponses.guarded(SERVICE_NAME, () -> client(integration).post().uri("/device/{mac}/update-column", mac.toLowerCase())
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("columnName", "devIsNew", "columnValue", 0))
                .retrieve().toBodilessEntity());
    }

    /** /devices/totals: all, connected, favorites, new, down, archived. */
    static Overview toOverview(List<Long> totals) {
        long all = at(totals, 0);
        long online = at(totals, 1);
        return new Overview(all, online, Math.max(0, all - online), at(totals, 3), at(totals, 4), at(totals, 2), at(totals, 5));
    }

    static List<Device> toDevices(List<Map<String, Object>> devices) {
        return devices.stream()
                .filter(device -> !flag(device, "devIsArchived"))
                .map(device -> {
                    String name = text(device, "devName");
                    return new Device(text(device, "devMac"), name == null || NO_NAME.contains(name.trim()) ? null : name.trim(),
                            firstOf(text(device, "devLastIP"), text(device, "devPrimaryIPv4")), blankToNull(text(device, "devVendor")),
                            blankToNull(text(device, "devType")), flag(device, "devPresentLastScan"), flag(device, "devIsNew"),
                            flag(device, "devFavorite"), flag(device, "devAlertDown"),
                            time(text(device, "devFirstConnection")), time(text(device, "devLastConnection")));
                })
                // Down devices first, then new ones, then offline, then by name.
                .sorted(Comparator.comparingInt(NetAlertXService::rank).thenComparing(NetAlertXService::label, String.CASE_INSENSITIVE_ORDER))
                .limit(DEVICES)
                .toList();
    }

    static List<Event> toEvents(List<Map<String, Object>> events, Map<String, String> names) {
        return events.stream()
                .map(event -> new Event(time(text(event, "eveDateTime")), text(event, "eveEventType"), text(event, "eveMac"),
                        text(event, "eveIp"), names.get(text(event, "eveMac")), blankToNull(text(event, "eveAdditionalInfo"))))
                .sorted(Comparator.comparing(Event::at, Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(EVENTS)
                .toList();
    }

    /** What a device is called on the dashboard: its name, else its vendor, else its address. */
    public static String label(Device device) {
        return firstOf(device.name(), device.vendor(), device.ip(), device.mac());
    }

    private static int rank(Device device) {
        if (device.alertDown() && !device.online()) return 0;
        if (device.isNew()) return 1;
        return device.online() ? 3 : 2;
    }

    static Long time(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return LocalDateTime.parse(value.trim(), TIME).toEpochSecond(ZoneOffset.UTC);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private static long at(List<Long> values, int index) {
        return index < values.size() ? values.get(index) : 0;
    }

    private static boolean flag(Map<String, Object> map, String key) {
        Object value = map.get(key);
        return value instanceof Number number ? number.intValue() != 0 : Boolean.TRUE.equals(value) || "1".equals(String.valueOf(value));
    }

    private static String firstOf(String... values) {
        for (String value : values) if (value != null && !value.isBlank()) return value;
        return null;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
