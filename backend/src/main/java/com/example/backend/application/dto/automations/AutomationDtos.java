package com.example.backend.application.dto.automations;

import com.example.backend.domain.automations.Automation;
import com.example.backend.domain.automations.AutomationRun;
import com.example.backend.domain.automations.AutomationTrigger;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class AutomationDtos {
    private AutomationDtos() {
    }

    public record AutomationRequest(
            @NotBlank @Size(max = 100) String name,
            boolean enabled,
            @NotNull AutomationTrigger triggerType,
            @NotNull Map<String, Object> triggerConfig,
            @NotEmpty @Size(max = 10) List<Map<String, Object>> actions,
            @Min(0) @Max(1440) int cooldownMinutes) {
    }

    public record RunResponse(UUID id, Instant startedAt, String reason, boolean success, String details) {
        public static RunResponse from(AutomationRun run) {
            return new RunResponse(run.getId(), run.getStartedAt(), run.getReason(), run.isSuccess(), run.getDetails());
        }
    }

    public record AutomationResponse(UUID id, String name, boolean enabled, AutomationTrigger triggerType, Map<String, Object> triggerConfig,
                                     List<Map<String, Object>> actions, int cooldownMinutes, Instant lastRunAt, RunResponse lastRun) {
        public static AutomationResponse from(Automation automation, RunResponse lastRun) {
            return new AutomationResponse(automation.getId(), automation.getName(), automation.isEnabled(), automation.getTriggerType(),
                    automation.getTriggerConfig(), automation.getActions(), automation.getCooldownMinutes(), automation.getLastRunAt(), lastRun);
        }
    }
}
