package com.example.backend.infrastructure.security.oauth2.providers;

import com.example.backend.domain.user.AuthProvider;
import com.example.backend.infrastructure.security.oauth2.OAuth2UserInfo;

import java.util.Map;

public class GithubOAuth2UserInfo extends OAuth2UserInfo {
    public GithubOAuth2UserInfo(Map<String, Object> attributes) {
        super(attributes);
    }

    @Override
    public AuthProvider getProvider() {
        return AuthProvider.GITHUB;
    }

    @Override
    public String getEmail() {
        String email = (String) attributes.get("email");
        if (email == null) {
            String login = getUsername();
            email = login + "@github.noreply";
        }
        return email;
    }

    @Override
    public String getUsername() {
        return (String) attributes.get("login");
    }

    @Override
    public String getFirstName() {
        String name = (String) attributes.get("name");
        if (name == null) return getUsername();
        return name.contains(" ") ? name.substring(0, name.indexOf(" ")) : name;
    }

    @Override
    public String getLastName() {
        String name = (String) attributes.get("name");
        if (name == null || !name.contains(" ")) return "";
        return name.contains(" ") ? name.substring(name.indexOf(" ") + 1) : "";
    }

    @Override
    public String getAvatarUrl() {
        return (String) attributes.get("avatar_url");
    }

    @Override
    public boolean isEmailVerified() {
        return true;
    }
}
