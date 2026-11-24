package com.example.backend.application.dto.integrations.bazarr;

import java.util.List;

/** Response shapes for the Bazarr widgets. */
public final class BazarrDtos {
    private BazarrDtos() {
    }

    /**
     * The instance.
     *
     * @param sonarr LIVE or DOWN for Bazarr's live link to Sonarr, null when Sonarr is not used; the same for radarr
     * @param health problems Bazarr reports about itself, such as a missing language profile
     */
    public record Overview(String version, String latestVersion, boolean updateAvailable, long series, long movies,
                           long missingEpisodes, long missingMovies, long throttledProviders, String sonarr, String radarr,
                           List<String> health) {
    }

    /**
     * An episode or movie without the subtitles its language profile asks for.
     *
     * @param kind    EPISODE or MOVIE
     * @param episode for episodes, as Bazarr writes it: "1x02"
     */
    public record Wanted(String kind, String title, String episode, String episodeTitle, List<String> missing) {
    }
}
