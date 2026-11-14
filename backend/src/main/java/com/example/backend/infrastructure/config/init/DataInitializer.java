package com.example.backend.infrastructure.config.init;

import com.example.backend.application.service.checkin.CheckInService;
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
    private final CheckInService checkInService;

    @Value("${app.admin.default-username}")
    private String adminUsername;

    @Value("${app.admin.default-email}")
    private String adminEmail;

    @Value("${app.admin.default-password}")
    private String defaultAdminPassword;

    @Override
    @Transactional
    public void run(String... args) {
        if (userRepository.count() == 0) {
            log.info("Database is empty. Creating default initial admin user...");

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
            log.warn("PLEASE CHANGE THE DEFAULT ADMINISTRATOR PASSWORD UPON FIRST LOGIN.");
        } else {
            log.debug("Database is already seeded with users. Skipping initialization.");
        }
        // The default administrator gets every check-in reward unlocked, to try them all out.
        userRepository.findByUsername(adminUsername).ifPresent(admin -> checkInService.unlockEverything(admin.getId()));
    }
}
