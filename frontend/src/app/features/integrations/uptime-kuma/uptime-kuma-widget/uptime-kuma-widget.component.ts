import {Component, computed, DestroyRef, inject, input, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {NgTemplateOutlet} from '@angular/common';
import {filter, interval} from 'rxjs';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {LiveService} from '../../../../core/services/live/live.service';
import {
  UptimeKumaMonitorDto,
  UptimeKumaStatus
} from '../../../../core/models/integrations/uptime-kuma/uptime-kuma.model';

export type UptimeKumaView = 'overview' | 'monitors' | 'problems' | 'uptime' | 'response' | 'certificates';

const REFRESH_INTERVAL_MS = 30_000;
const AVERAGE_WINDOW = '1d';
const UPTIME_WINDOWS = [
  {key: '1d', label: '24h'},
  {key: '30d', label: '30d'},
  {key: '365d', label: '1y'},
];
const STATUS_PRIORITY: Record<UptimeKumaStatus, number> = {DOWN: 0, PENDING: 1, UNKNOWN: 2, MAINTENANCE: 3, UP: 4};
const STATUS_DOT: Record<UptimeKumaStatus, string> = {
  UP: 'bg-green-500',
  DOWN: 'bg-red-500',
  PENDING: 'bg-orange-400',
  MAINTENANCE: 'bg-blue-500',
  UNKNOWN: 'bg-gray-400',
};

import {WidgetErrorComponent} from '../../shared/widget-error/widget-error.component';

import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';

@Component({
  selector: 'app-uptime-kuma-widget',
  standalone: true,
  imports: [WidgetTextPipe, WidgetErrorComponent, NgTemplateOutlet],
  templateUrl: './uptime-kuma-widget.component.html',
  host: {class: 'block h-full'},
})
export class UptimeKumaWidgetComponent implements OnInit {
  widgetId = input.required<string>();
  view = input.required<UptimeKumaView>();

  private dataService = inject(WidgetDataService);
  private live = inject(LiveService);
  private destroyRef = inject(DestroyRef);

  readonly uptimeWindows = UPTIME_WINDOWS;

  monitors = signal<UptimeKumaMonitorDto[] | null>(null);
  loadFailed = signal(false);
  loadError = signal<unknown>(null);

  sortedMonitors = computed(() => [...(this.monitors() ?? [])].sort((a, b) =>
    STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status] || a.name.localeCompare(b.name)));

  problems = computed(() => this.sortedMonitors().filter(m => m.status === 'DOWN' || m.status === 'PENDING'));

  overviewTiles = computed(() => {
    const count = (status: UptimeKumaStatus) => (this.monitors() ?? []).filter(m => m.status === status).length;
    return [
      {label: 'Up', value: count('UP'), icon: 'pi-check-circle', iconColor: 'text-green-500'},
      {label: 'Down', value: count('DOWN'), icon: 'pi-times-circle', iconColor: 'text-red-500'},
      {label: 'Pending', value: count('PENDING'), icon: 'pi-clock', iconColor: 'text-orange-500'},
      {label: 'Maintenance', value: count('MAINTENANCE'), icon: 'pi-wrench', iconColor: 'text-blue-500'},
    ];
  });

  responseRows = computed(() => {
    const rows = (this.monitors() ?? [])
      .map(monitor => ({monitor, average: monitor.averageResponseMs[AVERAGE_WINDOW] ?? null}))
      .sort((a, b) => (b.average ?? -1) - (a.average ?? -1));
    const slowest = Math.max(...rows.map(row => row.average ?? 0), 0);
    return rows.map(row => ({...row, barPercent: slowest > 0 ? (row.average ?? 0) / slowest * 100 : 0}));
  });

  certificates = computed(() => (this.monitors() ?? [])
    .filter(m => m.certDaysRemaining !== null)
    .sort((a, b) => a.certDaysRemaining! - b.certDaysRemaining!));

  ngOnInit() {
    this.loadData();
    interval(REFRESH_INTERVAL_MS).pipe(filter(() => !this.live.connected()), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadData());
    this.live.watch(this.widgetId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadData());
  }

  retry() {
    this.loadFailed.set(false);
    this.loadData();
  }

  private loadData() {
    this.dataService.getWidgetData<UptimeKumaMonitorDto[]>(this.widgetId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.monitors.set(data);
          this.loadFailed.set(false);
        },
        error: (error: unknown) => {
          this.loadError.set(error);
          this.loadFailed.set(true);
        },
      });
  }

  statusDot(status: UptimeKumaStatus): string {
    return STATUS_DOT[status];
  }

  formatMs(value: number | null): string {
    if (value === null) {
      return '—';
    }
    return `${value < 10 ? value.toFixed(1) : Math.round(value)} ms`;
  }

  formatUptime(ratio: number | undefined): string {
    return ratio === undefined ? '—' : `${(ratio * 100).toFixed(2)}%`;
  }

  uptimeCellClass(ratio: number | undefined, alwaysVisible: boolean): string {
    return `${this.uptimeColor(ratio)} ${alwaysVisible ? '' : '[@container(max-width:300px)]:hidden'}`;
  }

  private uptimeColor(ratio: number | undefined): string {
    if (ratio === undefined) {
      return 'text-gray-400';
    }
    if (ratio >= 0.99) {
      return 'text-green-600';
    }
    return ratio >= 0.95 ? 'text-orange-600' : 'text-red-600';
  }

  certColor(monitor: UptimeKumaMonitorDto): string {
    if (monitor.certValid === false || monitor.certDaysRemaining! <= 7) {
      return 'text-red-600';
    }
    return monitor.certDaysRemaining! <= 30 ? 'text-orange-600' : 'text-green-600';
  }
}
