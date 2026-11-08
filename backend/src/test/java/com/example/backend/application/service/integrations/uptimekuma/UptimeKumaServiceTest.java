package com.example.backend.application.service.integrations.uptimekuma;

import com.example.backend.application.dto.integrations.uptimekuma.UptimeKumaMonitorDto;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class UptimeKumaServiceTest {

    private static final String METRICS = """
            # HELP monitor_status Monitor Status (1 = UP, 0= DOWN, 2= PENDING, 3= MAINTENANCE)
            # TYPE monitor_status gauge
            monitor_status{monitor_id="1",monitor_name="Router \\"main\\"",monitor_type="ping"} 1
            monitor_response_time{monitor_id="1",monitor_name="Router \\"main\\"",monitor_type="ping"} 0.5
            monitor_uptime_ratio{monitor_id="1",monitor_name="Router \\"main\\"",monitor_type="ping",window="1d"} 0.99
            monitor_uptime_ratio{monitor_id="1",monitor_name="Router \\"main\\"",monitor_type="ping",window="30d"} 0.95
            monitor_response_time_seconds{monitor_id="1",monitor_name="Router \\"main\\"",monitor_type="ping",window="1d"} 0.25
            monitor_status{monitor_id="2",monitor_name="NAS",monitor_type="http"} 0
            monitor_response_time{monitor_id="2",monitor_name="NAS",monitor_type="http"} -1
            monitor_cert_days_remaining{monitor_id="2",monitor_name="NAS",monitor_type="http"} 42
            monitor_cert_is_valid{monitor_id="2",monitor_name="NAS",monitor_type="http"} 1
            monitor_status{monitor_id="3",monitor_name="Paused",monitor_type="port"} 3
            monitor_response_time{monitor_id="3",monitor_name="Paused",monitor_type="port"} NaN
            process_cpu_seconds_total 12.5
            """;

    @Test
    void readsStatusNamesAndUnescapesLabels() {
        List<UptimeKumaMonitorDto> monitors = UptimeKumaService.parseMetrics(METRICS);

        assertEquals(3, monitors.size());
        assertEquals("Router \"main\"", monitors.get(0).name());
        assertEquals("UP", monitors.get(0).status());
        assertEquals("DOWN", monitors.get(1).status());
        assertEquals("MAINTENANCE", monitors.get(2).status());
    }

    @Test
    void readsWindowedValuesInMilliseconds() {
        UptimeKumaMonitorDto monitor = UptimeKumaService.parseMetrics(METRICS).get(0);

        assertEquals(0.5, monitor.responseTimeMs());
        assertEquals(0.99, monitor.uptimeRatio().get("1d"));
        assertEquals(0.95, monitor.uptimeRatio().get("30d"));
        assertEquals(250.0, monitor.averageResponseMs().get("1d"));
    }

    @Test
    void treatsMissingResponseTimesAsEmpty() {
        List<UptimeKumaMonitorDto> monitors = UptimeKumaService.parseMetrics(METRICS);

        assertNull(monitors.get(1).responseTimeMs());
        assertNull(monitors.get(2).responseTimeMs());
    }

    @Test
    void readsCertificateDetails() {
        UptimeKumaMonitorDto monitor = UptimeKumaService.parseMetrics(METRICS).get(1);

        assertEquals(42, monitor.certDaysRemaining());
        assertTrue(monitor.certValid());
    }
}
