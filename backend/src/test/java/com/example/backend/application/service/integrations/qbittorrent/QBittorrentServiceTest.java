package com.example.backend.application.service.integrations.qbittorrent;

import com.example.backend.application.dto.integrations.qbittorrent.QBittorrentDtos.Category;
import com.example.backend.application.dto.integrations.qbittorrent.QBittorrentDtos.Overview;
import com.example.backend.application.dto.integrations.qbittorrent.QBittorrentDtos.Torrent;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class QBittorrentServiceTest {

    @Test
    void keepsTheCookieNameAndValueOnly() {
        assertEquals("QBT_SID_8090=abc", QBittorrentService.cookieValue("QBT_SID_8090=abc; HttpOnly; path=/"));
        assertEquals("SID=abc", QBittorrentService.cookieValue("SID=abc"));
    }

    @Test
    void overviewGroupsTorrentsByState() {
        Overview overview = QBittorrentService.toOverview("v5", Map.of("dl_info_speed", 100, "dht_nodes", 5), Map.of(
                "a", Map.of("state", "metaDL"),
                "b", Map.of("state", "stalledUP"),
                "c", Map.of("state", "stoppedDL"),
                "d", Map.of("state", "missingFiles")));

        assertEquals(4, overview.torrents());
        assertEquals(1, overview.downloading());
        assertEquals(1, overview.seeding());
        assertEquals(1, overview.stopped());
        assertEquals(1, overview.problems());
    }

    @Test
    void unknownTimeLeftAndSizeStayEmpty() {
        Torrent torrent = QBittorrentService.toTorrentList(List.of(Map.of("name", "x", "state", "metaDL", "eta", 8_640_000, "size", -1, "progress", 0.5))).items().get(0);

        assertNull(torrent.secondsLeft());
        assertEquals(0, torrent.size());
        assertEquals(50, torrent.percent());
    }

    @Test
    void categoriesAddUpAndNameTheUncategorized() {
        List<Category> categories = QBittorrentService.toCategories(List.of(
                Map.of("category", "linux", "size", 10),
                Map.of("category", "linux", "size", 5),
                Map.of("category", "", "size", 1)));

        assertEquals("linux", categories.get(0).name());
        assertEquals(15, categories.get(0).size());
        assertEquals("Uncategorized", categories.get(1).name());
    }
}
