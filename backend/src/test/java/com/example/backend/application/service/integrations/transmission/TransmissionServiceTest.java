package com.example.backend.application.service.integrations.transmission;

import com.example.backend.application.dto.integrations.transmission.TransmissionDtos.Label;
import com.example.backend.application.dto.integrations.transmission.TransmissionDtos.Overview;
import com.example.backend.application.dto.integrations.transmission.TransmissionDtos.Torrent;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class TransmissionServiceTest {

    @Test
    void statusCodesFormGroupsAndAnErrorWins() {
        assertEquals("stopped", TransmissionService.groupOf(0, 0));
        assertEquals("downloading", TransmissionService.groupOf(4, 0));
        assertEquals("seeding", TransmissionService.groupOf(6, 0));
        assertEquals("problem", TransmissionService.groupOf(6, 2));
    }

    @Test
    void overviewCountsGroups() {
        Overview overview = TransmissionService.toOverview("4.1", Map.of("downloadSpeed", 50), List.of(Map.of("status", 4), Map.of("status", 6), Map.of("status", 0, "error", 3)), 9L);

        assertEquals(3, overview.torrents());
        assertEquals(1, overview.downloading());
        assertEquals(1, overview.problems());
        assertEquals(50, overview.downloadRate());
    }

    @Test
    void unknownEtaRatioAndEmptyErrorStayEmpty() {
        Torrent torrent = TransmissionService.toTorrents(List.of(Map.of("name", "x", "status", 4, "eta", -2, "uploadRatio", -1.0, "errorString", ""))).get(0);

        assertNull(torrent.secondsLeft());
        assertEquals(0, torrent.ratio());
        assertNull(torrent.error());
    }

    @Test
    void newestTorrentsComeFirst() {
        assertEquals(List.of("new", "old"), TransmissionService.toTorrents(List.of(Map.of("name", "old", "addedDate", 1), Map.of("name", "new", "addedDate", 2))).stream().map(Torrent::name).toList());
    }

    @Test
    void torrentCountsUnderEachOfItsLabels() {
        List<Label> labels = TransmissionService.toLabels(TransmissionService.toTorrents(List.of(
                Map.of("name", "a", "sizeWhenDone", 10, "labels", List.of("x", "y")),
                Map.of("name", "b", "sizeWhenDone", 1))));

        assertEquals(List.of("x", "y", "No label"), labels.stream().map(Label::name).toList());
    }
}
