package com.example.backend.application.service.notifications;

import com.example.backend.application.service.notifications.NotificationSender.Message;
import com.example.backend.domain.notifications.*;
import com.example.backend.domain.problems.Problem;
import com.example.backend.domain.problems.ProblemRepository;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ProblemNotifierTest {
    private static final UUID USER = UUID.randomUUID();
    private Instant now = Instant.parse("2026-11-12T10:00:00Z");

    private final List<Problem> rows = new ArrayList<>();
    private final List<Message> sent = new ArrayList<>();
    private final NotificationChannel discord = NotificationChannel.builder().id(UUID.randomUUID()).userId(USER)
            .name("Discord").type(NotificationChannelType.DISCORD).secret("https://discord.example/hook").build();
    private NotificationSettings rules = NotificationSettings.defaults(USER);
    private boolean channelFails;
    private ProblemNotifier notifier;

    @BeforeEach
    void setUp() {
        ProblemRepository problems = mock(ProblemRepository.class);
        when(problems.findByResolvedAtIsNullAndNotifiedAtIsNull()).thenAnswer(i ->
                rows.stream().filter(p -> p.getResolvedAt() == null && p.getNotifiedAt() == null).toList());
        when(problems.findByResolvedAtIsNotNullAndNotifiedAtIsNotNullAndResolvedNotifiedAtIsNull()).thenAnswer(i ->
                rows.stream().filter(p -> p.getResolvedAt() != null && p.getNotifiedAt() != null && p.getResolvedNotifiedAt() == null).toList());
        NotificationChannelRepository channels = mock(NotificationChannelRepository.class);
        when(channels.findByUserIdAndEnabledTrue(USER)).thenAnswer(i -> List.of(discord));
        NotificationSettingsRepository settings = mock(NotificationSettingsRepository.class);
        when(settings.findById(USER)).thenAnswer(i -> Optional.of(rules));
        UserRepository users = mock(UserRepository.class);
        when(users.findById(USER)).thenReturn(Optional.of(User.builder().id(USER).locale("pl").build()));
        NotificationSender sender = mock(NotificationSender.class);
        doAnswer(i -> {
            if (channelFails) throw new NotificationSender.SendException("Discord answered with HTTP 401. Check the token.");
            sent.add(i.getArgument(1));
            return null;
        }).when(sender).send(any(), any());
        notifier = new ProblemNotifier(problems, channels, settings, users, sender, new Clock() {
            public ZoneOffset getZone() { return ZoneOffset.UTC; }
            public Clock withZone(java.time.ZoneId zone) { return this; }
            public Instant instant() { return now; }
        });
    }

    private Problem problem(String severity, String title) {
        Problem problem = Problem.builder().id((long) rows.size() + 1).userId(USER).integrationName("Uptime Kuma").source("UPTIME_KUMA_PROBLEMS")
                .severity(severity).title(title).detail("DOWN").firstSeen(now).lastSeen(now).build();
        rows.add(problem);
        return problem;
    }

    private void later(int minutes) {
        now = now.plus(Duration.ofMinutes(minutes));
    }

    @Test
    void waitsForTheDelayThenAnnouncesOnce() {
        problem("bad", "Website");
        notifier.notifyDue();
        assertTrue(sent.isEmpty(), "a problem younger than the delay stays quiet");

        later(2);
        notifier.notifyDue();
        assertEquals(1, sent.size());
        assertEquals("bad", sent.get(0).kind());
        assertEquals("Nowy problem: Uptime Kuma", sent.get(0).title());
        assertTrue(sent.get(0).text().contains("Website (DOWN)"));

        later(1);
        notifier.notifyDue();
        assertEquals(1, sent.size(), "the same problem is not announced twice");
    }

    @Test
    void writesInTheChosenLanguageInsteadOfTheAccounts() {
        rules.setDelayMinutes(0);
        rules.setLanguage("en");
        problem("bad", "Website");
        notifier.notifyDue();
        assertEquals("New problem: Uptime Kuma", sent.get(0).title());
    }

    @Test
    void writesInEveryLanguageOfTheApp() {
        rules.setDelayMinutes(0);
        rules.setLanguage("de");
        problem("bad", "Website");
        notifier.notifyDue();
        assertEquals("Neues Problem: Uptime Kuma", sent.get(0).title());

        // A locale such as "fr-FR" picks French; an unknown language falls back to English.
        assertEquals("Nouveau problème : ", NotificationTexts.of("fr-FR").newProblem());
        assertEquals("New problem: ", NotificationTexts.of("ja").newProblem());
        assertEquals(null, NotificationTexts.code("xx"));
    }

    @Test
    void everyLanguageHasEveryText() {
        for (String language : NotificationTexts.LANGUAGES) {
            NotificationTexts texts = NotificationTexts.of(language);
            assertEquals(language, NotificationTexts.code(language));
            for (var component : NotificationTexts.class.getRecordComponents()) {
                try {
                    String value = (String) component.getAccessor().invoke(texts);
                    assertTrue(value != null && !value.isBlank(), language + "." + component.getName());
                } catch (ReflectiveOperationException e) {
                    throw new AssertionError(e);
                }
            }
            assertTrue(String.format(texts.andMore(), 7).contains("7"), language);
            assertTrue(!texts.reason("AUTH").equals(texts.reason("OTHER")), language);
        }
    }

    @Test
    void groupsProblemsThatStartTogether() {
        problem("bad", "Website");
        problem("bad", "Database");
        later(5);
        notifier.notifyDue();
        assertEquals(1, sent.size());
        assertEquals("Nowe problemy: 2", sent.get(0).title());
    }

    @Test
    void skipsWarningsAndAcceptedProblemsAndNeverAnnouncesTheirEnd() {
        Problem warning = problem("warning", "Slow");
        Problem accepted = problem("bad", "Known");
        accepted.setAcknowledgedAt(now);
        later(5);
        notifier.notifyDue();
        assertTrue(sent.isEmpty());

        warning.setResolvedAt(now);
        accepted.setResolvedAt(now);
        notifier.notifyDue();
        assertTrue(sent.isEmpty());
    }

    @Test
    void sendsWarningsWhenAskedTo() {
        rules.setMinSeverity("warning");
        rules.setDelayMinutes(0);
        problem("warning", "Slow");
        notifier.notifyDue();
        assertEquals("warning", sent.get(0).kind());
    }

    @Test
    void announcesTheEndOfAnnouncedProblems() {
        Problem down = problem("bad", "Website");
        later(3);
        notifier.notifyDue();
        down.setResolvedAt(now);
        notifier.notifyDue();
        assertEquals(2, sent.size());
        assertEquals("resolved", sent.get(1).kind());
        assertEquals("Rozwiązane: Uptime Kuma", sent.get(1).title());

        notifier.notifyDue();
        assertEquals(2, sent.size());
    }

    @Test
    void keepsQuietAboutEndsWhenTurnedOff() {
        rules.setNotifyResolved(false);
        Problem down = problem("bad", "Website");
        later(3);
        notifier.notifyDue();
        down.setResolvedAt(now);
        notifier.notifyDue();
        assertEquals(1, sent.size());
    }

    @Test
    void recordsAFailingChannelWithoutRetryingTheSameProblem() {
        channelFails = true;
        problem("bad", "Website");
        later(3);
        notifier.notifyDue();
        assertEquals("Discord answered with HTTP 401. Check the token.", discord.getLastError());

        channelFails = false;
        notifier.notifyDue();
        assertTrue(sent.isEmpty());
    }

    @Test
    void describesUnreachableIntegrationsInWords() {
        rules.setDelayMinutes(0);
        Problem unreachable = problem("warning", "AUTH");
        unreachable.setSource("UNREACHABLE");
        unreachable.setSeverity("bad");
        notifier.notifyDue();
        assertTrue(sent.get(0).text().contains("odrzucono klucz lub hasło"));
    }

    @Test
    void listsAtMostTenProblems() {
        for (int i = 0; i < 13; i++) problem("bad", "Problem " + i);
        later(5);
        notifier.notifyDue();
        String text = sent.get(0).text();
        assertEquals(ProblemNotifier.LISTED + 1, text.split("\n").length);
        assertTrue(text.endsWith("…i jeszcze 3"));
    }
}
