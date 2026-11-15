package com.example.backend.api.controller;

import com.example.backend.application.dto.timeline.TimelineDtos.Timeline;
import com.example.backend.application.service.timeline.TimelineService;
import com.example.backend.domain.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;

/** The event timeline: problems and HomeLabUI's own events of a time range, newest first. */
@RestController
@RequestMapping("/api/timeline")
@RequiredArgsConstructor
public class TimelineController {
    private final TimelineService timelineService;

    /** Without a range, the last 24 hours. {@code kinds} narrows it to some kinds of events (comma separated). */
    @GetMapping
    public Timeline timeline(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
                             @RequestParam(required = false) Set<String> kinds,
                             @RequestParam(required = false) UUID integration) {
        Instant end = to == null ? Instant.now() : to;
        Instant start = from == null ? end.minus(Duration.ofDays(1)) : from;
        User user = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return timelineService.timeline(user, start, end, kinds, integration);
    }
}
