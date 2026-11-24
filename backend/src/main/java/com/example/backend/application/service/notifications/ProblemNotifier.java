package com.example.backend.application.service.notifications;

import com.example.backend.application.service.notifications.NotificationSender.Message;
import com.example.backend.application.service.problems.IntegrationWatcher;
import com.example.backend.domain.notifications.NotificationChannel;
import com.example.backend.domain.notifications.NotificationChannelRepository;
import com.example.backend.domain.notifications.NotificationSettings;
import com.example.backend.domain.notifications.NotificationSettingsRepository;
import com.example.backend.domain.problems.Problem;
import com.example.backend.domain.problems.ProblemRepository;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Tells users about problems on their channels after every check.
 *
 * A problem is announced once it has lasted the user's delay (so short blips stay quiet), if it is severe
 * enough and has not been accepted. Problems that come up together go out as one message. When an
 * announced problem ends, that is announced too, if the user wants it. Each problem is decided on once:
 * one that was skipped is never announced later, and its end is not announced either.
 */
@Slf4j
@Service
public class ProblemNotifier {
    /** More problems than this in one message are summed up as "and N more". */
    static final int LISTED = 10;

    private final ProblemRepository problems;
    private final NotificationChannelRepository channels;
    private final NotificationSettingsRepository settings;
    private final UserRepository users;
    private final NotificationSender sender;
    private final Clock clock;

    @Value("${app.frontend-url:http://localhost:4200}")
    private String frontendUrl = "http://localhost:4200";

    @Autowired
    public ProblemNotifier(ProblemRepository problems, NotificationChannelRepository channels, NotificationSettingsRepository settings,
                           UserRepository users, NotificationSender sender) {
        this(problems, channels, settings, users, sender, Clock.systemUTC());
    }

    ProblemNotifier(ProblemRepository problems, NotificationChannelRepository channels, NotificationSettingsRepository settings,
                    UserRepository users, NotificationSender sender, Clock clock) {
        this.problems = problems;
        this.channels = channels;
        this.settings = settings;
        this.users = users;
        this.sender = sender;
        this.clock = clock;
    }

    @Autowired
    void runAfterEveryCheck(IntegrationWatcher watcher) {
        watcher.addAfterRound(this::notifyDue);
    }

    /** Runs after each check round. */
    public void notifyDue() {
        Instant now = clock.instant();
        Map<UUID, List<Problem>> started = problems.findByResolvedAtIsNullAndNotifiedAtIsNull().stream()
                .collect(Collectors.groupingBy(Problem::getUserId));
        Map<UUID, List<Problem>> ended = problems.findByResolvedAtIsNotNullAndNotifiedAtIsNotNullAndResolvedNotifiedAtIsNull().stream()
                .collect(Collectors.groupingBy(Problem::getUserId));

        Set<UUID> userIds = new HashSet<>(started.keySet());
        userIds.addAll(ended.keySet());
        for (UUID userId : userIds) {
            try {
                notifyUser(userId, started.getOrDefault(userId, List.of()), ended.getOrDefault(userId, List.of()), now);
            } catch (RuntimeException e) {
                log.warn("Could not send problem notifications for user {}: {}", userId, e.getMessage());
            }
        }
    }

    private void notifyUser(UUID userId, List<Problem> started, List<Problem> ended, Instant now) {
        NotificationSettings rules = settings.findById(userId).orElseGet(() -> NotificationSettings.defaults(userId));
        Duration delay = Duration.ofMinutes(Math.max(0, rules.getDelayMinutes()));
        boolean warningsToo = "warning".equals(rules.getMinSeverity());

        List<Problem> toAnnounce = new ArrayList<>();
        List<Problem> decided = new ArrayList<>();
        for (Problem problem : started) {
            boolean skip = problem.getAcknowledgedAt() != null || (!warningsToo && !"bad".equals(problem.getSeverity()));
            if (skip) {
                // Decided: never announced, and so its end is not announced either.
                problem.setNotifiedAt(now);
                problem.setResolvedNotifiedAt(now);
                decided.add(problem);
            } else if (!problem.getFirstSeen().plus(delay).isAfter(now)) {
                problem.setNotifiedAt(now);
                toAnnounce.add(problem);
                decided.add(problem);
            }
        }
        List<Problem> endings = new ArrayList<>();
        for (Problem problem : ended) {
            problem.setResolvedNotifiedAt(now);
            if (rules.isNotifyResolved()) endings.add(problem);
            decided.add(problem);
        }
        // Decisions are saved first, so a slow or failing channel never causes the same message twice.
        problems.saveAll(decided);

        if (toAnnounce.isEmpty() && endings.isEmpty()) return;
        List<NotificationChannel> targets = channels.findByUserIdAndEnabledTrue(userId);
        if (targets.isEmpty()) return;

        NotificationTexts texts = textsFor(userId, rules);
        List<Message> messages = new ArrayList<>();
        if (!toAnnounce.isEmpty()) messages.add(started(toAnnounce, texts));
        if (!endings.isEmpty()) messages.add(ended(endings, texts));
        for (NotificationChannel channel : targets) {
            deliver(channel, messages);
        }
    }

    private void deliver(NotificationChannel channel, List<Message> messages) {
        try {
            for (Message message : messages) sender.send(channel, message);
            channel.setLastSent(clock.instant());
            channel.setLastError(null);
        } catch (RuntimeException e) {
            channel.setLastError(cut(e.getMessage(), 500));
            log.info("Notification channel {} failed: {}", channel.getId(), e.getMessage());
        }
        channels.save(channel);
    }

    /** The language chosen for notifications, or else the language of the user's account, or else English. */
    NotificationTexts textsFor(UUID userId, NotificationSettings rules) {
        if (rules != null && NotificationTexts.code(rules.getLanguage()) != null) return NotificationTexts.of(rules.getLanguage());
        return NotificationTexts.of(users.findById(userId).map(User::getLocale).orElse(null));
    }

    /** Sends a sample message, so the user can see that a channel works. */
    public void sendTest(NotificationChannel channel, NotificationTexts texts) {
        Message message = new Message("test", texts.testTitle(), texts.testBody(), link(), Map.of());
        try {
            sender.send(channel, message);
            channel.setLastSent(clock.instant());
            channel.setLastError(null);
        } catch (RuntimeException e) {
            channel.setLastError(cut(e.getMessage(), 500));
            throw e;
        } finally {
            channels.save(channel);
        }
    }

    Message started(List<Problem> list, NotificationTexts texts) {
        boolean bad = list.stream().anyMatch(problem -> "bad".equals(problem.getSeverity()));
        String title = list.size() == 1
                ? texts.newProblem() + list.get(0).getIntegrationName()
                : texts.newProblems() + list.size();
        return new Message(bad ? "bad" : "warning", title, lines(list, texts, true), link(), Map.of("problems", data(list)));
    }

    Message ended(List<Problem> list, NotificationTexts texts) {
        String title = list.size() == 1
                ? texts.resolved() + list.get(0).getIntegrationName()
                : texts.resolvedProblems() + list.size();
        return new Message("resolved", title, lines(list, texts, false), link(), Map.of("problems", data(list)));
    }

    private String lines(List<Problem> list, NotificationTexts texts, boolean withSeverity) {
        StringBuilder text = new StringBuilder();
        list.stream().limit(LISTED).forEach(problem -> {
            if (!text.isEmpty()) text.append('\n');
            if (withSeverity) text.append("bad".equals(problem.getSeverity()) ? "🔴 " : "🟡 ");
            else text.append("✅ ");
            text.append(problem.getIntegrationName()).append(": ").append(describe(problem, texts));
        });
        if (list.size() > LISTED) {
            text.append('\n').append(String.format(texts.andMore(), list.size() - LISTED));
        }
        return text.toString();
    }

    /** Unreachable integrations carry a reason code as their title; everything else is the service's own text. */
    private static String describe(Problem problem, NotificationTexts texts) {
        if (!"UNREACHABLE".equals(problem.getSource())) {
            return problem.getTitle() + (problem.getDetail() == null ? "" : " (" + problem.getDetail() + ")");
        }
        return texts.reason(problem.getTitle());
    }

    private static List<Map<String, Object>> data(List<Problem> list) {
        return list.stream().map(problem -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", problem.getId());
            item.put("integrationId", problem.getIntegrationId());
            item.put("integration", problem.getIntegrationName());
            item.put("source", problem.getSource());
            item.put("severity", problem.getSeverity());
            item.put("title", problem.getTitle());
            item.put("detail", problem.getDetail());
            item.put("firstSeen", problem.getFirstSeen());
            item.put("resolvedAt", problem.getResolvedAt());
            return item;
        }).toList();
    }

    private String link() {
        return frontendUrl.replaceAll("/+$", "") + "/problems";
    }

    private static String cut(String text, int max) {
        return text == null || text.length() <= max ? text : text.substring(0, max - 1) + "…";
    }
}
