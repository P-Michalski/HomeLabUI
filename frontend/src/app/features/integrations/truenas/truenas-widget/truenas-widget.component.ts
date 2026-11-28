import {Component, computed, DestroyRef, effect, inject, input, signal, untracked} from '@angular/core';
import {NgTemplateOutlet} from '@angular/common';
import {interval, Subscription} from 'rxjs';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {LiveService} from '../../../../core/services/live/live.service';
import {CHART_SIZES, HistoryChartComponent} from '../../shared/history-chart/history-chart.component';
import {formatBytes, formatDuration, formatPercent, formatRate} from '../../shared/format';

export type TrueNasView = 'system' | 'live' | 'history' | 'pools' | 'pool-details' | 'datasets' | 'disks' | 'disk-health'
  | 'alerts' | 'services' | 'shares' | 'apps' | 'guests' | 'protection' | 'network' | 'updates' | 'jobs' | 'boot-environments';

const REFRESH_INTERVAL_MS = 30_000;
const LIVE_REFRESH_INTERVAL_MS = 5_000;
const CAPACITY_WARNING_PERCENT = 80;
const CAPACITY_CRITICAL_PERCENT = 90;

const SERVICE_NAMES: Record<string, string> = {
  cifs: 'SMB', nfs: 'NFS', ftp: 'FTP', iscsitarget: 'iSCSI', ssh: 'SSH', snmp: 'SNMP', ups: 'UPS', nvmet: 'NVMe-oF',
};

import {FitGridDirective} from '../../../../shared/directives/fit-grid.directive';

import {WidgetErrorComponent} from '../../shared/widget-error/widget-error.component';

import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';
import {widgetDateTime} from '../../../../core/i18n/widget-text';

@Component({
  selector: 'app-truenas-widget',
  standalone: true,
  imports: [WidgetTextPipe, WidgetErrorComponent, FitGridDirective, NgTemplateOutlet, HistoryChartComponent],
  templateUrl: './truenas-widget.component.html',
  host: {class: 'block h-full'},
})
export class TrueNasWidgetComponent {
  widgetId = input.required<string>();
  view = input.required<TrueNasView>();
  settings = input<Record<string, any> | undefined>();

  private dataService = inject(WidgetDataService);
  private live = inject(LiveService);
  private liveUpdates?: Subscription;
  private request?: Subscription;
  private timer?: Subscription;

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
  readonly celsius = (value: number) => `${Math.round(value)} °C`;

  private target = computed<string | null>(() => this.settings()?.['target'] ?? null);
  private period = computed<string>(() => this.settings()?.['period'] ?? 'hour');
  needsTarget = computed(() => this.view() === 'pool-details' && !this.target());

  times = computed<number[]>(() => this.data()?.times ?? []);
  cpuSeries = computed(() => [{label: 'CPU', values: this.data()?.cpu ?? []}]);
  memorySeries = computed(() => [{label: 'Memory', values: this.data()?.memoryUsed ?? []}]);
  networkSeries = computed(() => [
    {label: 'In', values: this.data()?.networkIn ?? []},
    {label: 'Out', values: this.data()?.networkOut ?? []},
  ]);
  temperatureSeries = computed(() => [{label: 'Temperature', values: this.data()?.temperature ?? []}]);
  memoryLimit = computed<number | null>(() => this.data()?.memoryTotal ?? null);

  systemTiles = computed(() => {
    const system = this.data();
    return [
      {label: 'Version', value: system.version, detail: system.state},
      {label: 'Uptime', value: formatDuration(system.uptimeSeconds), detail: ''},
      {label: 'CPU', value: `${system.cores} threads`, detail: system.cpuModel},
      {label: 'Memory', value: formatBytes(system.memoryTotal), detail: system.eccMemory ? 'ECC' : 'Non-ECC'},
      {label: 'Load', value: system.loadAverage[0]?.toFixed(2) ?? '-', detail: system.loadAverage.map((load: number) => load.toFixed(2)).join(' ')},
      {label: 'Hardware', value: system.product ?? '-', detail: system.manufacturer ?? ''},
    ];
  });

  liveTiles = computed(() => {
    const live = this.data();
    const memoryUsed = Math.max(0, live.memoryTotal - live.memoryAvailable);
    return [
      {label: 'CPU', value: formatPercent(live.cpuPercent), detail: live.cpuTemperature === null ? '' : this.celsius(live.cpuTemperature)},
      {label: 'Memory', value: formatPercent(this.ratio(memoryUsed, live.memoryTotal)), detail: `${formatBytes(memoryUsed)} / ${formatBytes(live.memoryTotal)}`},
      {label: 'ZFS cache', value: formatBytes(live.arcSize), detail: 'ARC'},
      {label: 'Disk read', value: formatRate(live.diskReadRate), detail: ''},
      {label: 'Disk write', value: formatRate(live.diskWriteRate), detail: ''},
      {label: 'Network in', value: formatRate(live.networkInRate), detail: ''},
      {label: 'Network out', value: formatRate(live.networkOutRate), detail: ''},
    ];
  });

  runningServices = computed(() => (this.data() ?? []).filter((service: any) => service.running).length);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());

    effect(() => {
      this.widgetId();
      this.view();
      this.target();
      this.period();
      const needsTarget = this.needsTarget();
      untracked(() => this.restart(needsTarget));
    });
  }

  private stop() {
    this.request?.unsubscribe();
    this.timer?.unsubscribe();
    this.liveUpdates?.unsubscribe();
  }

  private restart(needsTarget: boolean) {
    this.stop();
    this.data.set(null);
    this.loadFailed.set(false);
    if (needsTarget) {
      return;
    }

    this.loadData();
    if (this.view() === 'live') {
      // The live view refreshes every 5 seconds, faster than the server's shared refresh, so it keeps asking itself.
      this.timer = interval(LIVE_REFRESH_INTERVAL_MS).subscribe(() => this.loadData());
      return;
    }
    // Other views get changes from the live stream and only poll while it is down.
    this.timer = interval(REFRESH_INTERVAL_MS).subscribe(() => {
      if (!this.live.connected()) this.loadData();
    });
    this.liveUpdates = this.live.watch(this.widgetId()).subscribe(update => {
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
    this.request = this.dataService.getWidgetData<unknown>(this.widgetId(), this.view() === 'live').subscribe({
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

  capacity(pool: any): number {
    return this.ratio(pool.allocated, pool.size);
  }

  capacityColor(percent: number): string {
    if (percent >= CAPACITY_CRITICAL_PERCENT) {
      return 'bg-red-500';
    }
    return percent >= CAPACITY_WARNING_PERCENT ? 'bg-orange-400' : 'bg-blue-400';
  }

  statusColor(status: string | null): string {
    if (!status) {
      return 'bg-gray-300';
    }
    return status === 'ONLINE' ? 'bg-green-500' : status === 'DEGRADED' ? 'bg-orange-400' : 'bg-red-500';
  }

  errorCount(item: {readErrors: number; writeErrors: number; checksumErrors: number}): number {
    return item.readErrors + item.writeErrors + item.checksumErrors;
  }

  alertColor(level: string): string {
    if (['CRITICAL', 'ALERT', 'EMERGENCY', 'ERROR'].includes(level)) {
      return 'bg-red-500';
    }
    return level === 'WARNING' ? 'bg-orange-400' : 'bg-blue-400';
  }

  serviceName(name: string): string {
    return SERVICE_NAMES[name] ?? name;
  }

  guestStateColor(state: string | null): string {
    return state === 'RUNNING' ? 'bg-green-500' : 'bg-gray-400';
  }

  appStateColor(state: string): string {
    if (state === 'RUNNING') {
      return 'bg-green-500';
    }
    return state === 'CRASHED' ? 'bg-red-500' : state === 'DEPLOYING' ? 'bg-blue-400' : 'bg-gray-400';
  }

  jobColor(state: string): string {
    if (state === 'SUCCESS') {
      return 'text-green-600 pi-check-circle';
    }
    if (state === 'FAILED') {
      return 'text-red-600 pi-times-circle';
    }
    return state === 'RUNNING' ? 'text-blue-500 pi-spin pi-spinner' : 'text-gray-400 pi-clock';
  }

  dateTime(epochSeconds: number | null): string {
    if (epochSeconds === null) {
      return '-';
    }
    return widgetDateTime(epochSeconds);
  }
}
