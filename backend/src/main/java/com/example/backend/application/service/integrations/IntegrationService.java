package com.example.backend.application.service.integrations;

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

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class IntegrationService {
    private final IntegrationRepository integrationRepository;
    private final IntegrationSecurityService integrationSecurityService;
    private final List<IntegrationAdapter> adapters;

    private final JsonMapper jsonMapper;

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

    public void testConnection(IntegrationRequest request) {
        Integration tempIntegration = Integration.builder()
                .type(request.type())
                .url(request.url())
                .authType(request.authType())
                .authCredentials(serializeCredentials(request.authCredentials()))
                .build();

        IntegrationAdapter adapter = adapters.stream()
                .filter(a -> a.getSupportedType() == request.type())
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unsupported type"));

        adapter.testConnection(tempIntegration);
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
        existing.setAuthType(request.authType());

        if (request.authCredentials() != null) {
            existing.setAuthCredentials(serializeCredentials(request.authCredentials()));
        }

        existing.setSettings(request.settings());
        existing.setActive(request.isActive());

        Integration updated = integrationRepository.save(existing);
        return mapToResponse(updated);
    }

    public void deleteIntegration(UUID id) {
        integrationRepository.deleteById(id);
    }
}
