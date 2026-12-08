import {Component, computed, DestroyRef, inject, model, OnInit, output, signal, viewChild} from '@angular/core';
import {CommonModule} from '@angular/common';
import {AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators} from '@angular/forms';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {DialogModule} from 'primeng/dialog';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {PasswordModule} from 'primeng/password';
import {CheckboxModule} from 'primeng/checkbox';
import {TextareaModule} from 'primeng/textarea';
import {TooltipModule} from 'primeng/tooltip';
import {Select, SelectModule} from 'primeng/select';
import {PopoverModule} from 'primeng/popover';
import {IntegrationService} from '../../../core/services/integrations/integration.service';
import {
  IntegrationAuthType,
  IntegrationDetailsResponse,
  IntegrationRequest,
  IntegrationType
} from '../../../core/models/integrations/integration.model';
import {HelpLine, INTEGRATION_HELP} from './integration-help';

/** A piece of a setup note, where the notes use **bold** for screen names and `code` for values. */
export interface HelpPart {
  text: string;
  bold?: boolean;
  code?: boolean;
}

export function helpParts(text: string): HelpPart[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(part => part.length > 0).map(part => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return {text: part.slice(2, -2), bold: true};
    }
    return part.startsWith('`') && part.endsWith('`') ? {text: part.slice(1, -1), code: true} : {text: part};
  });
}

// Mapa definiująca, jakie typy autoryzacji wspiera dana integracja
const AUTH_METHODS_MAP: Record<IntegrationType, { label: string; value: IntegrationAuthType }[]> = {
  [IntegrationType.ADGUARD_HOME]: [
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC}
  ],
  // Uptime Kuma accepts its API key as the password of a Basic Auth login with an empty username.
  [IntegrationType.UPTIME_KUMA]: [
    {label: 'API Key', value: IntegrationAuthType.BASIC}
  ],
  [IntegrationType.PROXMOX]: [
    {label: 'API Token', value: IntegrationAuthType.PROXMOX_API_TOKEN}
  ],
  [IntegrationType.TRUENAS]: [
    {label: 'API Key', value: IntegrationAuthType.WEBSOCKET_AUTH}
  ],
  [IntegrationType.NEXTCLOUD]: [
    {label: 'App Password', value: IntegrationAuthType.BASIC}
  ],
  // Immich reads its API key from a fixed header, set by FIXED_HEADER_NAMES.
  [IntegrationType.IMMICH]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  [IntegrationType.SYNCTHING]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  // Nginx Proxy Manager exchanges the email and password for a short-lived token.
  [IntegrationType.NGINX_PROXY_MANAGER]: [
    {label: 'Email and Password', value: IntegrationAuthType.SESSION_COOKIE_FLOW}
  ],
  // Pulse reads its API token from a fixed header, set by FIXED_HEADER_NAMES.
  [IntegrationType.PULSE]: [
    {label: 'API Token', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  [IntegrationType.GLANCES]: [
    {label: 'None', value: IntegrationAuthType.NONE},
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC}
  ],
  [IntegrationType.TRAEFIK]: [
    {label: 'None', value: IntegrationAuthType.NONE},
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC}
  ],
  [IntegrationType.PROMETHEUS]: [
    {label: 'None', value: IntegrationAuthType.NONE},
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC}
  ],
  [IntegrationType.GITEA]: [
    {label: 'Access Token', value: IntegrationAuthType.BEARER_TOKEN}
  ],
  // Sonarr and Radarr read their API key from a fixed header, set by FIXED_HEADER_NAMES.
  [IntegrationType.SONARR]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  [IntegrationType.RADARR]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  // qBittorrent exchanges the username and password for a session cookie.
  [IntegrationType.QBITTORRENT]: [
    {label: 'Username and Password', value: IntegrationAuthType.SESSION_COOKIE_FLOW}
  ],
  // Pi-hole exchanges its password for a session.
  [IntegrationType.PIHOLE]: [
    {label: 'Password', value: IntegrationAuthType.SESSION_COOKIE_FLOW}
  ],
  // Jellyfin reads its API key from the Authorization header, in the form built by JellyfinService.
  [IntegrationType.JELLYFIN]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  // Portainer reads its API key from a fixed header, set by FIXED_HEADER_NAMES.
  [IntegrationType.PORTAINER]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  [IntegrationType.OLLAMA]: [
    {label: 'None', value: IntegrationAuthType.NONE},
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC}
  ],
  [IntegrationType.TRANSMISSION]: [
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC},
    {label: 'None', value: IntegrationAuthType.NONE}
  ],
  // SABnzbd reads its API key from a fixed query parameter, set by FIXED_PARAM_NAMES.
  [IntegrationType.SABNZBD]: [
    {label: 'API Key', value: IntegrationAuthType.QUERY_PARAM}
  ],
  // Lidarr reads its API key from a fixed header, set by FIXED_HEADER_NAMES.
  [IntegrationType.LIDARR]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  // Prowlarr reads its API key from a fixed header, set by FIXED_HEADER_NAMES.
  [IntegrationType.PROWLARR]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  [IntegrationType.NETDATA]: [
    {label: 'None', value: IntegrationAuthType.NONE},
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC}
  ],
  [IntegrationType.ALERTMANAGER]: [
    {label: 'None', value: IntegrationAuthType.NONE},
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC}
  ],
  [IntegrationType.WHATS_UP_DOCKER]: [
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC}
  ],
  [IntegrationType.TECHNITIUM]: [
    {label: 'API Token', value: IntegrationAuthType.BEARER_TOKEN}
  ],
  // Gotify reads its client token from a fixed header, set by FIXED_HEADER_NAMES.
  [IntegrationType.GOTIFY]: [
    {label: 'Client Token', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  // Changedetection.io reads its API key from a fixed header, set by FIXED_HEADER_NAMES.
  [IntegrationType.CHANGEDETECTION]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  // Miniflux reads its API key from a fixed header, set by FIXED_HEADER_NAMES.
  [IntegrationType.MINIFLUX]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  [IntegrationType.AUDIOBOOKSHELF]: [
    {label: 'API Key', value: IntegrationAuthType.BEARER_TOKEN}
  ],
  // Navidrome signs each request with the username and password, as the Subsonic protocol requires.
  [IntegrationType.NAVIDROME]: [
    {label: 'Username and Password', value: IntegrationAuthType.SESSION_COOKIE_FLOW}
  ],
  // n8n reads its API key from a fixed header, set by FIXED_HEADER_NAMES.
  [IntegrationType.N8N]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  // UpSnap is built on PocketBase, which has no API keys: the integration signs in like the web interface.
  [IntegrationType.UPSNAP]: [
    {label: 'Username and Password', value: IntegrationAuthType.SESSION_COOKIE_FLOW}
  ],
  [IntegrationType.HOME_ASSISTANT]: [
    {label: 'Long-Lived Access Token', value: IntegrationAuthType.BEARER_TOKEN}
  ],
  [IntegrationType.SPEEDTEST_TRACKER]: [
    {label: 'API Token', value: IntegrationAuthType.BEARER_TOKEN}
  ],
  // Scrutiny has no login of its own; Basic Auth is for a reverse proxy in front of it.
  [IntegrationType.SCRUTINY]: [
    {label: 'None', value: IntegrationAuthType.NONE},
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC}
  ],
  // A PBS API token is a token ID and a secret, like Proxmox VE's; the backend sends them in PBS's header format.
  [IntegrationType.PROXMOX_BACKUP_SERVER]: [
    {label: 'API Token', value: IntegrationAuthType.PROXMOX_API_TOKEN}
  ],
  // UniFi Network signs in with a local account, like its own web interface.
  [IntegrationType.UNIFI]: [
    {label: 'Username and Password', value: IntegrationAuthType.SESSION_COOKIE_FLOW}
  ],
  // Reading a NUT server is anonymous: upsd only limits who may connect (LISTEN, firewall).
  [IntegrationType.NUT]: [
    {label: 'None', value: IntegrationAuthType.NONE}
  ],
  // A project API key; the read-only key is enough unless checks should be paused from the dashboard.
  [IntegrationType.HEALTHCHECKS]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  // Paperless-ngx reads its API token from "Authorization: Token ...", which the backend builds from the key.
  [IntegrationType.PAPERLESS]: [
    {label: 'API Token', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  [IntegrationType.JELLYSEERR]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  // The Docker Engine API on TCP needs TLS with a client certificate (port 2376); plain http (2375) has no login at all.
  [IntegrationType.DOCKER]: [
    {label: 'Client Certificate (TLS)', value: IntegrationAuthType.CLIENT_CERTIFICATE},
    {label: 'None (insecure, port 2375)', value: IntegrationAuthType.NONE}
  ],
  [IntegrationType.AUTHENTIK]: [
    {label: 'API Token', value: IntegrationAuthType.BEARER_TOKEN}
  ],
  // A service account token with the Viewer role.
  [IntegrationType.GRAFANA]: [
    {label: 'Service Account Token', value: IntegrationAuthType.BEARER_TOKEN}
  ],
  // Vaultwarden has no API keys for its admin panel: the integration signs in with the admin token, as the panel does.
  [IntegrationType.VAULTWARDEN]: [
    {label: 'Admin Token', value: IntegrationAuthType.SESSION_COOKIE_FLOW}
  ],
  // Port 5000 has no login; port 8971 needs a Frigate user, and the integration signs in like the web interface.
  [IntegrationType.FRIGATE]: [
    {label: 'None (port 5000)', value: IntegrationAuthType.NONE},
    {label: 'Username and Password (port 8971)', value: IntegrationAuthType.SESSION_COOKIE_FLOW}
  ],
  // MQTT sends the username and password in its own CONNECT packet; the backend reads them from the Basic Auth fields.
  [IntegrationType.MQTT]: [
    {label: 'Username and Password', value: IntegrationAuthType.BASIC},
    {label: 'None', value: IntegrationAuthType.NONE}
  ],
  // An API key from "headscale apikeys create".
  [IntegrationType.HEADSCALE]: [
    {label: 'API Key', value: IntegrationAuthType.BEARER_TOKEN}
  ],
  // An API access token from the Tailscale admin console; the address is https://api.tailscale.com.
  [IntegrationType.TAILSCALE]: [
    {label: 'API Access Token', value: IntegrationAuthType.BEARER_TOKEN}
  ],
  // wg-easy 15 takes the admin's username and password as Basic Auth; wg-easy 14 only needs the password.
  // Backrest needs no login until users are added in its settings; then it accepts HTTP Basic auth.
  [IntegrationType.BACKREST]: [
    {label: 'None', value: IntegrationAuthType.NONE},
    {label: 'Username and Password', value: IntegrationAuthType.BASIC}
  ],
  // Beszel is PocketBase: the app signs in as a Beszel user and keeps the session.
  [IntegrationType.BESZEL]: [
    {label: 'Email and Password', value: IntegrationAuthType.SESSION_COOKIE_FLOW}
  ],
  // The API token from Settings → General, sent as a bearer token to the API port (20212).
  [IntegrationType.NETALERTX]: [
    {label: 'API Token', value: IntegrationAuthType.BEARER_TOKEN}
  ],
  // A machine added with "cscli machines add": its name and password.
  [IntegrationType.CROWDSEC]: [
    {label: 'Machine and Password', value: IntegrationAuthType.SESSION_COOKIE_FLOW}
  ],
  // Dockge has no API keys: the app signs in to its Socket.IO interface like the web page does.
  [IntegrationType.DOCKGE]: [
    {label: 'Username and Password', value: IntegrationAuthType.SESSION_COOKIE_FLOW}
  ],
  // The API key from Settings → General.
  [IntegrationType.BAZARR]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  // An API key from Profile → API keys, sent as a bearer token.
  [IntegrationType.HOMEBOX]: [
    {label: 'API Key', value: IntegrationAuthType.BEARER_TOKEN}
  ],
  [IntegrationType.WG_EASY]: [
    {label: 'Username and Password', value: IntegrationAuthType.BASIC}
  ],
  // A Gemini API key from Google AI Studio, sent in x-goog-api-key; an optional GitHub token lets agents push.
  [IntegrationType.ANTIGRAVITY]: [
    {label: 'API Key', value: IntegrationAuthType.CUSTOM_HEADER}
  ],
  // Agents are added on the Agents page and need no login: the agent has its own token.
  [IntegrationType.AGENT]: [
    {label: 'None', value: IntegrationAuthType.NONE}
  ],
  // Plugins are added on the Plugins page; editing one offers the methods a plugin may use.
  [IntegrationType.PLUGIN]: [
    {label: 'None', value: IntegrationAuthType.NONE},
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC},
    {label: 'Bearer Token', value: IntegrationAuthType.BEARER_TOKEN},
    {label: 'Custom Header', value: IntegrationAuthType.CUSTOM_HEADER},
    {label: 'Query Parameter', value: IntegrationAuthType.QUERY_PARAM}
  ],
  [IntegrationType.CUSTOM]: [
    {label: 'None', value: IntegrationAuthType.NONE},
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC},
    {label: 'Bearer Token', value: IntegrationAuthType.BEARER_TOKEN},
    {label: 'Custom Header', value: IntegrationAuthType.CUSTOM_HEADER},
    {label: 'Query Parameter', value: IntegrationAuthType.QUERY_PARAM}
  ]
};

/** Integrations that are not reached over HTTP, with the address scheme they use. */
export const NON_HTTP_SCHEMES: Partial<Record<IntegrationType, string>> = {
  [IntegrationType.NUT]: 'nut',
  [IntegrationType.MQTT]: 'mqtts?',
  [IntegrationType.AGENT]: 'agent',
};

/** http(s):// for web services; nut:// for a NUT server; mqtt(s):// for an MQTT broker. Reads the type from the same form. */
export function urlForType(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  if (!value) return null;
  const type = control.parent?.get('type')?.value as IntegrationType | undefined;
  const scheme = type ? NON_HTTP_SCHEMES[type] : undefined;
  const pattern = scheme ? new RegExp(`^${scheme}://[^\\s/]+`) : /^https?:\/\/.+/;
  return pattern.test(value) ? null : {pattern: true};
}

const GEMINI_API_URL = 'https://generativelanguage.googleapis.com';

// Services that read their API key from one specific header, so there is nothing to ask the user.
const FIXED_HEADER_NAMES: Partial<Record<IntegrationType, string>> = {
  [IntegrationType.N8N]: 'X-N8N-API-KEY',
  [IntegrationType.MINIFLUX]: 'X-Auth-Token',
  [IntegrationType.CHANGEDETECTION]: 'x-api-key',
  [IntegrationType.GOTIFY]: 'X-Gotify-Key',
  [IntegrationType.PROWLARR]: 'X-Api-Key',
  [IntegrationType.LIDARR]: 'X-Api-Key',
  [IntegrationType.PORTAINER]: 'X-API-Key',
  [IntegrationType.JELLYFIN]: 'Authorization',
  [IntegrationType.RADARR]: 'X-Api-Key',
  [IntegrationType.SONARR]: 'X-Api-Key',
  [IntegrationType.IMMICH]: 'x-api-key',
  [IntegrationType.SYNCTHING]: 'X-API-Key',
  [IntegrationType.PULSE]: 'X-API-Token',
  [IntegrationType.HEALTHCHECKS]: 'X-Api-Key',
  [IntegrationType.PAPERLESS]: 'Authorization',
  [IntegrationType.JELLYSEERR]: 'X-Api-Key',
  [IntegrationType.BAZARR]: 'X-API-KEY',
  [IntegrationType.ANTIGRAVITY]: 'x-goog-api-key',
};

// Services that read their API key from one specific query parameter, so there is nothing to ask the user.
const FIXED_PARAM_NAMES: Partial<Record<IntegrationType, string>> = {
  [IntegrationType.SABNZBD]: 'apikey',
};

/** Alphabetical by name. Custom REST API is not a product, so it stays at the end. */
function sortedIntegrationTypes(types: { label: string; value: IntegrationType }[]) {
  const isCustom = (type: IntegrationType) => type === IntegrationType.CUSTOM;
  return [...types].sort((a, b) =>
    Number(isCustom(a.value)) - Number(isCustom(b.value)) || a.label.localeCompare(b.label, 'en', {sensitivity: 'base'}));
}

import {TranslatePipe} from '@ngx-translate/core';

@Component({
  selector: 'app-add-integration-dialog',
  standalone: true,
  imports: [TranslatePipe,
    CommonModule,
    ReactiveFormsModule,
    DialogModule,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    CheckboxModule,
    TextareaModule,
    TooltipModule,
    SelectModule,
    PopoverModule,
  ],
  templateUrl: './add-integration-dialog.component.html',
  styleUrl: './add-integration-dialog.component.scss',
})
export class AddIntegrationDialogComponent implements OnInit {
  visible = model<boolean>(false);
  integrationSaved = output<void>();

  private fb = inject(FormBuilder);
  private integrationService = inject(IntegrationService);
  private destroyRef = inject(DestroyRef);

  integrationTypes = signal(sortedIntegrationTypes([
    {label: 'AdGuard Home', value: IntegrationType.ADGUARD_HOME},
    {label: 'Uptime Kuma', value: IntegrationType.UPTIME_KUMA},
    {label: 'Proxmox VE', value: IntegrationType.PROXMOX},
    {label: 'TrueNAS', value: IntegrationType.TRUENAS},
    {label: 'Nextcloud', value: IntegrationType.NEXTCLOUD},
    {label: 'Immich', value: IntegrationType.IMMICH},
    {label: 'Syncthing', value: IntegrationType.SYNCTHING},
    {label: 'Nginx Proxy Manager', value: IntegrationType.NGINX_PROXY_MANAGER},
    {label: 'Pulse', value: IntegrationType.PULSE},
    {label: 'Glances', value: IntegrationType.GLANCES},
    {label: 'Traefik', value: IntegrationType.TRAEFIK},
    {label: 'Prometheus', value: IntegrationType.PROMETHEUS},
    {label: 'Gitea', value: IntegrationType.GITEA},
    {label: 'Sonarr', value: IntegrationType.SONARR},
    {label: 'Radarr', value: IntegrationType.RADARR},
    {label: 'qBittorrent', value: IntegrationType.QBITTORRENT},
    {label: 'Pi-hole', value: IntegrationType.PIHOLE},
    {label: 'Jellyfin', value: IntegrationType.JELLYFIN},
    {label: 'Portainer', value: IntegrationType.PORTAINER},
    {label: 'Ollama', value: IntegrationType.OLLAMA},
    {label: 'Transmission', value: IntegrationType.TRANSMISSION},
    {label: 'SABnzbd', value: IntegrationType.SABNZBD},
    {label: 'Lidarr', value: IntegrationType.LIDARR},
    {label: 'Prowlarr', value: IntegrationType.PROWLARR},
    {label: 'Netdata', value: IntegrationType.NETDATA},
    {label: 'Alertmanager', value: IntegrationType.ALERTMANAGER},
    {label: 'What\'s Up Docker', value: IntegrationType.WHATS_UP_DOCKER},
    {label: 'Technitium DNS', value: IntegrationType.TECHNITIUM},
    {label: 'Gotify', value: IntegrationType.GOTIFY},
    {label: 'Changedetection.io', value: IntegrationType.CHANGEDETECTION},
    {label: 'Miniflux', value: IntegrationType.MINIFLUX},
    {label: 'Audiobookshelf', value: IntegrationType.AUDIOBOOKSHELF},
    {label: 'Navidrome', value: IntegrationType.NAVIDROME},
    {label: 'n8n', value: IntegrationType.N8N},
    {label: 'UpSnap', value: IntegrationType.UPSNAP},
    {label: 'Speedtest Tracker', value: IntegrationType.SPEEDTEST_TRACKER},
    {label: 'Scrutiny', value: IntegrationType.SCRUTINY},
    {label: 'Proxmox Backup Server', value: IntegrationType.PROXMOX_BACKUP_SERVER},
    {label: 'UniFi Network', value: IntegrationType.UNIFI},
    {label: 'Home Assistant', value: IntegrationType.HOME_ASSISTANT},
    {label: 'NUT (Network UPS Tools)', value: IntegrationType.NUT},
    {label: 'Healthchecks', value: IntegrationType.HEALTHCHECKS},
    {label: 'Paperless-ngx', value: IntegrationType.PAPERLESS},
    {label: 'Jellyseerr / Seerr', value: IntegrationType.JELLYSEERR},
    {label: 'Docker Engine', value: IntegrationType.DOCKER},
    {label: 'authentik', value: IntegrationType.AUTHENTIK},
    {label: 'Grafana', value: IntegrationType.GRAFANA},
    {label: 'Vaultwarden', value: IntegrationType.VAULTWARDEN},
    {label: 'Frigate', value: IntegrationType.FRIGATE},
    {label: 'MQTT broker', value: IntegrationType.MQTT},
    {label: 'Headscale', value: IntegrationType.HEADSCALE},
    {label: 'Tailscale', value: IntegrationType.TAILSCALE},
    {label: 'WireGuard (wg-easy)', value: IntegrationType.WG_EASY},
    {label: 'Backrest', value: IntegrationType.BACKREST},
    {label: 'Beszel', value: IntegrationType.BESZEL},
    {label: 'NetAlertX', value: IntegrationType.NETALERTX},
    {label: 'CrowdSec', value: IntegrationType.CROWDSEC},
    {label: 'Dockge', value: IntegrationType.DOCKGE},
    {label: 'Bazarr', value: IntegrationType.BAZARR},
    {label: 'Homebox', value: IntegrationType.HOMEBOX},
    {label: 'Google Antigravity', value: IntegrationType.ANTIGRAVITY},
    {label: 'Custom REST API', value: IntegrationType.CUSTOM}
  ]));

  private typeSelect = viewChild<Select>('typeSelect');
  private keysTypedBeforeTypeSearch = '';

  // Lista autoryzacji zależy od wybranej integracji (domyślnie inicjowana dla AdGuard)
  authTypes = signal(AUTH_METHODS_MAP[IntegrationType.ADGUARD_HOME]);

  /**
   * Typing on the closed list opens it, but keys pressed before its search box has focus would be lost.
   * Once the box is open, typing goes straight to it and no longer reaches this handler.
   */
  rememberKeyTypedBeforeTypeSearch(event: KeyboardEvent) {
    if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      this.keysTypedBeforeTypeSearch += event.key;
    }
  }

  searchWithKeysTypedBeforeTypeSearch() {
    const select = this.typeSelect();
    const search = select?.filterViewChild?.nativeElement;
    if (select && search && this.keysTypedBeforeTypeSearch) {
      search.value = this.keysTypedBeforeTypeSearch + search.value;
      select.onFilterInputChange({target: search} as unknown as Event);
    }
    this.keysTypedBeforeTypeSearch = '';
  }

  /** Lets Enter pick the best match straight after typing: a name starting with the text, or else the first result. */
  highlightBestTypeMatch(typed: string) {
    const select = this.typeSelect();
    if (select) {
      const startsWithTyped = select.visibleOptions().findIndex((option: {
        label: string
      }) => option.label.toLowerCase().startsWith(typed.toLowerCase()));
      select.focusedOptionIndex.set(startsWithTyped >= 0 ? startsWithTyped : select.findFirstOptionIndex());
    }
  }

  form = this.fb.group({
    name: ['', Validators.required],
    type: [IntegrationType.ADGUARD_HOME, Validators.required],
    url: ['', [Validators.required, urlForType]],
    authType: [IntegrationAuthType.BASIC, Validators.required],

    authCredentials: this.fb.group({
      username: [''],
      password: [''],
      token: [''],
      headerName: ['X-API-Key'],
      headerValue: [''],
      paramName: ['apikey'],
      paramValue: [''],
      caCertificate: [''],
      clientCertificate: [''],
      clientKey: ['']
    }),

    ignoreTls: [false],
    additionalUrls: [''],
    isActive: [true]
  });

  get selectedAuthType(): IntegrationAuthType {
    return this.form.get('authType')?.value as IntegrationAuthType;
  }

  get usesSingleSecret(): boolean {
    const type = this.form.get('type')?.value;
    return type === IntegrationType.UPTIME_KUMA || type === IntegrationType.TRUENAS || type === IntegrationType.PIHOLE
      || type === IntegrationType.VAULTWARDEN;
  }

  /** Setup notes for the chosen type, so users can see where to find the key without leaving the form. */
  get setupHelp(): HelpLine[] {
    const type = this.form.get('type')?.value as IntegrationType | null;
    return type ? INTEGRATION_HELP[type] ?? [] : [];
  }

  get selectedTypeLabel(): string {
    const type = this.form.get('type')?.value;
    return this.integrationTypes().find(option => option.value === type)?.label ?? '';
  }

  helpCode(line: HelpLine): string | null {
    return 'code' in line ? line.code : null;
  }

  helpText(line: HelpLine): HelpPart[] {
    return 'text' in line ? helpParts(line.text) : [];
  }

  get fixedHeaderName(): string | undefined {
    const type = this.form.get('type')?.value;
    return type ? FIXED_HEADER_NAMES[type] : undefined;
  }

  get fixedParamName(): string | undefined {
    const type = this.form.get('type')?.value;
    return type ? FIXED_PARAM_NAMES[type] : undefined;
  }

  /** Google Antigravity can also keep a GitHub token, which Google's egress proxy adds to the agents' GitHub requests. */
  get takesGithubToken(): boolean {
    return this.form.get('type')?.value === IntegrationType.ANTIGRAVITY;
  }

  get requiresHttps(): boolean {
    return this.form.get('type')?.value === IntegrationType.TRUENAS;
  }

  get supportsAdditionalUrls(): boolean {
    return this.form.get('type')?.value === IntegrationType.PROXMOX;
  }

  private get additionalUrls(): string[] {
    if (!this.supportsAdditionalUrls) {
      return [];
    }
    return (this.form.get('additionalUrls')?.value ?? '')
      .split(/\r?\n/)
      .map(url => url.trim())
      .filter(url => url.length > 0);
  }

  private get hasInvalidAdditionalUrl(): boolean {
    return this.additionalUrls.some(url => !/^https?:\/\/.+/.test(url));
  }

  get additionalUrlsError(): string | null {
    return this.validationVisible() && this.hasInvalidAdditionalUrl
      ? 'APP.INTEGRATION_FORM.ADDRESSES_INVALID'
      : null;
  }

  get usernamePlaceholder(): string {
    if (this.selectedAuthType === IntegrationAuthType.SESSION_COOKIE_FLOW && this.form.get('type')?.value === IntegrationType.NGINX_PROXY_MANAGER) {
      return 'APP.INTEGRATION_FORM.EMAIL';
    }
    return this.selectedAuthType === IntegrationAuthType.PROXMOX_API_TOKEN ? 'Token ID' : 'APP.INTEGRATION_FORM.USERNAME';
  }

  get secretLabel(): string {
    if (this.usesSingleSecret) {
      const type = this.form.get('type')?.value;
      if (type === IntegrationType.VAULTWARDEN) return 'APP.INTEGRATION_FORM.ADMIN_TOKEN';
      return type === IntegrationType.PIHOLE ? 'APP.INTEGRATION_FORM.PASSWORD' : 'APP.INTEGRATION_FORM.API_KEY';
    }
    return this.selectedAuthType === IntegrationAuthType.PROXMOX_API_TOKEN ? 'Secret' : 'APP.INTEGRATION_FORM.PASSWORD';
  }

  isTesting = signal(false);
  isSaving = signal(false);
  saveFailed = signal(false);
  validationVisible = signal(false);
  testSuccess = signal<boolean | null>(null);

  private editing = signal<IntegrationDetailsResponse | null>(null);
  isEditing = computed(() => this.editing() !== null);

  secretPlaceholder(label: string): string {
    const editing = this.editing();
    const keepsStoredSecret = editing?.hasStoredSecret && editing.authType === this.selectedAuthType;
    return keepsStoredSecret ? 'APP.INTEGRATION_FORM.KEEP' : label;
  }

  openForNew() {
    this.visible.set(true);
  }

  /**
   * A new integration with the type, address and name already filled in, for a service found by a network scan.
   * Only the credentials are left to the user. HTTPS addresses found by a scan usually have self-signed
   * certificates, so the certificate check starts off for them.
   */
  openPrefilled(type: IntegrationType, url: string, name: string) {
    this.form.patchValue({type, url, name});
    if (url.startsWith('https://')) this.form.get('ignoreTls')?.setValue(true);
    this.visible.set(true);
  }

  openForEdit(details: IntegrationDetailsResponse) {
    this.editing.set(details);
    this.form.patchValue({
      name: details.name,
      type: details.type,
      url: details.url,
      authType: details.authType,
      authCredentials: details.visibleCredentials,
      ignoreTls: details.ignoreTls,
      additionalUrls: details.additionalUrls.join('\n'),
      isActive: details.isActive,
    });
    this.form.get('type')?.disable({emitEvent: false});
    this.visible.set(true);
  }

  ngOnInit() {
    // Nasłuchujemy na zmianę typu integracji, aby dynamicznie podmieniać dostępne opcje autoryzacji
    this.form.get('type')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(type => {
        if (type) {
          const allowedAuths = AUTH_METHODS_MAP[type as IntegrationType];
          this.authTypes.set(allowedAuths);

          // Proxmox and TrueNAS ship with a self-signed certificate.
          if (!this.isEditing()) {
            this.form.get('ignoreTls')?.setValue(type === IntegrationType.PROXMOX || type === IntegrationType.TRUENAS || type === IntegrationType.PROXMOX_BACKUP_SERVER || type === IntegrationType.UNIFI);
          }

          // Google Antigravity always talks to the same Gemini API address.
          if (type === IntegrationType.ANTIGRAVITY && !this.form.get('url')?.value) {
            this.form.get('url')?.setValue(GEMINI_API_URL, {emitEvent: false});
            if (!this.form.get('name')?.value) this.form.get('name')?.setValue('Google Antigravity', {emitEvent: false});
          }

          // The address rule depends on the type (nut:// for NUT).
          this.form.get('url')?.updateValueAndValidity({emitEvent: false});

          // A new integration starts with the first method of its type. When editing, the saved method
          // stays, unless the integration type no longer supports it.
          const currentAuth = this.form.get('authType')?.value;
          if (!this.isEditing() || !allowedAuths.find(a => a.value === currentAuth)) {
            this.form.get('authType')?.setValue(allowedAuths[0].value);
          }
        }
      });
  }

  close() {
    this.visible.set(false);
    this.editing.set(null);
    this.form.get('type')?.enable({emitEvent: false});
    this.form.reset({
      type: IntegrationType.ADGUARD_HOME,
      authType: IntegrationAuthType.BASIC,
      ignoreTls: false,
      additionalUrls: '',
      isActive: true,
      authCredentials: {headerName: 'X-API-Key', paramName: 'apikey'}
    });
    this.authTypes.set(AUTH_METHODS_MAP[IntegrationType.ADGUARD_HOME]);
    this.testSuccess.set(null);
    this.saveFailed.set(false);
    this.validationVisible.set(false);
  }

  private preparePayload(): IntegrationRequest {
    const rawValue = this.form.getRawValue();
    const creds = rawValue.authCredentials;

    let cleanedCredentials: Record<string, string>;

    switch (rawValue.authType) {
      case IntegrationAuthType.BASIC:
      case IntegrationAuthType.PROXMOX_API_TOKEN:
      case IntegrationAuthType.WEBSOCKET_AUTH:
      case IntegrationAuthType.SESSION_COOKIE_FLOW:
        cleanedCredentials = {username: creds?.username || '', password: creds?.password || ''};
        break;
      case IntegrationAuthType.BEARER_TOKEN:
        cleanedCredentials = {token: creds?.token || ''};
        break;
      case IntegrationAuthType.CUSTOM_HEADER:
        cleanedCredentials = {
          headerName: this.fixedHeaderName ?? creds?.headerName ?? '',
          headerValue: creds?.headerValue || '',
          ...(this.takesGithubToken ? {token: creds?.token || ''} : {}),
        };
        break;
      case IntegrationAuthType.QUERY_PARAM:
        cleanedCredentials = {
          paramName: this.fixedParamName ?? creds?.paramName ?? '',
          paramValue: creds?.paramValue || ''
        };
        break;
      case IntegrationAuthType.CLIENT_CERTIFICATE:
        cleanedCredentials = {
          caCertificate: (creds?.caCertificate || '').trim(),
          clientCertificate: (creds?.clientCertificate || '').trim(),
          clientKey: (creds?.clientKey || '').trim()
        };
        break;
      case IntegrationAuthType.NONE:
      default:
        cleanedCredentials = {};
        break;
    }

    return {
      name: rawValue.name || '',
      type: rawValue.type as IntegrationType,
      url: rawValue.url || '',
      authType: rawValue.authType as IntegrationAuthType,
      authCredentials: cleanedCredentials,
      settings: {
        ignoreTls: rawValue.ignoreTls ?? false,
        ...(this.supportsAdditionalUrls ? {additionalUrls: this.additionalUrls} : {}),
      },
      isActive: rawValue.isActive ?? true
    };
  }

  private isReadyToSubmit(): boolean {
    for (const field of ['name', 'url']) {
      const control = this.form.get(field);
      control?.setValue((control.value ?? '').trim());
    }

    this.form.markAllAsTouched();
    const isValid = this.form.valid && !this.hasInvalidAdditionalUrl;
    this.validationVisible.set(!isValid);
    return isValid;
  }

  get nameError(): string | null {
    return this.validationVisible() && this.form.get('name')?.invalid ? 'APP.INTEGRATION_FORM.NAME_REQUIRED' : null;
  }

  /** An example address in the scheme of the chosen type. */
  get urlPlaceholder(): string {
    const type = this.form.get('type')?.value;
    if (type === IntegrationType.ANTIGRAVITY) return GEMINI_API_URL;
    return type === IntegrationType.NUT ? 'nut://192.168.1.100:3493' : 'http://192.168.1.100:8080';
  }

  get urlError(): string | null {
    const url = this.form.get('url');
    if (!this.validationVisible() || !url?.invalid) {
      return null;
    }
    return url.hasError('required') ? 'APP.INTEGRATION_FORM.URL_REQUIRED' : 'APP.INTEGRATION_FORM.URL_INVALID';
  }

  testConnection() {
    if (!this.isReadyToSubmit()) {
      return;
    }

    this.isTesting.set(true);
    this.testSuccess.set(null);

    const editing = this.editing();
    const test$ = editing
      ? this.integrationService.testExistingConnection(editing.id, this.preparePayload())
      : this.integrationService.testConnection(this.preparePayload());

    test$.subscribe({
      next: () => {
        this.isTesting.set(false);
        this.testSuccess.set(true);
      },
      error: () => {
        this.isTesting.set(false);
        this.testSuccess.set(false);
      }
    });
  }

  save() {
    if (!this.isReadyToSubmit()) {
      return;
    }

    this.isSaving.set(true);
    this.saveFailed.set(false);

    const editing = this.editing();
    const save$ = editing
      ? this.integrationService.updateIntegration(editing.id, this.preparePayload())
      : this.integrationService.createIntegration(this.preparePayload());

    save$.subscribe({
      next: () => {
        this.isSaving.set(false);
        this.integrationSaved.emit();
        this.close();
      },
      error: () => {
        this.isSaving.set(false);
        this.saveFailed.set(true);
      }
    });
  }
}
