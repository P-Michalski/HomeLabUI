import {Component, computed, DestroyRef, inject, input, linkedSignal, OnInit, signal, viewChild} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {FormsModule} from '@angular/forms';
import {CheckboxModule} from 'primeng/checkbox';
import {Popover, PopoverModule} from 'primeng/popover';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {DashboardService} from '../../../../core/services/integrations/dashboard.service';
import {AdGuardStatsDto} from '../../../../core/models/integrations/adguard/adguard.model';

interface StatMetric {
  key: string;
  label: string;
  icon: string;
  iconColor: string;
  value: (stats: AdGuardStatsDto) => string;
}

const count = (value: number) => value.toLocaleString('en-US');

const METRICS: StatMetric[] = [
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

@Component({
  selector: 'app-adguard-stats-widget',
  standalone: true,
  imports: [FormsModule, CheckboxModule, PopoverModule],
  templateUrl: './adguard-stats-widget.component.html',
  styleUrl: './adguard-stats-widget.component.scss',
  host: {class: 'block h-full'},
})
export class AdguardStatsWidgetComponent implements OnInit {
  widgetId = input.required<string>();
  settings = input<Record<string, any> | undefined>();

  private dataService = inject(WidgetDataService);
  private dashboardService = inject(DashboardService);
  private destroyRef = inject(DestroyRef);

  private picker = viewChild<Popover>('picker');

  readonly metrics = METRICS;

  stats = signal<AdGuardStatsDto | null>(null);
  loadFailed = signal(false);
  saveFailed = signal(false);

  visibleKeys = linkedSignal<string[]>(() => {
    const saved: unknown = this.settings()?.['visibleStats'];
    const known = Array.isArray(saved) ? saved.filter(key => METRICS.some(m => m.key === key)) : [];
    return known.length > 0 ? known : DEFAULT_VISIBLE;
  });

  tiles = computed(() => {
    const stats = this.stats();
    if (!stats) {
      return [];
    }
    return METRICS
      .filter(metric => this.visibleKeys().includes(metric.key))
      .map(metric => ({...metric, displayValue: metric.value(stats)}));
  });

  ngOnInit() {
    this.dataService.getWidgetData<AdGuardStatsDto>(this.widgetId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.stats.set(data);
          this.loadFailed.set(false);
        },
        error: () => this.loadFailed.set(true),
      });
  }

  togglePicker(event: Event) {
    this.picker()?.toggle(event);
  }

  isOnlyVisible(key: string): boolean {
    const visible = this.visibleKeys();
    return visible.length === 1 && visible[0] === key;
  }

  setVisible(key: string, visible: boolean) {
    const others = this.visibleKeys().filter(k => k !== key);
    const next = visible ? [...others, key] : others;
    this.visibleKeys.set(next);
    this.saveFailed.set(false);

    this.dashboardService.updateWidgetSettings(this.widgetId(), {...this.settings(), visibleStats: next})
      .subscribe({error: () => this.saveFailed.set(true)});
  }
}
