import {computed, DestroyRef, Directive, effect, inject, input, signal, untracked} from '@angular/core';
import {interval, Subscription, timer} from 'rxjs';
import {WidgetDataService} from '../../../core/services/integrations/widget-data.service';
import {LiveService} from '../../../core/services/live/live.service';
import {AuthService} from '../../../core/services/auth/auth.service';

const REFRESH_INTERVAL_MS = 30_000;
const ACTION_FOLLOW_UP_MS = 3_000;

/**
 * Loading shared by the Antigravity widgets: the first answer by GET, then the live stream (or polling while it is
 * down), as the shared data widget does. Actions are for administrators, like the buttons of other widgets.
 */
@Directive()
export abstract class AntigravityWidgetBase<T> {
  widgetId = input.required<string>();

  protected dataService = inject(WidgetDataService);
  private live = inject(LiveService);
  private auth = inject(AuthService);

  data = signal<T | null>(null);
  loadFailed = signal(false);
  loadError = signal<unknown>(null);
  canAct = computed(() => this.auth.currentUser()?.role === 'ADMIN');

  busy = signal(false);
  actionError = signal<string | null>(null);

  private request?: Subscription;
  private poll?: Subscription;
  private liveUpdates?: Subscription;
  private followUp?: Subscription;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
    effect(() => {
      this.widgetId();
      untracked(() => this.restart());
    });
  }

  retry() {
    this.restart(true);
  }

  /** Runs a widget action; on success the data is read again now and once more shortly after. */
  protected act(action: string, params: Record<string, unknown>, done?: () => void) {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set(null);
    this.dataService.executeWidgetAction(this.widgetId(), action, params).subscribe({
      next: () => {
        this.busy.set(false);
        done?.();
        this.reload();
      },
      error: response => {
        this.busy.set(false);
        this.actionError.set(response?.error?.message ?? 'The action failed.');
      },
    });
  }

  protected reload() {
    this.load(true);
    this.followUp?.unsubscribe();
    this.followUp = timer(ACTION_FOLLOW_UP_MS).subscribe(() => this.load(true));
  }

  private stop() {
    this.request?.unsubscribe();
    this.poll?.unsubscribe();
    this.liveUpdates?.unsubscribe();
    this.followUp?.unsubscribe();
  }

  private restart(fresh = false) {
    this.stop();
    this.loadFailed.set(false);
    this.load(fresh);
    this.poll = interval(REFRESH_INTERVAL_MS).subscribe(() => {
      if (!this.live.connected()) this.load();
    });
    this.liveUpdates = this.live.watch(this.widgetId()).subscribe(update => {
      if (update.error) {
        this.loadError.set({status: update.error.status, error: update.error});
        this.loadFailed.set(true);
      } else {
        this.data.set(update.data as T);
        this.loadFailed.set(false);
      }
    });
  }

  private load(fresh = false) {
    this.request?.unsubscribe();
    this.request = this.dataService.getWidgetData<T>(this.widgetId(), fresh).subscribe({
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
}
