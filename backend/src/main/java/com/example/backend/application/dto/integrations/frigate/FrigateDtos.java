package com.example.backend.application.dto.integrations.frigate;

import java.util.List;

/** Response shapes for the Frigate NVR widgets. Snapshots and clips stay in Frigate; only whether they exist is shown. */
public final class FrigateDtos {
    private FrigateDtos() {
    }

    /**
     * {@code latestVersion} comes from Frigate's own version check, which may be turned off ("disabled").
     * {@code shmTooSmall} is Frigate's own warning that /dev/shm is smaller than the cameras need.
     */
    public record Overview(String version, String latestVersion, boolean updateAvailable, int cameras, int camerasOnline,
                           double detectionFps, Double inferenceMs, String detector, int eventsToday, boolean eventsTodayCapped,
                           Double recordingsUsedPercent, boolean shmTooSmall, Long uptimeSeconds) {
    }

    /** {@code quality} is Frigate's connection quality (0.17 and later): excellent, fair, poor or unusable. */
    public record Camera(String name, boolean online, double cameraFps, Double expectedFps, double detectionFps, boolean detectionEnabled,
                         String quality, Integer reconnectsLastHour) {
    }

    /** {@code score} is the best score of the tracked object, in percent; {@code end} is null while it is still in view. */
    public record Event(String camera, String label, String subLabel, Integer score, Long start, Long end, List<String> zones,
                        boolean hasSnapshot, boolean hasClip) {
    }
}
