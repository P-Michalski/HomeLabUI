package com.example.backend.application.service.integrations.npm;

import com.example.backend.application.dto.integrations.npm.NginxProxyManagerDtos.AuditEntry;
import com.example.backend.application.dto.integrations.npm.NginxProxyManagerDtos.Certificate;
import com.example.backend.application.dto.integrations.npm.NginxProxyManagerDtos.ProxyHost;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class NginxProxyManagerServiceTest {

    @Test
    void hostsThatNginxRejectedComeFirst() {
        List<ProxyHost> hosts = NginxProxyManagerService.toProxyHosts(List.of(
                Map.of("domain_names", List.of("a.example.com"), "forward_scheme", "http", "forward_host", "app", "forward_port", 80, "certificate_id", 0, "enabled", true, "meta", Map.of("nginx_online", true)),
                Map.of("domain_names", List.of("z.example.com"), "forward_scheme", "https", "forward_host", "bad", "forward_port", 443, "certificate_id", 4, "access_list_id", 2, "enabled", true, "meta", Map.of("nginx_online", false, "nginx_err", "failed"))
        ));

        assertEquals("z.example.com", hosts.get(0).domains().get(0));
        assertEquals("failed", hosts.get(0).error());
        assertTrue(hosts.get(0).ssl());
        assertTrue(hosts.get(0).accessRestricted());
        assertEquals("http://app:80", hosts.get(1).target());
        assertFalse(hosts.get(1).ssl());
    }

    @Test
    void certificatesExpiringFirstComeFirstAndKeepNoKeyMaterial() {
        List<Certificate> certificates = NginxProxyManagerService.toCertificates(List.of(
                Map.of("nice_name", "later", "provider", "letsencrypt", "domain_names", List.of("b"), "expires_on", "2030-01-01 00:00:00", "meta", Map.of("certificate_key", "PRIVATE")),
                Map.of("nice_name", "sooner", "provider", "other", "domain_names", List.of("a"), "expires_on", "1970-01-01 00:01:00")
        ));

        assertEquals("sooner", certificates.get(0).name());
        assertEquals(60, certificates.get(0).expires());
        assertFalse(certificates.toString().contains("PRIVATE"));
    }

    @Test
    void auditEntriesAreNamedFromTheirMetadataOnly() {
        List<AuditEntry> entries = NginxProxyManagerService.toAudit(List.of(
                Map.of("created_on", "1970-01-01 00:00:10", "action", "created", "object_type", "proxy-host", "meta", Map.of("domain_names", List.of("a.example.com"), "advanced_config", "secret")),
                Map.of("action", "updated", "object_type", "certificate", "meta", Map.of("nice_name", "Local")),
                Map.of("action", "deleted", "object_type", "user", "meta", Map.of())
        ));

        assertEquals("a.example.com", entries.get(0).subject());
        assertEquals(10, entries.get(0).time());
        assertEquals("Local", entries.get(1).subject());
        assertNull(entries.get(2).subject());
        assertFalse(entries.toString().contains("secret"));
    }
}
