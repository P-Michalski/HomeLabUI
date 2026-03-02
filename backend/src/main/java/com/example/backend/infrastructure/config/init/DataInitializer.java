package com.example.backend.infrastructure.config.init;

import com.example.backend.domain.user.AuthProvider;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.admin.default-username}")
    private String adminUsername;

    @Value("${app.admin.default-email}")
    private String adminEmail;

    @Value("${app.admin.default-password}")
    private String defaultAdminPassword;

    @Override
    @Transactional
    public void run(String... args) {
        if (!userRepository.existsByUsername(adminUsername)) {
            log.info("Creating default admin user...");

            User admin = User.builder()
                    .username(adminUsername)
                    .email(adminEmail)
                    .password(passwordEncoder.encode(defaultAdminPassword))
                    .firstName("System")
                    .lastName("Administrator")
                    .role(Role.ADMIN)
                    .provider(AuthProvider.LOCAL)
                    .enabled(true)
                    .locked(false)
                    .build();

            userRepository.save(admin);
            log.info("Default admin user created successfully.");
        } else {
            log.info("Default admin user already exists.");
        }
    }
}
