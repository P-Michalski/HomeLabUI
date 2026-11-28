package com.example.backend.application.service;

import com.example.backend.application.dto.user.admin.AdminUserDtos.CreatedInvitation;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.user.AuthProvider;
import com.example.backend.domain.user.Invitation;
import com.example.backend.domain.user.InvitationRepository;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class InvitationServiceTest {
    private static final Instant NOW = Instant.parse("2026-11-18T12:00:00Z");

    private InvitationRepository repository;
    private UserRepository users;
    private EmailService email;
    private InvitationService service;

    @BeforeEach
    void setUp() {
        repository = mock(InvitationRepository.class);
        users = mock(UserRepository.class);
        email = mock(EmailService.class);
        service = new InvitationService(repository, users, email, mock(AuditService.class));
        service.useClock(Clock.fixed(NOW, ZoneOffset.UTC));
        when(repository.save(any(Invitation.class))).thenAnswer(call -> call.getArgument(0));
    }

    private Invitation stored(String token, String address, ZonedDateTime expires) {
        Invitation invitation = Invitation.builder().id(UUID.randomUUID()).tokenHash(InvitationService.hash(token)).email(address)
                .role(Role.USER).createdAt(ZonedDateTime.now(Clock.fixed(NOW, ZoneOffset.UTC))).expiresAt(expires).build();
        when(repository.findByTokenHash(InvitationService.hash(token))).thenReturn(Optional.of(invitation));
        return invitation;
    }

    private static ZonedDateTime inDays(int days) {
        return ZonedDateTime.ofInstant(NOW, ZoneOffset.UTC).plusDays(days);
    }

    @Test
    void keepsOnlyAHashOfTheTokenAndMailsTheLinkWhenAnAddressIsGiven() {
        CreatedInvitation created = service.create(" Ada@Example.com ", Role.ADMIN, 7, "admin");

        String token = created.link().substring(created.link().indexOf("invite=") + 7);
        ArgumentCaptor<Invitation> saved = ArgumentCaptor.forClass(Invitation.class);
        verify(repository).save(saved.capture());
        assertEquals(InvitationService.hash(token), saved.getValue().getTokenHash());
        assertNotEquals(token, saved.getValue().getTokenHash());
        assertEquals("ada@example.com", saved.getValue().getEmail());
        assertEquals(Role.ADMIN, saved.getValue().getRole());
        assertEquals(inDays(7), saved.getValue().getExpiresAt());
        assertTrue(token.length() >= 40);
        verify(email).sendInvitationEmail(eq("ada@example.com"), eq(created.link()), any());
    }

    @Test
    void anOpenLinkSendsNoMailAndAnExistingAddressIsRefused() {
        service.create("", Role.USER, 3, "admin");
        verify(email, never()).sendInvitationEmail(anyString(), anyString(), any());

        when(users.existsByEmail("taken@example.com")).thenReturn(true);
        assertThrows(IllegalStateException.class, () -> service.create("taken@example.com", Role.USER, 3, "admin"));
    }

    @Test
    void onlyAPendingInvitationWorks() {
        stored("fresh", null, inDays(1));
        stored("old", null, inDays(-1));
        stored("used", null, inDays(1)).setUsedAt(inDays(0));
        stored("revoked", null, inDays(1)).setRevokedAt(inDays(0));

        assertTrue(service.usable("fresh").isPresent());
        assertTrue(service.usable("old").isEmpty());
        assertTrue(service.usable("used").isEmpty());
        assertTrue(service.usable("revoked").isEmpty());
        assertTrue(service.usable("unknown").isEmpty());
        assertTrue(service.usable(null).isEmpty());
        assertThrows(IllegalStateException.class, () -> service.describe("old"));
    }

    @Test
    void anInvitationForAnAddressWorksOnlyForThatAddress() {
        Invitation invitation = stored("token", "ada@example.com", inDays(1));
        User other = User.builder().id(UUID.randomUUID()).email("eve@example.com").build();

        assertThrows(IllegalStateException.class, () -> service.redeem("token", other));
        assertTrue(InvitationService.matchesEmail(invitation, " ADA@example.com"));
    }

    @Test
    void aLinkUsedAtTheSameTimeByTwoSignUpsMakesOnlyOneAccount() {
        Invitation invitation = stored("token", null, inDays(1));
        User user = User.builder().id(UUID.randomUUID()).email("ada@example.com").build();
        when(repository.markUsed(eq(invitation.getId()), eq(user), any())).thenReturn(0);

        assertThrows(IllegalStateException.class, () -> service.redeem("token", user));
    }

    @Test
    void aFirstProviderSignInGetsTheRoleOfTheInvitation() {
        Invitation invitation = stored("token", null, inDays(1));
        invitation.setRole(Role.ADMIN);
        when(users.save(any(User.class))).thenAnswer(call -> call.getArgument(0));
        when(repository.markUsed(eq(invitation.getId()), any(), any())).thenReturn(1);

        User user = service.createFromInvitation("token", User.builder().email("ada@example.com").username("ada")
                .provider(AuthProvider.GITHUB).role(Role.USER).build());

        assertEquals(Role.ADMIN, user.getRole());
    }

    @Test
    void onlyAPendingInvitationCanBeRevoked() {
        Invitation used = stored("used", null, inDays(1));
        used.setUsedAt(inDays(0));
        when(repository.findById(used.getId())).thenReturn(Optional.of(used));

        assertThrows(IllegalStateException.class, () -> service.revoke(used.getId()));

        Invitation pending = stored("pending", null, inDays(1));
        when(repository.findById(pending.getId())).thenReturn(Optional.of(pending));
        service.revoke(pending.getId());
        assertNotNull(pending.getRevokedAt());
    }
}
