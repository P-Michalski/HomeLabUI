package com.example.backend.application.service.integrations;

import com.example.backend.application.dto.integrations.IntegrationDetailsResponse;
import com.example.backend.application.dto.integrations.IntegrationRequest;
import com.example.backend.application.dto.integrations.IntegrationResponse;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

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

    private static final Set<String> SECRET_CREDENTIAL_KEYS = Set.of("password", "token", "headerValue", "paramValue");

    private IntegrationResponse mapToResponse(Integration integration) {
        return new IntegrationResponse(
                integration.getId(),
                integration.getName(),
                integration.getType(),
                integration.getUrl(),
                integration.getAuthType(),
                integration.isActive()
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
        Integration integration = Integration.builder()
                .name(request.name())
                .type(request.type())
                .url(request.url())
                .authType(request.authType())
                .authCredentials(serializeCredentials(request.authCredentials()))
                .settings(request.settings())
                .isActive(request.isActive())
                .build();

        Integration saved = integrationRepository.save(integration);
        return mapToResponse(saved);
    }

    public IntegrationResponse updateIntegration(UUID id, IntegrationRequest request) {
        Integration existing = getIntegrationEntityById(id);

        existing.setName(request.name());
        existing.setType(request.type());
        existing.setUrl(request.url());

        existing.setAuthCredentials(serializeCredentials(mergeWithStoredSecrets(existing, request)));
        existing.setAuthType(request.authType());

        if (request.settings() != null) {
            existing.setSettings(request.settings());
        }
        existing.setActive(request.isActive());

        Integration updated = integrationRepository.save(existing);
        return mapToResponse(updated);
    }

    public void deleteIntegration(UUID id) {
        integrationRepository.deleteById(id);
    }
}
