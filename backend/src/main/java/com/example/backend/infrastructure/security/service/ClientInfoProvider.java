package com.example.backend.infrastructure.security.service;

import com.example.backend.application.service.audit.ClientInfo;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** Reads the client address and browser of the request being handled, using the same proxy rules as the login limit. */
@Component
@RequiredArgsConstructor
public class ClientInfoProvider {
    private static final int MAX_USER_AGENT = 300;

    private final LoginRateLimitService loginRateLimitService;

    public ClientInfo current() {
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes)) {
            // Scheduled jobs and other background work have no request.
            return ClientInfo.NONE;
        }
        return of(attributes.getRequest());
    }

    public ClientInfo of(HttpServletRequest request) {
        String userAgent = request.getHeader(HttpHeaders.USER_AGENT);
        if (userAgent != null && userAgent.length() > MAX_USER_AGENT) {
            userAgent = userAgent.substring(0, MAX_USER_AGENT);
        }
        return new ClientInfo(loginRateLimitService.getClientIp(request), userAgent);
    }
}
