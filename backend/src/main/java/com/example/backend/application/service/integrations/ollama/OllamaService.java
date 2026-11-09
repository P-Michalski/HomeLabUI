package com.example.backend.application.service.integrations.ollama;

import com.example.backend.application.dto.integrations.ollama.OllamaDtos.Model;
import com.example.backend.application.dto.integrations.ollama.OllamaDtos.Overview;
import com.example.backend.application.dto.integrations.ollama.OllamaDtos.RunningModel;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.decimal;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class OllamaService {
    private static final String SERVICE_NAME = "Ollama";

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), "/api" + path);
    }

    public void testConnection(Integration integration) {
        object(integration, "/version");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(text(object(integration, "/version"), "version"), toModels(children(object(integration, "/tags"), "models")), children(object(integration, "/ps"), "models").size());
    }

    public List<Model> getModels(Integration integration) {
        return toModels(children(object(integration, "/tags"), "models"));
    }

    public List<RunningModel> getRunning(Integration integration) {
        return toRunning(children(object(integration, "/ps"), "models"));
    }

    static Overview toOverview(String version, List<Model> models, long running) {
        return new Overview(version, models.size(), running, models.stream().mapToLong(Model::size).sum());
    }

    /** The largest models come first. */
    static List<Model> toModels(List<Map<String, Object>> models) {
        return models.stream()
                .map(model -> {
                    Map<String, Object> details = child(model, "details");
                    return new Model(text(model, "name"), text(details, "family"), text(details, "parameter_size"), text(details, "quantization_level"), whole(model, "size"), epochSeconds(text(model, "modified_at")));
                })
                .sorted(Comparator.comparingLong(Model::size).reversed().thenComparing(Model::name))
                .toList();
    }

    /** The share of a loaded model held in graphics memory shows whether it runs on the GPU. */
    static List<RunningModel> toRunning(List<Map<String, Object>> models) {
        return models.stream()
                .map(model -> {
                    double size = decimal(model, "size");
                    return new RunningModel(text(model, "name"), text(child(model, "details"), "family"), (long) size, size > 0 ? decimal(model, "size_vram") / size * 100 : 0, epochSeconds(text(model, "expires_at")));
                })
                .toList();
    }
}
