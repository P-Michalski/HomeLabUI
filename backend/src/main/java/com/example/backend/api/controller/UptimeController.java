package com.example.backend.api.controller;

import com.example.backend.application.service.availability.UptimeService;
import com.example.backend.domain.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Uptime and response times of the integrations the current user may read. */
@RestController
@RequestMapping("/api/uptime")
@RequiredArgsConstructor
public class UptimeController {
    private final UptimeService uptimeService;

    /** range: 24h (hourly bars), 7d (6-hour bars), 30d or 90d (daily bars). */
    @GetMapping
    public UptimeService.UptimeReport report(@RequestParam(defaultValue = "24h") String range) {
        User user = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return uptimeService.report(user, range);
    }
}
