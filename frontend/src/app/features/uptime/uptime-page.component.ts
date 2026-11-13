import {Component, computed, inject, OnDestroy, OnInit, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {RouterLink} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {catchError, interval, of, startWith, Subscription, switchMap} from 'rxjs';
import {environment} from '../../../environments/environment';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {HistoryChartComponent} from '../integrations/shared/history-chart/history-chart.component';
import {widgetLocale} from '../../core/i18n/widget-text';

export type UptimeRange = '24h' | '7d' | '30d' | '90d';

export interface UptimeBar {
  uptime: number | null;
  responseMs: number | null;
  checks: number;
  failures: number;
  reason: string | null;
}

export interface IntegrationUptime {
  id: string;
  name: string;
  type: string;
  up: boolean | null;
  reason: string | null;
  lastCheck: string | null;
  uptime: number | null;
  responseMs: number | null;
  checks: number;
  failures: number;
  bars: UptimeBar[];
}

export interface UptimeReport {
  range: UptimeRange;
  bucketSeconds: number;
  times: number[];
  integrations: IntegrationUptime[];
}

/** Bar colour by how much of the time the integration answered. */
export function uptimeTone(uptime: number | null): 'none' | 'good' | 'warning' | 'bad' {
  if (uptime === null) return 'none';
  if (uptime >= 99.5) return 'good';
  return uptime >= 95 ? 'warning' : 'bad';
}

/** "99.98 %", without trailing zeros, and never "100 %" for anything below 100. */
export function formatUptime(uptime: number | null, locale: string): string {
  if (uptime === null) return '–';
  const digits = uptime === 100 ? 0 : uptime >= 99.9 ? 3 : uptime >= 99 ? 2 : 1;
  const shown = Math.floor(uptime * 10 ** digits) / 10 ** digits;
  return `${shown.toLocaleString(locale, {maximumFractionDigits: digits})} %`;
}

const REFRESH_MS = 60_000;

/**
 * Uptime of every integration over the last day, week, month or quarter, from the backend's checks once a
 * minute: a bar per hour (or 6 hours, or day), the share of checks that answered, and response times.
 */
@Component({
  selector: 'app-uptime-page',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ButtonModule, UserMenuComponent, HistoryChartComponent],
  templateUrl: './uptime-page.component.html',
})
export class UptimePageComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private polling?: Subscription;

  readonly ranges: UptimeRange[] = ['24h', '7d', '30d', '90d'];
  range = signal<UptimeRange>('24h');
  report = signal<UptimeReport | null>(null);
  failed = signal(false);
  filter = signal('');
  sort = signal<'name' | 'worst'>('name');
  expanded = signal<string | null>(null);
  hovered = signal<{id: string; index: number} | null>(null);

  readonly tone = uptimeTone;
  readonly barClass = {none: 'bg-gray-200', good: 'bg-green-500', warning: 'bg-amber-400', bad: 'bg-red-500'};
  readonly textClass = {none: 'text-gray-400', good: 'text-green-700', warning: 'text-amber-600', bad: 'text-red-600'};

  rows = computed(() => {
    const report = this.report();
    if (!report) return [];
    const words = this.filter().toLowerCase().split(/\s+/).filter(Boolean);
    const list = report.integrations.filter(row => words.every(word => `${row.name} ${row.type}`.toLowerCase().includes(word)));
    if (this.sort() === 'worst') {
      return [...list].sort((a, b) => (a.uptime ?? 101) - (b.uptime ?? 101) || a.name.localeCompare(b.name));
    }
    return list;
  });

  summary = computed(() => {
    const list = this.report()?.integrations ?? [];
    const checked = list.filter(row => row.uptime !== null);
    const known = list.filter(row => row.up !== null);
    const withResponse = checked.filter(row => row.responseMs !== null);
    const worst: IntegrationUptime | null = checked.length ? [...checked].sort((a, b) => a.uptime! - b.uptime!)[0] : null;
    return {
      upNow: known.filter(row => row.up).length,
      known: known.length,
      downNames: list.filter(row => row.up === false).map(row => row.name).join(', '),
      average: checked.length ? checked.reduce((sum, row) => sum + row.uptime!, 0) / checked.length : null,
      worst,
      responseMs: withResponse.length ? Math.round(withResponse.reduce((sum, row) => sum + row.responseMs!, 0) / withResponse.length) : null,
    };
  });

  ngOnInit() {
    this.load();
  }

  ngOnDestroy() {
    this.polling?.unsubscribe();
  }

  setRange(range: UptimeRange) {
    this.range.set(range);
    this.load();
  }

  private load() {
    this.polling?.unsubscribe();
    this.polling = interval(REFRESH_MS).pipe(
      startWith(-1),
      switchMap(() => this.http.get<UptimeReport>(`${environment.apiUrl}/uptime`, {params: {range: this.range()}})
        .pipe(catchError(() => of(null)))),
    ).subscribe(report => {
      this.failed.set(report === null && this.report() === null);
      if (report) this.report.set(report);
    });
  }

  toggle(id: string) {
    this.expanded.set(this.expanded() === id ? null : id);
  }

  percent(uptime: number | null): string {
    return formatUptime(uptime, widgetLocale());
  }

  ms(value: number | null): string {
    return value === null ? '–' : `${Math.round(value).toLocaleString(widgetLocale())} ms`;
  }

  /** The time span of one bar, e.g. "12 lis, 09:00 – 10:00". */
  barTime(index: number): string {
    const report = this.report();
    if (!report) return '';
    const start = new Date(report.times[index] * 1000);
    const end = new Date((report.times[index] + report.bucketSeconds) * 1000);
    const locale = widgetLocale();
    if (report.bucketSeconds >= 86_400) {
      return start.toLocaleDateString(locale, {weekday: 'short', day: 'numeric', month: 'short'});
    }
    const day = start.toLocaleDateString(locale, {day: 'numeric', month: 'short'});
    const time = (date: Date) => date.toLocaleTimeString(locale, {hour: '2-digit', minute: '2-digit'});
    return `${day}, ${time(start)} – ${time(end)}`;
  }

  hoveredBar(row: IntegrationUptime): {time: string; bar: UptimeBar} | null {
    const hovered = this.hovered();
    if (!hovered || hovered.id !== row.id) return null;
    return {time: this.barTime(hovered.index), bar: row.bars[hovered.index]};
  }

  /** Response times of the bars that have checks, for the chart under an expanded row. */
  responseSeries(row: IntegrationUptime) {
    const report = this.report()!;
    const points = row.bars.map((bar, index) => ({time: report.times[index], value: bar.responseMs})).filter(point => point.value !== null);
    return {times: points.map(point => point.time), series: [{label: 'ms', values: points.map(point => point.value!)}]};
  }

  /** "Uptime Kuma" needs no "UPTIME_KUMA" under it; a renamed integration shows its type, e.g. "Proxmox". */
  typeLabel(row: IntegrationUptime): string | null {
    const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (plain(row.name).includes(plain(row.type))) return null;
    return row.type.toLowerCase().split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  }

  readonly formatMs = (value: number) => `${Math.round(value)} ms`;

  rangeStart(): string {
    const report = this.report();
    return report ? this.barTime(0).split(',')[0] : '';
  }
}
