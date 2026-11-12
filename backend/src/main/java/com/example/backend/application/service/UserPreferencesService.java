package com.example.backend.application.service;

import com.example.backend.application.dto.user.UserResponse;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;

/**
 * Stores the user's appearance settings. The frontend owns their shape, so the backend keeps them as an
 * opaque JSON object and only limits the size.
 */
@Service
@RequiredArgsConstructor
public class UserPreferencesService {
    static final int MAX_THEME_CONFIG_LENGTH = 2000;

    private final UserRepository userRepository;
    private final JsonMapper jsonMapper;

    @Transactional
    public UserResponse updateThemeConfig(String username, Map<String, Object> themeConfig) {
        if (themeConfig == null) {
            throw new IllegalStateException("Theme settings are missing");
        }
        String json = jsonMapper.writeValueAsString(themeConfig);
        if (json.length() > MAX_THEME_CONFIG_LENGTH) {
            throw new IllegalStateException("Theme settings are too large");
        }
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException("User not found"));
        user.setThemeConfig(json);
        return UserResponse.fromEntity(userRepository.save(user));
    }
}
