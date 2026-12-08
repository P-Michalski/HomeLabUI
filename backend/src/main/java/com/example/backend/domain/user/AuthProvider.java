package com.example.backend.domain.user;

/**
 * How an account signs in. Only local accounts (password, two-step login, passkeys) exist: sign-in with GitHub or
 * Google was removed, and migration V26 turned such accounts into local ones that need a password link.
 */
public enum AuthProvider {
    LOCAL;

    /** Reads a provider from a backup file; values from older versions (GOOGLE, GITHUB) become LOCAL. */
    public static AuthProvider fromBackup(String value) {
        return LOCAL;
    }
}
