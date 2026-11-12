import {Component, effect, inject, model, output, signal, untracked} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {DashboardSummary, DashboardTemplate} from '../../../core/models/integrations/dashboard.model';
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
  HOME_ASSISTANT: 'Home Assistant',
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
