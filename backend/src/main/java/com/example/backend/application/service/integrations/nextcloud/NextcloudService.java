package com.example.backend.application.service.integrations.nextcloud;

import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.Account;
import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.Activity;
import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.AppUpdate;
import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.Notification;
import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.Overview;
import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.Shares;
import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.Storage;
import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.SystemStats;
import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.Updates;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class NextcloudService {
    private static final String SERVICE_NAME = "Nextcloud";
    private static final String SERVER_INFO = "/ocs/v2.php/apps/serverinfo/api/v1/info?format=json&skipApps=false";
    private static final String USERS = "/ocs/v2.php/cloud/users/details?format=json";
    private static final String NOTIFICATIONS = "/ocs/v2.php/apps/notifications/api/v2/notifications?format=json";
    private static final int KIBIBYTE = 1024;

    private final IntegrationHttpClientFactory httpClients;

    @SuppressWarnings("unchecked")
    private Object fetchData(Integration integration, String path) {
        RestClient client = httpClients.getRestClientBuilder(integration).defaultHeader("OCS-APIRequest", "true").build();
        Map<String, Object> body = ApiResponses.guarded(SERVICE_NAME, () -> client.get().uri(path).retrieve().body(Map.class));
        return body == null ? null : child(body, "ocs").get("data");
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> serverInfo(Integration integration) {
        return fetchData(integration, SERVER_INFO) instanceof Map<?, ?> data ? (Map<String, Object>) data : Map.of();
    }

    public void testConnection(Integration integration) {
        if (serverInfo(integration).isEmpty()) {
            throw new IllegalStateException("Nextcloud did not return server information.");
        }
    }

    public Overview getOverview(Integration integration) {
        return toOverview(serverInfo(integration));
    }

    public SystemStats getSystem(Integration integration) {
        return toSystem(serverInfo(integration));
    }

    public Activity getActivity(Integration integration) {
        return toActivity(serverInfo(integration));
    }

    public Storage getStorage(Integration integration) {
        return toStorage(serverInfo(integration));
    }

    public Shares getShares(Integration integration) {
        return toShares(serverInfo(integration));
    }

    public Updates getUpdates(Integration integration) {
        return toUpdates(serverInfo(integration));
    }

    @SuppressWarnings("unchecked")
    public List<Account> getAccounts(Integration integration) {
        Object data = fetchData(integration, USERS);
        return data instanceof Map<?, ?> map ? toAccounts((Map<String, Object>) map) : List.of();
    }

    @SuppressWarnings("unchecked")
    public List<Notification> getNotifications(Integration integration) {
        Object data = fetchData(integration, NOTIFICATIONS);
        return data instanceof List<?> list ? toNotifications((List<Map<String, Object>>) list) : List.of();
    }

    private static Map<String, Object> nextcloud(Map<String, Object> info) {
        return child(info, "nextcloud");
    }

    static Overview toOverview(Map<String, Object> info) {
        Map<String, Object> system = child(nextcloud(info), "system");
        Map<String, Object> storage = child(nextcloud(info), "storage");
        return new Overview(
                text(system, "version"),
                whole(storage, "num_users"),
                whole(storage, "num_files"),
                whole(child(nextcloud(info), "shares"), "num_shares"),
                whole(system, "freespace"),
                whole(child(info, "activeUsers"), "last24hours")
        );
    }

    /** Memory is reported in kibibytes, unlike every other size in this API. */
    static SystemStats toSystem(Map<String, Object> info) {
        Map<String, Object> system = child(nextcloud(info), "system");
        Map<String, Object> server = child(info, "server");
        Map<String, Object> database = child(server, "database");
        List<Double> load = system.get("cpuload") instanceof List<?> values
                ? values.stream().map(value -> value instanceof Number number ? number.doubleValue() : 0d).toList()
                : List.of();

        return new SystemStats(
                load,
                (int) whole(system, "cpunum"),
                whole(system, "mem_total") * KIBIBYTE,
                whole(system, "mem_free") * KIBIBYTE,
                whole(system, "swap_total") * KIBIBYTE,
                whole(system, "swap_free") * KIBIBYTE,
                text(child(server, "php"), "version"),
                text(server, "webserver"),
                text(database, "type") + " " + text(database, "version")
        );
    }

    static Activity toActivity(Map<String, Object> info) {
        Map<String, Object> active = child(info, "activeUsers");
        return new Activity(whole(active, "last5minutes"), whole(active, "last1hour"), whole(active, "last24hours"), whole(active, "last7days"), whole(active, "last1month"));
    }

    static Storage toStorage(Map<String, Object> info) {
        Map<String, Object> storage = child(nextcloud(info), "storage");
        Map<String, Object> database = child(child(info, "server"), "database");
        long databaseSize;
        try {
            databaseSize = database.get("size") == null ? 0 : Long.parseLong(database.get("size").toString());
        } catch (NumberFormatException e) {
            databaseSize = 0;
        }

        return new Storage(
                whole(child(nextcloud(info), "system"), "freespace"),
                whole(storage, "num_files"),
                whole(storage, "num_users"),
                whole(storage, "num_disabled_users"),
                whole(storage, "num_storages_home"),
                whole(storage, "num_storages_other"),
                databaseSize
        );
    }

    static Shares toShares(Map<String, Object> info) {
        Map<String, Object> shares = child(nextcloud(info), "shares");
        return new Shares(
                whole(shares, "num_shares"),
                whole(shares, "num_shares_user"),
                whole(shares, "num_shares_groups"),
                whole(shares, "num_shares_link"),
                whole(shares, "num_shares_mail"),
                whole(shares, "num_shares_room"),
                whole(shares, "num_shares_link_no_password"),
                whole(shares, "num_fed_shares_sent"),
                whole(shares, "num_fed_shares_received")
        );
    }

    /** An empty list of app updates arrives as a JSON array, and a filled one as an object. */
    static Updates toUpdates(Map<String, Object> info) {
        Map<String, Object> system = child(nextcloud(info), "system");
        Map<String, Object> apps = child(system, "apps");
        Map<String, Object> update = child(system, "update");

        List<AppUpdate> appUpdates = new ArrayList<>();
        child(apps, "app_updates").forEach((name, version) -> appUpdates.add(new AppUpdate(name, String.valueOf(version))));
        appUpdates.sort(Comparator.comparing(AppUpdate::name));

        return new Updates(
                text(system, "version"),
                flag(update, "available") ? text(update, "available_version") : null,
                whole(apps, "num_installed"),
                appUpdates
        );
    }

    @SuppressWarnings("unchecked")
    static List<Account> toAccounts(Map<String, Object> data) {
        return child(data, "users").values().stream()
                .map(user -> (Map<String, Object>) user)
                .map(user -> {
                    Map<String, Object> quota = child(user, "quota");
                    // Negative quotas mean the account has no limit.
                    long limit = whole(quota, "quota");
                    long lastLogin = whole(user, "lastLoginTimestamp");
                    return new Account(
                            text(user, "id"),
                            text(user, "displayname"),
                            flag(user, "enabled"),
                            whole(quota, "used"),
                            limit > 0 ? limit : null,
                            lastLogin > 0 ? lastLogin : null
                    );
                })
                .sorted(Comparator.comparing(Account::used).reversed().thenComparing(Account::id))
                .toList();
    }

    static List<Notification> toNotifications(List<Map<String, Object>> notifications) {
        return notifications.stream()
                .map(item -> new Notification(whole(item, "notification_id"), text(item, "app"), text(item, "subject"), epochSeconds(text(item, "datetime"))))
                .toList();
    }

    private static Long epochSeconds(String isoDate) {
        try {
            return isoDate == null ? null : OffsetDateTime.parse(isoDate).toEpochSecond();
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
