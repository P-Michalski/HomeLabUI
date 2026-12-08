package com.example.backend.infrastructure.config.init;

import com.example.backend.application.service.checkin.CheckInService;
import com.example.backend.domain.user.AuthProvider;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Makes the built-in administrator when the database has no users yet. Its credentials are fixed
 * ({@link DefaultAdmin}); the first sign-in has to replace them before the account can do anything else.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final CheckInService checkInService;

    @Override
    @Transactional
    public void run(String... args) {
        if (userRepository.count() > 0) {
            log.debug("Database is already seeded with users. Skipping initialization.");
            return;
        }
        User admin = userRepository.save(User.builder()
                .username(DefaultAdmin.USERNAME)
                .email(DefaultAdmin.EMAIL)
                .password(passwordEncoder.encode(DefaultAdmin.PASSWORD))
                .firstName("System")
                .lastName("Administrator")
                .role(Role.ADMIN)
                .provider(AuthProvider.LOCAL)
                .enabled(true)
                .locked(false)
                .credentialsChangeRequired(true)
                .build());
        log.warn("Created the built-in administrator '{}' with the default password from the documentation. "
                + "Sign in now: the first sign-in sets your own login, e-mail and password.", DefaultAdmin.USERNAME);
        // The default administrator gets every check-in reward unlocked, to try them all out.
        checkInService.unlockEverything(admin.getId());
    }
}
