import {Component, computed, DestroyRef, effect, inject, input, signal, untracked} from '@angular/core';
import {interval, Subscription, timer} from 'rxjs';
import {IntegrationType} from '../../../../core/models/integrations/integration.model';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {LiveService} from '../../../../core/services/live/live.service';
import {AuthService} from '../../../../core/services/auth/auth.service';
import {DATA_WIDGET_PRESENTERS} from './presenters';
import {HistoryChartComponent} from '../history-chart/history-chart.component';
import {FitGridDirective} from '../../../../shared/directives/fit-grid.directive';
import {MessageTone, RowStatus, WidgetAction, WidgetContent} from './widget-content';

const REFRESH_INTERVAL_MS = 30_000;
const ACTION_FOLLOW_UP_MS = 3_000;

const STATUS_COLORS: Record<RowStatus, string> = {
  good: 'bg-green-500',
  warning: 'bg-orange-400',
  bad: 'bg-red-500',
  idle: 'bg-gray-400',
};

const TONE_COLORS: Record<MessageTone, string> = {
  good: 'text-green-600',
  warning: 'text-orange-600',
  bad: 'text-red-600',
  muted: 'text-gray-400',
};

/** Shows any widget that can be described as tiles, a list or a single message. */
import {TranslatePipe} from '@ngx-translate/core';

import {WidgetErrorComponent} from '../widget-error/widget-error.component';
import {INTEGRATION_LABELS} from '../../new-dashboard-dialog/new-dashboard-dialog.component';

import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';

@Component({
  selector: 'app-data-widget',
  standalone: true,
  imports: [WidgetTextPipe, WidgetErrorComponent, TranslatePipe, HistoryChartComponent, FitGridDirective],
  styleUrl: './data-widget.component.scss',
  templateUrl: './data-widget.component.html',
  host: {class: 'block h-full'},
})
export class DataWidgetComponent {
  /** A widget on a dashboard. Leave empty and set preview to show a widget that is not added yet. */
  widgetId = input<string>('');
  preview = input<{integrationId: string; type: string; pluginWidget?: string} | null>(null);
  view = input.required<string>();
  integrationType = input.required<IntegrationType>();

  private dataService = inject(WidgetDataService);
  private live = inject(LiveService);
  private liveUpdates?: Subscription;
  private auth = inject(AuthService);
  private request?: Subscription;
  private timer?: Subscription;
  private followUp?: Subscription;

  private data = signal<unknown>(null);
  loadFailed = signal(false);
  loadError = signal<unknown>(null);
  serviceName = computed(() => INTEGRATION_LABELS[this.integrationType()] ?? '');

  /** Actions are for administrators, and only on widgets already on a dashboard, never in a preview. */
  canAct = computed(() => this.auth.currentUser()?.role === 'ADMIN' && this.widgetId() !== '' && this.preview() === null);
  pendingAction = signal<WidgetAction | null>(null);
  actionBusy = signal(false);
  actionError = signal<string | null>(null);

  readonly statusColors = STATUS_COLORS;
  readonly toneColors = TONE_COLORS;

  content = computed<WidgetContent | null>(() => {
    const data = this.data();
    const presenter = DATA_WIDGET_PRESENTERS[this.integrationType()];
    return data === null || !presenter ? null : presenter(this.view(), data);
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());

    effect(() => {
      this.widgetId();
      this.preview();
      this.view();
      untracked(() => this.restart());
    });
  }

  ask(action: WidgetAction) {
    this.actionError.set(null);
    this.pendingAction.set(action);
  }

  cancelAction() {
    this.pendingAction.set(null);
    this.actionError.set(null);
  }

  confirmAction() {
    const action = this.pendingAction();
    if (!action || this.actionBusy()) {
      return;
    }
    this.actionBusy.set(true);
    this.dataService.executeWidgetAction(this.widgetId(), action.action, action.params).subscribe({
      next: () => {
        this.actionBusy.set(false);
        this.pendingAction.set(null);
        this.load();
        // Services often finish a change a moment after confirming it, so the widget looks again shortly after.
        this.followUp?.unsubscribe();
        this.followUp = timer(ACTION_FOLLOW_UP_MS).subscribe(() => this.load());
      },
      error: response => {
        this.actionBusy.set(false);
        this.actionError.set(response?.error?.message ?? 'The action failed.');
      },
    });
  }

  private stop() {
    this.request?.unsubscribe();
    this.timer?.unsubscribe();
    this.followUp?.unsubscribe();
    this.liveUpdates?.unsubscribe();
  }

  retry() {
    this.restart(true);
  }

  private restart(fresh = false) {
    this.stop();
    this.data.set(null);
    this.loadFailed.set(false);
    this.load(fresh);
    // While the live stream is up the server sends changes itself; polling only covers the time it is down.
    this.timer = interval(REFRESH_INTERVAL_MS).subscribe(() => {
      if (!this.live.connected() || !this.widgetId()) this.load();
    });
    if (this.widgetId() && !this.preview()) {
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
  }

  private load(fresh = false) {
    this.request?.unsubscribe();
    const preview = this.preview();
    const request = preview
      ? this.dataService.previewWidgetData<unknown>(preview.integrationId, preview.type, preview.pluginWidget)
      : this.dataService.getWidgetData<unknown>(this.widgetId(), fresh);
    this.request = request.subscribe({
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
