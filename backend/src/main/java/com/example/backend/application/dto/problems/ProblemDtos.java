package com.example.backend.application.dto.problems;

import com.example.backend.domain.problems.Problem;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Requests and responses of the problem log. */
public final class ProblemDtos {
    private ProblemDtos() {
    }

    /** One problem the browser found in the latest check. */
    public record Report(
            @NotBlank @Size(max = 600) String fingerprint,
            UUID integrationId,
            @NotBlank String integrationName,
            @NotBlank @Size(max = 64) String source,
            @NotBlank @Size(max = 16) String severity,
            @NotBlank String title,
            String detail) {
    }

    /** A source that answered in this check, so problems it no longer reports can be closed. */
    public record CheckedSource(@NotNull UUID integrationId, @NotBlank @Size(max = 64) String source) {
    }

    /**
     * The result of one check of every integration. Only problems whose source was checked can be closed;
     * a source that failed keeps its problems open. Problems of integrations no longer in
     * knownIntegrations (deleted, or access removed) are closed.
     */
    public record SyncRequest(
            @NotNull @Size(max = 500) List<@Valid Report> problems,
            @NotNull @Size(max = 500) List<@Valid CheckedSource> checked,
            @NotNull @Size(max = 500) List<UUID> knownIntegrations) {
    }

    public record ProblemResponse(
            Long id,
            UUID integrationId,
            String integrationName,
            String source,
            String severity,
            String title,
            String detail,
            Instant firstSeen,
            Instant lastSeen,
            Instant acknowledgedAt,
            Instant resolvedAt) {
        public static ProblemResponse from(Problem problem) {
            return new ProblemResponse(problem.getId(), problem.getIntegrationId(), problem.getIntegrationName(),
                    problem.getSource(), problem.getSeverity(), problem.getTitle(), problem.getDetail(),
                    problem.getFirstSeen(), problem.getLastSeen(), problem.getAcknowledgedAt(), problem.getResolvedAt());
        }
    }
}
