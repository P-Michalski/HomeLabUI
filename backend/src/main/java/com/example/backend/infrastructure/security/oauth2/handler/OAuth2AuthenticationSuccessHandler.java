package com.example.backend.infrastructure.security.oauth2.handler;

import com.example.backend.api.utils.CookieService;
import com.example.backend.application.service.RefreshTokenService;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.infrastructure.security.service.ClientInfoProvider;
import com.example.backend.domain.user.AuthProvider;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.example.backend.infrastructure.security.service.JwtTokenService;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.SimpleUrlAuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.time.ZonedDateTime;
import java.util.Map;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class OAuth2AuthenticationSuccessHandler extends SimpleUrlAuthenticationSuccessHandler {
    private final JwtTokenService jwtTokenService;
    private final UserRepository userRepository;
    private final RefreshTokenService refreshTokenService;
    private final CookieService cookieService;
    private final ClientInfoProvider clientInfo;
    private final AuditService audit;

    @Value("${app.frontend.url:http://localhost:4200}")
    private String frontendUrl;

    @Override
    public void onAuthenticationSuccess(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication
    ) throws IOException, ServletException {
        OAuth2AuthenticationToken oauthToken = (OAuth2AuthenticationToken) authentication;
        OAuth2User oauthUser = oauthToken.getPrincipal();
        Map<String, Object> attributes = oauthUser.getAttributes();

        String registrationId = oauthToken.getAuthorizedClientRegistrationId();
        boolean isGithub = "github".equalsIgnoreCase(registrationId);
        AuthProvider provider = isGithub ? AuthProvider.GITHUB : AuthProvider.GOOGLE;

        String email = (String) attributes.get("email");

        if (!isGithub && attributes.containsKey("email_verified")) {
            Boolean emailVerified = (Boolean) attributes.get("email_verified");
            if (emailVerified == null || !emailVerified) {
                throw new OAuth2AuthenticationException(new OAuth2Error("unverified_email"), "Konto e-mail nie zostało zweryfikowane przez dostawcę OAuth2.");
            }
        }

        String fullName = (String) attributes.get("name");
        String login = (String) attributes.get("login"); // GitHub only
        String avatarUrl = (String) attributes.get(isGithub ? "avatar_url" : "picture");

        if (email == null) email = login + "@" + provider.name().toLowerCase() + ".noreply";

        if (fullName == null) fullName = login;

        String firstName = fullName;
        String lastName = "";

        if (fullName != null && fullName.contains(" ")) {
            int splitIndex = fullName.indexOf(" ");
            firstName = fullName.substring(0, splitIndex);
            lastName = fullName.substring(splitIndex + 1);
        }

        String usernameCandidate = isGithub ? login : email.split("@")[0];

        User user = userRepository.findByEmail(email).orElse(null);

        if (user == null) {
            if (userRepository.existsByUsername(usernameCandidate)) {
                usernameCandidate = usernameCandidate + "_" + UUID.randomUUID().toString().substring(0, 4);
            }

            user = User.builder()
                    .email(email)
                    .username(usernameCandidate)
                    .firstName(firstName)
                    .lastName(lastName)
                    .avatarUrl(avatarUrl)
                    .role(Role.USER)
                    .provider(provider)
                    .enabled(true)
                    .locked(false)
                    .lastLogin(ZonedDateTime.now())
                    .build();
        } else {
            user.setFirstName(firstName);
            user.setLastName(lastName);
            if (avatarUrl != null) user.setAvatarUrl(avatarUrl);
            user.setLastLogin(ZonedDateTime.now());
        }

        userRepository.save(user);

        RefreshTokenService.IssuedSession session = refreshTokenService.createSession(user.getId(), clientInfo.of(request));
        String jwtToken = jwtTokenService.generateToken(user, session.session().getId());
        audit.recordFor(user, AuditAction.OAUTH_LOGIN, true, null, String.valueOf(provider));

        response.addHeader(HttpHeaders.SET_COOKIE, cookieService.createRefreshTokenCookie(session.token()).toString());

        String targetUrl = frontendUrl + "/oauth2-redirect?token=" + jwtToken;
        getRedirectStrategy().sendRedirect(request, response, targetUrl);
    }
}
