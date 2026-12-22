package com.example.backend.application.service.agents;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Serves what installing an agent needs: the install script, the agent program for each processor and the
 * certificate authority of HomeLabUI's own HTTPS certificate.
 *
 * Trust works without a trusted certificate: the command shown in the app carries the SHA-256 of the script, and
 * the script carries the SHA-256 of the program and of the certificate authority. A changed download is refused.
 */
@Component
public class AgentInstaller {
    public static final List<String> ARCHITECTURES = List.of("amd64", "arm64");
    static final String SCRIPT_PATH = "/tmp/homelabui-agent-install.sh";

    /** What the installer's --allow option may contain. */
    public static final Pattern ALLOW = Pattern.compile("^[A-Za-z0-9@._:+*,-]{0,500}$");

    private final Map<String, String> checksums = new ConcurrentHashMap<>();
    private final Path binaries;
    private final String ca;
    private final String server;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    private volatile byte[] cachedCa;
    private volatile Instant cachedCaAt = Instant.EPOCH;

    /**
     * @param ca the certificate authority: a file, or an http:// address to read it from (Caddy's internal port in
     *           the Docker setup); empty when HomeLabUI's certificate is publicly trusted or there is no HTTPS.
     */
    public AgentInstaller(@Value("${homelab.agent.binaries-dir:/app/agent}") String binaries,
                          @Value("${homelab.agent.ca:}") String ca,
                          @Value("${app.frontend-url:http://localhost:4200}") String server) {
        this.binaries = Path.of(binaries);
        this.ca = ca == null ? "" : ca.trim();
        this.server = server.replaceAll("/+$", "");
    }

    /** The agent program for a processor, or empty when this installation has none (development without a build). */
    public Optional<Path> binary(String arch) {
        if (!ARCHITECTURES.contains(arch)) return Optional.empty();
        Path file = binaries.resolve("homelabui-agent-linux-" + arch);
        return Files.isRegularFile(file) ? Optional.of(file) : Optional.empty();
    }

    /** The root certificate of Caddy's own authority, when HomeLabUI uses one. */
    public Optional<byte[]> certificateAuthority() {
        if (ca.isEmpty()) return Optional.empty();
        if (!ca.startsWith("http://") && !ca.startsWith("https://")) {
            Path file = Path.of(ca);
            try {
                return Files.isRegularFile(file) ? Optional.of(Files.readAllBytes(file)) : Optional.empty();
            } catch (IOException e) {
                return Optional.empty();
            }
        }
        // Kept for ten minutes: the command and the script must name the same certificate.
        if (cachedCa != null && cachedCaAt.isAfter(Instant.now().minus(Duration.ofMinutes(10)))) return Optional.of(cachedCa);
        try {
            HttpResponse<byte[]> response = http.send(HttpRequest.newBuilder(URI.create(ca)).timeout(Duration.ofSeconds(5)).build(),
                    HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() == 200 && new String(response.body(), StandardCharsets.US_ASCII).contains("BEGIN CERTIFICATE")) {
                cachedCa = response.body();
                cachedCaAt = Instant.now();
            }
        } catch (IOException e) {
            // Keeps the last certificate, if any.
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        return Optional.ofNullable(cachedCa);
    }

    public String script() {
        String template;
        try {
            template = new ClassPathResource("agent/install.sh").getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        Optional<byte[]> ca = certificateAuthority();
        return template.replace("\r\n", "\n")
                .replace("@SERVER@", server)
                .replace("@CURL_TLS@", ca.isPresent() ? "-k" : "")
                .replace("@CA_SHA256@", ca.map(AgentInstaller::sha256).orElse(""))
                .replace("@SHA256_AMD64@", binarySha256("amd64"))
                .replace("@SHA256_ARM64@", binarySha256("arm64"));
    }

    /** Whether agents can be installed from this HomeLabUI at all. */
    public boolean available() {
        return ARCHITECTURES.stream().anyMatch(arch -> binary(arch).isPresent());
    }

    /** Refuses an --allow list with anything but permission names. */
    public void checkAllow(String allow) {
        if (allow != null && !ALLOW.matcher(allow).matches()) {
            throw new IllegalStateException("Allowed actions look like service:nginx,container:*,reboot,updates.");
        }
    }

    /**
     * The command to paste into a root shell on the host. curl may skip the certificate check (-k) only because the
     * script's checksum is checked before it runs.
     */
    public String command(String code, String allow) {
        checkAllow(allow);
        return withOptions("--code " + code + (allow == null || allow.isBlank() ? "" : " --allow '" + allow + "'"));
    }

    /** The same script replaces the program on a host and keeps its token and settings. */
    public String updateCommand() {
        return withOptions("--update");
    }

    /** The version of the agent this HomeLabUI hands out, or null when unknown (a development build). */
    public String version() {
        Path file = binaries.resolve("VERSION");
        try {
            String value = Files.isRegularFile(file) ? Files.readString(file).trim() : "";
            return value.isEmpty() || value.equals("dev") ? null : value;
        } catch (IOException e) {
            return null;
        }
    }

    /** The same script removes the agent from a host. */
    public String uninstallCommand() {
        return withOptions("--uninstall");
    }

    private String withOptions(String options) {
        String script = script();
        boolean ownAuthority = certificateAuthority().isPresent();
        return "curl -fsSL" + (ownAuthority ? "k" : "") + " " + server + "/api/agent/install.sh -o " + SCRIPT_PATH
                + " && echo '" + sha256(script.getBytes(StandardCharsets.UTF_8)) + "  " + SCRIPT_PATH + "' | sha256sum -c --quiet"
                + " && bash " + SCRIPT_PATH + " " + options;
    }

    /** The SHA-256 of the agent program for a processor, sent along with it; empty when there is none. */
    public String binarySha256(String arch) {
        // Reading the program takes a moment, so the sum is kept until the file changes.
        return binary(arch).map(file -> {
            try {
                String key = file + ":" + Files.getLastModifiedTime(file).toMillis() + ":" + Files.size(file);
                return checksums.computeIfAbsent(key, ignored -> {
                    try {
                        return sha256(Files.readAllBytes(file));
                    } catch (IOException e) {
                        throw new UncheckedIOException(e);
                    }
                });
            } catch (IOException | UncheckedIOException e) {
                return "";
            }
        }).orElse("");
    }

    static String sha256(byte[] data) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
