package com.example.backend.infrastructure.security.filter;

import com.example.backend.application.service.RefreshTokenService;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.security.service.CurrentSession;
import java.util.UUID;

import com.example.backend.infrastructure.security.service.JwtTokenService;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.NonNull;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.regex.Pattern;

@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private final JwtTokenService jwtTokenService;
    private final UserDetailsService userDetailsService;
    private final RefreshTokenService refreshTokenService;

    /** What an account that still has to set up two-step login may reach: its profile and security settings. */
    private static final Pattern TWO_STEP_SETUP_PATHS = Pattern.compile(
            "^/api/(auth/.*|users/me|users/me/(theme|onboarding|password|security-events|mfa(/.*)?|passkeys(/.*)?|sessions(/.*)?))$");

    static boolean allowedDuringTwoStepSetup(String path) {
        return path != null && TWO_STEP_SETUP_PATHS.matcher(path).matches();
    }

    /** What an account that still has the first-start credentials may reach: reading itself and replacing them. */
    private static final Pattern CREDENTIALS_CHANGE_PATHS = Pattern.compile(
            "^/api/(auth/.*|users/me|users/me/(theme|initial-credentials))$");

    static boolean allowedDuringCredentialsChange(String path) {
        return path != null && CREDENTIALS_CHANGE_PATHS.matcher(path).matches();
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        final String authHeader = request.getHeader("Authorization");
        final String jwt;
        final String userEmail;

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        jwt = authHeader.substring(7);
        try {
            userEmail = jwtTokenService.extractUsername(jwt);
        } catch (ExpiredJwtException e) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType("application/json");
            response.getWriter().write("{\"error\": \"JWT Token has expired\"}");
            return;
        } catch (JwtException | IllegalArgumentException e) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType("application/json");
            response.getWriter().write("{\"error\": \"Invalid JWT Token\"}");
            return;
        }

        if (userEmail != null && SecurityContextHolder.getContext().getAuthentication() == null) {
            UserDetails userDetails = this.userDetailsService.loadUserByUsername(userEmail);

            if (jwtTokenService.isTokenValid(jwt, userDetails)) {
                // A token belongs to a session; once the session is ended, its remaining access tokens stop working too.
                UUID sessionId = jwtTokenService.extractSessionId(jwt);
                if (sessionId != null && !refreshTokenService.isActive(sessionId)) {
                    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    response.setContentType("application/json");
                    response.getWriter().write("{\"error\": \"Session has ended\"}");
                    return;
                }
                if (sessionId != null) {
                    request.setAttribute(CurrentSession.ATTRIBUTE, sessionId);
                }
                UsernamePasswordAuthenticationToken authToken = new UsernamePasswordAuthenticationToken(
                        userDetails,
                        null,
                        userDetails.getAuthorities()
                );
                authToken.setDetails(
                        new WebAuthenticationDetailsSource().buildDetails(request)
                );
                SecurityContextHolder.getContext().setAuthentication(authToken);
                // The built-in administrator still has the well-known first-start credentials: only replacing them works.
                if (userDetails instanceof User user && user.isCredentialsChangeRequired()
                        && !allowedDuringCredentialsChange(request.getRequestURI())) {
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType("application/json");
                    response.getWriter().write("{\"error\": \"CREDENTIALS_CHANGE_REQUIRED\"}");
                    return;
                }
                // An administrator requires two-step login and the account has none yet: only its own settings work.
                if (userDetails instanceof User user && user.needsTwoStepSetup() && !allowedDuringTwoStepSetup(request.getRequestURI())) {
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType("application/json");
                    response.getWriter().write("{\"error\": \"TWO_STEP_SETUP_REQUIRED\"}");
                    return;
                }
            }
        }

        filterChain.doFilter(request, response);
    }
}
