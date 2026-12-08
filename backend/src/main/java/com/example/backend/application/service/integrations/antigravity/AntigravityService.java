package com.example.backend.application.service.integrations.antigravity;

import com.example.backend.application.dto.integrations.antigravity.AntigravityDtos.Activity;
import com.example.backend.application.dto.integrations.antigravity.AntigravityDtos.Environment;
import com.example.backend.application.dto.integrations.antigravity.AntigravityDtos.LocalProject;
import com.example.backend.application.dto.integrations.antigravity.AntigravityDtos.LocalProjectCreated;
import com.example.backend.application.dto.integrations.antigravity.AntigravityDtos.NewTaskForm;
import com.example.backend.application.dto.integrations.antigravity.AntigravityDtos.Option;
import com.example.backend.application.dto.integrations.antigravity.AntigravityDtos.Overview;
import com.example.backend.application.dto.integrations.antigravity.AntigravityDtos.Task;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.domain.integrations.antigravity.AntigravityTask;
import com.example.backend.domain.integrations.antigravity.AntigravityTask.Location;
import com.example.backend.domain.integrations.antigravity.AntigravityTask.Review;
import com.example.backend.domain.integrations.antigravity.AntigravityTaskRepository;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Tasks for Google Antigravity agents. A task is one conversation with the agent: the first interaction starts it in
 * a sandbox (a cloud environment with a GitHub repository, or a connected computer), each reply continues it in the
 * same sandbox. Interactions run in the background; the widgets read their state again while they are running.
 */
@Service
@RequiredArgsConstructor
public class AntigravityService {
    static final String DEFAULT_AGENT = "antigravity-preview-09-2026";
    static final List<Option> AGENTS = List.of(new Option(DEFAULT_AGENT, "Antigravity (09-2026)"));
    /** Empty means the agent's own default, so tasks keep working when Google changes the list. */
    static final List<Option> MODELS = List.of(
            new Option("", "Agent default"),
            new Option("gemini-3.8-flash", "Gemini 3.8 Flash"),
            new Option("gemini-3.6-flash", "Gemini 3.6 Flash"),
            new Option("gemini-3.5-flash-lite", "Gemini 3.5 Flash-Lite"));

    /** Interactions that will not change any more. */
    static final Set<String> FINISHED = Set.of("completed", "failed", "cancelled", "incomplete", "budget_exceeded");
    /** Interactions that wait for the user and do not change on their own. */
    static final Set<String> WAITING = Set.of("requires_action", "idle", "requires_continuation");

    static final String NAME_KEY = "homelabui_name";
    static final String PATH_KEY = "homelabui_path";

    private static final Pattern REPOSITORY = Pattern.compile("[A-Za-z0-9_.-]{1,100}/[A-Za-z0-9_.-]{1,100}");
    private static final Pattern BRANCH = Pattern.compile("[A-Za-z0-9._/-]{1,200}");
    private static final Pattern NAME = Pattern.compile("[a-z0-9][a-z0-9.-]{0,99}");
    private static final Pattern ID = Pattern.compile("[A-Za-z0-9_.-]{1,200}");
    private static final Pattern PULL_REQUEST = Pattern.compile("https://github\\.com/[\\w.-]+/[\\w.-]+/pull/\\d+");
    private static final int MAX_PROMPT = 20_000;
    private static final int MAX_INSTRUCTIONS = 4_000;
    private static final int MAX_OUTPUT = 20_000;
    private static final int MAX_ACTIVITY = 40;
    private static final int MAX_FILES = 100;
    private static final int MAX_REFRESHES = 20;
    private static final long MIN_TOKENS = 10_000;
    private static final long MAX_TOKENS = 20_000_000;
    /** A running task is asked about at most this often, however many widgets show it. */
    private static final Duration CHECK_EVERY = Duration.ofSeconds(10);

    private final AntigravityClient client;
    private final AntigravityTaskRepository tasks;
    private final Map<UUID, Instant> lastChecked = new ConcurrentHashMap<>();

    public void testConnection(Integration integration) {
        client.testConnection(integration);
    }

    // ---- Widgets ----

    public Overview getOverview(Integration integration) {
        List<AntigravityTask> all = refreshed(integration);
        List<Map<String, Object>> environments = client.listEnvironments(integration);
        long local = environments.stream().filter(AntigravityService::isLocal).count();
        Instant monthAgo = Instant.now().minus(Duration.ofDays(30));
        long tokens = all.stream().filter(task -> task.getCreatedAt().isAfter(monthAgo))
                .mapToLong(task -> task.getTotalTokens() == null ? 0 : task.getTotalTokens()).sum();
        return new Overview(count(all, "RUNNING", "QUEUED"), count(all, "NEEDS_INPUT"), count(all, "REVIEW", "STOPPED"),
                count(all, "FAILED"), count(all, "ACCEPTED"), local, environments.size() - local, tokens, DEFAULT_AGENT);
    }

    public NewTaskForm getNewTaskForm(Integration integration) {
        List<LocalProject> projects = client.listEnvironments(integration).stream()
                .filter(AntigravityService::isLocal).map(AntigravityService::toLocalProject).toList();
        List<String> repositories = tasks.findTop100ByIntegrationIdOrderByCreatedAtDesc(integration.getId()).stream()
                .map(AntigravityTask::getRepository).filter(repository -> repository != null && !repository.isBlank())
                .distinct().limit(10).toList();
        return new NewTaskForm(DEFAULT_AGENT, AGENTS, "", MODELS, projects, client.githubToken(integration) != null, repositories);
    }

    public List<Task> getTasks(Integration integration) {
        return refreshed(integration).stream().map(AntigravityService::toTask).toList();
    }

    /** Tasks that wait for the user: finished work to review, stopped work and questions of the agent. */
    public List<Task> getReview(Integration integration) {
        return getTasks(integration).stream()
                .filter(task -> Set.of("REVIEW", "STOPPED", "NEEDS_INPUT").contains(task.state()))
                .toList();
    }

    public List<Environment> getEnvironments(Integration integration) {
        Map<String, String> titles = new LinkedHashMap<>();
        tasks.findTop100ByIntegrationIdOrderByCreatedAtDesc(integration.getId()).forEach(task -> {
            if (task.getEnvironmentId() != null) titles.putIfAbsent(bareId(task.getEnvironmentId()), task.getTitle());
        });
        return client.listEnvironments(integration).stream()
                .map(environment -> toEnvironment(environment, titles.get(bareId(text(environment, "id")))))
                .toList();
    }

    // ---- Actions ----

    public void createTask(Integration integration, Map<String, Object> params) {
        TaskRequest request = TaskRequest.from(params == null ? Map.of() : params);
        String localName = null;
        if (request.location() == Location.LOCAL) {
            Map<String, Object> environment = client.getEnvironment(integration, request.environmentId());
            if (!isLocal(environment)) {
                throw new IllegalStateException("That environment is not a connected computer.");
            }
            localName = toLocalProject(environment).name();
            request = request.withLocalProject(localName, text(child(environment, "custom_config"), PATH_KEY));
        }
        String githubToken = client.githubToken(integration);
        if (request.openPullRequest() && githubToken == null) {
            throw new IllegalStateException("Pull requests need a GitHub token in the integration settings.");
        }
        String instructions = systemInstruction(request, githubToken != null);
        Map<String, Object> answer = client.createInteraction(integration,
                firstTurn(request, instructions, environment(request, githubToken)));
        Instant now = Instant.now();
        AntigravityTask task = AntigravityTask.builder()
                .id(UUID.randomUUID())
                .integrationId(integration.getId())
                .title(request.title())
                .prompt(request.prompt())
                .instructions(instructions)
                .location(request.location())
                .repository(request.repository())
                .branch(request.branch())
                .localProject(localName)
                .environmentId(request.location() == Location.LOCAL ? request.environmentId() : null)
                .agent(request.agent())
                .model(request.model())
                .interactionId(requireId(answer))
                .status("queued")
                .createdBy(currentUsername())
                .createdAt(now)
                .updatedAt(now)
                .build();
        apply(task, answer, now);
        tasks.save(task);
        lastChecked.put(task.getId(), now);
    }

    /** Answers the agent's question, asks for changes, or lets stopped work go on, in the same sandbox. */
    public void reply(Integration integration, Map<String, Object> params) {
        AntigravityTask task = task(integration, params);
        String message = text(params, "message");
        if (message == null || message.isBlank()) throw new IllegalStateException("Write what the agent should do.");
        if (message.length() > MAX_PROMPT) throw new IllegalStateException("The message is too long.");
        if (!FINISHED.contains(task.getStatus()) && !WAITING.contains(task.getStatus())) {
            throw new IllegalStateException("The agent is still working on this task.");
        }
        if (task.getEnvironmentId() == null) {
            throw new IllegalStateException("The sandbox of this task is not known, so the conversation cannot go on.");
        }
        Map<String, Object> answer = client.createInteraction(integration, nextTurn(task, message.trim()));
        Instant now = Instant.now();
        task.setTokensBefore(task.getTotalTokens() == null ? task.getTokensBefore() : task.getTotalTokens());
        task.setInteractionId(requireId(answer));
        task.setStatus("queued");
        task.setReview(Review.PENDING);
        task.setTurns(task.getTurns() + 1);
        task.setError(null);
        task.setFinishedAt(null);
        task.setOutput(null);
        task.setActivity(List.of(Map.of("kind", "input", "text", shorten(message.trim(), 300), "error", false)));
        apply(task, answer, now);
        tasks.save(task);
        lastChecked.put(task.getId(), now);
    }

    public void cancel(Integration integration, Map<String, Object> params) {
        AntigravityTask task = task(integration, params);
        if (FINISHED.contains(task.getStatus())) return;
        client.cancelInteraction(integration, bareId(task.getInteractionId()));
        task.setStatus("cancelled");
        task.setFinishedAt(Instant.now());
        task.setUpdatedAt(Instant.now());
        tasks.save(task);
    }

    public void review(Integration integration, Map<String, Object> params, Review review) {
        AntigravityTask task = task(integration, params);
        if (!FINISHED.contains(task.getStatus())) {
            throw new IllegalStateException("Only finished tasks can be accepted or rejected.");
        }
        task.setReview(review);
        task.setUpdatedAt(Instant.now());
        tasks.save(task);
    }

    /** Takes the task off the list. A cloud sandbox goes with it; a connected computer stays, as other tasks use it. */
    public void remove(Integration integration, Map<String, Object> params) {
        AntigravityTask task = task(integration, params);
        if (!FINISHED.contains(task.getStatus()) && !WAITING.contains(task.getStatus())) {
            throw new IllegalStateException("Stop the task before removing it.");
        }
        if (task.getLocation() == Location.CLOUD && task.getEnvironmentId() != null) {
            try {
                client.deleteEnvironment(integration, bareId(task.getEnvironmentId()));
            } catch (IntegrationCallException e) {
                if (e.getReason() != IntegrationCallException.Reason.NOT_FOUND) throw e;
            }
        }
        tasks.delete(task);
        lastChecked.remove(task.getId());
    }

    public void deleteEnvironment(Integration integration, Map<String, Object> params) {
        String id = text(params == null ? Map.of() : params, "id");
        if (id == null || !ID.matcher(bareId(id)).matches()) throw new IllegalStateException("Choose an environment.");
        client.deleteEnvironment(integration, bareId(id));
    }

    /**
     * Registers a computer for local tasks: a self-hosted environment whose worker runs on that computer. The name and
     * folder are kept in the environment's custom configuration, which the Gemini API passes to the worker untouched.
     */
    public LocalProjectCreated createLocalProject(Integration integration, String name, String path) {
        String cleanName = name == null ? "" : name.trim();
        String cleanPath = path == null ? "" : path.trim();
        if (cleanName.isEmpty() || cleanName.length() > 100) throw new IllegalStateException("Give the project a name of up to 100 characters.");
        if (cleanPath.isEmpty() || cleanPath.length() > 500 || cleanPath.contains("\"") || cleanPath.contains("\n")) {
            throw new IllegalStateException("Give the folder of the project on that computer.");
        }
        Map<String, Object> answer = client.createEnvironment(integration,
                Map.of("mode", "self_hosted", "custom_config", Map.of(NAME_KEY, cleanName, PATH_KEY, cleanPath)));
        String id = requireText(answer, "id");
        String key = requireText(answer, "environment_key");
        return new LocalProjectCreated(bareId(id), cleanName, cleanPath, key, connectCommand(cleanPath));
    }

    static String connectCommand(String path) {
        return "env -u GEMINI_API_KEY gemini-api environments connect \\\n"
                + "  --environment-key \"$GEMINI_ENVIRONMENT_KEY\" \\\n"
                + "  --root-dir \"" + path + "\" \\\n"
                + "  --workdir \"" + path + "\"";
    }

    // ---- Reading the state of running tasks ----

    private List<AntigravityTask> refreshed(Integration integration) {
        List<AntigravityTask> all = tasks.findTop100ByIntegrationIdOrderByCreatedAtDesc(integration.getId());
        Instant now = Instant.now();
        int asked = 0;
        for (AntigravityTask task : all) {
            if (FINISHED.contains(task.getStatus()) || WAITING.contains(task.getStatus()) || asked >= MAX_REFRESHES) continue;
            Instant checked = lastChecked.get(task.getId());
            if (checked != null && checked.plus(CHECK_EVERY).isAfter(now)) continue;
            asked++;
            lastChecked.put(task.getId(), now);
            try {
                apply(task, client.getInteraction(integration, bareId(task.getInteractionId())), now);
            } catch (IntegrationCallException e) {
                if (e.getReason() != IntegrationCallException.Reason.NOT_FOUND) throw e;
                task.setStatus("failed");
                task.setError("The Gemini API no longer has this interaction.");
                task.setFinishedAt(now);
                task.setUpdatedAt(now);
            }
            tasks.save(task);
        }
        return all;
    }

    /** Copies what an interaction says into the task: its status, the sandbox, the tokens, the steps and the answer. */
    static void apply(AntigravityTask task, Map<String, Object> interaction, Instant now) {
        String status = text(interaction, "status");
        if (status != null && !status.isBlank()) task.setStatus(status.toLowerCase(Locale.ROOT));
        String environment = text(interaction, "environment_id");
        if (environment != null && !environment.isBlank()) task.setEnvironmentId(bareId(environment));
        Object total = child(interaction, "usage").get("total_tokens");
        if (total instanceof Number number) task.setTotalTokens(task.getTokensBefore() + number.longValue());

        List<Map<String, Object>> steps = children(interaction, "steps");
        if (!steps.isEmpty()) {
            Steps read = readSteps(steps);
            // The log shows the newest turn; the files and the answer are what the reviewer needs from earlier ones.
            task.setActivity(read.activity().stream()
                    .map(step -> Map.<String, Object>of("kind", step.kind(), "text", step.text(), "error", step.error()))
                    .toList());
            Set<String> files = new LinkedHashSet<>(task.getFiles() == null ? List.of() : task.getFiles());
            files.addAll(read.files());
            task.setFiles(files.stream().limit(MAX_FILES).toList());
            if (read.output() != null) {
                task.setOutput(shorten(read.output(), MAX_OUTPUT));
                String pullRequest = pullRequest(read.output());
                if (pullRequest != null) task.setPullRequestUrl(pullRequest);
            }
            if (read.error() != null) task.setError(shorten(read.error(), 1000));
        }
        List<Map<String, Object>> errors = children(interaction, "errors");
        if (!errors.isEmpty()) {
            String message = text(errors.get(0), "message");
            if (message != null) task.setError(shorten(message, 1000));
        }
        if (FINISHED.contains(task.getStatus()) && task.getFinishedAt() == null) task.setFinishedAt(now);
        task.setUpdatedAt(now);
    }

    record Steps(List<Activity> activity, List<String> files, String output, String error) {
    }

    /**
     * Turns the agent's steps into a short log. The agent's tools are ordinary function calls whose argument names
     * changed between versions (TargetFile, path, file_path, ...), so files and commands are found by several names.
     */
    static Steps readSteps(List<Map<String, Object>> steps) {
        List<Activity> activity = new ArrayList<>();
        Set<String> files = new LinkedHashSet<>();
        StringBuilder output = new StringBuilder();
        String error = null;
        for (Map<String, Object> step : steps) {
            String type = String.valueOf(text(step, "type"));
            Map<String, Object> arguments = child(step, "arguments");
            switch (type) {
                case "user_input" -> {
                    output.setLength(0);
                    String text = contentText(children(step, "content"));
                    if (!text.isBlank()) activity.add(new Activity("input", shorten(text, 300), false));
                }
                case "thought" -> {
                    String text = contentText(children(step, "summary"));
                    if (!text.isBlank()) activity.add(new Activity("thought", shorten(text, 300), false));
                }
                case "model_output" -> {
                    String text = contentText(children(step, "content"));
                    if (!text.isBlank()) {
                        if (!output.isEmpty()) output.append("\n\n");
                        output.append(text.trim());
                    }
                    String failure = text(child(step, "error"), "message");
                    if (failure != null) error = failure;
                }
                case "function_call", "mcp_server_tool_call" -> {
                    Activity call = toolCall(String.valueOf(text(step, "name")), arguments);
                    activity.add(call);
                    if ("edit".equals(call.kind())) files.add(call.text());
                }
                case "code_execution_call" -> {
                    String code = text(arguments, "code");
                    activity.add(new Activity("command", shorten(firstLine(code), 200), false));
                }
                case "function_result", "code_execution_result", "mcp_server_tool_result" -> {
                    if (flag(step, "is_error")) {
                        String name = text(step, "name");
                        activity.add(new Activity("tool", (name == null ? "A step" : name) + " failed", true));
                    }
                }
                case "google_search_call" -> activity.add(new Activity("search", "Searched the web", false));
                case "url_context_call" -> activity.add(new Activity("read", "Read a web page", false));
                default -> {
                    // Results of searches and other tools say nothing the log needs.
                }
            }
        }
        List<Activity> newest = activity.size() > MAX_ACTIVITY ? activity.subList(activity.size() - MAX_ACTIVITY, activity.size()) : activity;
        return new Steps(List.copyOf(newest), List.copyOf(files), output.isEmpty() ? null : output.toString(), error);
    }

    private static final List<String> FILE_ARGUMENTS = List.of("targetfile", "absolutepath", "filepath", "path", "file", "filename", "directorypath", "dirpath");
    private static final List<String> COMMAND_ARGUMENTS = List.of("commandline", "command", "cmd", "script");
    private static final List<String> QUERY_ARGUMENTS = List.of("query", "pattern", "searchpattern", "regex");

    static Activity toolCall(String name, Map<String, Object> arguments) {
        String tool = name.toLowerCase(Locale.ROOT);
        String file = argument(arguments, FILE_ARGUMENTS);
        if (tool.contains("command") || tool.contains("bash") || tool.contains("shell") || tool.contains("terminal") || tool.contains("exec")) {
            String command = argument(arguments, COMMAND_ARGUMENTS);
            return new Activity("command", shorten(firstLine(command == null ? name : command), 200), false);
        }
        if (file != null && (tool.contains("write") || tool.contains("edit") || tool.contains("replace") || tool.contains("create") || tool.contains("delete"))) {
            return new Activity("edit", shorten(file, 300), false);
        }
        if (tool.contains("grep") || tool.contains("search") || tool.contains("find")) {
            String query = argument(arguments, QUERY_ARGUMENTS);
            return new Activity("search", shorten(query == null ? name : query, 200), false);
        }
        if (file != null && (tool.contains("view") || tool.contains("read") || tool.contains("list") || tool.contains("open"))) {
            return new Activity("read", shorten(file, 300), false);
        }
        return new Activity("tool", name, false);
    }

    /** An argument by any of its spellings: TargetFile, target_file and targetFile are the same here. */
    private static String argument(Map<String, Object> arguments, List<String> names) {
        for (String wanted : names) {
            for (Map.Entry<String, Object> entry : arguments.entrySet()) {
                if (entry.getValue() instanceof String value && !value.isBlank()
                        && entry.getKey().replace("_", "").toLowerCase(Locale.ROOT).equals(wanted)) {
                    return value.trim();
                }
            }
        }
        return null;
    }

    private static String contentText(List<Map<String, Object>> content) {
        StringBuilder text = new StringBuilder();
        for (Map<String, Object> part : content) {
            String value = text(part, "text");
            if (value != null && !value.isBlank()) {
                if (!text.isEmpty()) text.append('\n');
                text.append(value);
            }
        }
        return text.toString();
    }

    static String pullRequest(String output) {
        Matcher matcher = PULL_REQUEST.matcher(output);
        String last = null;
        while (matcher.find()) last = matcher.group();
        return last;
    }

    // ---- Building requests ----

    /** What the user asked for, checked. */
    record TaskRequest(String title, String prompt, Location location, String repository, String branch, String environmentId,
                       String localName, String localPath, String agent, String model, Long maxTotalTokens,
                       boolean openPullRequest, String network, String instructions) {

        static TaskRequest from(Map<String, Object> params) {
            String prompt = trimmed(text(params, "prompt"));
            if (prompt == null) throw new IllegalStateException("Describe the task for the agent.");
            if (prompt.length() > MAX_PROMPT) throw new IllegalStateException("The task description is too long.");
            String title = trimmed(text(params, "title"));
            if (title == null) title = shorten(firstLine(prompt), 80);
            if (title.length() > 200) title = title.substring(0, 200);

            Location location = "LOCAL".equalsIgnoreCase(text(params, "location")) ? Location.LOCAL : Location.CLOUD;
            String repository = null;
            String branch = null;
            String environmentId = null;
            if (location == Location.CLOUD) {
                repository = AntigravityService.repository(text(params, "repository"));
                branch = trimmed(text(params, "branch"));
                if (branch != null && (!BRANCH.matcher(branch).matches() || branch.contains(".."))) {
                    throw new IllegalStateException("That is not a valid branch name.");
                }
            } else {
                environmentId = trimmed(text(params, "environmentId"));
                if (environmentId == null || !ID.matcher(bareId(environmentId)).matches()) {
                    throw new IllegalStateException("Choose the local project.");
                }
                environmentId = bareId(environmentId);
            }

            String agent = trimmed(text(params, "agent"));
            if (agent == null) agent = DEFAULT_AGENT;
            if (!NAME.matcher(agent).matches()) throw new IllegalStateException("That is not a valid agent name.");
            String model = trimmed(text(params, "model"));
            if (model != null && !NAME.matcher(model).matches()) throw new IllegalStateException("That is not a valid model name.");

            Long budget = null;
            Object rawBudget = params.get("maxTotalTokens");
            if (rawBudget instanceof Number number && number.longValue() > 0) budget = number.longValue();
            else if (rawBudget instanceof String raw && !raw.isBlank()) {
                try {
                    budget = Long.parseLong(raw.trim());
                } catch (NumberFormatException e) {
                    throw new IllegalStateException("The token budget must be a number.");
                }
            }
            if (budget != null && (budget < MIN_TOKENS || budget > MAX_TOKENS)) {
                throw new IllegalStateException("The token budget must be between 10 000 and 20 000 000 tokens.");
            }

            String network = String.valueOf(params.getOrDefault("network", "open")).toLowerCase(Locale.ROOT);
            if (!Set.of("open", "github", "none").contains(network)) network = "open";
            boolean pullRequest = location == Location.CLOUD && Boolean.parseBoolean(String.valueOf(params.get("openPullRequest")));
            if (pullRequest && "none".equals(network)) {
                throw new IllegalStateException("A pull request needs access to GitHub.");
            }
            String instructions = trimmed(text(params, "instructions"));
            if (instructions != null && instructions.length() > MAX_INSTRUCTIONS) {
                throw new IllegalStateException("The extra instructions are too long.");
            }
            return new TaskRequest(title, prompt, location, repository, branch, environmentId, null, null, agent, model, budget,
                    pullRequest, network, instructions);
        }

        TaskRequest withLocalProject(String name, String path) {
            return new TaskRequest(title, prompt, location, repository, branch, environmentId, name, path, agent, model,
                    maxTotalTokens, openPullRequest, network, instructions);
        }
    }

    /** owner/name, from that form or from a github.com address. */
    static String repository(String value) {
        String repository = trimmed(value);
        if (repository == null) throw new IllegalStateException("Choose the GitHub repository.");
        repository = repository.replaceFirst("^(https?://)?(www\\.)?github\\.com/", "").replaceFirst("\\.git$", "").replaceFirst("/+$", "");
        if (!REPOSITORY.matcher(repository).matches()) {
            throw new IllegalStateException("Give the repository as owner/name or as its github.com address.");
        }
        return repository;
    }

    static String systemInstruction(TaskRequest request, boolean githubToken) {
        StringBuilder text = new StringBuilder();
        if (request.location() == Location.CLOUD) {
            text.append("You are working on the GitHub repository ").append(request.repository())
                    .append(", which is mounted in your workspace. If it is not there, clone https://github.com/")
                    .append(request.repository()).append(".git.");
            if (request.branch() != null) {
                text.append(" Start from the branch ").append(request.branch()).append(" and check it out first if it is not the current one.");
            }
            if (request.openPullRequest()) {
                text.append(" When the work is done, commit it to a new branch whose name starts with antigravity/, push it to origin and open a pull request against ")
                        .append(request.branch() == null ? "the default branch" : request.branch())
                        .append(" with the GitHub REST API (https://api.github.com). Write the address of the pull request on the last line of your answer.");
            } else {
                text.append(githubToken ? " Do not push anything to GitHub." : " You cannot push to GitHub.")
                        .append(" Leave your changes in the workspace for review.");
            }
        } else {
            text.append("You are working on the local project \"").append(request.localName() == null ? "project" : request.localName()).append('"');
            if (request.localPath() != null) text.append(" in the folder ").append(request.localPath());
            text.append(" on the user's own computer. Change only files inside the project, and do not commit, push or delete anything unless the task asks for it.");
        }
        text.append(" Finish with a short summary for the reviewer: what you changed and in which files, how you checked it, and what is left to do.");
        if (request.instructions() != null) text.append("\n\n").append(request.instructions());
        return text.toString();
    }

    /** The sandbox of a new task: a cloud environment with the repository, or the id of the connected computer. */
    static Object environment(TaskRequest request, String githubToken) {
        if (request.location() == Location.LOCAL) return request.environmentId();
        Map<String, Object> environment = new LinkedHashMap<>();
        environment.put("type", "remote");
        environment.put("sources", List.of(Map.of("type", "repository", "source", "https://github.com/" + request.repository())));
        environment.put("network", network(request.network(), githubToken));
        return environment;
    }

    /**
     * The egress rules of a cloud sandbox. The GitHub token is never put into the sandbox: Google's egress proxy adds it
     * to requests for GitHub, as Basic for git over HTTPS and as a bearer token for the REST API.
     */
    static Object network(String mode, String githubToken) {
        if ("none".equals(mode)) return "disabled";
        List<Map<String, Object>> allowlist = new ArrayList<>();
        if (githubToken != null) {
            String basic = Base64.getEncoder().encodeToString(("x-access-token:" + githubToken).getBytes(StandardCharsets.UTF_8));
            allowlist.add(Map.of("domain", "github.com", "transform", Map.of("Authorization", "Basic " + basic)));
            allowlist.add(Map.of("domain", "api.github.com", "transform", Map.of("Authorization", "Bearer " + githubToken)));
        } else {
            allowlist.add(Map.of("domain", "github.com"));
            allowlist.add(Map.of("domain", "api.github.com"));
        }
        allowlist.add(Map.of("domain", "codeload.github.com"));
        allowlist.add(Map.of("domain", "*.githubusercontent.com"));
        if ("open".equals(mode)) allowlist.add(Map.of("domain", "*"));
        return Map.of("allowlist", allowlist);
    }

    static Map<String, Object> firstTurn(TaskRequest request, String instructions, Object environment) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("agent", request.agent());
        body.put("input", request.prompt());
        body.put("system_instruction", instructions);
        body.put("environment", environment);
        Map<String, Object> config = agentConfig(request.model(), request.maxTotalTokens());
        body.put("agent_config", config);
        body.put("background", true);
        body.put("store", true);
        body.put("labels", Map.of("app", "homelabui"));
        return body;
    }

    static Map<String, Object> nextTurn(AntigravityTask task, String message) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("agent", task.getAgent());
        body.put("input", message);
        body.put("previous_interaction_id", bareId(task.getInteractionId()));
        body.put("system_instruction", task.getInstructions());
        body.put("environment", bareId(task.getEnvironmentId()));
        body.put("agent_config", agentConfig(task.getModel(), null));
        body.put("background", true);
        body.put("store", true);
        body.put("labels", Map.of("app", "homelabui"));
        return body;
    }

    private static Map<String, Object> agentConfig(String model, Long maxTotalTokens) {
        Map<String, Object> config = new LinkedHashMap<>();
        config.put("type", "antigravity");
        if (model != null) config.put("model", model);
        if (maxTotalTokens != null) config.put("max_total_tokens", maxTotalTokens);
        return config;
    }

    // ---- Mapping ----

    static String state(String status, Review review) {
        if (FINISHED.contains(status) && review == Review.ACCEPTED) return "ACCEPTED";
        if (FINISHED.contains(status) && review == Review.REJECTED) return "REJECTED";
        return switch (String.valueOf(status)) {
            case "queued" -> "QUEUED";
            case "requires_action", "idle" -> "NEEDS_INPUT";
            case "completed" -> "REVIEW";
            case "failed" -> "FAILED";
            case "cancelled" -> "CANCELLED";
            case "incomplete", "budget_exceeded", "requires_continuation" -> "STOPPED";
            default -> "RUNNING";
        };
    }

    static Task toTask(AntigravityTask task) {
        List<Activity> activity = (task.getActivity() == null ? List.<Map<String, Object>>of() : task.getActivity()).stream()
                .map(entry -> new Activity(String.valueOf(entry.get("kind")), String.valueOf(entry.get("text")), Boolean.TRUE.equals(entry.get("error"))))
                .toList();
        return new Task(task.getId().toString(), task.getTitle(), task.getPrompt(), task.getLocation().name(), task.getRepository(),
                task.getBranch(), task.getLocalProject(), task.getAgent(), task.getModel(), task.getStatus(),
                state(task.getStatus(), task.getReview()), task.getReview().name(), task.getOutput(), activity,
                task.getFiles() == null ? List.of() : task.getFiles(), task.getPullRequestUrl(), task.getError(), task.getTurns(),
                task.getTotalTokens(), task.getCreatedBy(), task.getCreatedAt().getEpochSecond(), task.getUpdatedAt().getEpochSecond(),
                task.getFinishedAt() == null ? null : task.getFinishedAt().getEpochSecond());
    }

    static boolean isLocal(Map<String, Object> environment) {
        return "self_hosted".equalsIgnoreCase(String.valueOf(text(environment, "mode")));
    }

    static LocalProject toLocalProject(Map<String, Object> environment) {
        Map<String, Object> config = child(environment, "custom_config");
        String id = bareId(text(environment, "id"));
        String name = text(config, NAME_KEY);
        return new LocalProject(id, name == null || name.isBlank() ? id : name, text(config, PATH_KEY), text(environment, "status"),
                epochSeconds(text(environment, "created")), epochSeconds(text(environment, "last_accessed")));
    }

    static Environment toEnvironment(Map<String, Object> environment, String taskTitle) {
        boolean local = isLocal(environment);
        String name = local ? toLocalProject(environment).name() : taskTitle;
        return new Environment(bareId(text(environment, "id")), local ? "LOCAL" : "CLOUD", name, text(environment, "status"),
                number(environment.get("file_count")), number(environment.get("size_bytes")),
                epochSeconds(text(environment, "created")), epochSeconds(text(environment, "last_accessed")));
    }

    /** int64 values come as strings in Google's JSON. */
    private static Long number(Object value) {
        if (value instanceof Number number) return number.longValue();
        try {
            return value == null ? null : Long.parseLong(value.toString());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** Ids may come as resource names (environments/env_1); paths and later calls use the bare id. */
    static String bareId(String id) {
        return id == null ? null : id.replaceFirst("^(environments|interactions)/", "");
    }

    private static long count(List<AntigravityTask> all, String... states) {
        Set<String> wanted = Set.of(states);
        return all.stream().filter(task -> wanted.contains(state(task.getStatus(), task.getReview()))).count();
    }

    private AntigravityTask task(Integration integration, Map<String, Object> params) {
        UUID id;
        try {
            id = UUID.fromString(String.valueOf(params == null ? null : text(params, "taskId")));
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("Choose a task.");
        }
        return tasks.findByIdAndIntegrationId(id, integration.getId())
                .orElseThrow(() -> new IllegalStateException("That task no longer exists."));
    }

    private static String requireId(Map<String, Object> answer) {
        return requireText(answer, "id");
    }

    private static String requireText(Map<String, Object> answer, String key) {
        String value = answer == null ? null : text(answer, key);
        if (value == null || value.isBlank()) {
            throw new IntegrationCallException("The Gemini API answered without " + key + ".", IntegrationCallException.Reason.BAD_RESPONSE);
        }
        return value;
    }

    private static String currentUsername() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.getPrincipal() instanceof User user ? user.getUsername() : null;
    }

    private static String trimmed(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String firstLine(String text) {
        if (text == null) return "";
        String trimmed = text.strip();
        int end = trimmed.indexOf('\n');
        return end < 0 ? trimmed : trimmed.substring(0, end).strip();
    }

    static String shorten(String text, int max) {
        if (text == null) return null;
        return text.length() > max ? text.substring(0, max - 1) + "…" : text;
    }
}
