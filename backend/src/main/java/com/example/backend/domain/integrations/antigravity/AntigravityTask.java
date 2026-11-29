package com.example.backend.domain.integrations.antigravity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * A task given to a Google Antigravity agent from a dashboard. The Gemini API keeps the interactions, but cannot
 * list them, so the app remembers the ones it started together with the last state the agent reported.
 */
@Entity
@Table(name = "antigravity_tasks")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AntigravityTask {
    /** Where the agent works. */
    public enum Location {
        /** A sandbox in Google's cloud, with a GitHub repository mounted in it. */
        CLOUD,
        /** A computer of the user that runs the Gemini API worker (a self-hosted environment). */
        LOCAL
    }

    /** What the reviewer decided about the finished work. */
    public enum Review {
        PENDING,
        ACCEPTED,
        REJECTED
    }

    @Id
    private UUID id;

    @Column(name = "integration_id", nullable = false)
    private UUID integrationId;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String prompt;

    /** The system instruction of the task; follow-up turns send it again, as each interaction has its own. */
    @Column(nullable = false, columnDefinition = "TEXT")
    private String instructions;

    @Column(nullable = false, length = 10)
    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    private Location location;

    /** owner/name on GitHub, for cloud tasks. */
    @Column(length = 300)
    private String repository;

    @Column(length = 200)
    private String branch;

    /** The name of the local project, for local tasks. */
    @Column(name = "local_project", length = 200)
    private String localProject;

    /** The sandbox the agent works in; follow-up messages go to the same one. */
    @Column(name = "environment_id", length = 200)
    private String environmentId;

    @Column(nullable = false, length = 100)
    private String agent;

    @Column(length = 100)
    private String model;

    /** The newest interaction of the conversation. */
    @Column(name = "interaction_id", nullable = false, length = 200)
    private String interactionId;

    /** The interaction status as the Gemini API reports it (in_progress, completed, failed, ...). */
    @Column(nullable = false, length = 40)
    private String status;

    @Column(nullable = false, length = 20)
    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    @Builder.Default
    private Review review = Review.PENDING;

    /** The agent's last answer: its summary of the work. */
    @Column(columnDefinition = "TEXT")
    private String output;

    /** The newest steps of the agent (commands, file edits, thoughts), shortened. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private List<Map<String, Object>> activity;

    /** Files the agent wrote or edited. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private List<String> files;

    @Column(name = "pull_request_url", length = 500)
    private String pullRequestUrl;

    @Column(length = 1000)
    private String error;

    @Column(nullable = false)
    @Builder.Default
    private int turns = 1;

    /** Tokens of the whole conversation, earlier turns included. */
    @Column(name = "total_tokens")
    private Long totalTokens;

    /** Tokens the turns before the newest one used; the newest interaction only reports its own. */
    @Column(name = "tokens_before", nullable = false)
    @Builder.Default
    private long tokensBefore = 0;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "finished_at")
    private Instant finishedAt;
}
