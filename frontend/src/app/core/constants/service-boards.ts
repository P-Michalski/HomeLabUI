import {WIDGET_CATALOG, WidgetDefinition} from './widget-catalog';
import {IntegrationType} from '../models/integrations/integration.model';
import {DASHBOARD_FILE_FORMAT, DashboardExportDto} from '../models/integrations/dashboard.model';

/** Columns of the dashboard grid. */
export const BOARD_COLUMNS = 24;

/** An icon for each kind of service, for its ready-made board. */
export const SERVICE_ICONS: Partial<Record<IntegrationType, string>> = {
  [IntegrationType.PROXMOX]: 'pi-server', [IntegrationType.PROXMOX_BACKUP_SERVER]: 'pi-history', [IntegrationType.TRUENAS]: 'pi-database',
  [IntegrationType.UNIFI]: 'pi-wifi', [IntegrationType.ADGUARD_HOME]: 'pi-shield', [IntegrationType.PIHOLE]: 'pi-shield',
  [IntegrationType.TECHNITIUM]: 'pi-globe', [IntegrationType.UPTIME_KUMA]: 'pi-heart', [IntegrationType.HEALTHCHECKS]: 'pi-check-circle',
  [IntegrationType.PULSE]: 'pi-wave-pulse', [IntegrationType.GLANCES]: 'pi-eye', [IntegrationType.NETDATA]: 'pi-chart-line',
  [IntegrationType.PROMETHEUS]: 'pi-chart-bar', [IntegrationType.ALERTMANAGER]: 'pi-bell', [IntegrationType.GRAFANA]: 'pi-chart-pie',
  [IntegrationType.SCRUTINY]: 'pi-microchip', [IntegrationType.SPEEDTEST_TRACKER]: 'pi-gauge', [IntegrationType.NUT]: 'pi-bolt',
  [IntegrationType.UPSNAP]: 'pi-power-off', [IntegrationType.HOME_ASSISTANT]: 'pi-home', [IntegrationType.FRIGATE]: 'pi-video',
  [IntegrationType.MQTT]: 'pi-arrow-right-arrow-left', [IntegrationType.DOCKER]: 'pi-box', [IntegrationType.PORTAINER]: 'pi-box',
  [IntegrationType.WHATS_UP_DOCKER]: 'pi-sync', [IntegrationType.TRAEFIK]: 'pi-directions', [IntegrationType.NGINX_PROXY_MANAGER]: 'pi-directions',
  [IntegrationType.AUTHENTIK]: 'pi-id-card', [IntegrationType.VAULTWARDEN]: 'pi-key', [IntegrationType.HEADSCALE]: 'pi-sitemap',
  [IntegrationType.TAILSCALE]: 'pi-sitemap', [IntegrationType.WG_EASY]: 'pi-lock', [IntegrationType.BACKREST]: 'pi-history', [IntegrationType.BESZEL]: 'pi-chart-line', [IntegrationType.NETALERTX]: 'pi-wifi', [IntegrationType.CROWDSEC]: 'pi-shield', [IntegrationType.DOCKGE]: 'pi-box', [IntegrationType.BAZARR]: 'pi-comment', [IntegrationType.HOMEBOX]: 'pi-warehouse', [IntegrationType.ANTIGRAVITY]: 'pi-sparkles', [IntegrationType.AGENT]: 'pi-desktop', [IntegrationType.PLUGIN]: 'pi-box', [IntegrationType.JELLYFIN]: 'pi-play',
  [IntegrationType.JELLYSEERR]: 'pi-ticket', [IntegrationType.SONARR]: 'pi-desktop', [IntegrationType.RADARR]: 'pi-video',
  [IntegrationType.LIDARR]: 'pi-headphones', [IntegrationType.PROWLARR]: 'pi-search', [IntegrationType.QBITTORRENT]: 'pi-download',
  [IntegrationType.TRANSMISSION]: 'pi-download', [IntegrationType.SABNZBD]: 'pi-download', [IntegrationType.NAVIDROME]: 'pi-headphones',
  [IntegrationType.AUDIOBOOKSHELF]: 'pi-book', [IntegrationType.IMMICH]: 'pi-image', [IntegrationType.NEXTCLOUD]: 'pi-cloud',
  [IntegrationType.SYNCTHING]: 'pi-sync', [IntegrationType.PAPERLESS]: 'pi-file', [IntegrationType.GITEA]: 'pi-github',
  [IntegrationType.OLLAMA]: 'pi-microchip-ai', [IntegrationType.N8N]: 'pi-sitemap', [IntegrationType.GOTIFY]: 'pi-send',
  [IntegrationType.CHANGEDETECTION]: 'pi-eye', [IntegrationType.MINIFLUX]: 'pi-book',
};

/**
 * Widgets that fit a service's board: everything for that service except widgets that show one item picked in
 * their settings (one node, one disk...), which would be empty on a new board.
 */
export function serviceBoardWidgets(type: string): WidgetDefinition[] {
  return WIDGET_CATALOG.filter(widget => widget.integrationType === type && !widget.target);
}

/** Every kind of service that has a ready-made board, in catalog order. Custom REST API is not a service. */
export function serviceBoardTypes(): string[] {
  return [...new Set(WIDGET_CATALOG.map(widget => widget.integrationType as string))]
    .filter(type => type !== IntegrationType.CUSTOM && serviceBoardWidgets(type).length > 0);
}

export interface Placed {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Places widgets one by one in the order given, each at the highest free spot of the grid (leftmost on a tie), so
 * small widgets fill the gaps beside tall ones and nothing overlaps.
 */
export function packWidgets(sizes: {width: number; height: number}[], columns = BOARD_COLUMNS): Placed[] {
  const heights = new Array<number>(columns).fill(0);
  return sizes.map(size => {
    const width = Math.min(Math.max(1, size.width), columns);
    let best = {x: 0, y: Number.MAX_SAFE_INTEGER};
    for (let x = 0; x + width <= columns; x++) {
      const y = Math.max(...heights.slice(x, x + width));
      if (y < best.y) best = {x, y};
    }
    for (let x = best.x; x < best.x + width; x++) heights[x] = best.y + size.height;
    return {x: best.x, y: best.y, width, height: size.height};
  });
}

/** The ready-made board of one service, as a dashboard file the import creates a board from. */
export function serviceBoard(type: string, name: string): DashboardExportDto {
  const widgets = serviceBoardWidgets(type);
  const placed = packWidgets(widgets.map(widget => ({width: widget.defaultWidth, height: widget.defaultHeight})));
  return {
    format: DASHBOARD_FILE_FORMAT,
    version: 1,
    layoutName: name,
    widgets: widgets.map((widget, index) => ({
      requiredIntegration: type as IntegrationType,
      type: widget.type,
      ...placed[index],
      settings: {},
    })),
  };
}
