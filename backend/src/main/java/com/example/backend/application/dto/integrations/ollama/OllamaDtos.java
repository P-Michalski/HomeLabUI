package com.example.backend.application.dto.integrations.ollama;

/** Response shapes for the Ollama widgets. */
public final class OllamaDtos {
    private OllamaDtos() {
    }

    public record Overview(String version, long models, long running, long diskUsed) {
    }

    public record Model(String name, String family, String parameters, String quantization, long size, Long modified) {
    }

    public record RunningModel(String name, String family, long size, double gpuPercent, Long expires) {
    }
}
