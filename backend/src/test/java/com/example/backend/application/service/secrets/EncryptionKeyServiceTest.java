package com.example.backend.application.service.secrets;

import com.example.backend.application.dto.secrets.SecretDtos.ReencryptResult;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.infrastructure.security.encryption.AttributeEncryptor;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Replacing the encryption key: values of the old key are written again with the new one. */
class EncryptionKeyServiceTest {
    private static final String OLD = "0123456789abcdef0123456789abcdef";
    private static final String NEW = "fedcba9876543210fedcba9876543210";

    @Test
    void writesOldKeyValuesAgainWithTheCurrentKeyAndLeavesTheRest() {
        AttributeEncryptor before = new AttributeEncryptor(OLD);
        AttributeEncryptor after = new AttributeEncryptor(NEW, OLD);
        UUID onOld = UUID.randomUUID();
        UUID onNew = UUID.randomUUID();
        String oldValue = before.convertToDatabaseColumn("{\"token\":\"a\"}");
        String newValue = after.convertToDatabaseColumn("{\"token\":\"b\"}");
        String foreign = new AttributeEncryptor("abcdefabcdefabcdefabcdefabcdefab").convertToDatabaseColumn("x");

        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(startsWith("select id, auth_credentials"))).thenReturn(List.of(
                Map.of("id", onOld, "value", oldValue), Map.of("id", onNew, "value", newValue)));
        when(jdbc.queryForList(startsWith("select id, mfa_secret"))).thenReturn(List.of(Map.of("id", UUID.randomUUID(), "value", foreign)));
        when(jdbc.queryForList(startsWith("select id, secret"))).thenReturn(List.of());
        when(jdbc.queryForList(anyString(), eq(String.class))).thenReturn(List.of());
        List<Object[]> updates = new ArrayList<>();
        when(jdbc.update(anyString(), any(), any(), any())).thenAnswer(call -> {
            updates.add(new Object[]{call.getArgument(1), call.getArgument(2), call.getArgument(3)});
            return 1;
        });

        ReencryptResult result = new EncryptionKeyService(jdbc, after, mock(AuditService.class)).reencrypt();

        assertEquals(1, result.reencrypted());
        assertEquals(1, result.alreadyCurrent());
        assertEquals(1, updates.size());
        String rewritten = (String) updates.get(0)[0];
        assertEquals(after.currentKeyId(), after.keyIdOf(rewritten));
        assertEquals("{\"token\":\"a\"}", after.convertToEntityAttribute(rewritten));
        assertEquals(onOld, updates.get(0)[1]);
        assertEquals(oldValue, updates.get(0)[2], "only replaced if nobody changed it meanwhile");
    }

    @Test
    void countsValuesPerKey() {
        AttributeEncryptor before = new AttributeEncryptor(OLD);
        AttributeEncryptor after = new AttributeEncryptor(NEW, OLD);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(contains("from integrations"), eq(String.class))).thenReturn(List.of(
                before.convertToDatabaseColumn("a"), after.convertToDatabaseColumn("b"), after.convertToDatabaseColumn("c")));
        when(jdbc.queryForList(contains("from users"), eq(String.class))).thenReturn(List.of("v3:00000000:AAAA"));
        when(jdbc.queryForList(contains("from notification_channels"), eq(String.class))).thenReturn(List.of());

        var status = new EncryptionKeyService(jdbc, after, mock(AuditService.class)).status();

        assertEquals(after.currentKeyId(), status.currentKeyId());
        assertEquals(List.of(before.currentKeyId()), status.previousKeyIds());
        assertEquals(Map.of(after.currentKeyId(), 2L, before.currentKeyId(), 1L, AttributeEncryptor.UNREADABLE, 1L), status.values());
    }
}
