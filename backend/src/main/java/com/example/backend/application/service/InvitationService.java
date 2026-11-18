package com.example.backend.application.service;

import com.example.backend.application.dto.user.admin.AdminUserDtos.CreatedInvitation;
import com.example.backend.application.dto.user.admin.AdminUserDtos.InvitationInfo;
import com.example.backend.application.dto.user.admin.AdminUserDtos.InvitationResponse;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.user.Invitation;
import com.example.backend.domain.user.InvitationRepository;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.ZonedDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Invitations: the only way to make an account apart from an administrator creating it. A link carries a random
 * token; the database keeps its SHA-256, so the link is shown once and cannot be read back. A token works once,
 * until it expires or is revoked, and only for its e-mail address when one was given.
 */
@Service
@RequiredArgsConstructor
public class InvitationService {
    private static final SecureRandom RANDOM = new SecureRandom();
    static final String NOT_VALID = "This invitation is not valid anymore. Ask an administrator for a new one.";

    private final InvitationRepository invitations;
    private final UserRepository users;
    private final EmailService emailService;
    private final AuditService audit;

    private Clock clock = Clock.systemUTC();

    @Value("${app.frontend-url:http://localhost:4200}")
    private String frontendUrl = "http://localhost:4200";

    /** For tests. */
    void useClock(Clock clock) {
        this.clock = clock;
    }

    @Transactional
    public CreatedInvitation create(String email, Role role, int validDays, String adminUsername) {
        String address = email == null || email.isBlank() ? null : email.trim().toLowerCase();
        if (address != null && users.existsByEmail(address)) {
            throw new IllegalStateException("An account with this e-mail already exists.");
        }
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        ZonedDateTime now = ZonedDateTime.now(clock);
        Invitation invitation = invitations.save(Invitation.builder()
                .tokenHash(hash(token))
                .email(address)
                .role(role)
                .createdBy(users.findByUsername(adminUsername).orElse(null))
                .createdAt(now)
                .expiresAt(now.plusDays(Math.max(1, Math.min(30, validDays))))
                .build());
        String link = frontendUrl + "/register?invite=" + token;
        if (address != null) emailService.sendInvitationEmail(address, link, invitation.getExpiresAt());
        audit.record(AuditAction.INVITATION_CREATED, true, address == null ? "link" : address, "role " + role);
        return new CreatedInvitation(toResponse(invitation), link);
    }

    @Transactional(readOnly = true)
    public List<InvitationResponse> list() {
        return invitations.findAllByOrderByCreatedAtDesc().stream().map(this::toResponse).toList();
    }

    @Transactional
    public void revoke(UUID id) {
        Invitation invitation = invitations.findById(id).orElseThrow(() -> new IllegalStateException("Invitation not found"));
        if (invitation.status(ZonedDateTime.now(clock)) != Invitation.Status.PENDING) {
            throw new IllegalStateException("Only an unused invitation can be revoked.");
        }
        invitation.setRevokedAt(ZonedDateTime.now(clock));
        invitations.save(invitation);
        audit.record(AuditAction.INVITATION_REVOKED, true, invitation.getEmail() == null ? "link" : invitation.getEmail(), null);
    }

    /** What the sign-up page may show. A token that does not work says only that, so tokens cannot be probed. */
    @Transactional(readOnly = true)
    public InvitationInfo describe(String token) {
        Invitation invitation = usable(token).orElseThrow(() -> new IllegalStateException(NOT_VALID));
        return new InvitationInfo(invitation.getEmail(), invitation.getRole(), invitation.getExpiresAt());
    }

    /** A pending invitation for this token, if there is one. */
    @Transactional(readOnly = true)
    public Optional<Invitation> usable(String token) {
        if (token == null || token.isBlank() || token.length() > 100) return Optional.empty();
        ZonedDateTime now = ZonedDateTime.now(clock);
        return invitations.findByTokenHash(hash(token)).filter(invitation -> invitation.status(now) == Invitation.Status.PENDING);
    }

    /**
     * Uses up the invitation for a new account with this e-mail, in the caller's transaction: if making the account
     * fails, the invitation stays unused. The update only hits a still-pending row, so a link cannot make two accounts.
     */
    @Transactional
    public Invitation redeem(String token, User user) {
        Invitation invitation = usable(token).orElseThrow(() -> new IllegalStateException(NOT_VALID));
        if (!matchesEmail(invitation, user.getEmail())) {
            throw new IllegalStateException("This invitation is for another e-mail address.");
        }
        if (invitations.markUsed(invitation.getId(), user, ZonedDateTime.now(clock)) != 1) {
            throw new IllegalStateException(NOT_VALID);
        }
        return invitation;
    }

    /**
     * Saves an account made by a first GitHub or Google sign-in from an invitation, with the invitation's role, and
     * uses the invitation up, in one transaction.
     */
    @Transactional
    public User createFromInvitation(String token, User draft) {
        Invitation invitation = usable(token).orElseThrow(() -> new IllegalStateException(NOT_VALID));
        draft.setRole(invitation.getRole());
        User user = users.save(draft);
        redeem(token, user);
        audit.recordForNewAccount(user, AuditAction.ACCOUNT_CREATED, "invitation, " + user.getProvider() + ", role " + user.getRole());
        return user;
    }

    public static boolean matchesEmail(Invitation invitation, String email) {
        return invitation.getEmail() == null || (email != null && invitation.getEmail().equalsIgnoreCase(email.trim()));
    }

    private InvitationResponse toResponse(Invitation invitation) {
        return new InvitationResponse(invitation.getId(), invitation.getEmail(), invitation.getRole(),
                invitation.status(ZonedDateTime.now(clock)),
                invitation.getCreatedBy() == null ? null : invitation.getCreatedBy().getUsername(),
                invitation.getCreatedAt(), invitation.getExpiresAt(), invitation.getUsedAt(),
                invitation.getUsedBy() == null ? null : invitation.getUsedBy().getUsername());
    }

    static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
