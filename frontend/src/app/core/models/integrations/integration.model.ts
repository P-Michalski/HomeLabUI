export enum IntegrationAuthType {
  NONE = 'NONE',
  BASIC = 'BASIC',
  BEARER_TOKEN = 'BEARER_TOKEN',
  CUSTOM_HEADER = 'CUSTOM_HEADER',
  QUERY_PARAM = 'QUERY_PARAM',
  PROXMOX_API_TOKEN = 'PROXMOX_API_TOKEN',
  SESSION_COOKIE_FLOW = 'SESSION_COOKIE_FLOW',
  WEBSOCKET_AUTH = 'WEBSOCKET_AUTH',
  CLIENT_CERTIFICATE = 'CLIENT_CERTIFICATE'
}

export enum IntegrationType {
  ADGUARD_HOME = 'ADGUARD_HOME',
  UPTIME_KUMA = 'UPTIME_KUMA',
  PROXMOX = 'PROXMOX',
  TRUENAS = 'TRUENAS',
  NEXTCLOUD = 'NEXTCLOUD',
  IMMICH = 'IMMICH',
  SYNCTHING = 'SYNCTHING',
  NGINX_PROXY_MANAGER = 'NGINX_PROXY_MANAGER',
  PULSE = 'PULSE',
  GLANCES = 'GLANCES',
  TRAEFIK = 'TRAEFIK',
  PROMETHEUS = 'PROMETHEUS',
  GITEA = 'GITEA',
  SONARR = 'SONARR',
  RADARR = 'RADARR',
  QBITTORRENT = 'QBITTORRENT',
  PIHOLE = 'PIHOLE',
  JELLYFIN = 'JELLYFIN',
  PORTAINER = 'PORTAINER',
  OLLAMA = 'OLLAMA',
  TRANSMISSION = 'TRANSMISSION',
  SABNZBD = 'SABNZBD',
  LIDARR = 'LIDARR',
  PROWLARR = 'PROWLARR',
  NETDATA = 'NETDATA',
  ALERTMANAGER = 'ALERTMANAGER',
  WHATS_UP_DOCKER = 'WHATS_UP_DOCKER',
  TECHNITIUM = 'TECHNITIUM',
  GOTIFY = 'GOTIFY',
  CHANGEDETECTION = 'CHANGEDETECTION',
  MINIFLUX = 'MINIFLUX',
  AUDIOBOOKSHELF = 'AUDIOBOOKSHELF',
  NAVIDROME = 'NAVIDROME',
  N8N = 'N8N',
  UPSNAP = 'UPSNAP',
  SPEEDTEST_TRACKER = 'SPEEDTEST_TRACKER',
  SCRUTINY = 'SCRUTINY',
  PROXMOX_BACKUP_SERVER = 'PROXMOX_BACKUP_SERVER',
  UNIFI = 'UNIFI',
  HOME_ASSISTANT = 'HOME_ASSISTANT',
  NUT = 'NUT',
  HEALTHCHECKS = 'HEALTHCHECKS',
  PAPERLESS = 'PAPERLESS',
  JELLYSEERR = 'JELLYSEERR',
  DOCKER = 'DOCKER',
  AUTHENTIK = 'AUTHENTIK',
  GRAFANA = 'GRAFANA',
  VAULTWARDEN = 'VAULTWARDEN',
  FRIGATE = 'FRIGATE',
  MQTT = 'MQTT',
  HEADSCALE = 'HEADSCALE',
  TAILSCALE = 'TAILSCALE',
  WG_EASY = 'WG_EASY',
  BACKREST = 'BACKREST',
  BESZEL = 'BESZEL',
  NETALERTX = 'NETALERTX',
  CROWDSEC = 'CROWDSEC',
  DOCKGE = 'DOCKGE',
  BAZARR = 'BAZARR',
  HOMEBOX = 'HOMEBOX',
  ANTIGRAVITY = 'ANTIGRAVITY',
  /** A HomeLabUI agent on a host; added on the Agents page. */
  AGENT = 'AGENT',
  /** Added from a declarative plugin; IntegrationResponse.plugin names it. */
  PLUGIN = 'PLUGIN',
  CUSTOM = 'CUSTOM'
}

export interface IntegrationRequest {
  name: string;
  type: IntegrationType;
  url: string;

  authType: IntegrationAuthType;
  authCredentials?: Record<string, string>;

  settings?: Record<string, any>;
  isActive: boolean;
}

/** Data for the edit form. Secrets are never sent, only whether one is stored. */
export interface IntegrationDetailsResponse {
  id: string;
  name: string;
  type: IntegrationType;
  url: string;
  authType: IntegrationAuthType;
  isActive: boolean;
  visibleCredentials: Record<string, string>;
  hasStoredSecret: boolean;
  ignoreTls: boolean;
  additionalUrls: string[];
}

export interface IntegrationResponse {
  id: string;
  name: string;
  type: IntegrationType;
  url: string;

  authType: IntegrationAuthType;

  isActive: boolean;
  /** The plugin an integration of type PLUGIN was added from. */
  plugin?: string | null;
}
