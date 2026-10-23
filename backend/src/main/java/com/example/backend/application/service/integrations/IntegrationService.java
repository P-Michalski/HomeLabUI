package com.example.backend.application.service.integrations;

import com.example.backend.application.dto.integrations.IntegrationRequest;
import com.example.backend.application.dto.integrations.IntegrationResponse;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class IntegrationService {
    private final IntegrationRepository integrationRepository;
    private final IntegrationSecurityService integrationSecurityService;
    private final List<IntegrationAdapter> adapters;

    private IntegrationResponse mapToResponse(Integration integration) {
        return new IntegrationResponse(
                integration.getId(),
                integration.getName(),
                integration.getType(),
                integration.getUrl(),
                integration.getUsername(),
                integration.isActive()
        );
    }

    public void testConnection(IntegrationRequest request) {
        Integration tempIntegration = Integration.builder()
                .type(request.type())
                .url(request.url())
                .username(request.username())
                .apiKey(request.apiKey())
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
                .username(request.username())
                .apiKey(request.apiKey())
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
        existing.setUsername(request.username());
        existing.setApiKey(request.apiKey());
        existing.setSettings(request.settings());
        existing.setActive(request.isActive());

        Integration updated = integrationRepository.save(existing);
        return mapToResponse(updated);
    }

    public void deleteIntegration(UUID id) {
        integrationRepository.deleteById(id);
    }
}
