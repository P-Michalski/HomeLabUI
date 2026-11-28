package com.example.backend.application.dto.integrations.vaultwarden;

/**
 * Response shapes for the Vaultwarden widgets. The admin API also returns users' encrypted keys and security stamps;
 * none of that is ever passed on.
 */
public final class VaultwardenDtos {
    private VaultwardenDtos() {
    }

    public record Overview(String version, long users, long active, long invited, long disabled, long withTwoStep, long organizations) {
    }

    /** One user. {@code status} is ACTIVE, INVITED (has not finished signing up) or DISABLED. */
    public record User(String name, String email, String status, boolean twoStep, Long lastActive, Long created, int organizations) {
    }
}
