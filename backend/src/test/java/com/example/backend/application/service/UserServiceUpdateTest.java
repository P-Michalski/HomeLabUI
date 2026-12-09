package com.example.backend.application.service;

import com.example.backend.application.dto.user.AdminUserUpdateRequest;
import com.example.backend.application.dto.user.UserProfileUpdateRequest;
import com.example.backend.domain.auth.RefreshTokenRepository;
import com.example.backend.domain.tokens.PasswordResetTokenRepository;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class UserServiceUpdateTest {
    private UserRepository userRepository;
    private RefreshTokenRepository refreshTokenRepository;
    private UserService service;
    private com.example.backend.domain.user.UserAvatarRepository avatars;
    private User member;
    private User admin;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        refreshTokenRepository = mock(RefreshTokenRepository.class);
        avatars = mock(com.example.backend.domain.user.UserAvatarRepository.class);
        service = new UserService(userRepository, mock(PasswordEncoder.class), refreshTokenRepository,
                mock(PasswordResetTokenRepository.class), mock(EmailService.class),
                mock(com.example.backend.application.service.audit.AuditService.class),
                mock(com.example.backend.domain.user.PasskeyRepository.class), mock(com.example.backend.domain.user.MfaBackupCodeRepository.class),
                avatars);

        member = User.builder().id(UUID.randomUUID()).username("member").email("member@example.com")
                .firstName("Ada").lastName("Nowak").avatarUrl("https://example.com/a.png").locale("pl")
                .role(Role.USER).enabled(true).locked(false).build();
        admin = User.builder().id(UUID.randomUUID()).username("admin").email("admin@example.com")
                .role(Role.ADMIN).enabled(true).locked(false).build();

        when(userRepository.findById(member.getId())).thenReturn(Optional.of(member));
        when(userRepository.findById(admin.getId())).thenReturn(Optional.of(admin));
        when(userRepository.findByUsername("member")).thenReturn(Optional.of(member));
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void changingOnlyTheRoleKeepsTheAccountEnabledAndTheProfile() {
        service.updateUserAsAdmin(member.getId(), AdminUserUpdateRequest.builder().role(Role.ADMIN).build(), "admin");

        assertEquals(Role.ADMIN, member.getRole());
        assertTrue(member.isEnabled());
        assertFalse(member.isLocked());
        assertEquals("Ada", member.getFirstName());
        assertEquals("https://example.com/a.png", member.getAvatarUrl());
        verify(refreshTokenRepository, never()).deleteByUser(any());
    }

    @Test
    void anEmptyStringClearsAFieldAndNullKeepsIt() {
        service.updateUserAsAdmin(member.getId(), AdminUserUpdateRequest.builder().firstName("").build(), "admin");

        assertEquals("", member.getFirstName());
        assertEquals("Nowak", member.getLastName());
    }

    @Test
    void disablingAUserEndsTheirSessions() {
        service.updateUserAsAdmin(member.getId(), AdminUserUpdateRequest.builder().enabled(false).build(), "admin");

        assertFalse(member.isEnabled());
        verify(refreshTokenRepository).deleteByUser(member);
    }

    @Test
    void anAdministratorCannotLockThemselvesOut() {
        UUID self = admin.getId();
        assertThrows(IllegalStateException.class,
                () -> service.updateUserAsAdmin(self, AdminUserUpdateRequest.builder().role(Role.USER).build(), "admin"));
        assertThrows(IllegalStateException.class,
                () -> service.updateUserAsAdmin(self, AdminUserUpdateRequest.builder().enabled(false).build(), "admin"));
        assertThrows(IllegalStateException.class,
                () -> service.updateUserAsAdmin(self, AdminUserUpdateRequest.builder().locked(true).build(), "admin"));
        assertEquals(Role.ADMIN, admin.getRole());
        assertTrue(admin.isEnabled());

        service.updateUserAsAdmin(self, AdminUserUpdateRequest.builder().firstName("Root").role(Role.ADMIN).build(), "admin");
        assertEquals("Root", admin.getFirstName());
    }

    @Test
    void savingTheProfileWithoutAnAvatarKeepsIt() {
        service.updateCurrentUser("member", UserProfileUpdateRequest.builder().firstName("Ola").build());

        assertEquals("Ola", member.getFirstName());
        assertEquals("https://example.com/a.png", member.getAvatarUrl());
        assertEquals("pl", member.getLocale());
    }

    @Test
    void anUploadedPictureIsRemovedOnceTheAccountShowsSomethingElse() {
        member.setAvatarUrl("upload:1");
        when(avatars.existsById(member.getId())).thenReturn(true);

        service.updateCurrentUser("member", UserProfileUpdateRequest.builder().avatarUrl("upload:1").build());
        verify(avatars, never()).deleteById(any());

        service.updateCurrentUser("member", UserProfileUpdateRequest.builder().avatarUrl("preset:dog-pug").build());
        verify(avatars).deleteById(member.getId());
    }

    @Test
    void finishingTheTourIsRememberedOnce() {
        assertFalse(com.example.backend.application.dto.user.UserResponse.fromEntity(member).isOnboardingCompleted());

        var first = service.completeOnboarding("member");
        var when = member.getOnboardingCompletedAt();
        var again = service.completeOnboarding("member");

        assertTrue(first.isOnboardingCompleted());
        assertTrue(again.isOnboardingCompleted());
        assertEquals(when, member.getOnboardingCompletedAt());
    }
}
