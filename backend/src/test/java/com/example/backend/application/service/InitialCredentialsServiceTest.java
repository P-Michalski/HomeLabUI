package com.example.backend.application.service;

import com.example.backend.application.dto.auth.AuthResponse;
import com.example.backend.application.dto.user.InitialCredentialsRequest;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.auth.RefreshTokenRepository;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.example.backend.infrastructure.config.init.DefaultAdmin;
import com.example.backend.infrastructure.security.service.CurrentSession;
import com.example.backend.infrastructure.security.service.JwtTokenService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class InitialCredentialsServiceTest {
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private UserRepository users;
    private RefreshTokenRepository sessions;
    private JwtTokenService jwt;
    private InitialCredentialsService service;
    private User admin;
    private final UUID session = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        sessions = mock(RefreshTokenRepository.class);
        jwt = mock(JwtTokenService.class);
        service = new InitialCredentialsService(users, sessions, encoder, jwt, mock(AuditService.class));
        admin = User.builder().id(UUID.randomUUID()).username(DefaultAdmin.USERNAME).email(DefaultAdmin.EMAIL)
                .password(encoder.encode(DefaultAdmin.PASSWORD)).role(Role.ADMIN).credentialsChangeRequired(true).build();
        when(users.findByUsername(DefaultAdmin.USERNAME)).thenReturn(Optional.of(admin));
        when(users.findByUsername("ada")).thenReturn(Optional.empty());
        when(users.findByEmail(any())).thenReturn(Optional.empty());
        when(jwt.generateToken(any(User.class), eq(session))).thenReturn("new-token");

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setAttribute(CurrentSession.ATTRIBUTE, session);
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
    }

    @AfterEach
    void tearDown() {
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    void replacesAllThreeAndKeepsTheSession() {
        AuthResponse response = service.replace(DefaultAdmin.USERNAME, new InitialCredentialsRequest("ada", "Ada@Example.com", "N3w!Passw0rd"));

        assertEquals("new-token", response.getToken());
        assertEquals("ada", admin.getUsername());
        assertEquals("ada@example.com", admin.getEmail());
        assertTrue(encoder.matches("N3w!Passw0rd", admin.getPassword()));
        assertFalse(admin.isCredentialsChangeRequired());
        verify(sessions).deleteOtherSessions(admin.getId(), session);
    }

    @Test
    void theDefaultsAreRefused() {
        assertThrows(IllegalStateException.class, () ->
                service.replace(DefaultAdmin.USERNAME, new InitialCredentialsRequest("ADMIN", "ada@example.com", "N3w!Passw0rd")));
        assertThrows(IllegalStateException.class, () ->
                service.replace(DefaultAdmin.USERNAME, new InitialCredentialsRequest("ada", DefaultAdmin.EMAIL, "N3w!Passw0rd")));
        assertThrows(IllegalStateException.class, () ->
                service.replace(DefaultAdmin.USERNAME, new InitialCredentialsRequest("ada", "ada@example.com", DefaultAdmin.PASSWORD)));
        assertTrue(admin.isCredentialsChangeRequired());
        verify(users, never()).save(any());
    }

    @Test
    void onlyOnce() {
        admin.setCredentialsChangeRequired(false);
        assertThrows(IllegalStateException.class, () ->
                service.replace(DefaultAdmin.USERNAME, new InitialCredentialsRequest("ada", "ada@example.com", "N3w!Passw0rd")));
    }
}
