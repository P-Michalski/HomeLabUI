import {Component, computed, DestroyRef, effect, inject, input, signal, untracked} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {NgTemplateOutlet} from '@angular/common';
import {filter, interval, Subscription} from 'rxjs';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {LiveService} from '../../../../core/services/live/live.service';
import {CHART_SIZES, HistoryChartComponent} from '../../shared/history-chart/history-chart.component';
import {formatBytes, formatDuration, formatPercent, formatRate} from '../../shared/format';

export type ProxmoxDetailView = 'node-stats' | 'guest-stats' | 'disks' | 'services' | 'network' | 'snapshots'
  | 'config' | 'top-guests' | 'updates' | 'log' | 'backups' | 'zfs' | 'ha';

const REFRESH_INTERVAL_MS = 30_000;
const NODE_VIEWS: ProxmoxDetailView[] = ['node-stats', 'disks', 'services', 'network'];
const GUEST_VIEWS: ProxmoxDetailView[] = ['guest-stats', 'snapshots', 'config'];

const CONFIG_LABELS: Record<string, string> = {
  hostname: 'Hostname', ostype: 'OS type', arch: 'Architecture', cores: 'Cores', sockets: 'Sockets', cpu: 'CPU type',
  memory: 'Memory (MiB)', swap: 'Swap (MiB)', balloon: 'Balloon (MiB)', bios: 'BIOS', machine: 'Machine',
  agent: 'Guest agent', unprivileged: 'Unprivileged', onboot: 'Start at boot', tags: 'Tags',
};

interface HistoryPoint {
  time: number;
  cpu: number;
  memoryUsed: number;
  memoryTotal: number;
  netIn: number;
  netOut: number;
  diskRead: number;
  diskWrite: number;
  loadAverage: number;
  ioWait: number;
}

import {FitGridDirective} from '../../../../shared/directives/fit-grid.directive';

import {WidgetErrorComponent} from '../../shared/widget-error/widget-error.component';

import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';
import {widgetDateTime} from '../../../../core/i18n/widget-text';

@Component({
  selector: 'app-proxmox-detail-widget',
  standalone: true,
  imports: [WidgetTextPipe, WidgetErrorComponent, FitGridDirective, NgTemplateOutlet, HistoryChartComponent],
  templateUrl: './proxmox-detail-widget.component.html',
  host: {class: 'block h-full'},
})
export class ProxmoxDetailWidgetComponent {
  widgetId = input.required<string>();
  view = input.required<ProxmoxDetailView>();
  settings = input<Record<string, any> | undefined>();

  private dataService = inject(WidgetDataService);
  private live = inject(LiveService);
  private destroyRef = inject(DestroyRef);
  private request?: Subscription;

  // The data shape depends on the view, so the template reads it loosely.
  data = signal<any>(null);
  loadFailed = signal(false);
  loadError = signal<unknown>(null);
  errorMessage = signal<string | null>(null);

  readonly bytes = formatBytes;
  readonly percent = formatPercent;
  readonly duration = formatDuration;
  readonly rate = formatRate;
  readonly CHART_SIZES = CHART_SIZES;
  readonly rawPercent = (value: number) => formatPercent(value);
  readonly loadValue = (value: number) => value.toFixed(2);

  private target = computed<string | null>(() => {
    const targets: string[] | undefined = this.settings()?.['targets'];
    return targets?.length ? targets.join(',') : this.settings()?.['target'] ?? null;
  });
  private period = computed<string>(() => this.settings()?.['period'] ?? 'hour');

  needsTarget = computed(() => (NODE_VIEWS.includes(this.view()) || GUEST_VIEWS.includes(this.view())) && !this.target());
  targetName = computed(() => NODE_VIEWS.includes(this.view()) ? 'node' : 'VM or container');

  times = computed(() => this.history().map(point => point.time));
  private history = computed<HistoryPoint[]>(() => this.data()?.history ?? []);

  cpuSeries = computed(() => [{label: 'CPU', values: this.history().map(point => point.cpu * 100)}]);
  memorySeries = computed(() => [{label: 'Memory', values: this.history().map(point => point.memoryUsed)}]);
  networkSeries = computed(() => [
    {label: 'In', values: this.history().map(point => point.netIn)},
    {label: 'Out', values: this.history().map(point => point.netOut)},
  ]);
  diskSeries = computed(() => [
    {label: 'Read', values: this.history().map(point => point.diskRead)},
    {label: 'Write', values: this.history().map(point => point.diskWrite)},
  ]);
  loadSeries = computed(() => [{label: 'Load', values: this.history().map(point => point.loadAverage)}]);
  memoryLimit = computed(() => this.data()?.memoryTotal ?? null);

  nodeTiles = computed(() => {
    const node = this.data();
    return [
      {label: 'CPU', value: formatPercent(node.cpuUsage * 100), detail: `${node.cpuThreads} threads`},
      {label: 'Memory', value: formatPercent(this.ratio(node.memoryUsed, node.memoryTotal)), detail: `${formatBytes(node.memoryUsed)} / ${formatBytes(node.memoryTotal)}`},
      {label: 'Swap', value: node.swapTotal > 0 ? formatBytes(node.swapUsed) : 'None', detail: node.swapTotal > 0 ? `of ${formatBytes(node.swapTotal)}` : ''},
      {label: 'Root disk', value: formatPercent(this.ratio(node.rootUsed, node.rootTotal)), detail: `${formatBytes(node.rootUsed)} / ${formatBytes(node.rootTotal)}`},
      {label: 'Load', value: node.loadAverage[0] ?? '-', detail: node.loadAverage.join(' ')},
      {label: 'IO wait', value: formatPercent(node.ioWait * 100), detail: ''},
      {label: 'Uptime', value: formatDuration(node.uptimeSeconds), detail: ''},
    ];
  });

  guestTiles = computed(() => {
    const guest = this.data();
    const tiles = [
      {label: 'CPU', value: formatPercent(guest.cpuUsage * 100), detail: guest.cpuCount === 1 ? '1 core' : `${guest.cpuCount} cores`},
      {label: 'Memory', value: formatPercent(this.ratio(guest.memoryUsed, guest.memoryTotal)), detail: `${formatBytes(guest.memoryUsed)} / ${formatBytes(guest.memoryTotal)}`},
      {label: 'Network in / out', value: formatBytes(guest.netIn), detail: `${formatBytes(guest.netOut)} out, since start`},
      {label: 'Disk read / write', value: formatBytes(guest.diskRead), detail: `${formatBytes(guest.diskWrite)} written, since start`},
      {label: 'Uptime', value: guest.status === 'running' ? formatDuration(guest.uptimeSeconds) : '-', detail: ''},
    ];
    // Proxmox only knows the filesystem use of containers, unless a VM runs the guest agent.
    if (guest.diskUsed > 0) {
      tiles.splice(2, 0, {label: 'Disk', value: formatPercent(this.ratio(guest.diskUsed, guest.diskTotal)), detail: `${formatBytes(guest.diskUsed)} / ${formatBytes(guest.diskTotal)}`});
    }
    return tiles;
  });

  topGuests = computed(() => {
    const running = (this.data() ?? []).filter((guest: any) => guest.status === 'running');
    const sorted = [...running].sort((a: any, b: any) => b.cpuUsage - a.cpuUsage);
    return sorted.map((guest: any) => ({...guest, barPercent: Math.min(guest.cpuUsage * 100, 100)}));
  });

  constructor() {
    effect(() => {
      this.widgetId();
      this.target();
      this.period();
      const needsTarget = this.needsTarget();
      untracked(() => {
        this.data.set(null);
        this.loadFailed.set(false);
        if (!needsTarget) {
          this.loadData();
        }
      });
    });

    interval(REFRESH_INTERVAL_MS).pipe(filter(() => !this.live.connected()), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.needsTarget()) {
        this.loadData();
      }
    });
    this.destroyRef.onDestroy(() => this.request?.unsubscribe());
  }

  /** Inputs are set by now; the widget ID does not change for the life of the component, so one watch is enough. */
  ngOnInit() {
    // Pushed data is used as it comes, without asking the server again.
    this.live.watch(this.widgetId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(update => {
      if (this.needsTarget()) return;
      if (update.error) {
        this.loadError.set({status: update.error.status, error: update.error});
        this.loadFailed.set(true);
      } else {
        this.data.set(update.data);
        this.loadFailed.set(false);
      }
    });
  }

  retry() {
    this.loadFailed.set(false);
    this.loadData();
  }

  private loadData() {
    this.request?.unsubscribe();
    this.request = this.dataService.getWidgetData<unknown>(this.widgetId()).subscribe({
      next: data => {
        this.data.set(data);
        this.loadFailed.set(false);
      },
      error: response => {
        this.loadError.set(response);
        this.loadFailed.set(true);
      },
    });
  }

  private ratio(used: number, total: number): number {
    return total > 0 ? used / total * 100 : 0;
  }

  runningServices(services: any[]): number {
    return services.filter(service => service.state === 'running').length;
  }

  configLabel(key: string): string {
    return CONFIG_LABELS[key] ?? key;
  }

  serviceColor(service: any): string {
    if (service.state === 'running') {
      return 'bg-green-500';
    }
    return service.enabled ? 'bg-red-500' : 'bg-gray-400';
  }

  isHealthy(health: string): boolean {
    return health === 'PASSED' || health === 'OK' || health === 'ONLINE';
  }

  healthColor(health: string): string {
    return this.isHealthy(health) ? 'bg-green-500' : health === 'UNKNOWN' ? 'bg-gray-400' : 'bg-red-500';
  }

  dateTime(epochSeconds: number): string {
    return widgetDateTime(epochSeconds);
  }

  logColor(priority: number): string {
    if (priority <= 3) {
      return 'bg-red-500';
    }
    return priority === 4 ? 'bg-orange-400' : 'bg-gray-300';
  }
}
