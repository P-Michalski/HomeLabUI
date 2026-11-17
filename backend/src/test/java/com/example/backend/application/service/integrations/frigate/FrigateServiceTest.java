package com.example.backend.application.service.integrations.frigate;

import com.example.backend.application.dto.integrations.frigate.FrigateDtos.Camera;
import com.example.backend.application.dto.integrations.frigate.FrigateDtos.Event;
import com.example.backend.application.dto.integrations.frigate.FrigateDtos.Overview;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Answer shapes copied from Frigate 0.18.2 (/api/stats and /api/events in the test lab), shortened. */
class FrigateServiceTest {
    private static Map<String, Object> stats(String latest, double shmAvailable) {
        Map<String, Object> garage = new HashMap<>(Map.of("camera_fps", 0.0, "detection_fps", 0, "detection_enabled", true,
                "connection_quality", "unusable", "expected_fps", 5, "reconnects_last_hour", 0));
        garage.put("ffmpeg_cpu", null);
        return Map.of(
                "cameras", Map.of(
                        "front_door", Map.of("camera_fps", 5.24, "process_fps", 5.23, "detection_fps", 3.14, "detection_enabled", true,
                                "connection_quality", "excellent", "expected_fps", 5, "reconnects_last_hour", 0),
                        "garage", garage),
                "detectors", Map.of("cpu1", Map.of("inference_speed", 19.57, "pid", 640)),
                "service", Map.of("uptime", 6, "version", "0.18.2-cfa08c5", "latest_version", latest, "storage", Map.of(
                        "/media/frigate/recordings", Map.of("total", 40960.0, "used", 11378.8, "free", 29581.2),
                        "/dev/shm", Map.of("total", 192.0, "available", shmAvailable, "min_shm", 138))));
    }

    @Test
    void listsCamerasWithoutPictureFirst() {
        List<Camera> cameras = FrigateService.toCameras(stats("0.18.2", 142));

        assertThat(cameras).extracting(Camera::name).containsExactly("garage", "front_door");
        assertThat(cameras).extracting(Camera::online).containsExactly(false, true);
        assertThat(cameras.get(1).cameraFps()).isEqualTo(5.2);
        assertThat(cameras.get(1).quality()).isEqualTo("excellent");
    }

    @Test
    void summarisesDetectorStorageAndVersion() {
        Overview current = FrigateService.toOverview(stats("0.18.2", 142), 67, false);

        assertThat(current.cameras()).isEqualTo(2);
        assertThat(current.camerasOnline()).isEqualTo(1);
        assertThat(current.detectionFps()).isEqualTo(3.1);
        assertThat(current.inferenceMs()).isEqualTo(19.6);
        assertThat(current.detector()).isEqualTo("cpu1");
        assertThat(current.recordingsUsedPercent()).isEqualTo(27.8);
        assertThat(current.updateAvailable()).isFalse();
        assertThat(current.shmTooSmall()).isFalse();

        Overview outdated = FrigateService.toOverview(stats("0.19.0", 90), 500, true);
        assertThat(outdated.updateAvailable()).isTrue();
        assertThat(outdated.shmTooSmall()).isTrue();
        assertThat(outdated.eventsTodayCapped()).isTrue();
        assertThat(FrigateService.isNewer("disabled", "0.18.2-cfa08c5")).isFalse();
    }

    @Test
    void readsEventsOfOldAndNewVersions() {
        Map<String, Object> current = new HashMap<>(Map.of("camera", "front_door", "label", "person", "start_time", 1794751116.58,
                "has_snapshot", true, "has_clip", false, "zones", List.of("porch"), "data", Map.of("top_score", 0.814)));
        current.put("end_time", null);
        current.put("top_score", null);
        current.put("sub_label", List.of("Alice", 0.9));
        Map<String, Object> old = Map.of("camera", "garage", "label", "car", "start_time", 1794700000.0, "end_time", 1794700030.0,
                "top_score", 0.77, "sub_label", "Van", "has_snapshot", false, "has_clip", true, "zones", List.of());

        List<Event> events = FrigateService.toEvents(List.of(current, old));

        assertThat(events.get(0)).isEqualTo(new Event("front_door", "person", "Alice", 81, 1794751116L, null, List.of("porch"), true, false));
        assertThat(events.get(1).subLabel()).isEqualTo("Van");
        assertThat(events.get(1).score()).isEqualTo(77);
        assertThat(events.get(1).end()).isEqualTo(1794700030L);
    }
}
