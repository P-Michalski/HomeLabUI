package com.example.backend.infrastructure.security.oauth2;

import com.example.backend.domain.user.AuthProvider;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

import java.util.Map;

@Getter
@RequiredArgsConstructor
public abstract class OAuth2UserInfo {
    protected final Map<String, Object> attributes;

    public Map<String, Object> getAttributes() {
        return attributes;
    }

    public abstract AuthProvider getProvider();

    public abstract String getEmail();

    public abstract String getUsername();

    public abstract String getFirstName();

    public abstract String getLastName();

    public abstract String getAvatarUrl();

    public abstract boolean isEmailVerified();
}
