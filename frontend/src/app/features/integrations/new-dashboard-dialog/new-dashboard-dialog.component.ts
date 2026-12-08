import {Component, computed, effect, inject, model, output, signal, untracked} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {NgTemplateOutlet} from '@angular/common';
import {DASHBOARD_FILE_FORMAT, DashboardExportDto, DashboardSummary, DashboardTemplate} from '../../../core/models/integrations/dashboard.model';
import {IntegrationResponse} from '../../../core/models/integrations/integration.model';
import {DashboardService} from '../../../core/services/integrations/dashboard.service';
import {IntegrationService} from '../../../core/services/integrations/integration.service';

export const INTEGRATION_LABELS: Record<string, string> = {
  ADGUARD_HOME: 'AdGuard Home',
  UPTIME_KUMA: 'Uptime Kuma',
  PROXMOX: 'Proxmox',
  TRUENAS: 'TrueNAS',
  NEXTCLOUD: 'Nextcloud',
  IMMICH: 'Immich',
  SYNCTHING: 'Syncthing',
  NGINX_PROXY_MANAGER: 'Nginx Proxy Manager',
  PULSE: 'Pulse',
  GLANCES: 'Glances',
  TRAEFIK: 'Traefik',
  PROMETHEUS: 'Prometheus',
  GITEA: 'Gitea',
  SONARR: 'Sonarr',
  RADARR: 'Radarr',
  QBITTORRENT: 'qBittorrent',
  PIHOLE: 'Pi-hole',
  JELLYFIN: 'Jellyfin',
  PORTAINER: 'Portainer',
  OLLAMA: 'Ollama',
  TRANSMISSION: 'Transmission',
  SABNZBD: 'SABnzbd',
  LIDARR: 'Lidarr',
  PROWLARR: 'Prowlarr',
  NETDATA: 'Netdata',
  ALERTMANAGER: 'Alertmanager',
  WHATS_UP_DOCKER: 'What\'s Up Docker',
  TECHNITIUM: 'Technitium DNS',
  GOTIFY: 'Gotify',
  CHANGEDETECTION: 'Changedetection.io',
  MINIFLUX: 'Miniflux',
  AUDIOBOOKSHELF: 'Audiobookshelf',
  NAVIDROME: 'Navidrome',
  N8N: 'n8n',
  UPSNAP: 'UpSnap',
  SPEEDTEST_TRACKER: 'Speedtest Tracker',
  SCRUTINY: 'Scrutiny',
  PROXMOX_BACKUP_SERVER: 'Proxmox Backup Server',
  UNIFI: 'UniFi Network',
  HOME_ASSISTANT: 'Home Assistant',
  NUT: 'NUT',
  HEALTHCHECKS: 'Healthchecks',
  PAPERLESS: 'Paperless-ngx',
  JELLYSEERR: 'Jellyseerr',
  DOCKER: 'Docker',
  AUTHENTIK: 'authentik',
  GRAFANA: 'Grafana',
  VAULTWARDEN: 'Vaultwarden',
  FRIGATE: 'Frigate',
  MQTT: 'MQTT',
  HEADSCALE: 'Headscale',
  TAILSCALE: 'Tailscale',
  WG_EASY: 'WireGuard',
  BACKREST: 'Backrest',
  BESZEL: 'Beszel',
  NETALERTX: 'NetAlertX',
  CROWDSEC: 'CrowdSec',
  DOCKGE: 'Dockge',
  BAZARR: 'Bazarr',
  HOMEBOX: 'Homebox',
  ANTIGRAVITY: 'Google Antigravity',
  AGENT: 'Agent',
  PLUGIN: 'Plugin',
  CUSTOM: 'Custom REST API',
};
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {SERVICE_ICONS, serviceBoard, serviceBoardTypes, serviceBoardWidgets} from '../../../core/constants/service-boards';

/** One ready-made board in the list: a saved template, a built-in set of services, or one service's board. */
export interface BoardChoice {
  key: string;
  kind: 'custom' | 'set' | 'service';
  name: string;
  description: string;
  icon: string;
  widgetCount: number;
  required: string[];
  missing: string[];
  template?: DashboardTemplate;
  serviceType?: string;
}

/** What the list shows: boards that can be added now, all, saved ones, the built-in sets, or one service's. */
export type BoardFilter = 'ready' | 'all' | 'custom' | 'set' | {service: string};

const KIND_ORDER: BoardChoice['kind'][] = ['custom', 'set', 'service'];
const byName = (a: {name: string}, b: {name: string}) => a.name.localeCompare(b.name, 'en', {sensitivity: 'base'});

@Component({
  selector: 'app-new-dashboard-dialog',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, DialogModule, InputTextModule, NgTemplateOutlet],
  styles: ['.board-filter--on { background: color-mix(in srgb, var(--p-primary-color) 14%, transparent); color: var(--p-primary-color); font-weight: 600; }'],
  templateUrl: './new-dashboard-dialog.component.html',
})
export class NewDashboardDialogComponent {
  visible = model<boolean>(false);
  created = output<string>();

  private dashboardService = inject(DashboardService);
  private integrationService = inject(IntegrationService);

  name = signal('');
  templates = signal<DashboardTemplate[]>([]);
  integrations = signal<IntegrationResponse[]>([]);
  chosenIntegrations = signal<Record<string, string>>({});
  busy = signal(false);
  errorMessage = signal<string | null>(null);
  /** A dashboard file picked for import, with what it needs. */
  importFile = signal<{data: DashboardExportDto; name: string; required: string[]; missing: string[]; usable: number} | null>(null);
  importError = signal<string | null>(null);
  confirmingDeleteTemplate = signal<string | null>(null);
  search = signal('');
  filter = signal<BoardFilter>('all');
  private translate = inject(TranslateService);

  /**
   * Every ready-made board: saved templates, the built-in sets, and one board per service built from the widget
   * catalog (so a new widget shows up in its service's board by itself). Each group is alphabetical, like the
   * integrations and widgets elsewhere.
   */
  readonly choices = computed<BoardChoice[]>(() => {
    const have = new Set(this.integrations().map(integration => integration.type as string));
    const fromTemplates = this.templates().map<BoardChoice>(template => ({
      key: `template:${template.id}`,
      kind: template.custom ? 'custom' : 'set',
      name: template.name,
      description: template.description,
      icon: template.icon,
      widgetCount: template.widgetCount,
      required: template.requiredIntegrations,
      missing: template.missingIntegrations,
      template,
    }));
    const services = serviceBoardTypes().map<BoardChoice>(type => ({
      key: `service:${type}`,
      kind: 'service',
      name: this.integrationLabel(type),
      description: '',
      icon: `pi ${SERVICE_ICONS[type as keyof typeof SERVICE_ICONS] ?? 'pi-th-large'}`,
      widgetCount: serviceBoardWidgets(type).length,
      required: [type],
      missing: have.has(type) ? [] : [type],
      serviceType: type,
    }));
    return [...fromTemplates, ...services]
      .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || byName(a, b));
  });

  /** Services with a board, A–Z, for the filter list; `have` marks the ones with an integration. */
  readonly serviceFilters = computed(() => {
    const have = new Set(this.integrations().map(integration => integration.type as string));
    return this.choices().filter(choice => choice.kind === 'service')
      .map(choice => ({type: choice.serviceType!, name: choice.name, have: have.has(choice.serviceType!)}));
  });

  readonly counts = computed(() => {
    const list = this.choices();
    return {
      ready: list.filter(choice => choice.missing.length === 0).length,
      all: list.length,
      custom: list.filter(choice => choice.kind === 'custom').length,
      set: list.filter(choice => choice.kind === 'set').length,
    };
  });

  /** Boards matching the filter and every typed word (name, description or the services it needs). */
  readonly visibleChoices = computed(() => {
    const filter = this.filter();
    const words = this.search().toLowerCase().split(/\s+/).filter(Boolean);
    return this.choices().filter(choice => {
      if (filter === 'ready' && choice.missing.length) return false;
      if (filter === 'custom' || filter === 'set') { if (choice.kind !== filter) return false; }
      if (typeof filter === 'object' && !choice.required.includes(filter.service)) return false;
      const text = [choice.name, this.describe(choice), ...choice.required.map(type => this.integrationLabel(type))].join(' ').toLowerCase();
      return words.every(word => text.includes(word));
    });
  });

  /** From a filter button in the template, where `filter` names the button's own value. */
  setFilter(filter: BoardFilter) {
    this.filter.set(filter);
  }

  /** From the list shown on narrow screens: "ready", "all", "custom", "set" or "service:TYPE". */
  pickFilter(value: string) {
    this.filter.set(value.startsWith('service:') ? {service: value.slice(8)} : value as BoardFilter);
  }

  isFilter(filter: BoardFilter): boolean {
    const current = this.filter();
    return typeof filter === 'object'
      ? typeof current === 'object' && current.service === filter.service
      : current === filter;
  }

  describe(choice: BoardChoice): string {
    return choice.kind === 'service'
      ? this.translate.instant('APP.NEW_BOARD.SERVICE_DESCRIPTION', {name: choice.name})
      : choice.description;
  }

  /** Adds the chosen ready-made board, with the chosen integration of each kind it needs. */
  addChoice(choice: BoardChoice) {
    if (this.busy()) return;
    if (choice.template) {
      this.addTemplate(choice.template);
      return;
    }
    const type = choice.serviceType!;
    const id = this.chosenIntegrations()[type] ?? this.integrationsOfType(type)[0]?.id;
    if (!id) return;
    this.finish(this.dashboardService.importDashboard(serviceBoard(type, choice.name), {[type]: id}));
  }

  missingNames(choice: BoardChoice): string {
    return choice.missing.map(type => this.integrationLabel(type)).join(', ');
  }

  constructor() {
    effect(() => {
      if (this.visible()) {
        untracked(() => this.prepare());
      }
    });
  }

  private prepare() {
    this.name.set('');
    this.errorMessage.set(null);
    this.chosenIntegrations.set({});
    this.importFile.set(null);
    this.importError.set(null);
    this.confirmingDeleteTemplate.set(null);
    this.search.set('');
    this.filter.set('all');
    this.dashboardService.getTemplates().subscribe({
      next: templates => this.templates.set(templates),
      error: () => this.errorMessage.set('APP.NEW_BOARD.LOAD_FAILED'),
    });
    this.integrationService.getAllowedIntegrations().subscribe(integrations => {
      this.integrations.set(integrations);
      // Someone with integrations sees first what they can add right away.
      if (integrations.length) this.filter.set('ready');
    });
  }

  integrationLabel(type: string): string {
    return INTEGRATION_LABELS[type] ?? type;
  }

  requirements(template: DashboardTemplate): string {
    return template.requiredIntegrations.map(type => this.integrationLabel(type)).join(', ');
  }

  missing(template: DashboardTemplate): string {
    return template.missingIntegrations.map(type => this.integrationLabel(type)).join(', ');
  }

  integrationsOfType(type: string): IntegrationResponse[] {
    return this.integrations().filter(integration => integration.type === type);
  }

  chooseIntegration(type: string, id: string) {
    this.chosenIntegrations.update(chosen => ({...chosen, [type]: id}));
  }

  createBlank() {
    const name = this.name().trim();
    if (name && !this.busy()) {
      this.finish(this.dashboardService.createDashboard(name));
    }
  }

  addTemplate(template: DashboardTemplate) {
    if (this.busy()) {
      return;
    }

    const integrations: Record<string, string> = {};
    for (const type of template.requiredIntegrations) {
      const id = this.chosenIntegrations()[type] ?? this.integrationsOfType(type)[0]?.id;
      if (id) {
        integrations[type] = id;
      }
    }
    this.finish(this.dashboardService.createFromTemplate(template.id, integrations));
  }

  /** Reads a dashboard file and shows what it needs before anything is created. */
  pickFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    this.importError.set(null);
    this.importFile.set(null);
    if (!file) return;
    if (file.size > 2_000_000) {
      this.importError.set('APP.SHARE.FILE_TOO_BIG');
      return;
    }
    file.text().then(text => {
      let data: DashboardExportDto;
      try {
        data = JSON.parse(text);
      } catch {
        this.importError.set('APP.SHARE.FILE_INVALID');
        return;
      }
      if (!data || !Array.isArray(data.widgets) || (data.format && data.format !== DASHBOARD_FILE_FORMAT)) {
        this.importError.set('APP.SHARE.FILE_INVALID');
        return;
      }
      const required = [...new Set(data.widgets.map(widget => widget?.requiredIntegration).filter(Boolean) as string[])];
      const missing = required.filter(type => this.integrationsOfType(type).length === 0);
      const usable = data.widgets.filter(widget => widget && !missing.includes(widget.requiredIntegration)).length;
      const name = (data.layoutName || file.name.replace(/(\.homelab)?\.json$/i, '')).slice(0, 60);
      this.importFile.set({data, name, required, missing, usable});
    });
  }

  renameImport(name: string) {
    this.importFile.update(file => file ? {...file, name} : file);
  }

  importBoard() {
    const file = this.importFile();
    if (!file || this.busy()) return;
    const integrations: Record<string, string> = {};
    for (const type of file.required) {
      const id = this.chosenIntegrations()[type] ?? this.integrationsOfType(type)[0]?.id;
      if (id) integrations[type] = id;
    }
    this.finish(this.dashboardService.importDashboard({...file.data, layoutName: file.name.trim() || file.data.layoutName}, integrations));
  }

  missingOf(types: string[]): string {
    return types.map(type => this.integrationLabel(type)).join(', ');
  }

  deleteTemplate(template: DashboardTemplate) {
    this.dashboardService.deleteTemplate(template.id).subscribe({
      next: () => {
        this.confirmingDeleteTemplate.set(null);
        this.templates.update(list => list.filter(item => item.id !== template.id));
      },
      error: response => this.errorMessage.set(response?.error?.message ?? 'APP.SHARE.FAILED'),
    });
  }

  private finish(request: ReturnType<DashboardService['createDashboard']>) {
    this.busy.set(true);
    this.errorMessage.set(null);
    request.subscribe({
      next: (dashboard: DashboardSummary) => {
        this.busy.set(false);
        this.visible.set(false);
        this.created.emit(dashboard.id);
      },
      error: response => {
        this.busy.set(false);
        this.errorMessage.set(response?.error?.message ?? 'APP.NEW_BOARD.CREATE_FAILED');
      },
    });
  }
}
