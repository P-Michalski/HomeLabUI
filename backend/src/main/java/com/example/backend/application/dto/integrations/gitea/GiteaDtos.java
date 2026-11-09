package com.example.backend.application.dto.integrations.gitea;

/** Response shapes for the Gitea widgets. */
public final class GiteaDtos {
    private GiteaDtos() {
    }

    public record Overview(String version, long repositories, long privateRepositories, long openIssues, long openPullRequests, long unreadNotifications) {
    }

    public record Repository(String name, String description, boolean isPrivate, boolean fork, boolean mirror, boolean archived, String language, long stars, long openIssues, long openPullRequests, Long updated) {
    }

    public record WorkItem(String repository, long number, String title, String author, long comments, Long updated) {
    }

    public record Notification(String repository, String title, String type, String state, Long updated) {
    }
}
