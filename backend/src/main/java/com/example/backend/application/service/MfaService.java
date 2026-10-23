package com.example.backend.application.service;

import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import dev.samstevens.totp.code.CodeVerifier;
import dev.samstevens.totp.qr.QrData;
import dev.samstevens.totp.secret.SecretGenerator;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class MfaService {
    @Value("${app.name:HomelabUI}")
    private String appName;

    private final SecretGenerator secretGenerator;
    private final CodeVerifier codeVerifier;
    private final UserRepository userRepository;

    @Transactional
    public String generateQrCodeUri(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException("User not found"));

        if (user.getMfaSecret() == null || user.getMfaSecret().isEmpty()) {
            user.setMfaSecret(secretGenerator.generate());
            userRepository.save(user);
        }

        QrData data = new QrData.Builder()
                .label(user.getEmail())
                .secret(user.getMfaSecret())
                .issuer(appName)
                .digits(6)
                .period(30)
                .build();

        return data.getUri();
    }

    @Transactional
    public void enableMfa(String username, String code) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException("User not found"));

        if (user.getMfaSecret() == null || user.getMfaSecret().isEmpty()) {
            throw new IllegalStateException("MFA secret is not generated for this user.");
        }

        if (codeVerifier.isValidCode(user.getMfaSecret(), code)) {
            user.setMfaEnabled(true);
            userRepository.save(user);
        } else {
            throw new IllegalStateException("Invalid MFA code.");
        }
    }

    @org.springframework.transaction.annotation.Transactional
    public void disableMfa(String username, String code) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException("Nie znaleziono użytkownika."));

        if (!user.isMfaEnabled() || user.getMfaSecret() == null) {
            throw new IllegalStateException("MFA nie jest włączone.");
        }

        if (codeVerifier.isValidCode(user.getMfaSecret(), code)) {
            user.setMfaEnabled(false);
            user.setMfaSecret(null);
            userRepository.save(user);
        } else {
            throw new IllegalStateException("Nieprawidłowy kod MFA.");
        }
    }
}
