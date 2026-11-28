package com.example.backend.application.service.integrations.vaultwarden;

import com.example.backend.application.dto.integrations.vaultwarden.VaultwardenDtos.User;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Answer shapes copied from Vaultwarden 1.37 (/admin/users in the test lab), keys shortened. */
class VaultwardenServiceTest {
    private static Map<String, Object> user(String email, int status, boolean enabled, boolean twoStep) {
        Map<String, Object> user = new HashMap<>(Map.of("_status", status, "email", email, "name", email.split("@")[0],
                "userEnabled", enabled, "twoFactorEnabled", twoStep, "creationDate", "2026-11-15 13:33:08 +00:00",
                "key", "2.SECRETKEYxyz|abc", "privateKey", "2.PRIVATEsecret|def", "securityStamp", "f3f2-stamp", "object", "user"));
        user.put("lastActive", status == 0 ? "2026-11-15 14:00:00 +00:00" : null);
        user.put("organizations", status == 0 ? List.of(Map.of("id", "org-1", "name", "Family")) : List.of());
        return user;
    }

    @Test
    void readsStatusesAndNeverPassesOnKeys() {
        List<User> users = VaultwardenService.toUsers(List.of(
                user("bob@lab.test", 1, true, false),
                user("alice@lab.test", 0, true, true),
                user("old@lab.test", 0, false, false),
                user("eve@lab.test", 2, true, false)));

        assertThat(users).extracting(User::email).containsExactly("alice@lab.test", "eve@lab.test", "old@lab.test", "bob@lab.test");
        assertThat(users).extracting(User::status).containsExactly("ACTIVE", "DISABLED", "DISABLED", "INVITED");
        assertThat(users.toString()).doesNotContain("SECRETKEY").doesNotContain("PRIVATE").doesNotContain("stamp");

        User alice = users.get(0);
        assertThat(alice.twoStep()).isTrue();
        assertThat(alice.organizations()).isEqualTo(1);
        assertThat(alice.created()).isEqualTo(Instant.parse("2026-11-15T13:33:08Z").getEpochSecond());
        assertThat(alice.lastActive()).isEqualTo(Instant.parse("2026-11-15T14:00:00Z").getEpochSecond());
        assertThat(users.get(3).lastActive()).isNull();
    }
}
