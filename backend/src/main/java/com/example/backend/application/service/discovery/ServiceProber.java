package com.example.backend.application.service.discovery;

import com.example.backend.application.service.discovery.Fingerprints.Match;
import com.example.backend.application.service.discovery.Fingerprints.Page;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLEngine;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509ExtendedTrustManager;
import java.io.IOException;
import java.io.InputStream;
import java.net.Socket;
import java.net.ConnectException;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.cert.X509Certificate;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.Semaphore;

/**
 * Looks at one address: is anything there, which ports are open, and what answers on them. Only plain GET requests
 * without credentials are sent, and every connection waits for a slot of a shared limit, so a scan stays gentle on
 * the network (some routers block a port for minutes after a burst of new connections).
 */
public class ServiceProber {
    /** Ports tried first to tell a live host from an empty address: an open or a refused port both mean "alive". */
    private static final List<Integer> LIVENESS_PORTS = List.of(80, 443, 22, 8006, 8080);
    private static final int MAX_BODY = 64 * 1024;

    public enum PortState {OPEN, CLOSED, SILENT}

    /** Something that answered: the URL to use, what it is (when recognised), and the page title. */
    public record Finding(String host, int port, String url, Match match, String title) {
    }

    private final Semaphore slots;
    private final Duration connectTimeout;
    private final HttpClient http;

    public ServiceProber(Semaphore slots, Duration connectTimeout) {
        this.slots = slots;
        this.connectTimeout = connectTimeout;
        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2))
                .followRedirects(HttpClient.Redirect.NEVER)
                .sslContext(trustingContext())
                .sslParameters(noHostnameCheck())
                .version(HttpClient.Version.HTTP_1_1)
                .build();
    }

    /** Whether anything answers at the address at all; a host that only drops packets counts as empty. */
    public boolean alive(String host) {
        for (int port : LIVENESS_PORTS) {
            if (connect(host, port) != PortState.SILENT) return true;
        }
        return false;
    }

    public PortState connect(String host, int port) {
        try {
            slots.acquire();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return PortState.SILENT;
        }
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress(host, port), (int) connectTimeout.toMillis());
            return PortState.OPEN;
        } catch (ConnectException e) {
            return e.getMessage() != null && e.getMessage().toLowerCase().contains("refused") ? PortState.CLOSED : PortState.SILENT;
        } catch (SocketTimeoutException e) {
            return PortState.SILENT;
        } catch (IOException e) {
            return PortState.SILENT;
        } finally {
            slots.release();
        }
    }

    /** What answers on an open port: a known service, a web page, or (for non-HTTP services) a port we know. */
    public Optional<Finding> identify(String host, int port) {
        Match byPort = Fingerprints.BY_PORT.get(port);
        boolean httpsFirst = Fingerprints.HTTPS_FIRST.contains(port);
        List<String> schemes = httpsFirst ? List.of("https", "http") : List.of("http", "https");
        for (String scheme : schemes) {
            Optional<Page> front = fetch(scheme, host, port, "/");
            if (front.isEmpty()) continue;
            Page page = front.get();
            String base = scheme + "://" + host + ":" + port;
            Optional<Match> match = Fingerprints.recognise(page);
            if (match.isEmpty()) {
                for (String path : Fingerprints.EXTRA_PATHS) {
                    Optional<Match> extra = fetch(scheme, host, port, path).flatMap(Fingerprints::recognise);
                    if (extra.isPresent()) {
                        match = extra;
                        break;
                    }
                }
            }
            if (match.isEmpty() && byPort != null) match = Optional.of(byPort);
            return Optional.of(new Finding(host, port, base, match.orElse(null), page.title()));
        }
        // Nothing speaks HTTP here: only ports we know by number are worth showing.
        if (byPort == null) return Optional.empty();
        String scheme = switch (byPort.type()) {
            case MQTT -> port == 8883 ? "mqtts" : "mqtt";
            case NUT -> "nut";
            default -> "https";
        };
        return Optional.of(new Finding(host, port, scheme + "://" + host + ":" + port, byPort, ""));
    }

    /** GET of one path, following up to three redirects on the same host. Empty when nothing HTTP answered. */
    Optional<Page> fetch(String scheme, String host, int port, String path) {
        URI uri = URI.create(scheme + "://" + host + ":" + port + path);
        for (int hop = 0; hop < 4; hop++) {
            try {
                slots.acquire();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return Optional.empty();
            }
            try {
                HttpRequest request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(4))
                        .header("User-Agent", "HomeLabUI service discovery").GET().build();
                HttpResponse<InputStream> response = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
                String body;
                try (InputStream in = response.body()) {
                    body = new String(in.readNBytes(MAX_BODY), StandardCharsets.UTF_8);
                }
                int status = response.statusCode();
                String location = response.headers().firstValue("Location").orElse(null);
                if (status >= 300 && status < 400 && location != null) {
                    URI next = uri.resolve(location);
                    if (host.equalsIgnoreCase(next.getHost()) && next.getPort() == uri.getPort()) {
                        uri = next;
                        continue;
                    }
                }
                // A plain request to a TLS port: the server says so with a 400 page; try the other scheme instead.
                if (status == 400 && body.toLowerCase().contains("https")) return Optional.empty();
                // The headers that name a service: Server, the realm of a password prompt, Transmission's session.
                String server = response.headers().firstValue("Server").orElse("")
                        + " " + response.headers().firstValue("WWW-Authenticate").orElse("")
                        + (response.headers().firstValue("X-Transmission-Session-Id").isPresent() ? " x-transmission-session-id" : "");
                return Optional.of(new Page(port, uri.getPath(), status, Fingerprints.titleOf(body), body, server));
            } catch (IOException | IllegalArgumentException e) {
                return Optional.empty();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return Optional.empty();
            } finally {
                slots.release();
            }
        }
        return Optional.empty();
    }

    /**
     * Homelab services mostly have self-signed certificates. Discovery only reads public front pages and sends no
     * credentials, so it accepts any certificate; the integration added afterwards has its own TLS setting.
     */
    private static SSLContext trustingContext() {
        try {
            SSLContext context = SSLContext.getInstance("TLS");
            // An extended trust manager, so the JDK does not add its own host name check on top.
            context.init(null, new TrustManager[]{new X509ExtendedTrustManager() {
                @Override
                public void checkClientTrusted(X509Certificate[] chain, String authType) {
                }

                @Override
                public void checkServerTrusted(X509Certificate[] chain, String authType) {
                }

                @Override
                public void checkClientTrusted(X509Certificate[] chain, String authType, Socket socket) {
                }

                @Override
                public void checkServerTrusted(X509Certificate[] chain, String authType, Socket socket) {
                }

                @Override
                public void checkClientTrusted(X509Certificate[] chain, String authType, SSLEngine engine) {
                }

                @Override
                public void checkServerTrusted(X509Certificate[] chain, String authType, SSLEngine engine) {
                }

                @Override
                public X509Certificate[] getAcceptedIssuers() {
                    return new X509Certificate[0];
                }
            }}, null);
            return context;
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static SSLParameters noHostnameCheck() {
        SSLParameters parameters = new SSLParameters();
        parameters.setEndpointIdentificationAlgorithm(null);
        return parameters;
    }

    /** All open ports of a host, in the order given. */
    public List<Integer> openPorts(String host, List<Integer> ports) {
        List<Integer> open = new ArrayList<>();
        for (int port : ports) {
            if (connect(host, port) == PortState.OPEN) open.add(port);
        }
        return open;
    }
}
