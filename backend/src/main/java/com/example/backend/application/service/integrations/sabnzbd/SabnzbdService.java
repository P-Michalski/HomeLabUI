package com.example.backend.application.service.integrations.sabnzbd;

import com.example.backend.application.dto.integrations.sabnzbd.SabnzbdDtos.HistoryItem;
import com.example.backend.application.dto.integrations.sabnzbd.SabnzbdDtos.Overview;
import com.example.backend.application.dto.integrations.sabnzbd.SabnzbdDtos.QueueItem;
import com.example.backend.application.dto.integrations.sabnzbd.SabnzbdDtos.Warning;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class SabnzbdService {
    private static final int HISTORY_ENTRIES = 30;
    private static final double KIB = 1024;
    private static final double MIB = 1024 * KIB;
    private static final double GIB = 1024 * MIB;

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> api(Integration integration, String query, Object... variables) {
        try {
            return ApiResponses.getObjectUnguarded(httpClients.getRestClientBuilder(integration).build(), "/api?output=json&" + query, variables);
        } catch (HttpClientErrorException.Forbidden e) {
            // SABnzbd answers 403 for a wrong or missing key.
            throw new IllegalStateException("SABnzbd rejected the API key.");
        } catch (ResourceAccessException e) {
            throw new IllegalStateException("Cannot reach SABnzbd.");
        }
    }

    public void testConnection(Integration integration) {
        api(integration, "mode=queue&limit=1");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(text(api(integration, "mode=version"), "version"), child(api(integration, "mode=queue&limit=1"), "queue"), api(integration, "mode=server_stats"));
    }

    public List<QueueItem> getQueue(Integration integration) {
        return toQueue(children(child(api(integration, "mode=queue&limit=50"), "queue"), "slots"));
    }

    public List<HistoryItem> getHistory(Integration integration) {
        return toHistory(children(child(api(integration, "mode=history&limit={limit}", HISTORY_ENTRIES), "history"), "slots"));
    }

    public List<Warning> getWarnings(Integration integration) {
        return toWarnings(children(api(integration, "mode=warnings"), "warnings"));
    }

    /** SABnzbd sends most numbers as text. */
    static double number(Map<String, Object> map, String key) {
        Object value = map.get(key);
        if (value instanceof Number number) {
            return number.doubleValue();
        }
        try {
            return value == null ? 0 : Double.parseDouble(value.toString());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    static Overview toOverview(String version, Map<String, Object> queue, Map<String, Object> stats) {
        return new Overview(
                version,
                text(queue, "status"),
                number(queue, "kbpersec") * KIB,
                whole(queue, "noofslots_total"),
                number(queue, "mbleft") * MIB,
                text(queue, "timeleft"),
                number(queue, "diskspace1") * GIB,
                whole(stats, "day"),
                whole(stats, "week"),
                whole(stats, "month")
        );
    }

    static List<QueueItem> toQueue(List<Map<String, Object>> slots) {
        return slots.stream()
                .map(slot -> new QueueItem(text(slot, "filename"), text(slot, "status"), text(slot, "cat"), number(slot, "percentage"), number(slot, "mb") * MIB, text(slot, "timeleft")))
                .toList();
    }

    /** A failed job names the address it was fetched from, which only makes the title longer. */
    static List<HistoryItem> toHistory(List<Map<String, Object>> slots) {
        return slots.stream()
                .map(slot -> {
                    String name = String.valueOf(text(slot, "name"));
                    int address = name.indexOf(" - http");
                    String failure = text(slot, "fail_message");
                    return new HistoryItem(address > 0 ? name.substring(0, address) : name, text(slot, "status"), text(slot, "category"), whole(slot, "bytes"),
                            slot.get("completed") instanceof Number completed ? completed.longValue() : null, failure == null || failure.isEmpty() ? null : failure);
                })
                .toList();
    }

    /** The newest warnings come first. */
    static List<Warning> toWarnings(List<Map<String, Object>> warnings) {
        return warnings.stream()
                .map(warning -> new Warning(text(warning, "type"), text(warning, "text"), warning.get("time") instanceof Number time ? time.longValue() : null))
                .sorted(Comparator.comparing(Warning::time, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }
}
