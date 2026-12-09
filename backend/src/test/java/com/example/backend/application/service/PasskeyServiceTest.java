package com.example.backend.application.service;

import com.example.backend.application.dto.auth.PasskeyDtos.CreationOptions;
import com.example.backend.application.dto.auth.PasskeyDtos.LoginOptions;
import com.example.backend.application.dto.auth.PasskeyDtos.PasskeyInfo;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.user.Passkey;
import com.example.backend.domain.user.PasskeyRepository;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.webauthn4j.data.*;
import com.webauthn4j.data.attestation.statement.COSEAlgorithmIdentifier;
import com.webauthn4j.data.client.Origin;
import com.webauthn4j.data.client.challenge.DefaultChallenge;
import com.webauthn4j.test.authenticator.webauthn.PackedAuthenticator;
import com.webauthn4j.test.authenticator.webauthn.WebAuthnAuthenticatorAdaptor;
import com.webauthn4j.test.client.ClientPlatform;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.BadCredentialsException;
import tools.jackson.databind.json.JsonMapper;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** Registers and uses passkeys with an emulated authenticator, the way a browser would. */
class PasskeyServiceTest {
    private static final String ORIGIN = "http://localhost:4200";
    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DECODE = Base64.getUrlDecoder();

    private final List<Passkey> stored = new ArrayList<>();
    private final AuditService audit = mock(AuditService.class);
    private PasskeyService service;
    private User ada;
    private ClientPlatform browser;

    @BeforeEach
    void setUp() {
        PasskeyRepository passkeys = mock(PasskeyRepository.class);
        when(passkeys.save(any())).thenAnswer(call -> {
            Passkey passkey = call.getArgument(0);
            if (passkey.getId() == null) passkey.setId(UUID.randomUUID());
            if (!stored.contains(passkey)) stored.add(passkey);
            return passkey;
        });
        when(passkeys.findByCredentialId(anyString())).thenAnswer(call -> stored.stream()
                .filter(passkey -> passkey.getCredentialId().equals(call.getArgument(0))).findFirst());
        when(passkeys.findByUserIdOrderByCreatedAtAsc(any())).thenAnswer(call -> stored.stream()
                .filter(passkey -> passkey.getUser().getId().equals(call.getArgument(0))).toList());
        when(passkeys.countByUserId(any())).thenAnswer(call -> stored.stream()
                .filter(passkey -> passkey.getUser().getId().equals(call.getArgument(0))).count());
        when(passkeys.findByIdAndUserId(any(), any())).thenAnswer(call -> stored.stream()
                .filter(passkey -> passkey.getId().equals(call.getArgument(0)) && passkey.getUser().getId().equals(call.getArgument(1))).findFirst());
        doAnswer(call -> stored.remove(call.<Passkey>getArgument(0))).when(passkeys).delete(any());

        ada = User.builder().id(UUID.randomUUID()).username("ada").email("ada@example.com").firstName("Ada").build();
        UserRepository users = mock(UserRepository.class);
        when(users.getReferenceById(ada.getId())).thenReturn(ada);

        service = new PasskeyService(passkeys, users, audit, JsonMapper.builder().build(), ORIGIN, "", "", "HomeLabUI");
        browser = new ClientPlatform(new Origin(ORIGIN), new WebAuthnAuthenticatorAdaptor(new PackedAuthenticator()));
    }

    /** What navigator.credentials.create gives the page, as PublicKeyCredential.toJSON() writes it. */
    private Map<String, Object> create(CreationOptions options) {
        var credential = browser.create(new PublicKeyCredentialCreationOptions(
                new PublicKeyCredentialRpEntity(options.rp().id(), options.rp().name()),
                new PublicKeyCredentialUserEntity(DECODE.decode(options.user().id()), options.user().name(), options.user().displayName()),
                new DefaultChallenge(DECODE.decode(options.challenge())),
                List.of(new PublicKeyCredentialParameters(PublicKeyCredentialType.PUBLIC_KEY, COSEAlgorithmIdentifier.ES256)),
                options.timeout(), List.of(),
                new AuthenticatorSelectionCriteria(null, true, ResidentKeyRequirement.REQUIRED, UserVerificationRequirement.REQUIRED),
                AttestationConveyancePreference.NONE, null));
        return Map.of("id", B64.encodeToString(credential.getRawId()), "rawId", B64.encodeToString(credential.getRawId()), "type", "public-key",
                "response", Map.of("clientDataJSON", B64.encodeToString(credential.getResponse().getClientDataJSON()),
                        "attestationObject", B64.encodeToString(credential.getResponse().getAttestationObject()), "transports", List.of("internal")),
                "clientExtensionResults", Map.of());
    }

    /** What navigator.credentials.get gives the page. */
    private Map<String, Object> get(LoginOptions options) {
        var credential = browser.get(new PublicKeyCredentialRequestOptions(new DefaultChallenge(DECODE.decode(options.publicKey().challenge())),
                options.publicKey().timeout(), options.publicKey().rpId(), null, UserVerificationRequirement.REQUIRED, null));
        var response = credential.getResponse();
        Map<String, Object> json = new HashMap<>();
        json.put("clientDataJSON", B64.encodeToString(response.getClientDataJSON()));
        json.put("authenticatorData", B64.encodeToString(response.getAuthenticatorData()));
        json.put("signature", B64.encodeToString(response.getSignature()));
        if (response.getUserHandle() != null) json.put("userHandle", B64.encodeToString(response.getUserHandle()));
        return Map.of("id", B64.encodeToString(credential.getRawId()), "rawId", B64.encodeToString(credential.getRawId()), "type", "public-key",
                "response", json, "clientExtensionResults", Map.of());
    }

    private PasskeyInfo addPasskey(String name) {
        return service.register(ada, name, create(service.registrationOptions(ada)));
    }

    @Test
    void offersOptionsForTheSiteTheAppRunsOn() {
        CreationOptions options = service.registrationOptions(ada);

        assertEquals("localhost", options.rp().id());
        assertEquals("ada", options.user().name());
        assertEquals("Ada", options.user().displayName());
        assertEquals(16, DECODE.decode(options.user().id()).length);
        assertEquals("required", options.authenticatorSelection().userVerification());
        assertEquals(32, DECODE.decode(options.challenge()).length);
    }

    @Test
    void registersAPasskeyAndSignsInWithIt() {
        PasskeyInfo added = addPasskey("Laptop");

        assertEquals("Laptop", added.name());
        assertEquals(List.of("internal"), added.transports());
        verify(audit).recordFor(eq(ada), eq(AuditAction.PASSKEY_ADDED), eq(true), any(), eq("Laptop"));
        assertEquals(1, stored.size());
        assertTrue(stored.get(0).isUvInitialized());
        // The browser is told about the passkey, so it does not make a second one for the same account.
        assertEquals(List.of(added.id().toString()).size(), service.registrationOptions(ada).excludeCredentials().size());
    }

    @Test
    void asksForAHardwareSecurityKeyAndRemembersItIsOne() {
        CreationOptions options = service.registrationOptions(ada, true);

        assertEquals("cross-platform", options.authenticatorSelection().authenticatorAttachment());
        assertEquals("required", options.authenticatorSelection().residentKey());
        assertEquals(List.of("security-key"), options.hints());

        PasskeyInfo added = service.register(ada, "YubiKey", create(options));
        assertTrue(added.securityKey());
        assertTrue(stored.get(0).isSecurityKey());
        // An ordinary passkey is not marked as a security key and does not restrict the authenticator.
        CreationOptions plain = service.registrationOptions(ada);
        assertEquals(null, plain.authenticatorSelection().authenticatorAttachment());
        assertEquals(List.of(), plain.hints());
    }

    @Test
    void signsInTheOwnerAndCountsSignatures() {
        addPasskey("Laptop");
        LoginOptions options = service.loginOptions();

        User signedIn = service.authenticate(options.challengeId(), get(options));

        assertSame(ada, signedIn);
        assertNotNull(stored.get(0).getLastUsedAt());
        long first = stored.get(0).getSignCount();
        LoginOptions again = service.loginOptions();
        service.authenticate(again.challengeId(), get(again));
        assertTrue(stored.get(0).getSignCount() > first || first == 0);
    }

    @Test
    void usesAChallengeOnlyOnce() {
        addPasskey("Laptop");
        LoginOptions options = service.loginOptions();
        Map<String, Object> answer = get(options);
        service.authenticate(options.challengeId(), answer);

        assertThrows(BadCredentialsException.class, () -> service.authenticate(options.challengeId(), answer));
    }

    @Test
    void refusesASignatureMadeForAnotherSite() {
        addPasskey("Laptop");
        LoginOptions options = service.loginOptions();
        browser.setOrigin(new Origin("https://evil.example"));

        assertThrows(BadCredentialsException.class, () -> service.authenticate(options.challengeId(), get(options)));
    }

    @Test
    void refusesAnAnswerToADifferentChallenge() {
        addPasskey("Laptop");
        LoginOptions asked = service.loginOptions();
        LoginOptions other = service.loginOptions();

        assertThrows(BadCredentialsException.class, () -> service.authenticate(asked.challengeId(), get(other)));
    }

    @Test
    void refusesAnUnknownPasskey() {
        addPasskey("Laptop");
        stored.clear();
        LoginOptions options = service.loginOptions();

        assertThrows(BadCredentialsException.class, () -> service.authenticate(options.challengeId(), get(options)));
    }

    @Test
    void refusesAPasskeyWhoseCounterWentBack() {
        addPasskey("Laptop");
        stored.get(0).setSignCount(1_000_000);
        LoginOptions options = service.loginOptions();

        assertThrows(BadCredentialsException.class, () -> service.authenticate(options.challengeId(), get(options)));
        verify(audit).recordFor(eq(ada), eq(AuditAction.LOGIN_FAILED), eq(false), any(), contains("cloned"));
    }

    @Test
    void refusesARegistrationWithoutARequest() {
        Map<String, Object> answer = create(service.registrationOptions(ada));
        service.register(ada, "Laptop", answer);

        assertThrows(IllegalStateException.class, () -> service.register(ada, "Again", answer));
    }

    @Test
    void keepsTheLastSecondStepWhenTheAdministratorRequiresOne() {
        PasskeyInfo only = addPasskey("Laptop");
        ada.setTwoStepRequired(true);

        assertThrows(IllegalStateException.class, () -> service.delete(ada, only.id()));
        PasskeyInfo second = addPasskey("Phone");
        service.delete(ada, only.id());
        assertEquals(List.of(second.id()), service.list(ada.getId()).stream().map(PasskeyInfo::id).toList());
    }

    @Test
    void readsTheCounterRule() {
        assertFalse(PasskeyService.clonedAuthenticator(0, 0));
        assertFalse(PasskeyService.clonedAuthenticator(4, 5));
        assertTrue(PasskeyService.clonedAuthenticator(5, 5));
        assertTrue(PasskeyService.clonedAuthenticator(5, 0));
    }

    @Test
    void acceptsEveryConfiguredOrigin() {
        assertEquals(Set.of(new Origin("http://localhost:4200"), new Origin("https://lab.example")),
                PasskeyService.originsOf("http://localhost:4200/", "https://lab.example, *"));
    }

    private static String contains(String text) {
        return argThat(value -> value != null && value.contains(text));
    }
}
