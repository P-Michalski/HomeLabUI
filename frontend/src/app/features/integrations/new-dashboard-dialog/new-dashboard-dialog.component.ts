import {Component, effect, inject, model, output, signal, untracked} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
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
  CUSTOM: 'Custom REST API',
};
import {TranslatePipe} from '@ngx-translate/core';

@Component({
  selector: 'app-new-dashboard-dialog',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, DialogModule, InputTextModule],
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
    this.dashboardService.getTemplates().subscribe({
      next: templates => this.templates.set(templates),
      error: () => this.errorMessage.set('APP.NEW_BOARD.LOAD_FAILED'),
    });
    this.integrationService.getAllowedIntegrations().subscribe(integrations => this.integrations.set(integrations));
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
