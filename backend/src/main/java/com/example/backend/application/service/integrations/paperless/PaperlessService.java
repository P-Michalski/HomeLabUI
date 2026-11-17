package com.example.backend.application.service.integrations.paperless;

import com.example.backend.application.dto.integrations.paperless.PaperlessDtos.Document;
import com.example.backend.application.dto.integrations.paperless.PaperlessDtos.Overview;
import com.example.backend.application.dto.integrations.paperless.PaperlessDtos.Tag;
import com.example.backend.application.dto.integrations.paperless.PaperlessDtos.Task;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

import java.util.*;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

/**
 * Paperless-ngx: the document inbox, recently added documents and the consumption tasks. Reads the REST API with an
 * API token ("Authorization: Token ..."). No API version is asked for: Paperless 3 accepts only its newest versions,
 * and the fields used here are the same in all of them. Document contents are never read: lists ask for truncated
 * content and drop it.
 */
@Service
@RequiredArgsConstructor
public class PaperlessService {
    private static final String SERVICE_NAME = "Paperless-ngx";
    private static final int LIST_SIZE = 25;
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };

    private final IntegrationHttpClientFactory httpClients;
    private final JsonMapper jsonMapper;

    /** The token, with a "Token " prefix the user may have copied along removed. */
    static String token(String value) {
        String token = Objects.toString(value, "").trim();
        return token.regionMatches(true, 0, "Token ", 0, 6) ? token.substring(6).trim() : token;
    }

    private RestClient client(Integration integration) {
        String token = token(httpClients.getCredential(integration, "headerValue"));
        return httpClients.getRestClientBuilder(integration)
                .defaultHeaders(headers -> headers.set(HttpHeaders.AUTHORIZATION, "Token " + token)).build();
    }

    private Map<String, Object> get(Integration integration, String path, Object... variables) {
        return ApiResponses.getObject(SERVICE_NAME, client(integration), path, variables);
    }

    public void testConnection(Integration integration) {
        get(integration, "/api/statistics/");
    }

    public Overview getOverview(Integration integration) {
        ResponseEntity<Map<String, Object>> response = ApiResponses.guarded(SERVICE_NAME, () ->
                client(integration).get().uri("/api/statistics/").retrieve().toEntity(OBJECT));
        Map<String, Object> stats = Objects.requireNonNullElse(response.getBody(), Map.of());
        return new Overview(response.getHeaders().getFirst("X-Version"), whole(stats, "documents_total"), whole(stats, "documents_inbox"),
                whole(stats, "tag_count"), whole(stats, "correspondent_count"), whole(stats, "document_type_count"));
    }

    /** Documents that still carry an inbox tag, newest first. */
    public List<Document> getInbox(Integration integration) {
        List<Long> inbox = inboxTags(integration);
        if (inbox.isEmpty()) return List.of();
        return documents(integration, "&tags__id__in=" + inbox.stream().map(String::valueOf).collect(Collectors.joining(",")));
    }

    public List<Document> getRecent(Integration integration) {
        return documents(integration, "");
    }

    /**
     * Consumption tasks nobody has dismissed yet, failures first, then the newest. API version 10 (Paperless 3) pages
     * the list and renamed the fields; older versions answer with a plain list. Both are read.
     */
    @SuppressWarnings("unchecked")
    public List<Task> getTasks(Integration integration) {
        Object body = ApiResponses.guarded(SERVICE_NAME, () -> client(integration).get().uri("/api/tasks/?acknowledged=false&page_size=100")
                .retrieve().body(Object.class));
        List<?> tasks = body instanceof Map<?, ?> page && page.get("results") instanceof List<?> results ? results
                : body instanceof List<?> list ? list : List.of();
        return toTasks(tasks.stream().filter(Map.class::isInstance).map(task -> (Map<String, Object>) task).toList());
    }

    /** Takes a document out of the inbox (removes every inbox tag), or dismisses a task from the list. */
    public void runAction(Integration integration, String action, Object id) {
        long target = id(id);
        switch (action) {
            case "remove-from-inbox" -> {
                List<Long> inbox = inboxTags(integration);
                if (inbox.isEmpty()) throw new IllegalStateException("Paperless-ngx has no inbox tag.");
                post(integration, "/api/documents/bulk_edit/", Map.of("documents", List.of(target), "method", "modify_tags",
                        "parameters", Map.of("add_tags", List.of(), "remove_tags", inbox)));
            }
            case "dismiss-task" -> post(integration, "/api/tasks/acknowledge/", Map.of("tasks", List.of(target)));
            default -> throw new IllegalStateException("Unsupported action: " + action);
        }
    }

    /**
     * Sends the body as finished text: streamed bodies go out without a length (chunked), which Paperless (Django)
     * reads as empty and refuses with 400.
     */
    private void post(Integration integration, String path, Map<String, Object> body) {
        String json = jsonMapper.writeValueAsString(body);
        try {
            ApiResponses.guarded(SERVICE_NAME, () -> client(integration).post().uri(path).contentType(MediaType.APPLICATION_JSON)
                    .body(json).retrieve().toBodilessEntity());
        } catch (HttpClientErrorException.BadRequest e) {
            // Paperless answers 400 for a document or task id it does not know.
            throw new IllegalStateException("Paperless-ngx has no such document or task any more.");
        }
    }

    static long id(Object id) {
        try {
            long value = Long.parseLong(String.valueOf(id));
            if (value > 0) return value;
        } catch (NumberFormatException e) {
            // Refused below.
        }
        throw new IllegalStateException("That is not a Paperless-ngx document or task.");
    }

    /** The inbox tags: inbox_tags in current versions, inbox_tag (one) in older ones. */
    private List<Long> inboxTags(Integration integration) {
        Map<String, Object> stats = get(integration, "/api/statistics/");
        if (stats.get("inbox_tags") instanceof List<?> tags) {
            return tags.stream().filter(Number.class::isInstance).map(tag -> ((Number) tag).longValue()).toList();
        }
        return stats.get("inbox_tag") instanceof Number tag ? List.of(tag.longValue()) : List.of();
    }

    private List<Document> documents(Integration integration, String filter) {
        Map<String, Object> page = get(integration, "/api/documents/?ordering=-added&page_size=" + LIST_SIZE + "&truncate_content=true" + filter);
        return toDocuments(children(page, "results"), names(integration, "/api/correspondents/"), tags(integration), names(integration, "/api/document_types/"));
    }

    private Map<Long, String> names(Integration integration, String path) {
        return children(get(integration, path + "?page_size=10000"), "results").stream()
                .collect(Collectors.toMap(item -> whole(item, "id"), item -> Objects.toString(text(item, "name"), ""), (a, b) -> a));
    }

    private Map<Long, Tag> tags(Integration integration) {
        return children(get(integration, "/api/tags/?page_size=10000"), "results").stream()
                .collect(Collectors.toMap(tag -> whole(tag, "id"), tag -> new Tag(text(tag, "name"), text(tag, "color")), (a, b) -> a));
    }

    static List<Document> toDocuments(List<Map<String, Object>> documents, Map<Long, String> correspondents, Map<Long, Tag> tags,
                                      Map<Long, String> types) {
        return documents.stream().map(document -> new Document(whole(document, "id"), text(document, "title"),
                        nameOf(correspondents, document.get("correspondent")), nameOf(types, document.get("document_type")),
                        document.get("tags") instanceof List<?> ids ? ids.stream().filter(Number.class::isInstance)
                                .map(tag -> tags.get(((Number) tag).longValue())).filter(Objects::nonNull).toList() : List.of(),
                        Objects.requireNonNullElse(text(document, "created_date"), text(document, "created")),
                        ApiResponses.epochSeconds(text(document, "added")),
                        document.get("page_count") instanceof Number pages ? pages.intValue() : null))
                .toList();
    }

    private static String nameOf(Map<Long, String> names, Object id) {
        return id instanceof Number number ? names.get(number.longValue()) : null;
    }

    static List<Task> toTasks(List<Map<String, Object>> tasks) {
        return tasks.stream()
                .filter(task -> "consume_file".equals(Objects.requireNonNullElse(text(task, "task_type"), Objects.toString(text(task, "task_name"), "consume_file"))))
                .map(task -> new Task(whole(task, "id"),
                        Objects.requireNonNullElse(text(task, "task_file_name"), Objects.toString(text(child(task, "input_data"), "filename"), "")),
                        Objects.toString(text(task, "status"), "").toUpperCase(Locale.ROOT),
                        shorten(Objects.requireNonNullElse(text(task, "result"), Objects.toString(text(child(task, "result_data"), "error_message"), ""))),
                        ApiResponses.epochSeconds(text(task, "date_created")), ApiResponses.epochSeconds(text(task, "date_done")),
                        relatedDocument(task)))
                .sorted(Comparator.comparing((Task task) -> !"FAILURE".equals(task.status()))
                        .thenComparing(Task::created, Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(50)
                .toList();
    }

    private static Long relatedDocument(Map<String, Object> task) {
        if (task.get("related_document") instanceof Number document) return document.longValue();
        return task.get("related_document_ids") instanceof List<?> ids && !ids.isEmpty() && ids.get(0) instanceof Number first ? first.longValue() : null;
    }

    private static String shorten(String result) {
        if (result == null || result.isBlank()) return null;
        String line = result.strip();
        return line.length() > 300 ? line.substring(0, 300) + "…" : line;
    }
}
