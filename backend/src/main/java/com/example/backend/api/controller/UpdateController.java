package com.example.backend.api.controller;

import com.example.backend.application.dto.updates.UpdateDtos.UpdateJob;
import com.example.backend.application.dto.updates.UpdateDtos.UpdateReport;
import com.example.backend.application.service.live.LiveHub;
import com.example.backend.application.service.updates.UpdateCenterService;
import com.example.backend.domain.user.User;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** The update center: pending updates of all integrations, and installing the ones a service can install itself. */
@RestController
@RequestMapping("/api/updates")
@RequiredArgsConstructor
public class UpdateController {
    private final UpdateCenterService updateCenter;
    private final LiveHub liveHub;

    public record InstallRequest(@NotNull UUID integrationId, @NotBlank @Size(max = 300) String key) {
    }

    private static User currentUser() {
        return (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    /** With fresh=true the services are asked again unless they were asked in the last few seconds. */
    @GetMapping
    public UpdateReport updates(@RequestParam(defaultValue = "false") boolean fresh) {
        return updateCenter.report(currentUser(), fresh);
    }

    /** Starts the install and answers at once with the job; GET /jobs tells how it ends. */
    @PostMapping("/install")
    public ResponseEntity<UpdateJob> install(@RequestBody @jakarta.validation.Valid InstallRequest request) {
        UpdateJob job = updateCenter.install(currentUser(), request.integrationId(), request.key());
        liveHub.afterAction(request.integrationId());
        return ResponseEntity.accepted().body(job);
    }

    @GetMapping("/jobs")
    public List<UpdateJob> jobs() {
        return updateCenter.jobs(currentUser());
    }
}
