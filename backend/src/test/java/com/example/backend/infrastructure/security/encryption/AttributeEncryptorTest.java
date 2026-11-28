package com.example.backend.infrastructure.security.encryption;

import org.junit.jupiter.api.Test;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class AttributeEncryptorTest {
    private static final String KEY = "0123456789abcdef0123456789abcdef";
    private static final String NEW_KEY = "fedcba9876543210fedcba9876543210";
    private final AttributeEncryptor encryptor = new AttributeEncryptor(KEY);

    @Test
    void theSameSecretIsEncryptedDifferentlyEachTimeAndComesBack() {
        String first = encryptor.convertToDatabaseColumn("{\"password\":\"s3cret\"}");
        String second = encryptor.convertToDatabaseColumn("{\"password\":\"s3cret\"}");

        assertTrue(first.startsWith("v3:" + encryptor.currentKeyId() + ":"));
        assertNotEquals(first, second);
        assertEquals("{\"password\":\"s3cret\"}", encryptor.convertToEntityAttribute(first));
        assertEquals("zażółć", encryptor.convertToEntityAttribute(encryptor.convertToDatabaseColumn("zażółć")));
    }

    @Test
    void aChangedValueIsRefusedInsteadOfDecryptedToGarbage() {
        String stored = encryptor.convertToDatabaseColumn("token");
        String prefix = stored.substring(0, stored.lastIndexOf(':') + 1);
        byte[] bytes = Base64.getDecoder().decode(stored.substring(prefix.length()));
        bytes[bytes.length - 1] ^= 1;
        String tampered = prefix + Base64.getEncoder().encodeToString(bytes);

        assertThrows(IllegalStateException.class, () -> encryptor.convertToEntityAttribute(tampered));
    }

    @Test
    void valuesFromTheOldVersionsAreStillRead() throws Exception {
        Cipher legacy = Cipher.getInstance("AES");
        legacy.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(KEY.getBytes(StandardCharsets.UTF_8), "AES"));
        String ecb = Base64.getEncoder().encodeToString(legacy.doFinal("old-secret".getBytes(StandardCharsets.UTF_8)));

        assertEquals("old-secret", encryptor.convertToEntityAttribute(ecb));
        assertEquals("v2-secret", encryptor.convertToEntityAttribute(v2(KEY, "v2-secret")));
        assertEquals(AttributeEncryptor.OLD_FORMAT, encryptor.keyIdOf(ecb));
        assertEquals(AttributeEncryptor.OLD_FORMAT, encryptor.keyIdOf(v2(KEY, "x")));
    }

    @Test
    void readsValuesOfAPreviousKeyAfterTheKeyIsReplaced() {
        String written = encryptor.convertToDatabaseColumn("api-key");
        AttributeEncryptor replaced = new AttributeEncryptor(NEW_KEY, KEY);

        assertEquals("api-key", replaced.convertToEntityAttribute(written));
        assertEquals(encryptor.currentKeyId(), replaced.keyIdOf(written));
        assertEquals(List.of(encryptor.currentKeyId()), replaced.previousKeyIds());
        String rewritten = replaced.convertToDatabaseColumn(replaced.convertToEntityAttribute(written));
        assertEquals(replaced.currentKeyId(), replaced.keyIdOf(rewritten));
        assertNotEquals(encryptor.currentKeyId(), replaced.currentKeyId());
        assertEquals("v2-secret", replaced.convertToEntityAttribute(v2(KEY, "v2-secret")));
    }

    @Test
    void namesTheMissingKeyWhenAPreviousKeyWasRemovedTooEarly() {
        String written = encryptor.convertToDatabaseColumn("api-key");
        AttributeEncryptor withoutOldKey = new AttributeEncryptor(NEW_KEY);

        IllegalStateException error = assertThrows(IllegalStateException.class, () -> withoutOldKey.convertToEntityAttribute(written));
        assertTrue(error.getMessage().contains(encryptor.currentKeyId()));
        assertEquals(AttributeEncryptor.UNREADABLE, withoutOldKey.keyIdOf(written));
    }

    @Test
    void keyIdsDoNotRevealTheKey() {
        assertEquals(8, encryptor.currentKeyId().length());
        assertFalse(KEY.contains(encryptor.currentKeyId()));
    }

    @Test
    void aKeyOfTheWrongLengthStopsTheStart() {
        assertThrows(IllegalStateException.class, () -> new AttributeEncryptor("too-short"));
        assertThrows(IllegalStateException.class, () -> new AttributeEncryptor(KEY, "too-short"));
    }

    private static String v2(String key, String value) {
        try {
            byte[] iv = new byte[12];
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "AES"), new GCMParameterSpec(128, iv));
            byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            return "v2:" + Base64.getEncoder().encodeToString(ByteBuffer.allocate(12 + encrypted.length).put(iv).put(encrypted).array());
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
