package com.example.backend.application.service.integrations.ollama;

import com.example.backend.application.dto.integrations.ollama.OllamaDtos.Model;
import com.example.backend.application.dto.integrations.ollama.OllamaDtos.Overview;
import com.example.backend.application.dto.integrations.ollama.OllamaDtos.RunningModel;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class OllamaServiceTest {

    @Test
    void largestModelsComeFirstAndAddUpInTheOverview() {
        List<Model> models = OllamaService.toModels(List.of(
                Map.of("name", "small", "size", 10, "details", Map.of("family", "bert")),
                Map.of("name", "big", "size", 90)));
        Overview overview = OllamaService.toOverview("0.40", models, 1);

        assertEquals("big", models.get(0).name());
        assertEquals(100, overview.diskUsed());
        assertEquals(2, overview.models());
    }

    @Test
    void runningModelReportsItsShareOnTheGpu() {
        RunningModel model = OllamaService.toRunning(List.of(Map.of("name", "x", "size", 200, "size_vram", 50, "expires_at", "1970-01-01T00:01:40.5Z"))).get(0);

        assertEquals(25, model.gpuPercent());
        assertEquals(100L, model.expires());
    }

    @Test
    void cpuOnlyModelIsAtZeroPercent() {
        assertEquals(0, OllamaService.toRunning(List.of(Map.of("name", "x", "size", 200, "size_vram", 0))).get(0).gpuPercent());
    }
}
