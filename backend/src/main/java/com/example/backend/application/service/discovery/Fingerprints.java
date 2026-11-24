package com.example.backend.application.service.discovery;

import com.example.backend.domain.integrations.integration.IntegrationType;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * How a scan recognises a service: words in the page title, the page itself or the Server header, plus a few
 * services that are known only by their port (MQTT, NUT, the Docker API) or that answer only on another path.
 * The rules are tried in order, so the more specific ones (Proxmox Backup Server, Alertmanager, Seerr) come
 * before the ones whose name they contain (Proxmox, Prometheus, Jellyfin).
 */
public final class Fingerprints {
    private Fingerprints() {
    }

    /** What a page looked like. `body` is the first part of the page, `server` the Server header, both may be empty. */
    public record Page(int port, String path, int status, String title, String body, String server) {
    }

    public record Match(IntegrationType type, String product) {
    }

    private record Rule(IntegrationType type, String product, List<String> words) {
    }

    /** Ports looked at by default: the usual ports of every service the app can integrate with, and 80/443. */
    public static final List<Integer> DEFAULT_PORTS = List.of(
            80, 81, 443, 1883, 2283, 2375, 2376, 3000, 3001, 3493, 4533, 5000, 5001, 5055, 5380, 5678, 6767, 7655, 7745, 7878, 8000,
            8006, 8007, 8010, 8080, 8081, 8085, 8086, 8090, 8096, 8123, 8222, 8384, 8443, 8686, 8883, 8971, 8989,
            9000, 9090, 9091, 9093, 9443, 9696, 9898, 11434, 13378, 19999, 20212, 51821, 61208);

    /** Ports that usually speak HTTPS first. */
    public static final List<Integer> HTTPS_FIRST = List.of(443, 2376, 8006, 8007, 8443, 8971, 9443);

    /** Services that do not speak HTTP, known by their port alone. */
    public static final Map<Integer, Match> BY_PORT = Map.of(
            1883, new Match(IntegrationType.MQTT, "MQTT broker"),
            8883, new Match(IntegrationType.MQTT, "MQTT broker (TLS)"),
            3493, new Match(IntegrationType.NUT, "Network UPS Tools"),
            2376, new Match(IntegrationType.DOCKER, "Docker API (TLS)"));

    /**
     * Extra paths for services whose front page says nothing (or redirects somewhere unhelpful), tried only when the
     * front page was not recognised.
     */
    public static final List<String> EXTRA_PATHS = List.of("/admin/", "/transmission/web/", "/transmission/rpc", "/windows", "/System/Info/Public",
            "/status.php", "/version");

    private static final List<Rule> RULES = List.of(
            rule(IntegrationType.PROXMOX_BACKUP_SERVER, "Proxmox Backup Server", "proxmox backup server"),
            rule(IntegrationType.PROXMOX, "Proxmox VE", "proxmox virtual environment", "pve-api-daemon", "pveproxy"),
            rule(IntegrationType.TRUENAS, "TrueNAS", "truenas"),
            rule(IntegrationType.HOME_ASSISTANT, "Home Assistant", "home assistant"),
            rule(IntegrationType.ALERTMANAGER, "Alertmanager", "alertmanager"),
            rule(IntegrationType.PROMETHEUS, "Prometheus", "prometheus time series", "<title>prometheus"),
            rule(IntegrationType.GRAFANA, "Grafana", "grafana"),
            rule(IntegrationType.JELLYSEERR, "Jellyseerr / Seerr", "jellyseerr", "overseerr", "<title>seerr"),
            rule(IntegrationType.JELLYFIN, "Jellyfin", "jellyfin"),
            rule(IntegrationType.ADGUARD_HOME, "AdGuard Home", "adguard home"),
            rule(IntegrationType.PIHOLE, "Pi-hole", "pi-hole"),
            rule(IntegrationType.TECHNITIUM, "Technitium DNS", "technitium"),
            rule(IntegrationType.UPTIME_KUMA, "Uptime Kuma", "uptime kuma"),
            rule(IntegrationType.PORTAINER, "Portainer", "portainer"),
            rule(IntegrationType.WHATS_UP_DOCKER, "What's Up Docker", "what's up docker", "whats up docker", "<title>wud"),
            rule(IntegrationType.NGINX_PROXY_MANAGER, "Nginx Proxy Manager", "nginx proxy manager"),
            rule(IntegrationType.TRAEFIK, "Traefik", "traefik"),
            rule(IntegrationType.SONARR, "Sonarr", "sonarr"),
            rule(IntegrationType.RADARR, "Radarr", "radarr"),
            rule(IntegrationType.LIDARR, "Lidarr", "lidarr"),
            rule(IntegrationType.PROWLARR, "Prowlarr", "prowlarr"),
            rule(IntegrationType.QBITTORRENT, "qBittorrent", "qbittorrent"),
            rule(IntegrationType.TRANSMISSION, "Transmission", "transmission web", "<title>transmission", "realm=\"transmission\"", "x-transmission-session-id"),
            rule(IntegrationType.SABNZBD, "SABnzbd", "sabnzbd"),
            rule(IntegrationType.NEXTCLOUD, "Nextcloud", "nextcloud"),
            rule(IntegrationType.IMMICH, "Immich", "immich"),
            rule(IntegrationType.SYNCTHING, "Syncthing", "syncthing"),
            rule(IntegrationType.PAPERLESS, "Paperless-ngx", "paperless"),
            rule(IntegrationType.GITEA, "Gitea / Forgejo", "gitea", "forgejo"),
            rule(IntegrationType.OLLAMA, "Ollama", "ollama is running"),
            rule(IntegrationType.NETDATA, "Netdata", "netdata"),
            rule(IntegrationType.GLANCES, "Glances", "glances"),
            rule(IntegrationType.GOTIFY, "Gotify", "gotify"),
            rule(IntegrationType.CHANGEDETECTION, "changedetection.io", "changedetection", "change detection"),
            rule(IntegrationType.MINIFLUX, "Miniflux", "miniflux"),
            rule(IntegrationType.AUDIOBOOKSHELF, "Audiobookshelf", "audiobookshelf"),
            rule(IntegrationType.NAVIDROME, "Navidrome", "navidrome"),
            rule(IntegrationType.N8N, "n8n", "n8n.io", "<title>n8n"),
            rule(IntegrationType.UPSNAP, "UpSnap", "upsnap"),
            rule(IntegrationType.BESZEL, "Beszel", "beszel"),
            rule(IntegrationType.BACKREST, "Backrest", "backrest"),
            rule(IntegrationType.NETALERTX, "NetAlertX", "netalertx"),
            rule(IntegrationType.DOCKGE, "Dockge", "dockge"),
            rule(IntegrationType.BAZARR, "Bazarr", "bazarr"),
            rule(IntegrationType.HOMEBOX, "Homebox", "homebox-frontend", "<title>homebox"),
            rule(IntegrationType.SPEEDTEST_TRACKER, "Speedtest Tracker", "speedtest tracker"),
            rule(IntegrationType.SCRUTINY, "Scrutiny", "scrutiny"),
            rule(IntegrationType.HEALTHCHECKS, "Healthchecks", "healthchecks"),
            rule(IntegrationType.AUTHENTIK, "authentik", "authentik"),
            rule(IntegrationType.VAULTWARDEN, "Vaultwarden", "vaultwarden", "bitwarden"),
            rule(IntegrationType.FRIGATE, "Frigate", "frigate"),
            rule(IntegrationType.HEADSCALE, "Headscale", "headscale"),
            rule(IntegrationType.WG_EASY, "wg-easy", "wg-easy", "wireguard"),
            rule(IntegrationType.UNIFI, "UniFi Network", "unifi"),
            rule(IntegrationType.PULSE, "Pulse", "<title>pulse"),
            rule(IntegrationType.DOCKER, "Docker API", "\"apiversion\""));

    private static final Pattern TITLE = Pattern.compile("<title[^>]*>([^<]{0,200})</title>", Pattern.CASE_INSENSITIVE);

    private static Rule rule(IntegrationType type, String product, String... words) {
        return new Rule(type, product, List.of(words));
    }

    /** The page's title, trimmed, or an empty string. */
    public static String titleOf(String html) {
        if (html == null) return "";
        Matcher matcher = TITLE.matcher(html);
        return matcher.find() ? matcher.group(1).replaceAll("\\s+", " ").trim() : "";
    }

    /**
     * The first rule whose word is in the title or the Server header, else the first whose word is in the page.
     * The title goes first because pages often name other services (a monitoring dashboard listing TrueNAS, a
     * watch list with Immich), while the title names the service itself.
     */
    public static Optional<Match> recognise(Page page) {
        String head = ("<title>" + nullToEmpty(page.title()) + "\n" + nullToEmpty(page.server())).toLowerCase(Locale.ROOT);
        Optional<Match> match = firstIn(head);
        return match.isPresent() ? match : firstIn(nullToEmpty(page.body()).toLowerCase(Locale.ROOT));
    }

    private static Optional<Match> firstIn(String text) {
        for (Rule rule : RULES) {
            for (String word : rule.words()) {
                if (text.contains(word)) return Optional.of(new Match(rule.type(), rule.product()));
            }
        }
        return Optional.empty();
    }

    private static String nullToEmpty(String text) {
        return text == null ? "" : text;
    }
}
