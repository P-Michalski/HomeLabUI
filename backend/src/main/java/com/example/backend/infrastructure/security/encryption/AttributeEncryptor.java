package com.example.backend.infrastructure.security.encryption;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.Key;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.*;

/**
 * Encrypts secrets (integration logins, notification tokens, the two-step secret) before they reach the database.
 * <p>
 * Values are written with AES-GCM and a random 12-byte IV, as "v3:", the ID of the key, ":" and Base64 of IV and
 * ciphertext. The same secret looks different every time, and a changed value fails to decrypt instead of decrypting
 * to garbage.
 * <p>
 * The key can be replaced: the new one goes into ENCRYPTION_KEY and the old one into ENCRYPTION_KEYS_PREVIOUS.
 * Values written with an old key are still read, by the key ID they carry, and the Secrets page writes everything
 * again with the current key; after that the old key can be removed. Values from earlier versions ("v2:" with no key
 * ID, and AES in ECB mode with no prefix) are read with whichever configured key opens them.
 */
@Component
@Converter
public class AttributeEncryptor implements AttributeConverter<String, String> {
    private static final String PREFIX = "v3:";
    private static final String V2_PREFIX = "v2:";
    private static final String GCM = "AES/GCM/NoPadding";
    private static final String LEGACY = "AES";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;
    private static final SecureRandom RANDOM = new SecureRandom();
    /** A value in an earlier format, which carries no key ID. */
    public static final String OLD_FORMAT = "old-format";
    public static final String UNREADABLE = "unreadable";

    /** The current key first, then the previous ones, by key ID. */
    private final LinkedHashMap<String, Key> keys = new LinkedHashMap<>();
    private final String currentKeyId;

    public AttributeEncryptor(String secret) {
        this(secret, "");
    }

    @Autowired
    public AttributeEncryptor(@Value("${security.encryption.key}") String secret,
                              @Value("${security.encryption.previous-keys:}") String previousSecrets) {
        currentKeyId = add(secret);
        for (String previous : Objects.toString(previousSecrets, "").split(",")) {
            if (!previous.isBlank()) add(previous.trim());
        }
    }

    private String add(String secret) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length != 16 && bytes.length != 24 && bytes.length != 32) {
            throw new IllegalStateException("Encryption keys must be 16, 24 or 32 characters long (AES-128/192/256), not " + bytes.length + ".");
        }
        String id = keyId(bytes);
        keys.putIfAbsent(id, new SecretKeySpec(bytes, "AES"));
        return id;
    }

    /** A short public name of a key: the first 4 bytes of its SHA-256, in hex. It does not reveal the key. */
    static String keyId(byte[] key) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(key), 0, 4);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    public String currentKeyId() {
        return currentKeyId;
    }

    public List<String> previousKeyIds() {
        return keys.keySet().stream().filter(id -> !id.equals(currentKeyId)).toList();
    }

    @Override
    public String convertToDatabaseColumn(String attribute) {
        if (attribute == null) return null;
        try {
            byte[] iv = new byte[IV_BYTES];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance(GCM);
            cipher.init(Cipher.ENCRYPT_MODE, keys.get(currentKeyId), new GCMParameterSpec(TAG_BITS, iv));
            byte[] encrypted = cipher.doFinal(attribute.getBytes(StandardCharsets.UTF_8));
            return PREFIX + currentKeyId + ":" + Base64.getEncoder().encodeToString(ByteBuffer.allocate(IV_BYTES + encrypted.length).put(iv).put(encrypted).array());
        } catch (Exception e) {
            throw new IllegalStateException("DB cipher error", e);
        }
    }

    @Override
    public String convertToEntityAttribute(String dbData) {
        if (dbData == null) return null;
        if (dbData.startsWith(PREFIX)) {
            int colon = dbData.indexOf(':', PREFIX.length());
            String id = colon < 0 ? "" : dbData.substring(PREFIX.length(), colon);
            Key key = keys.get(id);
            if (key == null) {
                throw new IllegalStateException("A stored secret was encrypted with key " + id + ", which is not configured. Add it to ENCRYPTION_KEYS_PREVIOUS.");
            }
            try {
                return gcm(key, Base64.getDecoder().decode(dbData.substring(colon + 1)));
            } catch (Exception e) {
                throw new IllegalStateException("DB cipher error", e);
            }
        }
        for (Key key : keys.values()) {
            try {
                return dbData.startsWith(V2_PREFIX) ? gcm(key, Base64.getDecoder().decode(dbData.substring(V2_PREFIX.length()))) : legacy(key, dbData);
            } catch (Exception e) {
                // Another key may open it.
            }
        }
        throw new IllegalStateException("DB cipher error: no configured key opens a stored secret");
    }

    /**
     * Which key a stored value is encrypted with: its key ID, {@link #OLD_FORMAT} for the earlier formats that the
     * current key should write again, or {@link #UNREADABLE} when no configured key opens it.
     */
    public String keyIdOf(String dbData) {
        if (dbData == null) return null;
        if (dbData.startsWith(PREFIX)) {
            int colon = dbData.indexOf(':', PREFIX.length());
            String id = colon < 0 ? "" : dbData.substring(PREFIX.length(), colon);
            return keys.containsKey(id) ? id : UNREADABLE;
        }
        try {
            convertToEntityAttribute(dbData);
            return OLD_FORMAT;
        } catch (IllegalStateException e) {
            return UNREADABLE;
        }
    }

    private static String gcm(Key key, byte[] data) throws Exception {
        Cipher cipher = Cipher.getInstance(GCM);
        cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, data, 0, IV_BYTES));
        return new String(cipher.doFinal(data, IV_BYTES, data.length - IV_BYTES), StandardCharsets.UTF_8);
    }

    private static String legacy(Key key, String dbData) throws Exception {
        Cipher cipher = Cipher.getInstance(LEGACY);
        cipher.init(Cipher.DECRYPT_MODE, key);
        return new String(cipher.doFinal(Base64.getDecoder().decode(dbData)), StandardCharsets.UTF_8);
    }
}
