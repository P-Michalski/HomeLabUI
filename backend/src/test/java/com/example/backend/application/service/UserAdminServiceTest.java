package com.example.backend.application.service;

import com.example.backend.application.dto.user.admin.AdminUserDtos.AccessUpdate;
import com.example.backend.application.dto.user.admin.AdminUserDtos.CreateUserRequest;
import com.example.backend.application.dto.user.admin.AdminUserDtos.CreatedUser;
import com.example.backend.application.dto.user.admin.AdminUserDtos.IntegrationAccess;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.permissions.IntegrationPermission;
import com.example.backend.domain.integrations.permissions.IntegrationPermissionRepository;
import com.example.backend.domain.tokens.PasswordResetToken;
import com.example.backend.domain.tokens.PasswordResetTokenRepository;
import com.example.backend.domain.user.AuthProvider;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class UserAdminServiceTest {
    private UserRepository users;
    private PasswordResetTokenRepository resetTokens;
    private IntegrationRepository integrations;
    private IntegrationPermissionRepository permissions;
    private EmailService email;
    private UserAdminService service;
    private User member;
    private Integration proxmox;
    private Integration pihole;
    private final List<IntegrationPermission> granted = new ArrayList<>();

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        resetTokens = mock(PasswordResetTokenRepository.class);
        integrations = mock(IntegrationRepository.class);
        permissions = mock(IntegrationPermissionRepository.class);
        email = mock(EmailService.class);
        service = new UserAdminService(users, resetTokens, integrations, permissions, email, mock(AuditService.class));

        member = User.builder().id(UUID.randomUUID()).username("member").email("member@example.com").role(Role.USER).build();
        when(users.findById(member.getId())).thenReturn(Optional.of(member));
        when(users.save(any(User.class))).thenAnswer(call -> {
            User user = call.getArgument(0);
            if (user.getId() == null) user.setId(UUID.randomUUID());
            return user;
        });

        proxmox = Integration.builder().id(UUID.randomUUID()).name("Proxmox").type(IntegrationType.PROXMOX).build();
        pihole = Integration.builder().id(UUID.randomUUID()).name("pi-hole").type(IntegrationType.PIHOLE).build();
        when(integrations.findAll()).thenReturn(List.of(proxmox, pihole));
        when(integrations.findById(proxmox.getId())).thenReturn(Optional.of(proxmox));
        when(integrations.findById(pihole.getId())).thenReturn(Optional.of(pihole));
        when(permissions.findAllByUserId(member.getId())).thenAnswer(call -> List.copyOf(granted));
        when(permissions.save(any(IntegrationPermission.class))).thenAnswer(call -> {
            IntegrationPermission permission = call.getArgument(0);
            if (!granted.contains(permission)) granted.add(permission);
            return permission;
        });
        doAnswer(call -> granted.remove((IntegrationPermission) call.getArgument(0))).when(permissions).delete(any());
    }

    @Test
    void aNewAccountHasNoPasswordAndALinkToSetOne() {
        CreatedUser created = service.create(new CreateUserRequest(" Ada@Example.com", "ada", Role.ADMIN, "Ada", " "));

        assertEquals("ada@example.com", created.user().getEmail());
        assertEquals(Role.ADMIN, created.user().getRole());
        assertEquals(AuthProvider.LOCAL, created.user().getProvider());
        assertNull(created.user().getLastName());
        ArgumentCaptor<PasswordResetToken> token = ArgumentCaptor.forClass(PasswordResetToken.class);
        verify(resetTokens).save(token.capture());
        assertTrue(created.setupLink().contains("/reset-password?token=" + token.getValue().getToken()));
        verify(email).sendAccountSetupEmail(eq("ada@example.com"), eq(created.setupLink()), any());
        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(users).save(saved.capture());
        assertNull(saved.getValue().getPassword());
    }

    @Test
    void aTakenNameOrAddressIsRefused() {
        when(users.existsByUsername("member")).thenReturn(true);

        assertThrows(IllegalStateException.class, () -> service.create(new CreateUserRequest("new@example.com", "member", Role.USER, null, null)));
    }

    @Test
    void nobodyDeletesTheirOwnAccount() {
        assertThrows(IllegalStateException.class, () -> service.delete(member.getId(), "member"));
        verify(users, never()).delete(any());

        service.delete(member.getId(), "admin");
        verify(users).delete(member);
    }

    @Test
    void usingAnIntegrationAlsoGivesSeeingItAndNoAccessRemovesTheRow() {
        List<IntegrationAccess> access = service.updateAccess(member.getId(),
                List.of(new AccessUpdate(proxmox.getId(), false, true), new AccessUpdate(pihole.getId(), true, false)));

        IntegrationAccess first = access.stream().filter(item -> item.name().equals("Proxmox")).findFirst().orElseThrow();
        assertTrue(first.canRead());
        assertTrue(first.canExecute());
        assertEquals(List.of("pi-hole", "Proxmox"), access.stream().map(IntegrationAccess::name).toList());

        access = service.updateAccess(member.getId(), List.of(new AccessUpdate(pihole.getId(), false, false)));
        assertFalse(access.stream().filter(item -> item.name().equals("pi-hole")).findFirst().orElseThrow().canRead());
        assertEquals(1, granted.size());
    }

    @Test
    void anAdministratorAlwaysHasEverything() {
        member.setRole(Role.ADMIN);

        assertTrue(service.access(member.getId()).stream().allMatch(item -> item.canRead() && item.canExecute()));
        assertThrows(IllegalStateException.class,
                () -> service.updateAccess(member.getId(), List.of(new AccessUpdate(proxmox.getId(), false, false))));
    }
}
