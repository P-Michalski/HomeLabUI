package com.example.backend.infrastructure.security.interceptor;

import com.example.backend.infrastructure.security.service.LoginRateLimitService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
@RequiredArgsConstructor
public class RateLimitInterceptor implements HandlerInterceptor {
    private final LoginRateLimitService loginRateLimitService;

    @Override
    public boolean preHandle(
            HttpServletRequest request,
            HttpServletResponse response,
            Object handler) {
        String ip = loginRateLimitService.getClientIp(request);

        loginRateLimitService.verifyLoginLimit(ip);
        return true;
    }
}
