package com.example.backend.application.dto.updates;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** The update center: every pending update the user's integrations report, in one place. */
public final class UpdateDtos {
    private UpdateDtos() {
    }

    public record UpdateReport(Instant generatedAt, long total, long important, long installable, List<IntegrationUpdates> integrations) {
    }

    /**
     * The updates one integration reports.
     *
     * @param state      CHECKED, or FAILED when it could not be read (message says why)
     * @param canInstall whether this user may run actions on the integration, so one-click updates are offered
     */
    public record IntegrationUpdates(UUID integrationId, String name, String type, String state, String message, boolean canInstall,
                                     List<Update> updates) {
    }

    /**
     * One pending update.
     *
     * @param key        identifies the update within its integration, for installing it
     * @param kind       SERVICE (the integrated service itself), HOST (operating system packages), CONTAINER, APP, DEVICE or COMPONENT
     * @param important  a major version, or many packages, worth looking at first
     * @param notesUrl   release notes, when the service links them
     * @param installable whether HomeLabUI can install it with one click
     * @param howTo      when it cannot, a code for the page's explanation of how to install it by hand
     */
    public record Update(String key, String kind, String target, String current, String available, boolean important, String notesUrl,
                         boolean installable, String detail, String howTo) {
    }

    /**
     * One install started from the update center, followed until the service stops reporting the update.
     *
     * @param state RUNNING, DONE (the update is gone), ACCEPTED (the service took it and may still be installing) or FAILED
     */
    public record UpdateJob(UUID id, UUID integrationId, String integrationName, String key, String target, String from, String to,
                            String state, String message, Instant startedAt, Instant finishedAt) {
    }
}
