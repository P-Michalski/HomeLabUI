package com.example.backend.application.service.integrations.frigate;

import com.example.backend.application.dto.integrations.frigate.FrigateDtos.Camera;
import com.example.backend.application.dto.integrations.frigate.FrigateDtos.Event;
import com.example.backend.application.dto.integrations.frigate.FrigateDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.integrations.core.SessionCache;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationAuthType;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.function.Function;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Frigate NVR: cameras and whether they deliver a picture, the object detector, recent detections and storage.
 * <p>
 * Frigate serves its API twice: on port 5000 without a login (meant for the local network or a reverse proxy), and
 * on port 8971 with a login. With a username and password the integration signs in like the web interface and keeps
 * the {@code frigate_token} cookie; without them it reads port 5000 directly.
 */
@Service
@RequiredArgsConstructor
public class FrigateService {
    private static final String SERVICE_NAME = "Frigate";
    private static final String COOKIE = "frigate_token";
    private static final int EVENTS_TODAY_LIMIT = 500;
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() {
    };

    private final IntegrationHttpClientFactory httpClients;
    private final SessionCache sessions = new SessionCache();

    private boolean signsIn(Integration integration) {
        return integration.getAuthType() == IntegrationAuthType.SESSION_COOKIE_FLOW;
    }

    private String logIn(Integration integration) {
        Map<String, String> body = Map.of("user", Objects.toString(httpClients.getCredential(integration, "username"), ""),
                "password", Objects.toString(httpClients.getCredential(integration, "password"), ""));
        ResponseEntity<Void> response = ApiResponses.guarded(SERVICE_NAME, () -> httpClients.getRestClientBuilder(integration).build().post()
                .uri("/api/login").contentType(MediaType.APPLICATION_JSON).body(body).retrieve().toBodilessEntity());
        return Optional.ofNullable(response.getHeaders().get(HttpHeaders.SET_COOKIE)).orElse(List.of()).stream()
                .map(cookie -> cookie.split(";", 2)[0]).filter(cookie -> cookie.startsWith(COOKIE + "=")).findFirst()
                .orElseThrow(() -> new IntegrationCallException(SERVICE_NAME + " did not start a session. Is this the port with login (8971)?",
                        IntegrationCallException.Reason.BAD_RESPONSE));
    }

    /** Runs a GET as the integration: with the session cookie on the login port, or plainly on port 5000. */
    private <T> T get(Integration integration, ParameterizedTypeReference<T> type, String path, Object... variables) {
        Function<String, T> request = cookie -> ApiResponses.guarded(SERVICE_NAME, () -> {
            RestClient.RequestHeadersSpec<?> spec = httpClients.getRestClientBuilder(integration).build().get().uri(path, variables)
                    .accept(MediaType.APPLICATION_JSON);
            if (cookie != null) spec = spec.header(HttpHeaders.COOKIE, cookie);
            return spec.retrieve().body(type);
        });
        return signsIn(integration) ? sessions.call(integration, () -> logIn(integration), request) : request.apply(null);
    }

    private Map<String, Object> stats(Integration integration) {
        return Objects.requireNonNullElse(get(integration, OBJECT, "/api/stats"), Map.of());
    }

    public void testConnection(Integration integration) {
        if (stats(integration).get("cameras") == null) {
            throw new IntegrationCallException("This does not look like Frigate: /api/stats has no cameras.", IntegrationCallException.Reason.BAD_RESPONSE);
        }
    }

    public Overview getOverview(Integration integration) {
        Map<String, Object> stats = stats(integration);
        long midnight = LocalDate.now(ZoneId.systemDefault()).atStartOfDay(ZoneId.systemDefault()).toEpochSecond();
        List<Map<String, Object>> today = Objects.requireNonNullElse(get(integration, LIST,
                "/api/events?after={after}&limit={limit}&include_thumbnails=0", midnight, EVENTS_TODAY_LIMIT), List.of());
        return toOverview(stats, today.size(), today.size() >= EVENTS_TODAY_LIMIT);
    }

    static Overview toOverview(Map<String, Object> stats, int eventsToday, boolean capped) {
        List<Camera> cameras = toCameras(stats);
        Map<String, Object> service = child(stats, "service");
        String version = text(service, "version");
        String latest = text(service, "latest_version");
        Map<String, Object> detectors = child(stats, "detectors");
        String detector = detectors.keySet().stream().sorted().findFirst().orElse(null);
        Double inference = detector == null ? null : number(child(detectors, detector).get("inference_speed"));
        Map<String, Object> storage = child(service, "storage");
        Map<String, Object> recordings = child(storage, "/media/frigate/recordings");
        Double total = number(recordings.get("total"));
        Double used = number(recordings.get("used"));
        Map<String, Object> shm = child(storage, "/dev/shm");
        Double available = number(shm.get("available"));
        Double needed = number(shm.get("min_shm"));
        Double uptime = number(service.get("uptime"));
        return new Overview(version, latest, isNewer(latest, version), cameras.size(), (int) cameras.stream().filter(Camera::online).count(),
                round(cameras.stream().mapToDouble(Camera::detectionFps).sum()), inference == null ? null : round(inference), detector,
                eventsToday, capped, total == null || used == null || total <= 0 ? null : round(used * 100 / total),
                available != null && needed != null && available < needed, uptime == null ? null : uptime.longValue());
    }

    public List<Camera> getCameras(Integration integration) {
        return toCameras(stats(integration));
    }

    /** A camera is online while frames arrive; a camera turned off in Frigate is left out of the stats by Frigate itself. */
    static List<Camera> toCameras(Map<String, Object> stats) {
        Map<String, Object> cameras = child(stats, "cameras");
        return cameras.keySet().stream().sorted().map(name -> {
                    Map<String, Object> camera = child(cameras, name);
                    double fps = Objects.requireNonNullElse(number(camera.get("camera_fps")), 0.0);
                    Double reconnects = number(camera.get("reconnects_last_hour"));
                    return new Camera(name, fps > 0, round(fps), number(camera.get("expected_fps")),
                            round(Objects.requireNonNullElse(number(camera.get("detection_fps")), 0.0)),
                            !Boolean.FALSE.equals(camera.get("detection_enabled")), text(camera, "connection_quality"),
                            reconnects == null ? null : reconnects.intValue());
                })
                .sorted(Comparator.comparing(Camera::online).thenComparing(Camera::name))
                .toList();
    }

    public List<Event> getEvents(Integration integration) {
        return toEvents(Objects.requireNonNullElse(get(integration, LIST, "/api/events?limit=25&include_thumbnails=0"), List.of()));
    }

    static List<Event> toEvents(List<Map<String, Object>> events) {
        return events.stream().map(event -> {
            Double score = number(event.get("top_score"));
            if (score == null) score = number(child(event, "data").get("top_score"));
            Double start = number(event.get("start_time"));
            Double end = number(event.get("end_time"));
            return new Event(text(event, "camera"), text(event, "label"), subLabel(event.get("sub_label")),
                    score == null ? null : (int) Math.round(score * 100), start == null ? null : start.longValue(), end == null ? null : end.longValue(),
                    event.get("zones") instanceof List<?> zones ? zones.stream().map(String::valueOf).toList() : List.of(),
                    flag(event, "has_snapshot"), flag(event, "has_clip"));
        }).toList();
    }

    /** Frigate 0.13 and later send the sub label as [name, score]; older versions as a plain string. */
    private static String subLabel(Object value) {
        if (value instanceof List<?> list) return list.isEmpty() ? null : String.valueOf(list.get(0));
        return value == null ? null : String.valueOf(value);
    }

    /** "0.18.2-cfa08c5" against "0.18.2": only the numbers count. "disabled" or "unknown" is never newer. */
    static boolean isNewer(String latest, String current) {
        int[] to = numbers(latest);
        int[] from = numbers(current);
        if (to == null || from == null) return false;
        for (int i = 0; i < 3; i++) {
            if (to[i] != from[i]) return to[i] > from[i];
        }
        return false;
    }

    private static int[] numbers(String version) {
        if (version == null) return null;
        java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("^v?(\\d+)\\.(\\d+)(?:\\.(\\d+))?").matcher(version.trim());
        if (!matcher.find()) return null;
        return new int[]{Integer.parseInt(matcher.group(1)), Integer.parseInt(matcher.group(2)), matcher.group(3) == null ? 0 : Integer.parseInt(matcher.group(3))};
    }

    private static Double number(Object value) {
        if (value instanceof Number number) return number.doubleValue();
        if (value instanceof String text) {
            try {
                return Double.parseDouble(text);
            } catch (NumberFormatException e) {
                return null;
            }
        }
        return null;
    }

    private static double round(double value) {
        return Math.round(value * 10) / 10.0;
    }
}
