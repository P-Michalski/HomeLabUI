package com.example.backend.api.controller;

import com.example.backend.application.dto.checkin.CheckInRequest;
import com.example.backend.application.dto.checkin.CheckInStatusResponse;
import com.example.backend.application.dto.checkin.SeenRequest;
import com.example.backend.application.service.checkin.CheckInService;
import com.example.backend.domain.user.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** The daily check-in of the check-in widget, and the dog that celebrates it. */
@RestController
@RequestMapping("/api/check-in")
@RequiredArgsConstructor
public class CheckInController {
    private final CheckInService checkInService;

    private User getCurrentUser() {
        return (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    @GetMapping
    public ResponseEntity<CheckInStatusResponse> status(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate today) {
        return ResponseEntity.ok(checkInService.status(getCurrentUser().getId(), today));
    }

    @PostMapping
    public ResponseEntity<CheckInStatusResponse> checkIn(@Valid @RequestBody CheckInRequest request) {
        return ResponseEntity.ok(checkInService.checkIn(getCurrentUser().getId(), request.today()));
    }

    @PutMapping("/companion")
    public ResponseEntity<Map<String, Object>> saveCompanion(@RequestBody Map<String, Object> config) {
        return ResponseEntity.ok(checkInService.saveCompanion(getCurrentUser().getId(), config));
    }

    @PutMapping("/room")
    public ResponseEntity<Map<String, Object>> saveRoom(@RequestBody Map<String, Object> room) {
        return ResponseEntity.ok(checkInService.saveRoom(getCurrentUser().getId(), room));
    }

    @PostMapping("/achievements/seen")
    public ResponseEntity<List<String>> markSeen(@Valid @RequestBody SeenRequest request) {
        return ResponseEntity.ok(checkInService.markSeen(getCurrentUser().getId(), request.ids()));
    }

    @PostMapping("/bowls/{bowl}/refill")
    public ResponseEntity<CheckInStatusResponse.BowlsView> refill(@PathVariable String bowl) {
        return ResponseEntity.ok(checkInService.refill(getCurrentUser().getId(), bowl));
    }
}
