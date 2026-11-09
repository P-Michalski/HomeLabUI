package com.example.backend.application.service.integrations.syncthing;

import com.example.backend.application.dto.integrations.syncthing.SyncthingDtos.Device;
import com.example.backend.application.dto.integrations.syncthing.SyncthingDtos.Endpoint;
import com.example.backend.application.dto.integrations.syncthing.SyncthingDtos.Folder;
import com.example.backend.application.dto.integrations.syncthing.SyncthingDtos.LogEntry;
import com.example.backend.application.dto.integrations.syncthing.SyncthingDtos.Overview;
import com.example.backend.application.dto.integrations.syncthing.SyncthingDtos.UpdateStatus;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class SyncthingService {
    private static final String SERVICE_NAME = "Syncthing";
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() {
    };

    private final IntegrationHttpClientFactory httpClients;

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).build();
    }

    /** Syncthing answers a wrong API key with 403 rather than 401. */
    private <T> T call(Supplier<T> request) {
        return ApiResponses.guarded(SERVICE_NAME, () -> {
            try {
                return request.get();
            } catch (HttpClientErrorException.Forbidden e) {
                throw new IllegalStateException("Syncthing rejected the API key.");
            }
        });
    }

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        Map<String, Object> body = call(() -> client(integration).get().uri("/rest" + path, variables).retrieve().body(OBJECT));
        return body == null ? Map.of() : body;
    }

    private List<Map<String, Object>> list(Integration integration, String path) {
        List<Map<String, Object>> body = call(() -> client(integration).get().uri("/rest" + path).retrieve().body(LIST));
        return body == null ? List.of() : body;
    }

    public void testConnection(Integration integration) {
        object(integration, "/system/status");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(object(integration, "/system/version"), object(integration, "/system/status"),
                object(integration, "/system/connections"), list(integration, "/config/folders").size(), list(integration, "/config/devices"));
    }

    public List<Folder> getFolders(Integration integration) {
        List<Folder> folders = new ArrayList<>();
        for (Map<String, Object> folder : list(integration, "/config/folders")) {
            folders.add(toFolder(folder, folderStatus(integration, text(folder, "id"))));
        }
        folders.sort(Comparator.comparing(Folder::label));
        return folders;
    }

    /** A folder that cannot be read still belongs on the list, so one problem does not hide the rest. */
    private Map<String, Object> folderStatus(Integration integration, String id) {
        try {
            return object(integration, "/db/status?folder={folder}", id);
        } catch (RestClientException e) {
            return Map.of();
        }
    }

    public List<Device> getDevices(Integration integration) {
        return toDevices(list(integration, "/config/devices"), object(integration, "/system/status"),
                object(integration, "/system/connections"), object(integration, "/stats/device"));
    }

    public List<Endpoint> getNetwork(Integration integration) {
        return toEndpoints(object(integration, "/system/status"));
    }

    public List<LogEntry> getErrors(Integration integration) {
        return toLogEntries(object(integration, "/system/error"));
    }

    public UpdateStatus getUpdate(Integration integration) {
        try {
            return toUpdate(object(integration, "/system/upgrade"));
        } catch (HttpServerErrorException.NotImplemented e) {
            // Builds that are updated from outside, such as the container image, turn this endpoint off.
            return new UpdateStatus(text(object(integration, "/system/version"), "version"), null, false, true);
        }
    }

    static Overview toOverview(Map<String, Object> version, Map<String, Object> status, Map<String, Object> connections, int folders, List<Map<String, Object>> devices) {
        String self = text(status, "myID");
        Map<String, Object> links = child(connections, "connections");
        int connected = (int) links.keySet().stream().filter(id -> flag(child(links, id), "connected")).count();
        Map<String, Object> total = child(connections, "total");
        int remoteDevices = (int) devices.stream().filter(device -> !String.valueOf(device.get("deviceID")).equals(self)).count();
        return new Overview(text(version, "version"), whole(status, "uptime"), folders, connected, remoteDevices, whole(total, "inBytesTotal"), whole(total, "outBytesTotal"));
    }

    static Folder toFolder(Map<String, Object> folder, Map<String, Object> status) {
        String label = text(folder, "label");
        return new Folder(
                label == null || label.isBlank() ? text(folder, "id") : label,
                flag(folder, "paused") ? "paused" : status.isEmpty() ? "unknown" : text(status, "state"),
                flag(folder, "paused"),
                text(folder, "type"),
                whole(status, "globalBytes"),
                whole(status, "needBytes"),
                whole(status, "needTotalItems"),
                whole(status, "errors") + whole(status, "pullErrors")
        );
    }

    static List<Device> toDevices(List<Map<String, Object>> devices, Map<String, Object> status, Map<String, Object> connections, Map<String, Object> statistics) {
        String self = text(status, "myID");
        Map<String, Object> links = child(connections, "connections");
        return devices.stream()
                .filter(device -> !String.valueOf(device.get("deviceID")).equals(self))
                .map(device -> {
                    String id = text(device, "deviceID");
                    Map<String, Object> link = child(links, id);
                    boolean connected = flag(link, "connected");
                    String name = text(device, "name");
                    return new Device(
                            name == null || name.isBlank() ? id.substring(0, Math.min(7, id.length())) : name,
                            connected,
                            flag(device, "paused"),
                            connected ? text(link, "address") : null,
                            connected ? text(link, "clientVersion") : null,
                            whole(link, "inBytesTotal"),
                            whole(link, "outBytesTotal"),
                            epochSeconds(text(child(statistics, id), "lastSeen"))
                    );
                })
                .sorted(Comparator.comparing(Device::connected).reversed().thenComparing(Device::name))
                .toList();
    }

    /** Relay addresses end with a long device token, which is noise in a list. */
    static List<Endpoint> toEndpoints(Map<String, Object> status) {
        List<Endpoint> endpoints = new ArrayList<>();
        Map<String, Object> listeners = child(status, "connectionServiceStatus");
        listeners.keySet().stream().sorted().forEach(name -> endpoints.add(new Endpoint("Listener", stripQuery(name), text(child(listeners, name), "error"))));
        Map<String, Object> discovery = child(status, "discoveryStatus");
        discovery.keySet().stream().sorted().forEach(name -> endpoints.add(new Endpoint("Discovery", stripQuery(name), text(child(discovery, name), "error"))));
        endpoints.sort(Comparator.comparing((Endpoint endpoint) -> endpoint.error() == null));
        return endpoints;
    }

    private static String stripQuery(String address) {
        int query = address.indexOf('?');
        return query < 0 ? address : address.substring(0, query);
    }

    static List<LogEntry> toLogEntries(Map<String, Object> errors) {
        return children(errors, "errors").stream()
                .map(error -> new LogEntry(text(error, "message"), epochSeconds(text(error, "when"))))
                .toList();
    }

    static UpdateStatus toUpdate(Map<String, Object> upgrade) {
        return new UpdateStatus(text(upgrade, "running"), text(upgrade, "latest"), flag(upgrade, "newer"), false);
    }

    /** Syncthing writes a date from long ago, such as 1970, for things that never happened. */
    private static Long epochSeconds(String date) {
        try {
            long seconds = date == null ? 0 : OffsetDateTime.parse(date).toEpochSecond();
            return seconds > 0 ? seconds : null;
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
