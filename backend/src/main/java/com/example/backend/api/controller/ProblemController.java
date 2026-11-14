package com.example.backend.api.controller;

import com.example.backend.application.dto.problems.ProblemDtos.ProblemResponse;
import com.example.backend.application.service.ProblemLogService;
import com.example.backend.application.service.problems.IntegrationWatcher;
import com.example.backend.domain.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** The problem log: what integrations reported, what was accepted, and what has stopped. */
@RestController
@RequestMapping("/api/problems")
@RequiredArgsConstructor
public class ProblemController {
    private final ProblemLogService problemLogService;
    private final IntegrationWatcher watcher;
    private final com.example.backend.application.service.live.LiveHub liveHub;

    private UUID currentUserId() {
        return ((User) SecurityContextHolder.getContext().getAuthentication().getPrincipal()).getId();
    }

    /** Checks every integration now (the backend also does this every minute) and returns the open problems. */
    @PostMapping("/check")
    public ResponseEntity<List<ProblemResponse>> checkNow() {
        watcher.checkSoon();
        return ResponseEntity.ok(problemLogService.open(currentUserId()));
    }

    @GetMapping("/open")
    public ResponseEntity<List<ProblemResponse>> open() {
        return ResponseEntity.ok(problemLogService.open(currentUserId()));
    }

    /** Problems that have stopped, newest first (at most 500). */
    @GetMapping("/history")
    public ResponseEntity<List<ProblemResponse>> history() {
        return ResponseEntity.ok(problemLogService.history(currentUserId()));
    }

    @PostMapping("/{id}/acknowledge")
    public ResponseEntity<ProblemResponse> acknowledge(@PathVariable Long id) {
        ProblemResponse changed = problemLogService.acknowledge(currentUserId(), id, true);
        liveHub.problemsChanged(currentUserId());
        return ResponseEntity.ok(changed);
    }

    @DeleteMapping("/{id}/acknowledge")
    public ResponseEntity<ProblemResponse> unacknowledge(@PathVariable Long id) {
        ProblemResponse changed = problemLogService.acknowledge(currentUserId(), id, false);
        liveHub.problemsChanged(currentUserId());
        return ResponseEntity.ok(changed);
    }

    @PostMapping("/acknowledge-all")
    public ResponseEntity<Map<String, Integer>> acknowledgeAll() {
        int acknowledged = problemLogService.acknowledgeAllOpen(currentUserId());
        liveHub.problemsChanged(currentUserId());
        return ResponseEntity.ok(Map.of("acknowledged", acknowledged));
    }

    @DeleteMapping("/history")
    public ResponseEntity<Map<String, Integer>> clearHistory() {
        return ResponseEntity.ok(Map.of("deleted", problemLogService.clearHistory(currentUserId())));
    }
}
