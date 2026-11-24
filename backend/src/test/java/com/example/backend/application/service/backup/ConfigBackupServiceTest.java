package com.example.backend.application.service.backup;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.Base64;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ConfigBackupServiceTest {
    private final JsonMapper json = JsonMapper.builder().build();
    private final ConfigBackupService service = new ConfigBackupService(null, null, null, null, null, null, null, null, null, null, null, null,
            json, null, null, null);

    private String backup(String body) {
        ObjectNode tree = (ObjectNode) json.readTree(body);
        tree.put("checksum", service.checksum(tree));
        return json.writerWithDefaultPrettyPrinter().writeValueAsString(tree);
    }

    @Test
    void readsABackupWhoseChecksumMatchesHoweverItIsFormatted() {
        String file = backup("{\"format\": \"homelab-ui-backup\", \"version\": 1, \"createdBy\": \"admin\", \"integrations\": [], \"plugins\": []}");
        JsonNode tree = json.readTree(file);

        assertEquals("admin", service.read(file).createdBy());
        // Reordered fields and other whitespace give the same checksum.
        assertEquals(tree.path("checksum").asString(), service.checksum(json.readTree(
                "{\"plugins\":[],\"integrations\":[],\"createdBy\":\"admin\",\"version\":1,\"format\":\"homelab-ui-backup\",\"checksum\":\"x\"}")));
    }

    @Test
    void refusesAChangedFileAndFilesThatAreNotBackups() {
        String file = backup("{\"format\": \"homelab-ui-backup\", \"version\": 1, \"createdBy\": \"admin\"}");

        assertTrue(assertThrows(IllegalStateException.class, () -> service.read(file.replace("\"admin\"", "\"mallory\""))).getMessage().contains("checksum"));
        assertTrue(assertThrows(IllegalStateException.class, () -> service.read("{\"format\": \"homelab-ui-dashboard\"}")).getMessage().contains("not a HomeLabUI backup"));
        assertTrue(assertThrows(IllegalStateException.class, () -> service.read(backup("{\"format\": \"homelab-ui-backup\", \"version\": 2}"))).getMessage().contains("version"));
        assertTrue(assertThrows(IllegalStateException.class, () -> service.read("not json")).getMessage().contains("not a backup"));
    }

    @Test
    void mapsIdsInsideSettingsAndAutomations() {
        Map<String, String> ids = Map.of("old-integration", "new-integration", "old-channel", "new-channel");
        Map<String, Object> remapped = ConfigBackupService.remapValue(Map.of(
                "integrationId", "old-integration", "threshold", 5, "label", "old-integrationX",
                "actions", List.of(Map.of("channelId", "old-channel", "message", "hi"))), ids);

        assertEquals("new-integration", remapped.get("integrationId"));
        assertEquals(5, remapped.get("threshold"));
        assertEquals("old-integrationX", remapped.get("label"), "only whole values are IDs");
        assertEquals(List.of(Map.of("channelId", "new-channel", "message", "hi")), remapped.get("actions"));
    }

    @Test
    void encryptsSecretsWithThePassphraseOnly() {
        byte[] salt = BackupCrypto.newSalt();
        BackupCrypto key = BackupCrypto.fromPassphrase("correct horse battery", salt, 1000);
        String check = key.encrypt(BackupCrypto.CHECK);
        String secret = key.encrypt("{\"token\":\"abc\"}");

        assertNotEquals(secret, key.encrypt("{\"token\":\"abc\"}"), "a new IV every time");
        assertEquals("{\"token\":\"abc\"}", BackupCrypto.fromPassphrase("correct horse battery", salt, 1000).decrypt(secret));
        BackupCrypto wrong = BackupCrypto.fromPassphrase("wrong horse battery", salt, 1000);
        assertTrue(key.opens(check));
        assertFalse(wrong.opens(check));
        assertThrows(IllegalStateException.class, () -> wrong.decrypt(secret));
        assertThrows(IllegalStateException.class, () -> BackupCrypto.fromPassphrase("short", salt, 1000));
        assertEquals(16, Base64.getDecoder().decode(Base64.getEncoder().encodeToString(salt)).length);
    }
}
