package com.example.backend.application.service.integrations.nextcloud;

import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.Account;
import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.Notification;
import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.SystemStats;
import com.example.backend.application.dto.integrations.nextcloud.NextcloudDtos.Updates;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class NextcloudServiceTest {

    @Test
    void memoryIsConvertedFromKibibytes() {
        SystemStats system = NextcloudService.toSystem(Map.of(
                "nextcloud", Map.of("system", Map.of("mem_total", 2048, "mem_free", 1024, "cpunum", 8, "cpuload", List.of(1.5, 1, 0.5))),
                "server", Map.of("php", Map.of("version", "8.5"), "database", Map.of("type", "sqlite3", "version", "3.46"))
        ));

        assertEquals(2048 * 1024, system.memoryTotal());
        assertEquals(List.of(1.5, 1.0, 0.5), system.loadAverage());
        assertEquals("sqlite3 3.46", system.database());
    }

    @Test
    void noPendingAppUpdatesArriveAsAnEmptyArray() {
        Updates updates = NextcloudService.toUpdates(Map.of("nextcloud", Map.of("system", Map.of(
                "version", "34", "apps", Map.of("num_installed", 50, "app_updates", List.of())))));

        assertTrue(updates.appUpdates().isEmpty());
        assertNull(updates.availableVersion());
    }

    @Test
    void pendingAppUpdatesArriveAsAnObject() {
        Updates updates = NextcloudService.toUpdates(Map.of("nextcloud", Map.of("system", Map.of(
                "update", Map.of("available", true, "available_version", "35"),
                "apps", Map.of("app_updates", Map.of("zeta", "2.0", "alpha", "1.1"))))));

        assertEquals("35", updates.availableVersion());
        assertEquals(List.of("alpha", "zeta"), updates.appUpdates().stream().map(update -> update.name()).toList());
    }

    @Test
    void unlimitedAccountsHaveNoQuota() {
        List<Account> accounts = NextcloudService.toAccounts(Map.of("users", Map.of(
                "bob", Map.of("id", "bob", "displayname", "Bob", "enabled", true, "quota", Map.of("used", 10, "quota", 100), "lastLoginTimestamp", 0),
                "admin", Map.of("id", "admin", "displayname", "Admin", "enabled", true, "quota", Map.of("used", 99, "quota", -3), "lastLoginTimestamp", 5)
        )));

        assertEquals(List.of("admin", "bob"), accounts.stream().map(Account::id).toList());
        assertNull(accounts.get(0).quota());
        assertEquals(100, accounts.get(1).quota());
        assertNull(accounts.get(1).lastLogin());
    }

    @Test
    void notificationDatesAreParsed() {
        List<Notification> notifications = NextcloudService.toNotifications(List.of(
                Map.of("notification_id", 1, "app", "settings", "subject", "Hello", "datetime", "1970-01-01T00:01:00+00:00"),
                Map.of("notification_id", 2, "app", "settings", "subject", "Bad date", "datetime", "soon")
        ));

        assertEquals(60, notifications.get(0).time());
        assertNull(notifications.get(1).time());
    }
}
