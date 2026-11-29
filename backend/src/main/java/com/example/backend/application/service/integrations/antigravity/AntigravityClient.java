package com.example.backend.application.service.integrations.antigravity;

import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Calls of the Gemini API that Antigravity agents need: interactions (one turn of an agent) and environments (the
 * sandboxes they work in). The key travels in the x-goog-api-key header, set from the integration's login.
 */
@Component
@RequiredArgsConstructor
public class AntigravityClient {
    static final String SERVICE_NAME = "Gemini API";
    static final String API = "/v1";
    private static final int ENVIRONMENT_PAGE = 100;
    private static final int MAX_ENVIRONMENT_PAGES = 5;
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };

    private final IntegrationHttpClientFactory httpClients;
    private final JsonMapper jsonMapper;

    /** The address without a version, so that both https://generativelanguage.googleapis.com and .../v1 work. */
    static String apiBase(String url) {
        String base = StringUtils.trimTrailingCharacter(url == null ? "" : url.trim(), '/');
        return base.replaceFirst("/v1(beta|alpha)?$", "");
    }

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration, apiBase(integration.getUrl())).build();
    }

    /** The GitHub token an administrator entered next to the API key, or null. It is only ever sent to Google's egress proxy. */
    public String githubToken(Integration integration) {
        String token = httpClients.getCredential(integration, "token");
        return token == null || token.isBlank() ? null : token.trim();
    }

    public void testConnection(Integration integration) {
        call(() -> client(integration).get().uri(API + "/environments?page_size=1").retrieve().body(OBJECT));
    }

    public Map<String, Object> createInteraction(Integration integration, Map<String, Object> body) {
        return call(() -> client(integration).post().uri(API + "/interactions").contentType(MediaType.APPLICATION_JSON)
                .body(body).retrieve().body(OBJECT));
    }

    public Map<String, Object> getInteraction(Integration integration, String id) {
        return call(() -> client(integration).get().uri(API + "/interactions/{id}", id).retrieve().body(OBJECT));
    }

    public void cancelInteraction(Integration integration, String id) {
        call(() -> client(integration).post().uri(API + "/interactions/{id}/cancel", id).contentType(MediaType.APPLICATION_JSON)
                .body(Map.of()).retrieve().toBodilessEntity());
    }

    public Map<String, Object> getEnvironment(Integration integration, String id) {
        return call(() -> client(integration).get().uri(API + "/environments/{id}", id).retrieve().body(OBJECT));
    }

    /** All environments of the key's project, both cloud sandboxes and connected computers, up to a sensible limit. */
    public List<Map<String, Object>> listEnvironments(Integration integration) {
        List<Map<String, Object>> all = new ArrayList<>();
        String token = null;
        for (int page = 0; page < MAX_ENVIRONMENT_PAGES; page++) {
            String pageToken = token;
            Map<String, Object> answer = call(() -> pageToken == null
                    ? client(integration).get().uri(API + "/environments?page_size={size}", ENVIRONMENT_PAGE).retrieve().body(OBJECT)
                    : client(integration).get().uri(API + "/environments?page_size={size}&page_token={token}", ENVIRONMENT_PAGE, pageToken)
                    .retrieve().body(OBJECT));
            all.addAll(children(answer, "environments"));
            token = text(answer, "next_page_token");
            if (token == null || token.isBlank()) break;
        }
        return all;
    }

    public Map<String, Object> createEnvironment(Integration integration, Map<String, Object> body) {
        return call(() -> client(integration).post().uri(API + "/environments").contentType(MediaType.APPLICATION_JSON)
                .body(body).retrieve().body(OBJECT));
    }

    public void deleteEnvironment(Integration integration, String id) {
        call(() -> client(integration).delete().uri(API + "/environments/{id}", id).retrieve().toBodilessEntity());
    }

    private <T> T call(Supplier<T> request) {
        try {
            return request.get();
        } catch (RestClientResponseException e) {
            throw describe(e.getStatusCode().value(), e.getResponseBodyAsString());
        } catch (ResourceAccessException e) {
            throw new IntegrationCallException("Cannot reach the Gemini API. Check the address and the network of the server.",
                    IntegrationCallException.Reason.UNREACHABLE);
        }
    }

    /**
     * Google answers errors as {"error": {"code", "message", "status", "details"}}. A wrong key is a 400 with reason
     * API_KEY_INVALID rather than a 401, so it is recognised by its text.
     */
    IntegrationCallException describe(int status, String body) {
        Map<String, Object> error = Map.of();
        try {
            if (body != null && !body.isBlank()) {
                @SuppressWarnings("unchecked")
                Map<String, Object> parsed = jsonMapper.readValue(body, Map.class);
                error = child(parsed, "error");
            }
        } catch (JacksonException ignored) {
            // Not JSON (a proxy's page): the status alone says enough.
        }
        String message = text(error, "message");
        String googleStatus = text(error, "status");
        String detail = message == null || message.isBlank() ? "" : " " + shorten(message);
        boolean badKey = String.valueOf(body).contains("API_KEY_INVALID") || (message != null && message.contains("API key not valid"));
        if (status == 401 || badKey) {
            return new IntegrationCallException("The Gemini API rejected the API key." + detail, IntegrationCallException.Reason.AUTH);
        }
        if (status == 403) {
            return new IntegrationCallException("The Gemini API does not allow this key to use Antigravity agents." + detail
                    + " Agents need a key of a project with billing enabled.", IntegrationCallException.Reason.FORBIDDEN);
        }
        if (status == 404) {
            return new IntegrationCallException("The Gemini API does not know this item." + detail, IntegrationCallException.Reason.NOT_FOUND);
        }
        if (status == 429) {
            return new IntegrationCallException("The Gemini API quota is used up for now." + detail, IntegrationCallException.Reason.SERVER_ERROR);
        }
        if (status >= 500) {
            return new IntegrationCallException("The Gemini API had an error (" + status + ")." + detail, IntegrationCallException.Reason.SERVER_ERROR);
        }
        String reason = googleStatus == null ? String.valueOf(status) : googleStatus;
        return new IntegrationCallException("The Gemini API refused the request (" + reason + ")." + detail, IntegrationCallException.Reason.BAD_RESPONSE);
    }

    private static String shorten(String text) {
        return text.length() > 300 ? text.substring(0, 300) + "…" : text;
    }
}
