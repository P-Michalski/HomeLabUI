package com.example.backend.infrastructure.config.init;

/**
 * The account made on the first start, when the database has no users. Its credentials are the same for every
 * installation and documented, so that a fresh install works at once; the account must replace all three at its
 * first sign-in (see {@code User#credentialsChangeRequired}) before it can do anything else.
 */
public final class DefaultAdmin {
    public static final String USERNAME = "Admin";
    public static final String PASSWORD = "Zaq12wsxcde3!";
    public static final String EMAIL = "admin@homelabui.local";

    private DefaultAdmin() {
    }
}
