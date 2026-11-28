package com.example.backend.application.service.integrations.pbs;

import com.example.backend.application.dto.integrations.pbs.PbsDtos.BackupGroup;
import com.example.backend.application.dto.integrations.pbs.PbsDtos.Datastore;
import com.example.backend.application.dto.integrations.pbs.PbsDtos.Overview;
import com.example.backend.application.dto.integrations.pbs.PbsDtos.Task;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Proxmox Backup Server's API (/api2/json). The form asks for a token ID and secret like Proxmox VE, but PBS wants
 * them as "PBSAPIToken=id:secret", so that header replaces the PVE one. Reading needs the Audit role on "/".
 */
@Service
public class PbsService {
    private static final String SERVICE_NAME = "Proxmox Backup Server";
    private static final String API = "/api2/json";
    private static final int TASKS = 50;
    private static final Duration TASK_WINDOW = Duration.ofDays(1);
    private static final Set<String> ACTIONS = Set.of("gc", "verify");
    /** PBS datastore names: letters, digits, dot, dash and underscore. */
    private static final Pattern DATASTORE = Pattern.compile("[A-Za-z0-9_][A-Za-z0-9._\\-]{0,31}");
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };

    private final IntegrationHttpClientFactory httpClients;
    private final Clock clock;

    @Autowired
    public PbsService(IntegrationHttpClientFactory httpClients) {
        this(httpClients, Clock.systemUTC());
    }

    PbsService(IntegrationHttpClientFactory httpClients, Clock clock) {
        this.httpClients = httpClients;
        this.clock = clock;
    }

    private RestClient client(Integration integration) {
        String tokenId = Objects.toString(httpClients.getCredential(integration, "username"), "");
        String secret = Objects.toString(httpClients.getCredential(integration, "password"), "");
        return httpClients.getRestClientBuilder(integration)
                .defaultHeader(HttpHeaders.AUTHORIZATION, "PBSAPIToken=" + tokenId + ":" + secret)
                .build();
    }

    /** PBS wraps every answer in {"data": ...}. */
    private Object data(Integration integration, String path, Object... variables) {
        Map<String, Object> body = ApiResponses.getObject(SERVICE_NAME, client(integration), API + path, variables);
        return body.get("data");
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> list(Integration integration, String path, Object... variables) {
        Object data = data(integration, path, variables);
        return data instanceof List<?> items ? items.stream().filter(Map.class::isInstance).map(item -> (Map<String, Object>) item).toList() : List.of();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        return data(integration, path, variables) instanceof Map<?, ?> map ? (Map<String, Object>) map : Map.of();
    }

    /** The version needs only a valid token; the datastore list also checks the Audit role. */
    public void testConnection(Integration integration) {
        object(integration, "/version");
        list(integration, "/status/datastore-usage");
    }

    public List<Datastore> getDatastores(Integration integration) {
        return list(integration, "/status/datastore-usage").stream().map(PbsService::toDatastore)
                .sorted(Comparator.comparing(Datastore::name)).toList();
    }

    public List<BackupGroup> getGroups(Integration integration) {
        List<BackupGroup> groups = new ArrayList<>();
        for (Datastore datastore : getDatastores(integration)) {
            if (datastore.error() != null) continue;
            list(integration, "/admin/datastore/{store}/groups", datastore.name())
                    .forEach(group -> groups.add(toGroup(datastore.name(), group)));
        }
        // The longest without a backup first: those need attention.
        groups.sort(Comparator.comparing(BackupGroup::lastBackup, Comparator.nullsFirst(Comparator.naturalOrder())));
        return groups;
    }

    public List<Task> getTasks(Integration integration) {
        return list(integration, "/nodes/localhost/tasks?limit={limit}", TASKS).stream().map(PbsService::toTask).toList();
    }

    public Overview getOverview(Integration integration) {
        List<Datastore> datastores = getDatastores(integration);
        List<BackupGroup> groups = getGroups(integration);
        long since = clock.instant().minus(TASK_WINDOW).getEpochSecond();
        long failed = getTasks(integration).stream()
                .filter(task -> task.started() != null && task.started() >= since && failed(task))
                .count();
        return new Overview(text(object(integration, "/version"), "version"), datastores.size(), groups.size(),
                groups.stream().mapToLong(BackupGroup::snapshots).sum(),
                groups.stream().map(BackupGroup::lastBackup).filter(Objects::nonNull).max(Long::compare).orElse(null),
                failed,
                datastores.stream().filter(store -> store.total() > 0).map(store -> store.used() * 100.0 / store.total())
                        .max(Double::compare).orElse(null));
    }

    /** Starts garbage collection or a verify of one datastore. The token needs the DatastoreAdmin role for it. */
    public void runDatastoreTask(Integration integration, String action, String datastore) {
        if (!ACTIONS.contains(action) || datastore == null || !DATASTORE.matcher(datastore).matches()) {
            throw new IllegalStateException("That datastore action is not available.");
        }
        try {
            ApiResponses.guarded(SERVICE_NAME, () -> client(integration).post()
                    .uri(API + "/admin/datastore/{store}/{action}", datastore, action).retrieve().body(OBJECT));
        } catch (IntegrationCallException e) {
            if (e.getReason() == IntegrationCallException.Reason.FORBIDDEN) {
                throw new IntegrationCallException("Proxmox Backup Server does not let this token start tasks. Give it the DatastoreAdmin role on the datastore.",
                        IntegrationCallException.Reason.FORBIDDEN);
            }
            throw e;
        }
    }

    static boolean failed(Task task) {
        return task.status() != null && !task.status().equals("OK") && !task.status().startsWith("WARNINGS");
    }

    static Datastore toDatastore(Map<String, Object> store) {
        Map<String, Object> gc = child(store, "gc-status");
        Long estimated = number(store.get("estimated-full-date"));
        return new Datastore(text(store, "store"), whole(store.get("total")), whole(store.get("used")), whole(store.get("avail")),
                estimated == null || estimated <= 0 ? null : estimated,
                gcTime(text(gc, "upid")),
                text(gc, "upid") == null ? null : "removed " + whole(gc.get("removed-bytes")) + " bytes",
                text(store, "error"));
    }

    /** A task ID ends with the start time in hex: UPID:node:pid:pstart:task:STARTTIME:type:id:user: */
    static Long gcTime(String upid) {
        if (upid == null) return null;
        String[] parts = upid.split(":");
        try {
            return parts.length > 5 ? Long.parseLong(parts[5], 16) : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    static BackupGroup toGroup(String datastore, Map<String, Object> group) {
        return new BackupGroup(datastore, text(group, "backup-type"), text(group, "backup-id"), whole(group.get("backup-count")),
                number(group.get("last-backup")), text(group, "owner"), text(group, "comment"));
    }

    static Task toTask(Map<String, Object> task) {
        String target = text(task, "worker_id");
        // Backup targets come escaped like systemd units: "lab\x3ahost-hl\x2dtools".
        if (target != null) target = target.replace("\\x3a", ":").replace("\\x2d", "-").replace("\\x2f", "/");
        return new Task(text(task, "worker_type"), target, text(task, "user"), number(task.get("starttime")), number(task.get("endtime")),
                text(task, "status"));
    }

    private static Long number(Object value) {
        if (value instanceof Number number) return number.longValue();
        try {
            return value == null ? null : Long.parseLong(String.valueOf(value));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static long whole(Object value) {
        Long number = number(value);
        return number == null ? 0 : number;
    }
}
