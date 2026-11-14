package com.example.backend.infrastructure.security.encryption;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.Key;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * Encrypts secrets (integration logins, notification tokens, the two-step secret) before they reach the database.
 * <p>
 * Values are written with AES-GCM and a random 12-byte IV, as "v2:" followed by Base64 of IV and ciphertext, so the
 * same secret looks different every time and a changed value fails to decrypt instead of decrypting to garbage.
 * Values written by the earlier version (AES in ECB mode, no prefix) are still read, and are written again in the new
 * form the next time the row is saved.
 */
@Component
@Converter
public class AttributeEncryptor implements AttributeConverter<String, String> {
    private static final String PREFIX = "v2:";
    private static final String GCM = "AES/GCM/NoPadding";
    private static final String LEGACY = "AES";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final Key key;

    public AttributeEncryptor(@Value("${security.encryption.key}") String secret) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length != 16 && bytes.length != 24 && bytes.length != 32) {
            throw new IllegalStateException("ENCRYPTION_KEY must be 16, 24 or 32 characters long (AES-128/192/256), not " + bytes.length + ".");
        }
        this.key = new SecretKeySpec(bytes, "AES");
    }

    @Override
    public String convertToDatabaseColumn(String attribute) {
        if (attribute == null) return null;
        try {
            byte[] iv = new byte[IV_BYTES];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance(GCM);
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            byte[] encrypted = cipher.doFinal(attribute.getBytes(StandardCharsets.UTF_8));
            return PREFIX + Base64.getEncoder().encodeToString(ByteBuffer.allocate(IV_BYTES + encrypted.length).put(iv).put(encrypted).array());
        } catch (Exception e) {
            throw new IllegalStateException("DB cipher error", e);
        }
    }

    @Override
    public String convertToEntityAttribute(String dbData) {
        if (dbData == null) return null;
        try {
            if (dbData.startsWith(PREFIX)) {
                byte[] data = Base64.getDecoder().decode(dbData.substring(PREFIX.length()));
                Cipher cipher = Cipher.getInstance(GCM);
                cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, data, 0, IV_BYTES));
                return new String(cipher.doFinal(data, IV_BYTES, data.length - IV_BYTES), StandardCharsets.UTF_8);
            }
            Cipher cipher = Cipher.getInstance(LEGACY);
            cipher.init(Cipher.DECRYPT_MODE, key);
            return new String(cipher.doFinal(Base64.getDecoder().decode(dbData)), StandardCharsets.UTF_8);
        } catch (Exception e) {
            throw new IllegalStateException("DB cipher error", e);
        }
    }
}
