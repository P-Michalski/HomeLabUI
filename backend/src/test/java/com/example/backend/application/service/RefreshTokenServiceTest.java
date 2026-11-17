package com.example.backend.application.service;

import com.example.backend.application.service.audit.ClientInfo;
import com.example.backend.domain.auth.RefreshToken;
import com.example.backend.domain.auth.RefreshTokenRepository;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class RefreshTokenServiceTest {
    private final List<RefreshToken> rows = new ArrayList<>();
    private RefreshTokenService service;
    private final UUID userId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        RefreshTokenRepository repository = mock(RefreshTokenRepository.class);
        when(repository.save(any())).thenAnswer(call -> {
            RefreshToken token = call.getArgument(0);
            if (token.getId() == null) token.setId(UUID.randomUUID());
            if (!rows.contains(token)) rows.add(token);
            return token;
        });
        when(repository.findByToken(anyString())).thenAnswer(call -> rows.stream().filter(row -> row.getToken().equals(call.getArgument(0))).findFirst());
        when(repository.findByUser_IdOrderByLastUsedAtDesc(any())).thenAnswer(call -> rows.stream()
                .sorted(java.util.Comparator.comparing(RefreshToken::getLastUsedAt).reversed()).toList());
        org.mockito.Mockito.doAnswer(call -> {
            rows.removeAll((java.util.Collection<?>) call.getArgument(0));
            return null;
        }).when(repository).deleteAll(any());
        UserRepository users = mock(UserRepository.class);
        when(users.getReferenceById(userId)).thenReturn(User.builder().id(userId).username("ada").build());
        service = new RefreshTokenService(repository, users);
        ReflectionTestUtils.setField(service, "refreshTokenDuration", 60_000L);
    }

    @Test
    void onlyTheHashOfTheTokenIsStored() {
        RefreshTokenService.IssuedSession issued = service.createSession(userId, new ClientInfo("192.168.1.5", "Firefox"));

        RefreshToken stored = rows.get(0);
        assertNotEquals(issued.token(), stored.getToken());
        assertEquals(RefreshTokenService.hash(issued.token()), stored.getToken());
        assertEquals(64, stored.getToken().length());
        assertEquals("192.168.1.5", stored.getIpAddress());
        assertTrue(issued.token().length() >= 40);
    }

    @Test
    void usingATokenKeepsTheSessionButReplacesTheToken() {
        RefreshTokenService.IssuedSession first = service.createSession(userId, new ClientInfo("192.168.1.5", "Firefox"));

        RefreshTokenService.IssuedSession second = service.rotate(first.token(), new ClientInfo("10.0.0.2", "Chrome"));

        assertEquals(first.session().getId(), second.session().getId());
        assertNotEquals(first.token(), second.token());
        assertEquals("10.0.0.2", second.session().getIpAddress());
        assertThrows(BadCredentialsException.class, () -> service.rotate(first.token(), ClientInfo.NONE));
        assertEquals(Optional.of(second.session()), service.findByToken(second.token()));
    }

    @Test
    void onlyTheMostRecentlyUsedSessionsAreKept() {
        RefreshToken oldest = service.createSession(userId, ClientInfo.NONE).session();
        oldest.setLastUsedAt(ZonedDateTime.now().minusDays(3));
        for (int i = 0; i < RefreshTokenService.MAX_SESSIONS_PER_USER; i++) {
            service.createSession(userId, ClientInfo.NONE);
        }

        assertEquals(RefreshTokenService.MAX_SESSIONS_PER_USER, rows.size());
        assertTrue(!rows.contains(oldest));
    }

    @Test
    void expiredAndRevokedSessionsAreRefused() {
        RefreshTokenService.IssuedSession expired = service.createSession(userId, ClientInfo.NONE);
        expired.session().setExpiryDate(ZonedDateTime.now().minusSeconds(1));
        RefreshTokenService.IssuedSession revoked = service.createSession(userId, ClientInfo.NONE);
        revoked.session().setRevoked(true);

        assertThrows(BadCredentialsException.class, () -> service.rotate(expired.token(), ClientInfo.NONE));
        assertThrows(BadCredentialsException.class, () -> service.rotate(revoked.token(), ClientInfo.NONE));
        assertThrows(BadCredentialsException.class, () -> service.rotate("made-up", ClientInfo.NONE));
    }
}
