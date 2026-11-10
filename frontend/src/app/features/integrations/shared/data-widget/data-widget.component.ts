import {Component, computed, DestroyRef, effect, inject, input, signal, untracked} from '@angular/core';
import {interval, Subscription} from 'rxjs';
import {IntegrationType} from '../../../../core/models/integrations/integration.model';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {DATA_WIDGET_PRESENTERS} from './presenters';
import {MessageTone, RowStatus, WidgetContent} from './widget-content';

const REFRESH_INTERVAL_MS = 30_000;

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
@Component({
  selector: 'app-data-widget',
  standalone: true,
  templateUrl: './data-widget.component.html',
  host: {class: 'block h-full'},
})
export class DataWidgetComponent {
  /** A widget on a dashboard. Leave empty and set preview to show a widget that is not added yet. */
  widgetId = input<string>('');
  preview = input<{integrationId: string; type: string} | null>(null);
  view = input.required<string>();
  integrationType = input.required<IntegrationType>();

  private dataService = inject(WidgetDataService);
  private request?: Subscription;
  private timer?: Subscription;

  private data = signal<unknown>(null);
  loadFailed = signal(false);
  errorMessage = signal<string | null>(null);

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

  private stop() {
    this.request?.unsubscribe();
    this.timer?.unsubscribe();
  }

  private restart() {
    this.stop();
    this.data.set(null);
    this.loadFailed.set(false);
    this.load();
    this.timer = interval(REFRESH_INTERVAL_MS).subscribe(() => this.load());
  }

  private load() {
    this.request?.unsubscribe();
    const preview = this.preview();
    const request = preview
      ? this.dataService.previewWidgetData<unknown>(preview.integrationId, preview.type)
      : this.dataService.getWidgetData<unknown>(this.widgetId());
    this.request = request.subscribe({
      next: data => {
        this.data.set(data);
        this.loadFailed.set(false);
      },
      error: response => {
        this.errorMessage.set(response?.error?.message ?? null);
        this.loadFailed.set(true);
      },
    });
  }
}
