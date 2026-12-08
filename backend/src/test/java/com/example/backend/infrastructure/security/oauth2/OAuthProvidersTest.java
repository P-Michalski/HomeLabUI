package com.example.backend.infrastructure.security.oauth2;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class OAuthProvidersTest {

    @Test
    void offersNoProviderWhenNothingIsSetUp() {
        OAuthProviders providers = new OAuthProviders("", "", " ", null);

        assertThat(providers.names()).isEmpty();
        assertThat(providers.repository()).isEmpty();
    }

    @Test
    void offersOnlyProvidersWithBothIdAndSecret() {
        OAuthProviders providers = new OAuthProviders("gh-id", "gh-secret", "google-id", "");

        assertThat(providers.names()).containsExactly("github");
        assertThat(providers.repository()).hasValueSatisfying(repository -> {
            assertThat(repository.findByRegistrationId("github").getClientId()).isEqualTo("gh-id");
            assertThat(repository.findByRegistrationId("github").getScopes()).containsExactlyInAnyOrder("user:email", "read:user");
            assertThat(repository.findByRegistrationId("google")).isNull();
        });
    }

    @Test
    void keepsTheUsualReturnAddress() {
        OAuthProviders providers = new OAuthProviders("", "", "google-id", "google-secret");

        assertThat(providers.repository().orElseThrow().findByRegistrationId("google").getRedirectUri())
                .isEqualTo("{baseUrl}/{action}/oauth2/code/{registrationId}");
    }
}
