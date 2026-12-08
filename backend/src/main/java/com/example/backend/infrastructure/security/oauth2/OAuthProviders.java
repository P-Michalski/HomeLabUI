package com.example.backend.infrastructure.security.oauth2;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Sign-in with GitHub and Google, each only when its client ID and secret are set. A fresh installation has
 * neither, and the app then signs in with passwords and passkeys alone instead of refusing to start.
 */
@Component
public class OAuthProviders {
    private final List<ClientRegistration> registrations = new ArrayList<>();

    public OAuthProviders(@Value("${app.oauth.github.client-id:}") String githubId,
                          @Value("${app.oauth.github.client-secret:}") String githubSecret,
                          @Value("${app.oauth.google.client-id:}") String googleId,
                          @Value("${app.oauth.google.client-secret:}") String googleSecret) {
        if (configured(githubId, githubSecret)) {
            registrations.add(CommonOAuth2Provider.GITHUB.getBuilder("github")
                    .clientId(githubId.trim()).clientSecret(githubSecret.trim())
                    .scope("user:email", "read:user").build());
        }
        if (configured(googleId, googleSecret)) {
            registrations.add(CommonOAuth2Provider.GOOGLE.getBuilder("google")
                    .clientId(googleId.trim()).clientSecret(googleSecret.trim())
                    .scope("email", "profile").build());
        }
    }

    private static boolean configured(String id, String secret) {
        return id != null && !id.isBlank() && secret != null && !secret.isBlank();
    }

    /** The names of the providers people can sign in with, such as "github". */
    public List<String> names() {
        return registrations.stream().map(ClientRegistration::getRegistrationId).toList();
    }

    /** The registrations for Spring Security, or empty when no provider is set up. */
    public Optional<ClientRegistrationRepository> repository() {
        return registrations.isEmpty() ? Optional.empty() : Optional.of(new InMemoryClientRegistrationRepository(registrations));
    }
}
