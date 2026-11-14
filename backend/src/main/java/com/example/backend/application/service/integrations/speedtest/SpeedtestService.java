package com.example.backend.application.service.integrations.speedtest;

import com.example.backend.application.dto.integrations.metrics.MetricHistory;
import com.example.backend.application.dto.integrations.speedtest.SpeedtestDtos.Result;
import com.example.backend.application.dto.integrations.speedtest.SpeedtestDtos.Stats;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Speedtest Tracker (API v1). Every request needs a token with the results:read ability and the JSON Accept header;
 * starting a test needs speedtests:run. Speeds are read from the *_bits fields, which are bits per second.
 */
@Service
public class SpeedtestService {
    private static final String SERVICE_NAME = "Speedtest Tracker";
    private static final int RECENT = 20;
    private static final int HISTORY_LIMIT = 500;
    private static final Map<String, Duration> PERIODS = Map.of(
            "hour", Duration.ofHours(1), "day", Duration.ofDays(1), "week", Duration.ofDays(7), "month", Duration.ofDays(31));
    private static final DateTimeFormatter LOCAL_DATE_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };

    private final IntegrationHttpClientFactory httpClients;
    private final Clock clock;

    @Autowired
    public SpeedtestService(IntegrationHttpClientFactory httpClients) {
        this(httpClients, Clock.systemUTC());
    }

    SpeedtestService(IntegrationHttpClientFactory httpClients, Clock clock) {
        this.httpClients = httpClients;
        this.clock = clock;
    }

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE).build();
    }

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        return ApiResponses.getObject(SERVICE_NAME, client(integration), path, variables);
    }

    /** Reading the latest result checks the address and that the token may read results. */
    public void testConnection(Integration integration) {
        object(integration, "/api/v1/stats");
    }

    public Result getLatest(Integration integration) {
        List<Map<String, Object>> results = children(object(integration, "/api/v1/results?per_page=1&sort=-created_at"), "data");
        if (results.isEmpty()) {
            throw new IntegrationCallException("Speedtest Tracker has no results yet. Run a test first.", IntegrationCallException.Reason.BAD_RESPONSE);
        }
        return toResult(results.get(0));
    }

    public List<Result> getRecent(Integration integration) {
        return children(object(integration, "/api/v1/results?per_page={size}&sort=-created_at", RECENT), "data").stream()
                .map(SpeedtestService::toResult)
                .toList();
    }

    public Stats getStats(Integration integration, String period) {
        String chosen = periodOr(period, "month");
        String since = clock.instant().minus(PERIODS.get(chosen)).toString();
        return toStats(child(object(integration, "/api/v1/stats?start_at={since}", since), "data"), chosen);
    }

    /** Download and upload of the completed tests in the period, oldest first, in megabits per second. */
    public MetricHistory getHistory(Integration integration, String period) {
        Duration span = PERIODS.get(periodOr(period, "week"));
        String since = clock.instant().minus(span).toString();
        List<Map<String, Object>> results = children(object(integration,
                "/api/v1/results?per_page={size}&sort=-created_at&filter[start_at]={since}&filter[status]=completed", HISTORY_LIMIT, since), "data");
        return toHistory(results);
    }

    /** A widget without a chosen period has none in its settings. */
    static String periodOr(String period, String fallback) {
        return period != null && PERIODS.containsKey(period) ? period : fallback;
    }

    /** Starts a test now. Speedtest Tracker queues it; the result appears when it finishes, after about half a minute. */
    public void runTest(Integration integration) {
        ApiResponses.guarded(SERVICE_NAME, () -> client(integration).post().uri("/api/v1/speedtests/run").retrieve().body(OBJECT));
    }

    static Result toResult(Map<String, Object> result) {
        Map<String, Object> data = child(result, "data");
        Map<String, Object> server = child(data, "server");
        String serverName = text(server, "name");
        String location = text(server, "location");
        return new Result(
                number(result.get("id")) == null ? 0 : number(result.get("id")).longValue(),
                text(result, "status"),
                result.get("healthy") instanceof Boolean healthy ? healthy : null,
                whole(result.get("download_bits")),
                whole(result.get("upload_bits")),
                decimal(result.get("ping")),
                decimal(child(data, "ping").get("jitter")),
                decimal(data.get("packetLoss")),
                serverName == null ? null : location == null ? serverName : serverName + " (" + location + ")",
                text(data, "isp"),
                timeOf(result));
    }

    /** The test's own UTC timestamp, or else created_at, which Speedtest Tracker writes in its own time zone without saying so. */
    static Long timeOf(Map<String, Object> result) {
        Long stamp = ApiResponses.epochSeconds(text(child(result, "data"), "timestamp"));
        if (stamp != null) {
            return stamp;
        }
        String created = text(result, "created_at");
        try {
            return created == null ? null : LocalDateTime.parse(created, LOCAL_DATE_TIME).atZone(ZoneId.systemDefault()).toEpochSecond();
        } catch (DateTimeParseException e) {
            return ApiResponses.epochSeconds(created);
        }
    }

    static Stats toStats(Map<String, Object> stats, String period) {
        Map<String, Object> download = child(stats, "download");
        Map<String, Object> upload = child(stats, "upload");
        Map<String, Object> ping = child(stats, "ping");
        Number total = number(stats.get("total_results"));
        return new Stats(total == null ? 0 : total.longValue(),
                whole(download.get("avg_bits")), whole(download.get("min_bits")), whole(download.get("max_bits")),
                whole(upload.get("avg_bits")), whole(upload.get("min_bits")), whole(upload.get("max_bits")),
                decimal(ping.get("avg")), decimal(ping.get("min")), decimal(ping.get("max")), period);
    }

    static MetricHistory toHistory(List<Map<String, Object>> results) {
        List<Result> completed = results.stream().map(SpeedtestService::toResult)
                .filter(result -> result.time() != null && result.downloadBits() != null && result.uploadBits() != null)
                .sorted(Comparator.comparing(Result::time))
                .toList();
        List<Long> times = new ArrayList<>();
        List<Double> download = new ArrayList<>();
        List<Double> upload = new ArrayList<>();
        for (Result result : completed) {
            times.add(result.time());
            download.add(result.downloadBits() / 1_000_000.0);
            upload.add(result.uploadBits() / 1_000_000.0);
        }
        return new MetricHistory(times, List.of(new MetricHistory.Series("download", "Download", download),
                new MetricHistory.Series("upload", "Upload", upload)));
    }

    private static Number number(Object value) {
        if (value instanceof Number number) return number;
        try {
            return value == null ? null : Double.parseDouble(String.valueOf(value));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static Long whole(Object value) {
        Number number = number(value);
        return number == null ? null : Math.round(number.doubleValue());
    }

    private static Double decimal(Object value) {
        Number number = number(value);
        return number == null ? null : number.doubleValue();
    }
}
