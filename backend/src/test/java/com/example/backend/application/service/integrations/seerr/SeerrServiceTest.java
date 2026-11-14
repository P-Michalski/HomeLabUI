package com.example.backend.application.service.integrations.seerr;

import com.example.backend.application.dto.integrations.seerr.SeerrDtos.Request;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Answer shapes copied from Seerr 3.5.2 (Jellyseerr's successor) in the test lab. */
class SeerrServiceTest {
    private static final Map<String, Object> SERIES = Map.of("id", 7, "status", 1, "createdAt", "2026-11-14T23:03:19.000Z", "type", "tv",
            "is4k", false, "seasons", List.of(Map.of("seasonNumber", 2), Map.of("seasonNumber", 1)),
            "media", Map.of("tmdbId", 1399, "mediaType", "tv", "status", 2),
            "requestedBy", Map.of("displayName", "family", "email", "family@homelab.test"));

    @Test
    void readsARequestWithItsTitleSeasonsAndWhoAsked() {
        Request request = SeerrService.toRequests(List.of(SERIES), raw -> new String[]{"Game of Thrones", "2011"}).get(0);

        assertThat(request.id()).isEqualTo(7);
        assertThat(request.title()).isEqualTo("Game of Thrones");
        assertThat(request.year()).isEqualTo("2011");
        assertThat(request.type()).isEqualTo("tv");
        assertThat(request.seasons()).containsExactly(1, 2);
        assertThat(request.status()).isEqualTo(1);
        assertThat(request.mediaStatus()).isEqualTo(2);
        assertThat(request.requestedBy()).isEqualTo("family");
        assertThat(request.created()).isEqualTo(java.time.Instant.parse("2026-11-14T23:03:19Z").getEpochSecond());
        // The requester's e-mail is not passed on.
        assertThat(request.toString()).doesNotContain("family@homelab.test");
    }

    @Test
    void aTitleThatCouldNotBeLookedUpShowsItsTmdbNumber() {
        assertThat(SeerrService.toRequests(List.of(SERIES), raw -> null).get(0).title()).isEqualTo("TMDB 1399");
    }

    @Test
    void onlyNumericRequestIdsReachTheUrl() {
        assertThat(SeerrService.requestId("12")).isEqualTo(12L);
        assertThatThrownBy(() -> SeerrService.requestId("12/../settings")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> SeerrService.requestId(null)).isInstanceOf(IllegalStateException.class);
    }
}
