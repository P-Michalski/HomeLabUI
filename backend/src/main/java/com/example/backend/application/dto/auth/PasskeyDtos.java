package com.example.backend.application.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Passkey requests and responses. The options follow the WebAuthn JSON shapes (binary values as Base64URL), so the
 * browser can pass them to navigator.credentials after decoding those values.
 */
public final class PasskeyDtos {
    private PasskeyDtos() {
    }

    public record RelyingParty(String id, String name) {
    }

    public record UserEntity(String id, String name, String displayName) {
    }

    public record CredentialParameter(String type, long alg) {
    }

    public record CredentialDescriptor(String type, String id, List<String> transports) {
    }

    /** authenticatorAttachment is "cross-platform" for a hardware security key, null for any authenticator. */
    public record AuthenticatorSelection(String residentKey, boolean requireResidentKey, String userVerification,
                                         String authenticatorAttachment) {
    }

    /** PublicKeyCredentialCreationOptions for adding a passkey. */
    public record CreationOptions(String challenge, RelyingParty rp, UserEntity user, List<CredentialParameter> pubKeyCredParams,
                                  long timeout, String attestation, AuthenticatorSelection authenticatorSelection,
                                  List<CredentialDescriptor> excludeCredentials, List<String> hints) {
    }

    /** PublicKeyCredentialRequestOptions for signing in. No allowed credentials: the browser offers every passkey for the site. */
    public record RequestOptions(String challenge, String rpId, long timeout, String userVerification) {
    }

    /** The sign-in options and the ID of the challenge, which the sign-in sends back. */
    public record LoginOptions(String challengeId, RequestOptions publicKey) {
    }

    /** A new passkey: its name and the browser's PublicKeyCredential in JSON form. */
    public record RegisterRequest(@NotBlank @Size(max = 60) String name, @NotNull Map<String, Object> credential) {
    }

    public record LoginRequest(@NotBlank String challengeId, @NotNull Map<String, Object> credential) {
    }

    public record RenameRequest(@NotBlank @Size(max = 60) String name) {
    }

    /**
     * A passkey as its owner sees it.
     *
     * @param synced      whether the passkey is backed up (for example in a password manager or a cloud keychain)
     * @param securityKey whether it lives on a hardware security key, such as a YubiKey
     */
    public record PasskeyInfo(UUID id, String name, ZonedDateTime createdAt, ZonedDateTime lastUsedAt, Boolean synced,
                              List<String> transports, boolean securityKey) {
    }

    /** What to add: a passkey of any kind, or one on a hardware security key. */
    public record OptionsRequest(Boolean securityKey) {
    }
}
