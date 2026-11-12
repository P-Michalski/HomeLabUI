import {Component, computed, DestroyRef, inject, input, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {AdGuardStatsDto} from '../../../../core/models/integrations/adguard/adguard.model';

export interface StatMetric {
  key: string;
  label: string;
  icon: string;
  iconColor: string;
  value: (stats: AdGuardStatsDto) => string;
}

const count = (value: number) => value.toLocaleString('en-US');

export const ADGUARD_STAT_METRICS: StatMetric[] = [
  {
    key: 'dnsQueries', label: 'DNS queries', icon: 'pi-globe', iconColor: 'text-blue-500',
    value: s => count(s.numDnsQueries),
  },
  {
    key: 'blocked', label: 'Blocked', icon: 'pi-ban', iconColor: 'text-red-500',
    value: s => count(s.numBlockedFiltering),
  },
  {
    key: 'blockedPercent', label: 'Blocked share', icon: 'pi-percentage', iconColor: 'text-orange-500',
    value: s => s.numDnsQueries > 0 ? `${(s.numBlockedFiltering / s.numDnsQueries * 100).toFixed(1)}%` : '0%',
  },
  {
    key: 'avgResponse', label: 'Avg. response', icon: 'pi-stopwatch', iconColor: 'text-purple-500',
    value: s => `${s.avgProcessingTimeMs.toFixed(1)} ms`,
  },
  {
    key: 'safeBrowsing', label: 'Safe Browsing', icon: 'pi-shield', iconColor: 'text-green-600',
    value: s => count(s.numReplacedSafebrowsing),
  },
  {
    key: 'safeSearch', label: 'Safe Search', icon: 'pi-search', iconColor: 'text-teal-500',
    value: s => count(s.numReplacedSafesearch),
  },
  {
    key: 'parental', label: 'Parental control', icon: 'pi-users', iconColor: 'text-pink-500',
    value: s => count(s.numReplacedParental),
  },
];

const DEFAULT_VISIBLE = ['dnsQueries', 'blocked', 'blockedPercent', 'avgResponse'];

export function resolveVisibleStats(settings: Record<string, any> | undefined): string[] {
  const saved: unknown = settings?.['visibleStats'];
  const known = Array.isArray(saved) ? saved.filter(key => ADGUARD_STAT_METRICS.some(m => m.key === key)) : [];
  return known.length > 0 ? known : DEFAULT_VISIBLE;
}

import {WidgetErrorComponent} from '../../shared/widget-error/widget-error.component';

import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';

@Component({
  selector: 'app-adguard-stats-widget',
  standalone: true,
  imports: [WidgetTextPipe, WidgetErrorComponent],
  templateUrl: './adguard-stats-widget.component.html',
  styleUrl: './adguard-stats-widget.component.scss',
  host: {class: 'block h-full'},
})
export class AdguardStatsWidgetComponent implements OnInit {
  widgetId = input.required<string>();
  settings = input<Record<string, any> | undefined>();

  private dataService = inject(WidgetDataService);
  private destroyRef = inject(DestroyRef);

  stats = signal<AdGuardStatsDto | null>(null);
  loadFailed = signal(false);
  loadError = signal<unknown>(null);

  tiles = computed(() => {
    const stats = this.stats();
    if (!stats) {
      return [];
    }
    const visible = resolveVisibleStats(this.settings());
    return ADGUARD_STAT_METRICS
      .filter(metric => visible.includes(metric.key))
      .map(metric => ({...metric, displayValue: metric.value(stats)}));
  });

  retry() {
    this.loadFailed.set(false);
    this.ngOnInit();
  }

  ngOnInit() {
    this.dataService.getWidgetData<AdGuardStatsDto>(this.widgetId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.stats.set(data);
          this.loadFailed.set(false);
        },
        error: (error: unknown) => {
          this.loadError.set(error);
          this.loadFailed.set(true);
        },
      });
  }
}
