package com.example.backend.application.service.secrets;

import com.example.backend.application.dto.secrets.SecretDtos.EncryptionStatus;
import com.example.backend.application.dto.secrets.SecretDtos.ReencryptResult;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.infrastructure.security.encryption.AttributeEncryptor;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * The key that encrypts stored secrets. Replacing it takes three steps: the new key goes into ENCRYPTION_KEY and the
 * old one into ENCRYPTION_KEYS_PREVIOUS; {@link #reencrypt()} writes every value again with the new key; then the
 * old key can be removed. {@link #status()} shows how many values each key still protects.
 * <p>
 * Works on the raw columns, because JPA does not write an entity whose decrypted value did not change.
 */
@Service
@RequiredArgsConstructor
public class EncryptionKeyService {
    /** Every encrypted column: table and column. Each table has a UUID primary key "id". */
    static final List<String[]> COLUMNS = List.of(
            new String[]{"integrations", "auth_credentials"},
            new String[]{"users", "mfa_secret"},
            new String[]{"notification_channels", "secret"},
            new String[]{"mail_settings", "password"});

    private final JdbcTemplate jdbc;
    private final AttributeEncryptor encryptor;
    private final AuditService audit;

    public EncryptionStatus status() {
        Map<String, Long> counts = new TreeMap<>();
        for (String[] column : COLUMNS) {
            for (String value : jdbc.queryForList("select " + column[1] + " from " + column[0] + " where " + column[1] + " is not null", String.class)) {
                counts.merge(encryptor.keyIdOf(value), 1L, Long::sum);
            }
        }
        return new EncryptionStatus(encryptor.currentKeyId(), encryptor.previousKeyIds(), counts);
    }

    /** The key ID of each integration's stored secret, for the secret overview. */
    public Map<UUID, String> integrationKeyIds() {
        Map<UUID, String> ids = new HashMap<>();
        jdbc.query("select id, auth_credentials from integrations where auth_credentials is not null",
                row -> {
                    ids.put(row.getObject("id", UUID.class), encryptor.keyIdOf(row.getString("auth_credentials")));
                });
        return ids;
    }

    /**
     * Writes every value that is not on the current key again with it. A value is only replaced if it did not change
     * in the meantime. Values no configured key opens are left alone (and counted as unreadable in the status).
     */
    @Transactional
    public ReencryptResult reencrypt() {
        long rewritten = 0;
        long current = 0;
        for (String[] column : COLUMNS) {
            List<Map<String, Object>> rows = jdbc.queryForList("select id, " + column[1] + " as value from " + column[0] + " where " + column[1] + " is not null");
            for (Map<String, Object> row : rows) {
                String stored = (String) row.get("value");
                String keyId = encryptor.keyIdOf(stored);
                if (encryptor.currentKeyId().equals(keyId)) {
                    current++;
                    continue;
                }
                if (AttributeEncryptor.UNREADABLE.equals(keyId)) continue;
                String fresh = encryptor.convertToDatabaseColumn(encryptor.convertToEntityAttribute(stored));
                rewritten += jdbc.update("update " + column[0] + " set " + column[1] + " = ? where id = ? and " + column[1] + " = ?",
                        fresh, row.get("id"), stored);
            }
        }
        EncryptionStatus status = status();
        audit.record(AuditAction.SECRETS_REENCRYPTED, true, null, rewritten + " values now on key " + encryptor.currentKeyId());
        return new ReencryptResult(rewritten, current, status);
    }
}
