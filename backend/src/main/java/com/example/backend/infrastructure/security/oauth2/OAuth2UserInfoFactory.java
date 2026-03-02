package com.example.backend.infrastructure.security.oauth2;

import com.example.backend.infrastructure.security.oauth2.providers.GithubOAuth2UserInfo;
import com.example.backend.infrastructure.security.oauth2.providers.GoogleOAuth2UserInfo;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;

import java.util.Map;

public class OAuth2UserInfoFactory {
    public static OAuth2UserInfo getOAuth2UserInfo(String provider, Map<String, Object> attributes) {
        return switch (provider.toLowerCase()) {
            case "google" -> new GoogleOAuth2UserInfo(attributes);
            case "github" -> new GithubOAuth2UserInfo(attributes);
            default -> throw new OAuth2AuthenticationException(
                    new OAuth2Error("invalid_provider"),
                    "Invalid OAuth2 provider: " + provider
            );
        };
    }
}
