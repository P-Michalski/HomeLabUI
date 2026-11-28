package com.example.backend.application.service.discovery;

import com.example.backend.application.service.discovery.Fingerprints.Page;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.Semaphore;

import static org.junit.jupiter.api.Assertions.*;

class DiscoveryTest {
    private HttpServer server;

    @AfterEach
    void stop() {
        if (server != null) server.stop(0);
    }

    private static Page page(String title, String body, String server) {
        return new Page(80, "/", 200, title, body, server);
    }

    private static IntegrationType typeOf(Page page) {
        return Fingerprints.recognise(page).map(Fingerprints.Match::type).orElse(null);
    }

    @Test
    void recognisesServicesByTitleBodyOrServerHeader() {
        assertEquals(IntegrationType.GRAFANA, typeOf(page("Grafana", "", "")));
        assertEquals(IntegrationType.PROXMOX, typeOf(page("pve1 - Proxmox Virtual Environment", "", "pve-api-daemon/3.0")));
        assertEquals(IntegrationType.PROXMOX_BACKUP_SERVER, typeOf(page("pbs - Proxmox Backup Server", "", "")));
        assertEquals(IntegrationType.ALERTMANAGER, typeOf(page("Alertmanager", "", "")));
        assertEquals(IntegrationType.JELLYSEERR, typeOf(page("Jellyseerr", "jellyfin login", "")));
        assertEquals(IntegrationType.OLLAMA, typeOf(page("", "Ollama is running", "")));
        assertEquals(IntegrationType.TRANSMISSION, typeOf(page("", "", " x-transmission-session-id")));
        assertEquals(IntegrationType.DOCKER, typeOf(page("", "{\"Platform\":{},\"ApiVersion\":\"1.47\"}", "")));
        assertNull(typeOf(page("Welcome to nginx!", "<h1>Welcome</h1>", "nginx")));
        // The title wins over services the page mentions.
        assertEquals(IntegrationType.CHANGEDETECTION, typeOf(page("Change Detection", "<td>Immich release</td>", "")));
        assertEquals(IntegrationType.PULSE, typeOf(page("Pulse", "<span>TrueNAS</span>", "")));
    }

    @Test
    void readsThePageTitle() {
        assertEquals("Uptime Kuma", Fingerprints.titleOf("<html><head><title>\n  Uptime   Kuma </title></head>"));
        assertEquals("", Fingerprints.titleOf("<html>no title</html>"));
    }

    @Test
    void acceptsOnlySmallPrivateTargets() {
        assertEquals(254, ScanTarget.parse("192.168.1.0/24").addresses().size());
        assertEquals("192.168.1.1", ScanTarget.parse("192.168.1.0/24").addresses().get(0));
        assertEquals(List.of("10.0.0.5"), ScanTarget.parse(" 10.0.0.5 ").addresses());
        assertEquals(List.of("192.168.1.10", "192.168.1.11", "192.168.1.12"), ScanTarget.parse("192.168.1.10-12").addresses());
        // 172.16.0.250 to .255, then 172.16.1.0 to .4.
        assertEquals(11, ScanTarget.parse("172.16.0.250-172.16.1.4").addresses().size());
        assertEquals(11, ScanTarget.parse("172.16.0.250-1.4").addresses().size());
        assertEquals(1022, ScanTarget.parse("100.64.0.0/22").addresses().size());

        assertThrows(IllegalArgumentException.class, () -> ScanTarget.parse("8.8.8.0/24"));
        assertThrows(IllegalArgumentException.class, () -> ScanTarget.parse("10.0.0.0/16"));
        assertThrows(IllegalArgumentException.class, () -> ScanTarget.parse("192.168.1.20-10"));
        assertThrows(IllegalArgumentException.class, () -> ScanTarget.parse("127.0.0.1"));
        assertThrows(IllegalArgumentException.class, () -> ScanTarget.parse("192.168.255.250-192.169.0.3"));
        assertThrows(IllegalArgumentException.class, () -> ScanTarget.parse("example.com"));
        assertThrows(IllegalArgumentException.class, () -> ScanTarget.parse("192.168.1.300"));
    }

    @Test
    void extraPortsAreCheckedAndAddedOnce() {
        List<Integer> ports = DiscoveryService.ports(List.of(3000, 12345));
        assertEquals(Fingerprints.DEFAULT_PORTS.size() + 1, ports.size());
        assertTrue(ports.contains(12345));
        assertThrows(IllegalStateException.class, () -> DiscoveryService.ports(List.of(70000)));
    }

    @Test
    void identifiesAWebServiceFollowingARedirectOnTheSameHost() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            if (exchange.getRequestURI().getPath().equals("/")) {
                exchange.getResponseHeaders().add("Location", "/login");
                exchange.sendResponseHeaders(302, -1);
            } else {
                byte[] body = "<html><head><title>Grafana</title></head></html>".getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(200, body.length);
                exchange.getResponseBody().write(body);
            }
            exchange.close();
        });
        server.start();
        int port = server.getAddress().getPort();
        ServiceProber prober = new ServiceProber(new Semaphore(4), Duration.ofMillis(500));

        assertEquals(ServiceProber.PortState.OPEN, prober.connect("127.0.0.1", port));
        var finding = prober.identify("127.0.0.1", port).orElseThrow();
        assertEquals(IntegrationType.GRAFANA, finding.match().type());
        assertEquals("http://127.0.0.1:" + port, finding.url());
        assertEquals("Grafana", finding.title());
    }

    @Test
    void triesTheExtraPathsWhenTheFrontPageSaysNothing() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            byte[] body = (path.startsWith("/admin") ? "<title>Pi-hole - pi</title>" : "<title>403</title>").getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(path.startsWith("/admin") ? 200 : 403, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        ServiceProber prober = new ServiceProber(new Semaphore(4), Duration.ofMillis(500));

        var finding = prober.identify("127.0.0.1", server.getAddress().getPort()).orElseThrow();
        assertEquals(IntegrationType.PIHOLE, finding.match().type());
    }

    @Test
    void tellsAClosedPortFromAnOpenOne() throws IOException {
        int port;
        try (ServerSocket socket = new ServerSocket(0)) {
            port = socket.getLocalPort();
        }
        ServiceProber prober = new ServiceProber(new Semaphore(2), Duration.ofMillis(500));
        assertEquals(ServiceProber.PortState.CLOSED, prober.connect("127.0.0.1", port));
        assertTrue(prober.identify("127.0.0.1", port).isEmpty());
    }
}
