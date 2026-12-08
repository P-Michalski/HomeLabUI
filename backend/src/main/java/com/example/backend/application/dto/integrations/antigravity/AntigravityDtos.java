package com.example.backend.application.dto.integrations.antigravity;

import java.util.List;

/** Response shapes for the Google Antigravity widgets. The API key and the GitHub token are never included. */
public final class AntigravityDtos {
    private AntigravityDtos() {
    }

    /**
     * Counts over the tasks the app started.
     *
     * @param tokens30Days tokens used by tasks started in the last 30 days
     */
    public record Overview(long running, long needsInput, long toReview, long failed, long accepted, long localProjects,
                           long cloudSandboxes, long tokens30Days, String agent) {
    }

    public record Option(String value, String label) {
    }

    /**
     * A computer connected to the Gemini API as a self-hosted environment, where agents work on a local folder.
     *
     * @param status active or expired, as the Gemini API reports it; it does not say whether the worker is running
     */
    public record LocalProject(String environmentId, String name, String path, String status, Long created, Long lastAccessed) {
    }

    /** Everything the new-task form offers. */
    public record NewTaskForm(String agent, List<Option> agents, String defaultModel, List<Option> models,
                              List<LocalProject> localProjects, boolean githubConnected, List<String> recentRepositories) {
    }

    /**
     * One step of the agent, shortened for the dashboard.
     *
     * @param kind thought, command, edit, read, search, tool, answer or input
     */
    public record Activity(String kind, String text, boolean error) {
    }

    /**
     * A task and what the agent reported last.
     *
     * @param status the interaction status of the Gemini API (in_progress, completed, failed, ...)
     * @param state  what it means for the user: QUEUED, RUNNING, NEEDS_INPUT, REVIEW, ACCEPTED, REJECTED, FAILED,
     *               CANCELLED or STOPPED (the agent ran out of budget or could not finish its answer)
     */
    public record Task(String id, String title, String prompt, String location, String repository, String branch,
                       String localProject, String agent, String model, String status, String state, String review,
                       String output, List<Activity> activity, List<String> files, String pullRequestUrl, String error,
                       int turns, Long totalTokens, String createdBy, long created, long updated, Long finished) {
    }

    /**
     * A sandbox: one per cloud task, or a connected computer.
     *
     * @param kind CLOUD or LOCAL
     */
    public record Environment(String id, String kind, String name, String status, Long files, Long sizeBytes,
                              Long created, Long lastAccessed) {
    }

    /** A new local project. The key is shown once: the Gemini API does not return it again. */
    public record LocalProjectCreated(String environmentId, String name, String path, String environmentKey, String command) {
    }
}
