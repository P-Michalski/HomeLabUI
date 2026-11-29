package com.example.backend.application.service.integrations.antigravity;

import com.example.backend.application.dto.integrations.antigravity.AntigravityDtos.Activity;
import com.example.backend.application.dto.integrations.antigravity.AntigravityDtos.Environment;
import com.example.backend.application.dto.integrations.antigravity.AntigravityDtos.LocalProject;
import com.example.backend.application.service.integrations.antigravity.AntigravityService.Steps;
import com.example.backend.application.service.integrations.antigravity.AntigravityService.TaskRequest;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.domain.integrations.antigravity.AntigravityTask;
import com.example.backend.domain.integrations.antigravity.AntigravityTask.Location;
import com.example.backend.domain.integrations.antigravity.AntigravityTask.Review;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/** Request and answer shapes follow the Gemini API Interactions and Environments resources (google-genai 3.6). */
class AntigravityServiceTest {
    private static final Instant NOW = Instant.parse("2026-11-29T12:00:00Z");

    private static Map<String, Object> params(Object... pairs) {
        Map<String, Object> params = new HashMap<>();
        for (int i = 0; i < pairs.length; i += 2) params.put((String) pairs[i], pairs[i + 1]);
        return params;
    }

    private static Map<String, Object> text(String text) {
        return Map.of("type", "text", "text", text);
    }

    private static AntigravityTask task() {
        return AntigravityTask.builder()
                .id(UUID.randomUUID()).integrationId(UUID.randomUUID()).title("Fix login").prompt("Fix the login page")
                .instructions("Work carefully.").location(Location.CLOUD).repository("acme/app").agent(AntigravityService.DEFAULT_AGENT)
                .interactionId("v1_abc").status("queued").createdAt(NOW).updatedAt(NOW).build();
    }

    @Test
    void acceptsRepositoriesAsOwnerAndNameOrAsGithubAddresses() {
        assertEquals("acme/app", AntigravityService.repository("acme/app"));
        assertEquals("acme/app", AntigravityService.repository("https://github.com/acme/app.git"));
        assertEquals("acme/my.app", AntigravityService.repository(" github.com/acme/my.app/ "));
        assertThrows(IllegalStateException.class, () -> AntigravityService.repository("https://gitlab.com/acme/app"));
        assertThrows(IllegalStateException.class, () -> AntigravityService.repository("acme"));
        assertThrows(IllegalStateException.class, () -> AntigravityService.repository(""));
    }

    @Test
    void checksWhatTheFormSends() {
        TaskRequest cloud = TaskRequest.from(params("prompt", "Add a dark mode\nUse CSS variables", "repository", "acme/app",
                "branch", "main", "model", "gemini-3.6-flash", "maxTotalTokens", "500000", "openPullRequest", true));
        assertEquals("Add a dark mode", cloud.title());
        assertEquals(Location.CLOUD, cloud.location());
        assertEquals(500_000L, cloud.maxTotalTokens());
        assertTrue(cloud.openPullRequest());
        assertEquals(AntigravityService.DEFAULT_AGENT, cloud.agent());

        TaskRequest local = TaskRequest.from(params("prompt", "Tidy up", "location", "LOCAL", "environmentId", "environments/env_42",
                "openPullRequest", true));
        assertEquals("env_42", local.environmentId());
        assertFalse(local.openPullRequest(), "pull requests are only made from cloud sandboxes");

        assertThrows(IllegalStateException.class, () -> TaskRequest.from(params("prompt", " ")));
        assertThrows(IllegalStateException.class, () -> TaskRequest.from(params("prompt", "x")), "a cloud task needs a repository");
        assertThrows(IllegalStateException.class, () -> TaskRequest.from(params("prompt", "x", "location", "LOCAL")));
        assertThrows(IllegalStateException.class, () -> TaskRequest.from(params("prompt", "x", "repository", "a/b", "branch", "../etc")));
        assertThrows(IllegalStateException.class, () -> TaskRequest.from(params("prompt", "x", "repository", "a/b", "model", "Gemini 3!")));
        assertThrows(IllegalStateException.class, () -> TaskRequest.from(params("prompt", "x", "repository", "a/b", "maxTotalTokens", 50)));
        assertThrows(IllegalStateException.class, () -> TaskRequest.from(params("prompt", "x", "repository", "a/b",
                "network", "none", "openPullRequest", true)));
    }

    @Test
    void startsACloudTaskInTheBackgroundWithTheRepositoryAndGithubBehindTheEgressProxy() {
        TaskRequest request = TaskRequest.from(params("prompt", "Add a dark mode", "repository", "acme/app", "branch", "develop",
                "model", "gemini-3.6-flash", "openPullRequest", true));
        String instructions = AntigravityService.systemInstruction(request, true);
        Map<String, Object> body = AntigravityService.firstTurn(request, instructions, AntigravityService.environment(request, "ghp_secret"));

        assertEquals("antigravity-preview-09-2026", body.get("agent"));
        assertEquals("Add a dark mode", body.get("input"));
        assertEquals(true, body.get("background"));
        assertEquals(true, body.get("store"));
        assertEquals(Map.of("type", "antigravity", "model", "gemini-3.6-flash"), body.get("agent_config"));
        assertTrue(instructions.contains("acme/app"));
        assertTrue(instructions.contains("pull request against develop"));

        @SuppressWarnings("unchecked")
        Map<String, Object> environment = (Map<String, Object>) body.get("environment");
        assertEquals("remote", environment.get("type"));
        assertEquals(List.of(Map.of("type", "repository", "source", "https://github.com/acme/app")), environment.get("sources"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> allowlist = (List<Map<String, Object>>) ((Map<String, Object>) environment.get("network")).get("allowlist");
        String basic = Base64.getEncoder().encodeToString("x-access-token:ghp_secret".getBytes(StandardCharsets.UTF_8));
        assertEquals(Map.of("domain", "github.com", "transform", Map.of("Authorization", "Basic " + basic)), allowlist.get(0));
        assertEquals(Map.of("domain", "api.github.com", "transform", Map.of("Authorization", "Bearer ghp_secret")), allowlist.get(1));
        assertEquals(Map.of("domain", "*"), allowlist.get(allowlist.size() - 1), "open network ends with the catch-all rule");
        assertFalse(instructions.contains("ghp_secret"), "the token never reaches the agent");
    }

    @Test
    void limitsTheNetworkWhenAsked() {
        assertEquals("disabled", AntigravityService.network("none", "ghp_x"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> github = (List<Map<String, Object>>) ((Map<String, Object>) AntigravityService.network("github", null)).get("allowlist");
        assertTrue(github.stream().noneMatch(rule -> "*".equals(rule.get("domain"))));
        assertEquals(Map.of("domain", "github.com"), github.get(0));
    }

    @Test
    void sendsALocalTaskToTheConnectedComputer() {
        TaskRequest request = TaskRequest.from(params("prompt", "Tidy up", "location", "LOCAL", "environmentId", "env_42"))
                .withLocalProject("HomeLabUI", "/home/me/HomeLabUI");
        String instructions = AntigravityService.systemInstruction(request, false);
        Map<String, Object> body = AntigravityService.firstTurn(request, instructions, AntigravityService.environment(request, "ghp_x"));
        assertEquals("env_42", body.get("environment"));
        assertEquals(Map.of("type", "antigravity"), body.get("agent_config"));
        assertTrue(instructions.contains("\"HomeLabUI\" in the folder /home/me/HomeLabUI"));
    }

    @Test
    void continuesTheConversationInTheSameSandbox() {
        AntigravityTask task = task();
        task.setEnvironmentId("env_7");
        task.setModel("gemini-3.5-flash-lite");
        Map<String, Object> body = AntigravityService.nextTurn(task, "Also add a test");
        assertEquals("v1_abc", body.get("previous_interaction_id"));
        assertEquals("env_7", body.get("environment"));
        assertEquals("Work carefully.", body.get("system_instruction"));
        assertEquals(Map.of("type", "antigravity", "model", "gemini-3.5-flash-lite"), body.get("agent_config"));
    }

    @Test
    void readsTheStepsOfTheAgent() {
        Steps steps = AntigravityService.readSteps(List.of(
                Map.of("type", "user_input", "content", List.of(text("Fix the login page"))),
                Map.of("type", "thought", "summary", List.of(text("Looking at the login form"))),
                Map.of("type", "function_call", "id", "0", "name", "list_dir", "arguments", Map.of("DirectoryPath", "src")),
                Map.of("type", "function_call", "id", "1", "name", "view_file", "arguments", Map.of("AbsolutePath", "src/login.ts")),
                Map.of("type", "function_call", "id", "2", "name", "replace_file_content", "arguments",
                        Map.of("TargetFile", "src/login.ts", "ReplacementContent", "...")),
                Map.of("type", "function_call", "id", "3", "name", "run_command", "arguments", Map.of("CommandLine", "npm test\n--watch=false")),
                Map.of("type", "function_result", "call_id", "3", "name", "run_command", "is_error", true, "result", "1 failed"),
                Map.of("type", "function_call", "id", "4", "name", "write_to_file", "arguments", Map.of("target_file", "src/login.spec.ts")),
                Map.of("type", "code_execution_call", "id", "5", "arguments", Map.of("code", "ls -la", "language", "bash")),
                Map.of("type", "model_output", "content", List.of(text("Fixed the form.\nPR: https://github.com/acme/app/pull/12")))));

        assertEquals(List.of(
                new Activity("input", "Fix the login page", false),
                new Activity("thought", "Looking at the login form", false),
                new Activity("read", "src", false),
                new Activity("read", "src/login.ts", false),
                new Activity("edit", "src/login.ts", false),
                new Activity("command", "npm test", false),
                new Activity("tool", "run_command failed", true),
                new Activity("edit", "src/login.spec.ts", false),
                new Activity("command", "ls -la", false)), steps.activity());
        assertEquals(List.of("src/login.ts", "src/login.spec.ts"), steps.files());
        assertEquals("Fixed the form.\nPR: https://github.com/acme/app/pull/12", steps.output());
        assertNull(steps.error());
    }

    @Test
    void appliesAFinishedInteraction() {
        AntigravityTask task = task();
        task.setTokensBefore(1000);
        Map<String, Object> interaction = new HashMap<>();
        interaction.put("id", "v1_abc");
        interaction.put("status", "completed");
        interaction.put("environment_id", "environments/env_9");
        interaction.put("usage", Map.of("total_tokens", 2500));
        interaction.put("steps", List.of(
                Map.of("type", "function_call", "id", "1", "name", "edit_file", "arguments", Map.of("path", "README.md")),
                Map.of("type", "model_output", "content", List.of(text("Done: https://github.com/acme/app/pull/3")))));

        AntigravityService.apply(task, interaction, NOW);

        assertEquals("completed", task.getStatus());
        assertEquals("env_9", task.getEnvironmentId());
        assertEquals(3500L, task.getTotalTokens());
        assertEquals(List.of("README.md"), task.getFiles());
        assertEquals("https://github.com/acme/app/pull/3", task.getPullRequestUrl());
        assertEquals(NOW, task.getFinishedAt());
        assertEquals("REVIEW", AntigravityService.toTask(task).state());
    }

    @Test
    void keepsTheErrorOfAFailedInteraction() {
        AntigravityTask task = task();
        AntigravityService.apply(task, Map.of("id", "v1_abc", "status", "failed",
                "errors", List.of(Map.of("code", "sandbox", "message", "The sandbox could not start"))), NOW);
        assertEquals("The sandbox could not start", task.getError());
        assertEquals("FAILED", AntigravityService.state(task.getStatus(), task.getReview()));
    }

    @Test
    void namesStatesForTheUser() {
        assertEquals("QUEUED", AntigravityService.state("queued", Review.PENDING));
        assertEquals("RUNNING", AntigravityService.state("in_progress", Review.PENDING));
        assertEquals("NEEDS_INPUT", AntigravityService.state("requires_action", Review.PENDING));
        assertEquals("STOPPED", AntigravityService.state("budget_exceeded", Review.PENDING));
        assertEquals("ACCEPTED", AntigravityService.state("completed", Review.ACCEPTED));
        assertEquals("REJECTED", AntigravityService.state("failed", Review.REJECTED));
        assertEquals("CANCELLED", AntigravityService.state("cancelled", Review.PENDING));
        assertEquals("RUNNING", AntigravityService.state("something_new", Review.PENDING));
    }

    @Test
    void readsEnvironmentsWithTheirInt64Counts() {
        Map<String, Object> local = Map.of("id", "env_1", "mode", "self_hosted", "status", "active", "created", "2026-11-20T10:00:00Z",
                "custom_config", Map.of("homelabui_name", "HomeLabUI", "homelabui_path", "/srv/homelabui"));
        Map<String, Object> cloud = Map.of("id", "env_2", "mode", "on_demand", "status", "expired", "file_count", "42", "size_bytes", "1024");

        assertEquals(new LocalProject("env_1", "HomeLabUI", "/srv/homelabui", "active", 1795168800L, null), AntigravityService.toLocalProject(local));
        assertEquals(new Environment("env_2", "CLOUD", "Fix login", "expired", 42L, 1024L, null, null), AntigravityService.toEnvironment(cloud, "Fix login"));
        assertEquals("env_3", AntigravityService.toLocalProject(Map.of("id", "env_3", "mode", "self_hosted")).name(),
                "a computer connected with the CLI alone is shown by its id");
    }

    @Test
    void connectCommandKeepsTheProjectKeyOutOfTheCommandLine() {
        String command = AntigravityService.connectCommand("/home/me/project");
        assertTrue(command.startsWith("env -u GEMINI_API_KEY gemini-api environments connect"));
        assertTrue(command.contains("--environment-key \"$GEMINI_ENVIRONMENT_KEY\""));
        assertTrue(command.contains("--root-dir \"/home/me/project\""));
        assertTrue(command.contains("--workdir \"/home/me/project\""));
    }

    @Test
    void explainsGoogleErrors() {
        AntigravityClient client = new AntigravityClient(null, JsonMapper.builder().build());
        IntegrationCallException badKey = client.describe(400, """
                {"error": {"code": 400, "message": "API key not valid. Please pass a valid API key.", "status": "INVALID_ARGUMENT",
                 "details": [{"reason": "API_KEY_INVALID"}]}}""");
        assertEquals(IntegrationCallException.Reason.AUTH, badKey.getReason());
        assertEquals(IntegrationCallException.Reason.NOT_FOUND, client.describe(404, "{}").getReason());
        IntegrationCallException invalid = client.describe(400, "{\"error\": {\"message\": \"Unknown agent\", \"status\": \"INVALID_ARGUMENT\"}}");
        assertEquals("The Gemini API refused the request (INVALID_ARGUMENT). Unknown agent", invalid.getMessage());
        assertEquals(IntegrationCallException.Reason.SERVER_ERROR, client.describe(503, "<html>").getReason());
    }

    @Test
    void acceptsTheAddressWithOrWithoutTheApiVersion() {
        assertEquals("https://generativelanguage.googleapis.com", AntigravityClient.apiBase("https://generativelanguage.googleapis.com/"));
        assertEquals("https://generativelanguage.googleapis.com", AntigravityClient.apiBase("https://generativelanguage.googleapis.com/v1beta"));
        assertEquals("https://generativelanguage.googleapis.com", AntigravityClient.apiBase("https://generativelanguage.googleapis.com/v1"));
    }
}
