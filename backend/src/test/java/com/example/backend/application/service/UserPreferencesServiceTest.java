package com.example.backend.application.service;

import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class UserPreferencesServiceTest {
    private UserRepository userRepository;
    private UserPreferencesService service;
    private User user;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        service = new UserPreferencesService(userRepository, JsonMapper.builder().build());
        user = User.builder().username("admin").email("admin@example.com").build();
        when(userRepository.findByUsername("admin")).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void savesTheThemeAsJsonAndReturnsIt() {
        var response = service.updateThemeConfig("admin", Map.of("theme", "moss"));

        assertEquals("{\"theme\":\"moss\"}", user.getThemeConfig());
        assertEquals("{\"theme\":\"moss\"}", response.getThemeConfig());
    }

    @Test
    void rejectsOversizedSettingsWithoutSaving() {
        String huge = "x".repeat(UserPreferencesService.MAX_THEME_CONFIG_LENGTH);

        assertThrows(IllegalStateException.class, () -> service.updateThemeConfig("admin", Map.of("theme", huge)));
        verify(userRepository, never()).save(any());
    }

    @Test
    void rejectsMissingSettings() {
        assertThrows(IllegalStateException.class, () -> service.updateThemeConfig("admin", null));
    }
}
