package com.example.backend.application.service.integrations.gitea;

import com.example.backend.application.dto.integrations.gitea.GiteaDtos.Notification;
import com.example.backend.application.dto.integrations.gitea.GiteaDtos.Overview;
import com.example.backend.application.dto.integrations.gitea.GiteaDtos.Repository;
import com.example.backend.application.dto.integrations.gitea.GiteaDtos.WorkItem;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class GiteaService {
    private static final String SERVICE_NAME = "Gitea";
    private static final int PAGE_SIZE = 50;
    private static final int MAX_PAGES = 10;

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), "/api/v1" + path);
    }

    private List<Map<String, Object>> list(Integration integration, String path, Object... variables) {
        return ApiResponses.getList(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), "/api/v1" + path, variables);
    }

    /** The version endpoint answers without a login, so the connection test reads the signed-in user instead. */
    public void testConnection(Integration integration) {
        object(integration, "/user");
    }

    /** Gitea serves at most 50 repositories at a time, so larger accounts are read page by page. */
    private List<Map<String, Object>> repositories(Integration integration) {
        List<Map<String, Object>> all = new ArrayList<>();
        for (int page = 1; page <= MAX_PAGES; page++) {
            List<Map<String, Object>> batch = list(integration, "/user/repos?limit={limit}&page={page}", PAGE_SIZE, page);
            all.addAll(batch);
            if (batch.size() < PAGE_SIZE) {
                break;
            }
        }
        return all;
    }

    public Overview getOverview(Integration integration) {
        return toOverview(text(object(integration, "/version"), "version"), toRepositories(repositories(integration)), whole(object(integration, "/notifications/new"), "new"));
    }

    public List<Repository> getRepositories(Integration integration) {
        return toRepositories(repositories(integration));
    }

    public List<WorkItem> getIssues(Integration integration) {
        return toWorkItems(list(integration, "/repos/issues/search?state=open&type=issues&limit={limit}", PAGE_SIZE));
    }

    public List<WorkItem> getPullRequests(Integration integration) {
        return toWorkItems(list(integration, "/repos/issues/search?state=open&type=pulls&limit={limit}", PAGE_SIZE));
    }

    public List<Notification> getNotifications(Integration integration) {
        return toNotifications(list(integration, "/notifications?limit={limit}", PAGE_SIZE));
    }

    static Overview toOverview(String version, List<Repository> repositories, long unread) {
        return new Overview(
                version,
                repositories.size(),
                repositories.stream().filter(Repository::isPrivate).count(),
                repositories.stream().mapToLong(Repository::openIssues).sum(),
                repositories.stream().mapToLong(Repository::openPullRequests).sum(),
                unread
        );
    }

    /** The most recently updated repositories come first. */
    static List<Repository> toRepositories(List<Map<String, Object>> repositories) {
        return repositories.stream()
                .map(repository -> new Repository(
                        text(repository, "full_name"),
                        text(repository, "description"),
                        flag(repository, "private"),
                        flag(repository, "fork"),
                        flag(repository, "mirror"),
                        flag(repository, "archived"),
                        text(repository, "language"),
                        whole(repository, "stars_count"),
                        whole(repository, "open_issues_count"),
                        whole(repository, "open_pr_counter"),
                        epochSeconds(text(repository, "updated_at"))
                ))
                .sorted(Comparator.comparing(Repository::updated, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    static List<WorkItem> toWorkItems(List<Map<String, Object>> items) {
        return items.stream()
                .map(item -> new WorkItem(text(child(item, "repository"), "full_name"), whole(item, "number"), text(item, "title"),
                        text(child(item, "user"), "login"), whole(item, "comments"), epochSeconds(text(item, "updated_at"))))
                .toList();
    }

    static List<Notification> toNotifications(List<Map<String, Object>> notifications) {
        return notifications.stream()
                .map(notification -> {
                    Map<String, Object> subject = child(notification, "subject");
                    return new Notification(text(child(notification, "repository"), "full_name"), text(subject, "title"), text(subject, "type"), text(subject, "state"),
                            epochSeconds(text(notification, "updated_at")));
                })
                .toList();
    }
}
