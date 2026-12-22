package com.example.backend.application.service.integrations;

import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.permissions.IntegrationPermission;
import com.example.backend.domain.integrations.permissions.IntegrationPermissionRepository;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;
import java.util.function.Predicate;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class IntegrationSecurityServiceTest {
    private final IntegrationPermissionRepository permissions = mock(IntegrationPermissionRepository.class);
    private final IntegrationSecurityService service = new IntegrationSecurityService(permissions, mock(IntegrationRepository.class));

    @Test
    void aUserMayRunActionsOnlyWhereTheExecutePermissionIsGiven() {
        User user = User.builder().id(UUID.randomUUID()).role(Role.USER).build();
        Integration executable = Integration.builder().id(UUID.randomUUID()).build();
        Integration readable = Integration.builder().id(UUID.randomUUID()).build();
        when(permissions.findAllByUserId(user.getId())).thenReturn(List.of(
                IntegrationPermission.builder().integration(executable).canRead(true).canExecute(true).build(),
                IntegrationPermission.builder().integration(readable).canRead(true).canExecute(false).build()));

        Predicate<UUID> mayExecute = service.executePermissions(user);

        assertTrue(mayExecute.test(executable.getId()));
        assertFalse(mayExecute.test(readable.getId()));
        assertFalse(mayExecute.test(UUID.randomUUID()));
    }

    @Test
    void anAdministratorMayRunActionsEverywhere() {
        User admin = User.builder().id(UUID.randomUUID()).role(Role.ADMIN).build();

        assertTrue(service.executePermissions(admin).test(UUID.randomUUID()));
        verifyNoInteractions(permissions);
    }
}
