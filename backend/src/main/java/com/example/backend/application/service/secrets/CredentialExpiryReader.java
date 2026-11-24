package com.example.backend.application.service.secrets;

import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;

import java.time.ZonedDateTime;
import java.util.Optional;

/**
 * Reads when an integration's own key expires, for services that tell their keys this. Empty when the key never
 * expires or the service does not say.
 */
public interface CredentialExpiryReader {
    IntegrationType type();

    Optional<ZonedDateTime> expiresAt(Integration integration);
}
