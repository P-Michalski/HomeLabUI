package com.example.backend.infrastructure.security.encryption;

import org.junit.jupiter.api.Test;

import javax.crypto.Cipher;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AttributeEncryptorTest {
    private static final String KEY = "0123456789abcdef0123456789abcdef";
    private final AttributeEncryptor encryptor = new AttributeEncryptor(KEY);

    @Test
    void theSameSecretIsEncryptedDifferentlyEachTimeAndComesBack() {
        String first = encryptor.convertToDatabaseColumn("{\"password\":\"s3cret\"}");
        String second = encryptor.convertToDatabaseColumn("{\"password\":\"s3cret\"}");

        assertTrue(first.startsWith("v2:"));
        assertNotEquals(first, second);
        assertEquals("{\"password\":\"s3cret\"}", encryptor.convertToEntityAttribute(first));
        assertEquals("zażółć", encryptor.convertToEntityAttribute(encryptor.convertToDatabaseColumn("zażółć")));
    }

    @Test
    void aChangedValueIsRefusedInsteadOfDecryptedToGarbage() {
        String stored = encryptor.convertToDatabaseColumn("token");
        byte[] bytes = Base64.getDecoder().decode(stored.substring(3));
        bytes[bytes.length - 1] ^= 1;
        String tampered = "v2:" + Base64.getEncoder().encodeToString(bytes);

        assertThrows(IllegalStateException.class, () -> encryptor.convertToEntityAttribute(tampered));
    }

    @Test
    void valuesFromTheOldVersionAreStillRead() throws Exception {
        Cipher legacy = Cipher.getInstance("AES");
        legacy.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(KEY.getBytes(StandardCharsets.UTF_8), "AES"));
        String old = Base64.getEncoder().encodeToString(legacy.doFinal("old-secret".getBytes(StandardCharsets.UTF_8)));

        assertEquals("old-secret", encryptor.convertToEntityAttribute(old));
    }

    @Test
    void aKeyOfTheWrongLengthStopsTheStart() {
        assertThrows(IllegalStateException.class, () -> new AttributeEncryptor("too-short"));
    }
}
