package com.example.backend.application.service.integrations;

import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.permissions.IntegrationPermission;
import com.example.backend.domain.integrations.permissions.IntegrationPermissionRepository;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.exception.AccessDeniedException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class IntegrationSecurityService {
    private final IntegrationPermissionRepository permissionRepository;
    private final IntegrationRepository integrationRepository;

    public void verifyCanRead(User currentUser, UUID integrationId) {
        if (currentUser.getRole() == Role.ADMIN) return;

        IntegrationPermission permission = permissionRepository
                .findByUserIdAndIntegrationId(currentUser.getId(), integrationId)
                .orElseThrow(() -> new AccessDeniedException("You do not have any access to this integration."));

        if (!permission.isCanRead()) {
            throw new AccessDeniedException("You do not have READ permission for this integration.");
        }
    }

    public void verifyCanExecute(User currentUser, UUID integrationId) {
        if (currentUser.getRole() == Role.ADMIN) return;

        IntegrationPermission permission = permissionRepository
                .findByUserIdAndIntegrationId(currentUser.getId(), integrationId)
                .orElseThrow(() -> new AccessDeniedException("You do not have any access to this integration."));

        if (!permission.isCanExecute()) {
            throw new AccessDeniedException("You do not have EXECUTE permission to perform actions on this integration.");
        }
    }

    public List<Integration> getAllowedIntegrationsForUser(User user) {
        if (user.getRole() == Role.ADMIN) {
            return integrationRepository.findAllByIsActiveTrue();
        }

        return permissionRepository.findAllByUserIdAndCanReadTrue(user.getId()).stream()
                .map(IntegrationPermission::getIntegration)
                .filter(Integration::isActive)
                .collect(Collectors.toList());
    }
}
