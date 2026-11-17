import {computed, DestroyRef, Directive, inject, input, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {filter, interval} from 'rxjs';
import {WidgetDataService} from '../../../core/services/integrations/widget-data.service';
import {LiveService} from '../../../core/services/live/live.service';
import {AdGuardStatusDto} from '../../../core/models/integrations/adguard/adguard.model';

const REFRESH_INTERVAL_MS = 30_000;

function formatDuration(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor(totalSeconds / 3600) % 24;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

/** Keeps an AdGuard status up to date and counts down the remaining protection pause. */
@Directive({host: {class: 'block h-full'}})
export abstract class AdguardStatusWidgetBase implements OnInit {
  widgetId = input.required<string>();

  protected dataService = inject(WidgetDataService);
  protected live = inject(LiveService);
  protected destroyRef = inject(DestroyRef);

  status = signal<AdGuardStatusDto | null>(null);
  loadFailed = signal(false);
  loadError = signal<unknown>(null);

  private pauseEndsAt = 0;
  private remainingMs = signal(0);
  remainingLabel = computed(() => formatDuration(this.remainingMs()));
  isTimedPause = computed(() => this.remainingMs() > 0);

  retry() {
    this.loadFailed.set(false);
    this.loadData();
  }

  ngOnInit() {
    this.loadData();

    interval(1000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.tick());
    interval(REFRESH_INTERVAL_MS).pipe(filter(() => !this.live.connected()), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadData());
    this.live.watch(this.widgetId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadData());
    this.dataService.actionExecuted$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadData());
  }

  loadData() {
    this.dataService.getWidgetData<AdGuardStatusDto>(this.widgetId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.status.set(data);
          this.loadFailed.set(false);
          const pauseMs = data.protectionEnabled ? 0 : data.protectionDisabledDurationMs;
          this.pauseEndsAt = pauseMs > 0 ? Date.now() + pauseMs : 0;
          this.remainingMs.set(pauseMs);
        },
        error: (error: unknown) => {
          this.loadError.set(error);
          this.loadFailed.set(true);
        },
      });
  }

  private tick() {
    if (this.pauseEndsAt === 0) {
      return;
    }

    const remaining = Math.max(0, this.pauseEndsAt - Date.now());
    this.remainingMs.set(remaining);

    if (remaining === 0) {
      this.pauseEndsAt = 0;
      this.loadData();
    }
  }
}
