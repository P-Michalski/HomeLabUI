package com.example.backend.application.service;

import com.example.backend.application.dto.auth.AuthResponse;
import com.example.backend.application.dto.auth.LoginRequest;
import com.example.backend.application.dto.auth.RefreshTokenRequest;
import com.example.backend.application.dto.auth.RegisterRequest;
import com.example.backend.domain.auth.RefreshToken;
import com.example.backend.domain.user.AuthProvider;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.example.backend.infrastructure.security.service.JwtTokenService;
import dev.samstevens.totp.code.CodeVerifier;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;


import java.time.ZonedDateTime;

@Service
@RequiredArgsConstructor
@Transactional
public class AuthService {
    private final UserService userService;
    private final UserRepository userRepository;
    private final JwtTokenService jwtTokenService;
    private final AuthenticationManager authenticationManager;
    private final RefreshTokenService refreshTokenService;
    private final CodeVerifier codeVerifier;

    public AuthResponse register(RegisterRequest request) {
        User user = userService.createUser(
                request.getEmail(),
                request.getUsername(),
                request.getPassword(),
                AuthProvider.LOCAL
        );

        String jwtToken = jwtTokenService.generateToken(user);
        RefreshToken refreshToken = refreshTokenService.createRefreshToken(user.getId());

        return AuthResponse.builder()
                .token(jwtToken)
                .refreshToken(refreshToken.getToken())
                .build();
    }

    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmailOrUsername(request.getLogin(), request.getLogin())
                .orElseThrow(() -> new BadCredentialsException("Invalid login or password."));

        if (user.getProvider() != AuthProvider.LOCAL && user.getPassword() == null) {
            throw new BadCredentialsException("Invalid login or password.");
        }

        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.getLogin(), request.getPassword())
        );

        if (user.isMfaEnabled()) {
            if (request.getMfaCode() == null || request.getMfaCode().trim().isEmpty()) {
                return AuthResponse.builder()
                        .mfaRequired(true)
                        .build();
            }

            if (!codeVerifier.isValidCode(user.getMfaSecret(), request.getMfaCode())) {
                throw new BadCredentialsException("Invalid MFA code.");
            }
        }

        user.setLastLogin(ZonedDateTime.now());
        userRepository.save(user);

        String jwtToken = jwtTokenService.generateToken(user);
        RefreshToken refreshToken = refreshTokenService.createRefreshToken(user.getId());

        return AuthResponse.builder()
                .token(jwtToken)
                .refreshToken(refreshToken.getToken())
                .mfaRequired(false)
                .build();
    }

    public AuthResponse refreshToken(RefreshTokenRequest request) {
        String requestRefreshToken = request.getRefreshToken();

        return refreshTokenService.getByToken(requestRefreshToken)
                .map(refreshTokenService::verifyExpiration)
                .map(RefreshToken::getUser)
                .map(user -> {
                    if (!user.isEnabled()) {
                        throw new DisabledException("Account is disabled");
                    }

                    if (user.isLocked()) {
                        throw new LockedException("Account has been locked");
                    }

                    refreshTokenService.deleteRefreshToken(requestRefreshToken);

                    String newJwtToken = jwtTokenService.generateToken(user);
                    RefreshToken newRefreshToken = refreshTokenService.createRefreshToken(user.getId());

                    return AuthResponse.builder()
                            .token(newJwtToken)
                            .refreshToken(newRefreshToken.getToken())
                            .build();
                })
                .orElseThrow(() -> new BadCredentialsException("Invalid refresh token"));
    }
}
