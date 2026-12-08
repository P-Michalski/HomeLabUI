package com.example.backend.application.service.releases;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ReleaseServiceTest {
    private final JsonMapper json = JsonMapper.builder().build();

    @Test
    void versionsOrderLikeSemver() {
        List<String> ordered = List.of("1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11",
                "1.0.0-rc.1", "1.0.0", "1.0.1", "1.2.0", "1.10.0", "2.0.0");
        for (int i = 0; i + 1 < ordered.size(); i++) {
            SemanticVersion lower = SemanticVersion.parse(ordered.get(i)).orElseThrow();
            SemanticVersion higher = SemanticVersion.parse(ordered.get(i + 1)).orElseThrow();
            assertThat(lower.compareTo(higher)).as(ordered.get(i) + " < " + ordered.get(i + 1)).isNegative();
            assertThat(higher.compareTo(lower)).isPositive();
        }
        assertThat(SemanticVersion.parse("v1.2.3+build.5").orElseThrow().toString()).isEqualTo("1.2.3");
        assertThat(SemanticVersion.parse("dev")).isEmpty();
        assertThat(SemanticVersion.parse("src-1a2b3c4d5e")).isEmpty();
        assertThat(SemanticVersion.parse("1.2")).isEmpty();
    }

    @Test
    void readsAGitHubRelease() {
        ReleaseService.Release release = ReleaseService.release(json.readTree("""
                {"tag_name": "v1.3.0", "name": "HomeLabUI 1.3.0", "html_url": "https://github.com/o/r/releases/tag/v1.3.0",
                 "published_at": "2026-12-01T10:00:00Z", "draft": false, "body": "## What's new"}"""));

        assertThat(release).isEqualTo(new ReleaseService.Release("1.3.0", "HomeLabUI 1.3.0", "https://github.com/o/r/releases/tag/v1.3.0",
                Instant.parse("2026-12-01T10:00:00Z"), "## What's new"));
        assertThat(ReleaseService.release(json.readTree("{\"tag_name\": \"v2.0.0\", \"draft\": true}"))).isNull();
    }

    @Test
    void offersAnUpdateOnlyToOlderReleases() throws Exception {
        ReleaseService release = service("1.2.0");
        setLatest(release, new ReleaseService.Release("1.3.0", "1.3.0", "", null, ""));
        assertThat(release.info().updateAvailable()).isTrue();

        ReleaseService same = service("v1.3.0");
        setLatest(same, new ReleaseService.Release("1.3.0", "1.3.0", "", null, ""));
        assertThat(same.info().updateAvailable()).isFalse();
        assertThat(same.info().version()).isEqualTo("1.3.0");

        ReleaseService development = service("src-1a2b3c");
        setLatest(development, new ReleaseService.Release("1.3.0", "1.3.0", "", null, ""));
        assertThat(development.info().updateAvailable()).isFalse();
        assertThat(development.info().release()).isFalse();
    }

    private ReleaseService service(String version) {
        return new ReleaseService(version, "", "https://api.github.com", json);
    }

    private static void setLatest(ReleaseService service, ReleaseService.Release release) throws Exception {
        var field = ReleaseService.class.getDeclaredField("latest");
        field.setAccessible(true);
        field.set(service, release);
    }
}
