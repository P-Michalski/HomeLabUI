package com.example.backend.application.dto.integrations.n8n;

/** Response shapes for the N8n widgets. */
public final class N8nDtos {
    private N8nDtos() {
    }

    public record Overview(long workflows, long active, long recentRuns, long recentFailures) {
    }

    public record Workflow(String name, boolean active, Long updated) {
    }

    public record Execution(String workflow, String status, String mode, Long started, Double seconds) {
    }
}
