package com.example.backend.application.service.integrations.n8n;

import com.example.backend.application.dto.integrations.n8n.N8nDtos.Execution;
import com.example.backend.application.dto.integrations.n8n.N8nDtos.Overview;
import com.example.backend.application.dto.integrations.n8n.N8nDtos.Workflow;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

@Service
@RequiredArgsConstructor
public class N8nService {
    private static final String SERVICE_NAME = "n8n";
    private static final String API = "/api/v1";
    private static final int PAGE_SIZE = 100;
    private static final int MAX_PAGES = 5;
    private static final int RECENT_EXECUTIONS = 50;
    private static final Set<String> FAILED = Set.of("error", "crashed");

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path, variables);
    }

    public void testConnection(Integration integration) {
        object(integration, "/workflows?limit=1");
    }

    /** n8n serves workflows a page at a time, and large installations are read up to a sensible limit. */
    private List<Map<String, Object>> workflows(Integration integration) {
        List<Map<String, Object>> all = new ArrayList<>();
        Map<String, Object> page = object(integration, "/workflows?limit={limit}", PAGE_SIZE);
        all.addAll(children(page, "data"));
        for (int number = 1; number < MAX_PAGES && page.get("nextCursor") != null; number++) {
            page = object(integration, "/workflows?limit={limit}&cursor={cursor}", PAGE_SIZE, text(page, "nextCursor"));
            all.addAll(children(page, "data"));
        }
        return all;
    }

    private List<Map<String, Object>> executions(Integration integration) {
        return children(object(integration, "/executions?limit={limit}", RECENT_EXECUTIONS), "data");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(toWorkflows(workflows(integration)), executions(integration));
    }

    public List<Workflow> getWorkflows(Integration integration) {
        return toWorkflows(workflows(integration));
    }

    public List<Execution> getExecutions(Integration integration) {
        return toExecutions(executions(integration), workflows(integration));
    }

    static boolean failed(String status) {
        return FAILED.contains(String.valueOf(status));
    }

    static Overview toOverview(List<Workflow> workflows, List<Map<String, Object>> executions) {
        return new Overview(workflows.size(), workflows.stream().filter(Workflow::active).count(), executions.size(), executions.stream().filter(execution -> failed(text(execution, "status"))).count());
    }

    /** Active workflows come first. Archived ones are no longer in use, so they are left out. */
    static List<Workflow> toWorkflows(List<Map<String, Object>> workflows) {
        return workflows.stream()
                .filter(workflow -> !flag(workflow, "isArchived"))
                .map(workflow -> new Workflow(text(workflow, "name"), flag(workflow, "active"), epochSeconds(text(workflow, "updatedAt"))))
                .sorted(Comparator.comparing((Workflow workflow) -> !workflow.active()).thenComparing(Workflow::name))
                .toList();
    }

    static List<Execution> toExecutions(List<Map<String, Object>> executions, List<Map<String, Object>> workflows) {
        Map<String, String> names = workflows.stream().collect(Collectors.toMap(workflow -> String.valueOf(text(workflow, "id")), workflow -> String.valueOf(text(workflow, "name")), (a, b) -> a));
        return executions.stream()
                .map(execution -> new Execution(names.get(String.valueOf(text(execution, "workflowId"))), text(execution, "status"), text(execution, "mode"),
                        epochSeconds(text(execution, "startedAt")), seconds(text(execution, "startedAt"), text(execution, "stoppedAt"))))
                .toList();
    }

    private static Double seconds(String started, String stopped) {
        try {
            return started == null || stopped == null ? null : Duration.between(OffsetDateTime.parse(started), OffsetDateTime.parse(stopped)).toMillis() / 1000.0;
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
