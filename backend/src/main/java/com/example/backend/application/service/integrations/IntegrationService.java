package com.example.backend.application.service.integrations;

import com.example.backend.application.service.plugins.PluginRegistry;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.application.dto.integrations.IntegrationDetailsResponse;
import com.example.backend.application.dto.integrations.IntegrationRequest;
import com.example.backend.application.dto.integrations.IntegrationResponse;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.time.ZonedDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class IntegrationService {
    private final IntegrationRepository integrationRepository;
    private final IntegrationSecurityService integrationSecurityService;
    private final List<IntegrationAdapter> adapters;

    private final JsonMapper jsonMapper;
    private final AuditService audit;
    private final PluginRegistry pluginRegistry;
    private final com.example.backend.application.service.live.WidgetDataFetcher fetcher;

    public static final Set<String> SECRET_CREDENTIAL_KEYS = Set.of("password", "token", "headerValue", "paramValue", "clientKey");

    private IntegrationResponse mapToResponse(Integration integration) {
        return new IntegrationResponse(
                integration.getId(),
                integration.getName(),
                integration.getType(),
                integration.getUrl(),
                integration.getAuthType(),
                integration.isActive(),
                integration.getType() == IntegrationType.PLUGIN ? PluginRegistry.pluginIdOf(integration) : null
        );
    }

    private String serializeCredentials(Map<String, String> credentials) {
        if (credentials == null || credentials.isEmpty()) {
            return null;
        }

        try {
            return jsonMapper.writeValueAsString(credentials);
        } catch (JacksonException e) {
            throw new RuntimeException(
                    "Failed to serialize integration credentials", e
            );
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, String> deserializeCredentials(String credentials) {
        if (credentials == null || credentials.isBlank()) {
            return Map.of();
        }

        try {
            return jsonMapper.readValue(credentials, Map.class);
        } catch (JacksonException e) {
            throw new RuntimeException("Failed to read integration credentials", e);
        }
    }

    /** Blank secrets in an edit mean "keep the stored one", unless the login method changed. */
    private Map<String, String> mergeWithStoredSecrets(Integration existing, IntegrationRequest request) {
        Map<String, String> stored = deserializeCredentials(existing.getAuthCredentials());
        if (request.authCredentials() == null) {
            return stored;
        }
        if (existing.getAuthType() != request.authType()) {
            return request.authCredentials();
        }

        Map<String, String> merged = new HashMap<>(request.authCredentials());
        for (String key : SECRET_CREDENTIAL_KEYS) {
            String submitted = merged.get(key);
            if ((submitted == null || submitted.isBlank()) && stored.containsKey(key)) {
                merged.put(key, stored.get(key));
            }
        }
        return merged;
    }

    private void runConnectionTest(Integration integration) {
        IntegrationAdapter adapter = adapters.stream()
                .filter(a -> a.getSupportedType() == integration.getType())
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unsupported type"));

        adapter.testConnection(integration);
    }

    public void testConnection(IntegrationRequest request) {
        runConnectionTest(Integration.builder()
                .type(request.type())
                .url(request.url())
                .authType(request.authType())
                .authCredentials(serializeCredentials(request.authCredentials()))
                .settings(request.settings())
                .build());
    }

    public void testExistingConnection(UUID id, IntegrationRequest request) {
        Integration existing = getIntegrationEntityById(id);

        runConnectionTest(Integration.builder()
                .type(existing.getType())
                .url(request.url())
                .authType(request.authType())
                .authCredentials(serializeCredentials(mergeWithStoredSecrets(existing, request)))
                .settings(request.settings() != null ? request.settings() : existing.getSettings())
                .build());
    }

    public IntegrationDetailsResponse getIntegrationDetails(UUID id) {
        Integration integration = getIntegrationEntityById(id);
        Map<String, String> stored = deserializeCredentials(integration.getAuthCredentials());

        Map<String, String> visible = new HashMap<>(stored);
        visible.keySet().removeAll(SECRET_CREDENTIAL_KEYS);
        boolean hasStoredSecret = SECRET_CREDENTIAL_KEYS.stream()
                .anyMatch(key -> stored.get(key) != null && !stored.get(key).isBlank());

        return new IntegrationDetailsResponse(
                integration.getId(),
                integration.getName(),
                integration.getType(),
                integration.getUrl(),
                integration.getAuthType(),
                integration.isActive(),
                visible,
                hasStoredSecret,
                integration.getSettings() != null && Boolean.TRUE.equals(integration.getSettings().get("ignoreTls")),
                integration.getSettings() != null && integration.getSettings().get("additionalUrls") instanceof List<?> urls
                        ? urls.stream().map(String::valueOf).toList()
                        : List.of()
        );
    }

    public List<IntegrationResponse> getAllowedIntegrations(User user) {
        return integrationSecurityService.getAllowedIntegrationsForUser(user)
                .stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    public List<IntegrationResponse> getAllActiveIntegrations() {
        return integrationRepository.findAllByIsActiveTrue().stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    public List<Integration> getAllActiveIntegrationsEntityList() {
        return integrationRepository.findAllByIsActiveTrue();
    }

    public Integration getIntegrationEntityById(UUID id) {
        return integrationRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Integration not found"));
    }

    public IntegrationResponse createIntegration(IntegrationRequest request) {
        if (request.type() == IntegrationType.PLUGIN) {
            Object pluginId = request.settings() == null ? null : request.settings().get(PluginRegistry.SETTING);
            pluginRegistry.require(pluginId == null ? null : String.valueOf(pluginId));
        }
        Integration integration = Integration.builder()
                .name(request.name())
                .type(request.type())
                .url(request.url())
                .authType(request.authType())
                .authCredentials(serializeCredentials(request.authCredentials()))
                .credentialsChangedAt(ZonedDateTime.now())
                .settings(request.settings())
                .isActive(request.isActive())
                .build();

        Integration saved = integrationRepository.save(integration);
        audit.record(AuditAction.INTEGRATION_CREATED, true, saved.getName(), saved.getType() + " " + saved.getUrl());
        return mapToResponse(saved);
    }

    public IntegrationResponse updateIntegration(UUID id, IntegrationRequest request) {
        Integration existing = getIntegrationEntityById(id);
        String changes = describeChanges(existing, request);

        existing.setName(request.name());
        existing.setType(request.type());
        existing.setUrl(request.url());

        String credentials = serializeCredentials(mergeWithStoredSecrets(existing, request));
        if (!java.util.Objects.equals(existing.getAuthCredentials(), credentials) || existing.getAuthType() != request.authType()) {
            markSecretChanged(existing, null);
        }
        existing.setAuthCredentials(credentials);
        existing.setAuthType(request.authType());

        if (request.settings() != null) {
            // An integration made from a plugin stays tied to it, whatever settings the form sends.
            Object pluginId = existing.getSettings() == null ? null : existing.getSettings().get(PluginRegistry.SETTING);
            Map<String, Object> settings = new HashMap<>(request.settings());
            if (pluginId != null) settings.put(PluginRegistry.SETTING, pluginId);
            existing.setSettings(settings);
        }
        existing.setActive(request.isActive());

        Integration updated = integrationRepository.save(existing);
        fetcher.forgetIntegration(id);
        audit.record(AuditAction.INTEGRATION_UPDATED, true, updated.getName(), changes);
        return mapToResponse(updated);
    }

    /** What an update changes, for the audit log. Secrets are only reported as changed, never written down. */
    private String describeChanges(Integration existing, IntegrationRequest request) {
        List<String> changes = new java.util.ArrayList<>();
        if (!java.util.Objects.equals(existing.getName(), request.name())) changes.add("name " + existing.getName() + " -> " + request.name());
        if (!java.util.Objects.equals(existing.getUrl(), request.url())) changes.add("address " + existing.getUrl() + " -> " + request.url());
        if (existing.getAuthType() != request.authType()) changes.add("login method " + existing.getAuthType() + " -> " + request.authType());
        if (!java.util.Objects.equals(existing.getAuthCredentials(), serializeCredentials(mergeWithStoredSecrets(existing, request)))) changes.add("login details");
        if (existing.isActive() != request.isActive()) changes.add(request.isActive() ? "turned on" : "turned off");
        if (request.settings() != null && !request.settings().equals(existing.getSettings())) changes.add("settings");
        return changes.isEmpty() ? "no changes" : String.join(", ", changes);
    }

    /** A new secret: its age starts again, and an expiry known for the old one no longer applies. */
    private static void markSecretChanged(Integration integration, ZonedDateTime expiresAt) {
        integration.setCredentialsChangedAt(ZonedDateTime.now());
        integration.setCredentialsExpireAt(expiresAt);
        integration.setCredentialsExpirySource(expiresAt == null ? null : "MANUAL");
    }

    /**
     * Replaces an integration's secret. The new one is tried against the service first and saved only when the
     * service accepts it, so a typo cannot cut the dashboard off. Fields that are not secret (a username, a header
     * name) stay as they are unless new ones are given.
     *
     * @param expiresAt when the new secret stops working, if the person knows; null otherwise
     */
    public Integration rotateSecret(UUID id, Map<String, String> secret, ZonedDateTime expiresAt) {
        Integration existing = getIntegrationEntityById(id);
        if (existing.getAuthType() == com.example.backend.domain.integrations.integration.IntegrationAuthType.NONE) {
            throw new IllegalStateException("This integration has no secret.");
        }
        Map<String, String> merged = new HashMap<>(deserializeCredentials(existing.getAuthCredentials()));
        secret.forEach((key, value) -> {
            if (value != null && !value.isBlank()) merged.put(key, value);
        });
        if (SECRET_CREDENTIAL_KEYS.stream().noneMatch(key -> secret.get(key) != null && !secret.get(key).isBlank())) {
            throw new IllegalStateException("Enter the new secret.");
        }
        String credentials = serializeCredentials(merged);
        try {
            runConnectionTest(Integration.builder()
                    .type(existing.getType())
                    .url(existing.getUrl())
                    .authType(existing.getAuthType())
                    .authCredentials(credentials)
                    .settings(existing.getSettings())
                    .build());
        } catch (RuntimeException e) {
            audit.record(AuditAction.SECRET_ROTATED, false, existing.getName(), "the service refused the new secret");
            throw new IllegalStateException("The service did not accept the new secret, so the old one was kept. " + e.getMessage());
        }
        existing.setAuthCredentials(credentials);
        markSecretChanged(existing, expiresAt);
        Integration saved = integrationRepository.save(existing);
        fetcher.forgetIntegration(id);
        audit.record(AuditAction.SECRET_ROTATED, true, saved.getName(), expiresAt == null ? null : "expires " + expiresAt.toLocalDate());
        return saved;
    }

    /** The names of the stored login fields (never their values), e.g. ["username", "password"]. */
    public java.util.List<String> credentialFields(Integration integration) {
        return deserializeCredentials(integration.getAuthCredentials()).entrySet().stream()
                .filter(entry -> entry.getValue() != null && !entry.getValue().isBlank())
                .map(Map.Entry::getKey).sorted().toList();
    }

    public void deleteIntegration(UUID id) {
        String name = integrationRepository.findById(id).map(Integration::getName).orElse(id.toString());
        integrationRepository.deleteById(id);
        fetcher.forgetIntegration(id);
        audit.record(AuditAction.INTEGRATION_DELETED, true, name, null);
    }
}
