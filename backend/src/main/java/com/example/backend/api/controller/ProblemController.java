package com.example.backend.api.controller;

import com.example.backend.application.dto.problems.ProblemDtos.ProblemResponse;
import com.example.backend.application.dto.problems.ProblemDtos.SyncRequest;
import com.example.backend.application.service.ProblemLogService;
import com.example.backend.domain.user.User;
import jakarta.validation.Valid;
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

    private UUID currentUserId() {
        return ((User) SecurityContextHolder.getContext().getAuthentication().getPrincipal()).getId();
    }

    /** Records the latest check and returns the open problems. */
    @PostMapping("/sync")
    public ResponseEntity<List<ProblemResponse>> sync(@Valid @RequestBody SyncRequest request) {
        return ResponseEntity.ok(problemLogService.sync(currentUserId(), request));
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
        return ResponseEntity.ok(problemLogService.acknowledge(currentUserId(), id, true));
    }

    @DeleteMapping("/{id}/acknowledge")
    public ResponseEntity<ProblemResponse> unacknowledge(@PathVariable Long id) {
        return ResponseEntity.ok(problemLogService.acknowledge(currentUserId(), id, false));
    }

    @PostMapping("/acknowledge-all")
    public ResponseEntity<Map<String, Integer>> acknowledgeAll() {
        return ResponseEntity.ok(Map.of("acknowledged", problemLogService.acknowledgeAllOpen(currentUserId())));
    }

    @DeleteMapping("/history")
    public ResponseEntity<Map<String, Integer>> clearHistory() {
        return ResponseEntity.ok(Map.of("deleted", problemLogService.clearHistory(currentUserId())));
    }
}
