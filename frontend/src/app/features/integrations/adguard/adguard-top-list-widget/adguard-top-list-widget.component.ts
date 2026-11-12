import {Component, computed, DestroyRef, inject, input, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {DecimalPipe} from '@angular/common';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {TopEntryDto} from '../../../../core/models/integrations/adguard/adguard.model';

/** Ranked list used by the top blocked domains, top queried domains and top upstreams widgets. */
import {WidgetErrorComponent} from '../../shared/widget-error/widget-error.component';

@Component({
  selector: 'app-adguard-top-list-widget',
  standalone: true,
  imports: [WidgetErrorComponent, DecimalPipe],
  templateUrl: './adguard-top-list-widget.component.html',
  styleUrl: './adguard-top-list-widget.component.scss',
  host: {class: 'block h-full'},
})
export class AdguardTopListWidgetComponent implements OnInit {
  widgetId = input.required<string>();
  barColor = input('bg-blue-400');
  emptyText = input('No data yet');

  private dataService = inject(WidgetDataService);
  private destroyRef = inject(DestroyRef);

  entries = signal<TopEntryDto[] | null>(null);
  loadFailed = signal(false);
  loadError = signal<unknown>(null);

  private maxCount = computed(() => Math.max(1, ...(this.entries() ?? []).map(entry => entry.count)));

  retry() {
    this.loadFailed.set(false);
    this.ngOnInit();
  }

  ngOnInit() {
    this.dataService.getWidgetData<TopEntryDto[]>(this.widgetId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.entries.set(data);
          this.loadFailed.set(false);
        },
        error: (error: unknown) => {
          this.loadError.set(error);
          this.loadFailed.set(true);
        },
      });
  }

  barWidth(count: number): number {
    return count / this.maxCount() * 100;
  }
}
