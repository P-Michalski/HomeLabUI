package com.example.backend.application.service.backup;

import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * Encrypts the secrets in a backup with a passphrase, independent of the app's own encryption key, so a backup can
 * be restored on another instance. The key comes from PBKDF2-HMAC-SHA256 with a random salt; values are AES-256-GCM
 * with a random IV each.
 */
public final class BackupCrypto {
    public static final String KDF = "PBKDF2WithHmacSHA256";
    public static final int ITERATIONS = 210_000;
    /** Encrypted with the key and stored in the backup, to tell a wrong passphrase from a damaged file. */
    static final String CHECK = "homelab-ui-backup";
    static final int MIN_PASSPHRASE = 12;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final SecretKeySpec key;

    private BackupCrypto(SecretKeySpec key) {
        this.key = key;
    }

    public static byte[] newSalt() {
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        return salt;
    }

    public static BackupCrypto fromPassphrase(String passphrase, byte[] salt, int iterations) {
        if (passphrase == null || passphrase.length() < MIN_PASSPHRASE) {
            throw new IllegalStateException("The passphrase must be at least " + MIN_PASSPHRASE + " characters long.");
        }
        try {
            byte[] bytes = SecretKeyFactory.getInstance(KDF)
                    .generateSecret(new PBEKeySpec(passphrase.toCharArray(), salt, iterations, 256)).getEncoded();
            return new BackupCrypto(new SecretKeySpec(bytes, "AES"));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Could not derive the backup key", e);
        }
    }

    public String encrypt(String value) {
        if (value == null) return null;
        try {
            byte[] iv = new byte[12];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
            byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(ByteBuffer.allocate(iv.length + encrypted.length).put(iv).put(encrypted).array());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Could not encrypt a backup secret", e);
        }
    }

    /** Decrypts a value; a wrong key or a changed value throws. */
    public String decrypt(String value) {
        if (value == null) return null;
        try {
            byte[] data = Base64.getDecoder().decode(value);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, data, 0, 12));
            return new String(cipher.doFinal(data, 12, data.length - 12), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            throw new IllegalStateException("A secret in the backup could not be decrypted.");
        }
    }

    /** Whether this key opens the backup's check value, i.e. the passphrase is right. */
    public boolean opens(String check) {
        try {
            return CHECK.equals(decrypt(check));
        } catch (IllegalStateException e) {
            return false;
        }
    }
}
