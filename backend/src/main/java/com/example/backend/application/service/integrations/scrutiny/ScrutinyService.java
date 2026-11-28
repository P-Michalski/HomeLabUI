package com.example.backend.application.service.integrations.scrutiny;

import com.example.backend.application.dto.integrations.scrutiny.ScrutinyDtos.Attribute;
import com.example.backend.application.dto.integrations.scrutiny.ScrutinyDtos.Details;
import com.example.backend.application.dto.integrations.scrutiny.ScrutinyDtos.Disk;
import com.example.backend.application.dto.integrations.scrutiny.ScrutinyDtos.Overview;
import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Scrutiny's web API (the hub that collectors send SMART data to). It has no login of its own; put it behind a
 * proxy with Basic Auth if needed. Disks are keyed by Scrutiny's UUID.
 */
@Service
@RequiredArgsConstructor
public class ScrutinyService {
    private static final String SERVICE_NAME = "Scrutiny";
    private static final int MAX_ATTRIBUTES = 40;
    /** Scrutiny's IDs are UUIDs; checked before one goes into a URL. */
    private static final Pattern DISK_ID = Pattern.compile("[0-9a-fA-F-]{8,64}");

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), path, variables);
    }

    public void testConnection(Integration integration) {
        summary(integration);
    }

    private Map<String, Object> summary(Integration integration) {
        Map<String, Object> response = object(integration, "/api/summary");
        if (!Boolean.TRUE.equals(response.get("success"))) {
            throw new IntegrationCallException("Scrutiny did not answer with its disk summary. Check that the address points to the Scrutiny web interface.",
                    IntegrationCallException.Reason.BAD_RESPONSE);
        }
        return child(child(response, "data"), "summary");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(getDisks(integration));
    }

    public List<Disk> getDisks(Integration integration) {
        return toDisks(summary(integration));
    }

    public List<WidgetOptionDto> getDiskOptions(Integration integration) {
        return getDisks(integration).stream()
                .map(disk -> new WidgetOptionDto(disk.id(), disk.host() + " · " + disk.device() + " (" + disk.model() + ")"))
                .toList();
    }

    public Details getDetails(Integration integration, String diskId) {
        if (diskId == null || !DISK_ID.matcher(diskId).matches()) {
            throw new IllegalStateException("Choose a disk in the widget settings.");
        }
        Map<String, Object> response = object(integration, "/api/device/{id}/details", diskId);
        return toDetails(child(response, "data"), child(response, "metadata"));
    }

    static List<Disk> toDisks(Map<String, Object> summary) {
        List<Disk> disks = new ArrayList<>();
        summary.forEach((id, value) -> {
            if (!(value instanceof Map<?, ?>)) return;
            @SuppressWarnings("unchecked")
            Map<String, Object> entry = (Map<String, Object>) value;
            Map<String, Object> device = child(entry, "device");
            if (Boolean.TRUE.equals(device.get("archived"))) return;
            Map<String, Object> smart = child(entry, "smart");
            disks.add(toDisk(id, device, number(smart.get("temp")), number(smart.get("power_on_hours")),
                    ApiResponses.epochSeconds(text(smart, "collector_date"))));
        });
        // Problems first, then by host and device name.
        disks.sort(Comparator.comparing((Disk disk) -> disk.status() == 0).thenComparing(Disk::host).thenComparing(Disk::device, Comparator.nullsLast(Comparator.naturalOrder())));
        return disks;
    }

    private static Disk toDisk(String id, Map<String, Object> device, Long temperature, Long hours, Long lastSeen) {
        String friendly = text(device, "friendly_name");
        String label = text(device, "label");
        Long capacity = number(device.get("capacity"));
        Long status = number(device.get("device_status"));
        return new Disk(id, Objects.requireNonNullElse(blankToNull(text(device, "host_id")), "-"), text(device, "device_name"),
                Objects.requireNonNullElse(blankToNull(text(device, "model_name")), "?"), text(device, "serial_number"),
                capacity == null ? 0 : capacity, blankToNull(text(device, "device_protocol")), status == null ? 0 : status.intValue(),
                temperature, hours, lastSeen, blankToNull(friendly) != null ? friendly : blankToNull(label));
    }

    static Overview toOverview(List<Disk> disks) {
        return new Overview(
                disks.size(),
                disks.stream().filter(disk -> disk.status() == 0).count(),
                disks.stream().filter(disk -> (disk.status() & 1) != 0).count(),
                disks.stream().filter(disk -> (disk.status() & 2) != 0).count(),
                disks.stream().map(Disk::temperature).filter(Objects::nonNull).max(Long::compare).orElse(null),
                disks.stream().map(Disk::host).distinct().count());
    }

    /** The newest SMART result, with the attributes worth showing: anything not fine, and those Scrutiny marks critical. */
    static Details toDetails(Map<String, Object> data, Map<String, Object> metadata) {
        Map<String, Object> device = child(data, "device");
        List<Map<String, Object>> results = ApiResponses.children(data, "smart_results");
        Map<String, Object> latest = results.isEmpty() ? Map.of() : results.get(0);
        Disk disk = toDisk(text(device, "scrutiny_uuid"), device, number(latest.get("temp")), number(latest.get("power_on_hours")),
                ApiResponses.epochSeconds(text(latest, "date")));
        List<Attribute> attributes = new ArrayList<>();
        child(latest, "attrs").forEach((key, value) -> {
            if (!(value instanceof Map<?, ?>)) return;
            @SuppressWarnings("unchecked")
            Map<String, Object> attribute = (Map<String, Object>) value;
            Map<String, Object> meta = child(metadata, key);
            boolean critical = Boolean.TRUE.equals(meta.get("critical"));
            Long status = number(attribute.get("status"));
            int flags = status == null ? 0 : status.intValue();
            if (flags == 0 && !critical) return;
            String name = text(meta, "display_name");
            attributes.add(new Attribute(key, name == null ? key : name, number(attribute.get("value")), number(attribute.get("worst")),
                    number(attribute.get("thresh")), Objects.requireNonNullElse(text(attribute, "raw_string"), text(attribute, "raw_value")),
                    flags, critical));
        });
        attributes.sort(Comparator.comparing((Attribute attribute) -> attribute.status() == 0).thenComparing(Attribute::name));
        return new Details(disk, number(latest.get("power_cycle_count")), attributes.stream().limit(MAX_ATTRIBUTES).toList());
    }

    private static Long number(Object value) {
        if (value instanceof Number number) return Math.round(number.doubleValue());
        try {
            return value == null ? null : Math.round(Double.parseDouble(String.valueOf(value)));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
