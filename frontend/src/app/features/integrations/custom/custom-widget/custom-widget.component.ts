import {Component, computed, DestroyRef, inject, input, OnInit, signal} from '@angular/core';
import {NgStyle} from '@angular/common';
import {TranslatePipe} from '@ngx-translate/core';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {
  CustomElementConfig,
  CustomWidgetSettings,
  DEFAULT_CONTAINER_STYLE,
  WidgetContainerStyle
} from '../../../../core/models/integrations/custom-widget.model';
import {themedContainer} from '../../../../core/models/integrations/custom-widget-theme';
import {CustomElementComponent} from '../custom-element/custom-element.component';
import {CustomWidgetHistory, widgetFrameStyle} from './custom-widget-view';
import {activeWidgetState, interpolate, isEmptyAnswer} from '../../../../core/models/integrations/custom-widget-data';
import {widgetLocale} from '../../../../core/i18n/widget-text';

const DEFAULT_SETTINGS: CustomWidgetSettings = {
  dataSource: {endpoint: '/', refreshIntervalSec: 15},
  microGrid: {columns: 12, rows: 12},
  containerStyle: DEFAULT_CONTAINER_STYLE,
  elements: []
};

/**
 * A widget designed in Widget Studio, on the dashboard: fetches its GET request on a timer, keeps a short history of
 * every number it charts, shows the widget state whose condition holds, and runs the elements' actions.
 */
@Component({
  selector: 'app-custom-widget',
  standalone: true,
  imports: [NgStyle, TranslatePipe, CustomElementComponent],
  templateUrl: './custom-widget.component.html',
  styleUrl: './custom-widget.component.scss',
})
export class CustomWidgetComponent implements OnInit {
  widgetId = input.required<string>();
  settings = input<Record<string, any> | undefined>();

  private dataService = inject(WidgetDataService);
  private destroyRef = inject(DestroyRef);

  rawData = signal<unknown>(null);
  isLoading = signal(true);
  failed = signal(false);
  /** The last refresh failed, but the previous answer is still shown. */
  stale = signal(false);
  executingElementId = signal<string | null>(null);
  private readonly history = new CustomWidgetHistory();
  readonly historyVersion = signal(0);

  parsedSettings = computed<CustomWidgetSettings>(() => {
    const raw = this.settings() as CustomWidgetSettings | undefined;
    if (!raw || !raw.microGrid || !raw.elements) return DEFAULT_SETTINGS;
    return {
      ...DEFAULT_SETTINGS,
      ...raw,
      containerStyle: {...DEFAULT_CONTAINER_STYLE, ...(raw.containerStyle || {})}
    };
  });

  readonly followTheme = computed(() => this.parsedSettings().followAppTheme !== false);
  readonly state = computed(() => activeWidgetState(this.parsedSettings().widgetStates, this.rawData()));
  readonly banner = computed(() => {
    const state = this.state();
    return state?.banner ? interpolate(state.banner, this.rawData(), widgetLocale()) : '';
  });
  readonly empty = computed(() => !this.isLoading() && !this.failed() && isEmptyAnswer(this.rawData())
    && this.parsedSettings().elements.some(el => !!el.props.bindPath));

  ngOnInit() {
    this.fetchData();
    const intervalSec = this.parsedSettings().dataSource?.refreshIntervalSec;
    if (intervalSec && intervalSec >= 2) {
      const timer = setInterval(() => this.fetchData(false), intervalSec * 1000);
      this.destroyRef.onDestroy(() => clearInterval(timer));
    }
  }

  fetchData(showSpinner = true) {
    const s = this.parsedSettings();
    if (!s.dataSource?.endpoint) {
      this.isLoading.set(false);
      return;
    }
    if (showSpinner) this.isLoading.set(true);
    this.dataService.getWidgetData<unknown>(this.widgetId()).subscribe({
      next: data => {
        this.rawData.set(data);
        this.history.record(s.elements, data);
        this.historyVersion.update(v => v + 1);
        this.failed.set(false);
        this.stale.set(false);
        this.isLoading.set(false);
      },
      error: () => {
        const keep = s.messages?.keepLastOnError !== false && this.rawData() !== null;
        this.stale.set(keep);
        this.failed.set(!keep);
        this.isLoading.set(false);
      }
    });
  }

  historyOf(element: CustomElementConfig): number[] {
    this.historyVersion();
    return this.history.of(element.id);
  }

  executeAction(element: CustomElementConfig, overridePayload?: Record<string, any>) {
    if (!element.props.actionEndpoint) return;
    if (element.props.confirm && !window.confirm(`${element.props.label || element.props.actionEndpoint}?`)) return;
    this.executingElementId.set(element.id);
    this.dataService.executeWidgetAction(this.widgetId(), 'CUSTOM_ACTION', {
      actionEndpoint: element.props.actionEndpoint,
      actionMethod: element.props.actionMethod || 'POST',
      actionPayload: overridePayload ?? element.props.payload ?? {}
    }).subscribe({
      next: () => {
        this.executingElementId.set(null);
        this.fetchData(false);
      },
      error: () => this.executingElementId.set(null)
    });
  }

  onToggle(event: {element: CustomElementConfig; on: boolean}) {
    this.executeAction(event.element, {...(event.element.props.payload || {}), enabled: event.on});
  }

  getContainerStyle(): Record<string, string> {
    const settings = this.parsedSettings();
    const base: WidgetContainerStyle = settings.containerStyle || DEFAULT_CONTAINER_STYLE;
    const cs = this.followTheme() ? themedContainer(base) : base;
    return widgetFrameStyle(cs, settings.microGrid, this.state());
  }

  getItemStyle(element: CustomElementConfig): Record<string, string> {
    return {
      'grid-column': `${element.position.x + 1} / span ${element.position.w}`,
      'grid-row': `${element.position.y + 1} / span ${element.position.h}`
    };
  }
}
