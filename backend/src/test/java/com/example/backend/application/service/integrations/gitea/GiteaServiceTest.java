package com.example.backend.application.service.integrations.gitea;

import com.example.backend.application.dto.integrations.gitea.GiteaDtos.Notification;
import com.example.backend.application.dto.integrations.gitea.GiteaDtos.Overview;
import com.example.backend.application.dto.integrations.gitea.GiteaDtos.Repository;
import com.example.backend.application.dto.integrations.gitea.GiteaDtos.WorkItem;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class GiteaServiceTest {

    @Test
    void newestRepositoriesComeFirst() {
        List<Repository> repositories = GiteaService.toRepositories(List.of(
                Map.of("full_name", "a/old", "updated_at", "2026-01-01T00:00:00Z"),
                Map.of("full_name", "a/new", "updated_at", "2026-02-01T00:00:00+01:00")));

        assertEquals(List.of("a/new", "a/old"), repositories.stream().map(Repository::name).toList());
    }

    @Test
    void overviewAddsUpRepositories() {
        Overview overview = GiteaService.toOverview("28.3", GiteaService.toRepositories(List.of(
                Map.of("full_name", "a/x", "private", true, "open_issues_count", 2, "open_pr_counter", 1),
                Map.of("full_name", "a/y", "open_issues_count", 3))), 4);

        assertEquals(2, overview.repositories());
        assertEquals(1, overview.privateRepositories());
        assertEquals(5, overview.openIssues());
        assertEquals(1, overview.openPullRequests());
        assertEquals(4, overview.unreadNotifications());
    }

    @Test
    void workItemsReadTheirRepositoryAndAuthor() {
        WorkItem item = GiteaService.toWorkItems(List.of(Map.of("title", "Bug", "number", 7, "repository", Map.of("full_name", "a/x"), "user", Map.of("login", "sam")))).get(0);

        assertEquals("a/x", item.repository());
        assertEquals("sam", item.author());
        assertEquals(7, item.number());
    }

    @Test
    void notificationsReadTheirSubject() {
        Notification notification = GiteaService.toNotifications(List.of(Map.of("repository", Map.of("full_name", "a/x"), "subject", Map.of("title", "Hello", "type", "Issue", "state", "open")))).get(0);

        assertEquals("Hello", notification.title());
        assertEquals("Issue", notification.type());
    }
}
