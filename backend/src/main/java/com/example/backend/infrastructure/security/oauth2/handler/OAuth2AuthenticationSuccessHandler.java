package com.example.backend.infrastructure.security.oauth2.handler;

import com.example.backend.api.utils.CookieService;
import com.example.backend.application.service.InvitationService;
import com.example.backend.application.service.RefreshTokenService;
import com.example.backend.domain.user.Invitation;
import jakarta.servlet.http.Cookie;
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
    private final com.example.backend.application.service.OAuthLoginCodes oauthCodes;
    private final InvitationService invitations;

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

        // An account made with a password (or another provider) is never signed in to through a provider just because
        // the e-mail matches: GitHub does not promise that the e-mail on a profile is verified, so anyone could put
        // someone else's address there and take over their account.
        if (user != null && user.getProvider() != provider) {
            audit.recordFor(user, AuditAction.LOGIN_FAILED, false, null, provider + " sign-in to an account made with " + user.getProvider());
            getRedirectStrategy().sendRedirect(request, response, frontendUrl + "/login?error=oauth_account_exists");
            return;
        }
        // A first sign-in makes an account only with an invitation, which the sign-up page put in a cookie before
        // sending the browser to the provider. The cookie is removed whatever happens next.
        String invitationToken = invitationCookie(request);
        if (invitationToken != null) {
            response.addHeader(HttpHeaders.SET_COOKIE, cookieService.deleteInvitationCookie().toString());
        }
        Invitation invitation = null;
        if (user == null) {
            invitation = invitations.usable(invitationToken).orElse(null);
            if (invitation == null) {
                audit.recordFor((UUID) null, email, AuditAction.LOGIN_FAILED, false, null, provider + " sign-in without an invitation");
                getRedirectStrategy().sendRedirect(request, response, frontendUrl + "/login?error="
                        + (invitationToken == null ? "invitation_required" : "invitation_invalid"));
                return;
            }
            if (!InvitationService.matchesEmail(invitation, email)) {
                audit.recordFor((UUID) null, email, AuditAction.LOGIN_FAILED, false, null, provider + " sign-in with an invitation for another e-mail");
                getRedirectStrategy().sendRedirect(request, response, frontendUrl + "/login?error=invitation_email");
                return;
            }
        }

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
            try {
                user = invitations.createFromInvitation(invitationToken, user);
            } catch (IllegalStateException | org.springframework.dao.DataIntegrityViolationException e) {
                getRedirectStrategy().sendRedirect(request, response, frontendUrl + "/login?error=invitation_invalid");
                return;
            }
        } else {
            user.setFirstName(firstName);
            user.setLastName(lastName);
            if (avatarUrl != null) user.setAvatarUrl(avatarUrl);
            user.setLastLogin(ZonedDateTime.now());
        }

        userRepository.save(user);

        // The address carries a one-time code, not an access token: addresses end up in browser history and server
        // logs. The app exchanges the code with a POST, which also asks for the two-step code if the account has one.
        String targetUrl = frontendUrl + "/oauth2-redirect?code=" + oauthCodes.issue(user.getId());
        getRedirectStrategy().sendRedirect(request, response, targetUrl);
    }

    private static String invitationCookie(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return null;
        for (Cookie cookie : cookies) {
            if (CookieService.INVITATION_COOKIE.equals(cookie.getName()) && !cookie.getValue().isBlank()) return cookie.getValue();
        }
        return null;
    }
}
