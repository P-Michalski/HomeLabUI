package com.example.backend.application.service;

import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.user.MfaBackupCode;
import com.example.backend.domain.user.MfaBackupCodeRepository;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.example.backend.infrastructure.security.service.TotpVerifier;
import dev.samstevens.totp.secret.DefaultSecretGenerator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class MfaServiceTest {
    private static final String VALID = "123456";

    private final List<MfaBackupCode> stored = new ArrayList<>();
    private final TotpVerifier totp = mock(TotpVerifier.class);
    private final AuditService audit = mock(AuditService.class);
    private User user;
    private MfaService service;

    @BeforeEach
    void setUp() {
        user = User.builder().id(UUID.randomUUID()).username("ada").email("ada@example.com").mfaSecret("SECRET").build();
        UserRepository users = mock(UserRepository.class);
        when(users.findByUsername("ada")).thenReturn(Optional.of(user));

        MfaBackupCodeRepository codes = mock(MfaBackupCodeRepository.class);
        when(codes.save(any())).thenAnswer(call -> {
            MfaBackupCode code = call.getArgument(0);
            if (!stored.contains(code)) stored.add(code);
            return code;
        });
        when(codes.findByUserIdAndUsedAtIsNull(any())).thenAnswer(call -> stored.stream().filter(code -> code.getUsedAt() == null).toList());
        when(codes.countByUserIdAndUsedAtIsNull(any())).thenAnswer(call -> stored.stream().filter(code -> code.getUsedAt() == null).count());
        doAnswer(call -> {
            stored.clear();
            return null;
        }).when(codes).deleteByUserId(any());

        when(totp.matchingStep(anyString(), anyString(), any())).thenAnswer(call ->
                VALID.equals(call.getArgument(1)) ? OptionalLong.of(1000) : OptionalLong.empty());

        service = new MfaService(new DefaultSecretGenerator(), totp, users, codes, new BCryptPasswordEncoder(4), audit);
    }

    @Test
    void turningOnGivesTenBackupCodesAndStoresOnlyTheirHashes() {
        List<String> codes = service.enableMfa("ada", VALID);

        assertTrue(user.isMfaEnabled());
        assertEquals(10, codes.size());
        assertEquals(10, codes.stream().distinct().count());
        assertTrue(codes.stream().allMatch(code -> code.matches("[2-9a-z]{4}-[2-9a-z]{4}")));
        assertTrue(stored.stream().noneMatch(saved -> codes.contains(saved.getCodeHash())));
        assertEquals(1000L, user.getMfaLastStep());
        verify(audit).recordFor(user, AuditAction.MFA_ENABLED, true, null, null);
    }

    @Test
    void aWrongCodeDoesNotTurnItOn() {
        assertThrows(IllegalStateException.class, () -> service.enableMfa("ada", "000000"));
        assertFalse(user.isMfaEnabled());
    }

    @Test
    void aBackupCodeWorksOnceAndMayBeTypedLoosely() {
        String code = service.enableMfa("ada", VALID).get(0);
        String typed = " " + code.toUpperCase().replace("-", " ") + " ";

        assertEquals(MfaService.CodeCheck.BACKUP_CODE, service.checkCode(user, typed));
        assertEquals(MfaService.CodeCheck.INVALID, service.checkCode(user, code));
        assertEquals(9, service.status("ada").backupCodesLeft());
    }

    @Test
    void anAppCodeIsCheckedBeforeBackupCodes() {
        service.enableMfa("ada", VALID);

        assertEquals(MfaService.CodeCheck.AUTHENTICATOR, service.checkCode(user, VALID));
        assertEquals(MfaService.CodeCheck.INVALID, service.checkCode(user, "nonsense"));
        assertEquals(MfaService.CodeCheck.INVALID, service.checkCode(user, ""));
    }

    @Test
    void theSecretCannotBeReadAgainWhileItIsOn() {
        service.enableMfa("ada", VALID);

        assertThrows(IllegalStateException.class, () -> service.generateQrCodeUri("ada"));
    }

    @Test
    void newBackupCodesNeedAnAppCodeAndReplaceTheOldOnes() {
        String old = service.enableMfa("ada", VALID).get(0);

        assertThrows(IllegalStateException.class, () -> service.regenerateBackupCodes("ada", old));
        List<String> fresh = service.regenerateBackupCodes("ada", VALID);

        assertEquals(10, fresh.size());
        assertEquals(MfaService.CodeCheck.INVALID, service.checkCode(user, old));
        verify(audit).recordFor(user, AuditAction.BACKUP_CODES_CREATED, true, null, null);
    }

    @Test
    void turningOffAcceptsABackupCodeAndForgetsTheSecret() {
        String code = service.enableMfa("ada", VALID).get(3);

        service.disableMfa("ada", code);

        assertFalse(user.isMfaEnabled());
        assertNull(user.getMfaSecret());
        assertTrue(stored.isEmpty());
        verify(audit).recordFor(eq(user), eq(AuditAction.MFA_DISABLED), eq(true), any(), any());
    }

    @Test
    void backupCodesAreNormalized() {
        assertEquals("abcd2345", MfaService.normalizeBackupCode(" ABCD-2345 "));
        assertEquals(8, MfaService.newBackupCode().length());
    }
}
