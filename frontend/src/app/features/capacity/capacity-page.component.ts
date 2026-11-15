import {Component, computed, DestroyRef, inject, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {HttpClient} from '@angular/common/http';
import {RouterLink} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {catchError, interval, of} from 'rxjs';
import {environment} from '../../../environments/environment';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {HistoryChartComponent} from '../integrations/shared/history-chart/history-chart.component';
import {widgetLocale} from '../../core/i18n/widget-text';
import {attention, bytes, CapacityReport, CapacityResource, daysKey} from './capacity';

/**
 * Capacity planning: every storage the integrations report (Proxmox storage, ZFS pools, backup datastores, disks),
 * how full it is, how fast it grows, and when it will be full at that rate. Samples are taken every half hour; the
 * forecast is a straight line through the last two weeks, shown with the history it rests on.
 */
@Component({
  selector: 'app-capacity-page',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ButtonModule, UserMenuComponent, HistoryChartComponent],
  templateUrl: './capacity-page.component.html',
})
export class CapacityPageComponent implements OnInit {
  private http = inject(HttpClient);
  private destroyRef = inject(DestroyRef);

  report = signal<CapacityReport | null>(null);
  failed = signal(false);
  expanded = signal<string | null>(null);
  counts = computed(() => attention(this.report()?.resources ?? []));

  ngOnInit() {
    this.load();
    interval(5 * 60_000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (document.visibilityState === 'visible') this.load();
    });
  }

  load() {
    this.http.get<CapacityReport>(`${environment.apiUrl}/capacity`).pipe(catchError(() => of(null))).subscribe(report => {
      this.failed.set(report === null && this.report() === null);
      if (report) this.report.set(report);
    });
  }

  id(resource: CapacityResource): string {
    return `${resource.integrationId}|${resource.key}`;
  }

  toggle(resource: CapacityResource) {
    this.expanded.set(this.expanded() === this.id(resource) ? null : this.id(resource));
  }

  size(value: number): string {
    return bytes(value, widgetLocale());
  }

  percent(value: number): string {
    return `${value.toLocaleString(widgetLocale(), {maximumFractionDigits: 1})} %`;
  }

  date(iso: string | null): string {
    return iso ? new Date(iso).toLocaleDateString(widgetLocale(), {day: 'numeric', month: 'long', year: 'numeric'}) : '';
  }

  days(resource: CapacityResource) {
    return daysKey(resource.daysToFull ?? 0);
  }

  barClass(resource: CapacityResource): string {
    return resource.status === 'BAD' ? 'bg-red-500' : resource.status === 'WARNING' ? 'bg-amber-400' : 'bg-green-500';
  }

  chart(resource: CapacityResource) {
    return {times: resource.times, series: [{label: resource.label, values: resource.percents}]};
  }

  readonly formatPercent = (value: number) => `${Math.round(value)} %`;
}
