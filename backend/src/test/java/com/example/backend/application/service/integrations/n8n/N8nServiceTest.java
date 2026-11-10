package com.example.backend.application.service.integrations.n8n;

import com.example.backend.application.dto.integrations.n8n.N8nDtos.Execution;
import com.example.backend.application.dto.integrations.n8n.N8nDtos.Overview;
import com.example.backend.application.dto.integrations.n8n.N8nDtos.Workflow;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class N8nServiceTest {

    @Test
    void activeWorkflowsComeFirstAndArchivedOnesAreLeftOut() {
        List<Workflow> workflows = N8nService.toWorkflows(List.of(
                Map.of("name", "a draft", "active", false),
                Map.of("name", "z live", "active", true),
                Map.of("name", "old", "active", true, "isArchived", true)));

        assertEquals(List.of("z live", "a draft"), workflows.stream().map(Workflow::name).toList());
    }

    @Test
    void overviewCountsFailures() {
        Overview overview = N8nService.toOverview(List.of(new Workflow("a", true, null), new Workflow("b", false, null)),
                List.of(Map.of("status", "success"), Map.of("status", "error"), Map.of("status", "crashed")));

        assertEquals(2, overview.workflows());
        assertEquals(1, overview.active());
        assertEquals(3, overview.recentRuns());
        assertEquals(2, overview.recentFailures());
    }

    @Test
    void executionsNameTheirWorkflowAndMeasureTime() {
        Execution execution = N8nService.toExecutions(List.of(Map.of("workflowId", "w1", "status", "success", "mode", "webhook",
                "startedAt", "2026-01-01T00:00:00.000Z", "stoppedAt", "2026-01-01T00:00:01.500Z")), List.of(Map.of("id", "w1", "name", "Report"))).get(0);

        assertEquals("Report", execution.workflow());
        assertEquals(1.5, execution.seconds());
    }

    @Test
    void runningExecutionHasNoDurationYet() {
        assertNull(N8nService.toExecutions(List.of(Map.of("workflowId", "w1", "status", "running", "startedAt", "2026-01-01T00:00:00.000Z")), List.of()).get(0).seconds());
        assertTrue(N8nService.failed("error"));
    }
}
