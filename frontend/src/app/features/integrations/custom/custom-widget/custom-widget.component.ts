import {Component, computed, DestroyRef, inject, input, OnInit, signal} from '@angular/core';
import {NgStyle} from '@angular/common';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {
  ActionMethod,
  CustomElementConfig,
  CustomWidgetSettings,
  DEFAULT_CONTAINER_STYLE,
  ItemAction,
  WidgetContainerStyle
} from '../../../../core/models/integrations/custom-widget.model';
import {themedContainer} from '../../../../core/models/integrations/custom-widget-theme';
import {CustomElementComponent} from '../custom-element/custom-element.component';
import {CustomWidgetHistory, widgetFrameStyle} from './custom-widget-view';
import {interpolate, isEmptyAnswer} from '../../../../core/models/integrations/custom-widget-data';
import {
  actionScope,
  activeSourceState,
  fillEndpoint,
  fillPayload,
  SourceAnswers,
  sourceIdOf,
  splitAnswer,
  widgetSources
} from '../../../../core/models/integrations/custom-widget-sources';
import {widgetLocale} from '../../../../core/i18n/widget-text';

const DEFAULT_SETTINGS: CustomWidgetSettings = {
  dataSource: {endpoint: '/', refreshIntervalSec: 15},
  microGrid: {columns: 12, rows: 12},
  containerStyle: DEFAULT_CONTAINER_STYLE,
  elements: []
};

/** One action, ready to send: address and body filled from the data, the row and the control's value. */
export interface PreparedAction {
  endpoint: string;
  method: ActionMethod;
  payload: unknown;
  confirm: boolean;
  label: string;
  successText: string;
  refreshAfter: boolean;
}

/**
 * The action of an element (button, toggle, control) or of a row's button, with its placeholders filled. Shared with
 * Widget Studio's test mode, so a test sends exactly what the dashboard would.
 */
export function prepareAction(element: CustomElementConfig, data: unknown, options: {item?: unknown; value?: unknown; itemAction?: ItemAction} = {}): PreparedAction | null {
  const source = options.itemAction ?? element.props;
  const endpointTemplate = options.itemAction ? options.itemAction.endpoint : element.props.actionEndpoint;
  if (!endpointTemplate) return null;
  const scope = actionScope(data, options.item, options.value);
  const locale = widgetLocale();
  const method = (options.itemAction ? options.itemAction.method : element.props.actionMethod) || 'POST';
  return {
    endpoint: fillEndpoint(endpointTemplate, scope),
    method,
    payload: method === 'GET' ? null : fillPayload(source.payload ?? {}, scope, locale),
    confirm: !!source.confirm,
    label: interpolate(options.itemAction ? options.itemAction.label : (element.props.label || element.props.text || endpointTemplate), scope, locale),
    successText: interpolate(element.props.successText, scope, locale),
    refreshAfter: element.props.refreshAfter !== false
  };
}

/** A toggle's action: its body always says where it goes, as before: {"enabled": true}. */
export function prepareToggle(element: CustomElementConfig, data: unknown, on: boolean): PreparedAction | null {
  const prepared = prepareAction(element, data, {value: on});
  if (prepared && prepared.method !== 'GET') {
    const payload = (prepared.payload && typeof prepared.payload === 'object' ? prepared.payload : {}) as Record<string, unknown>;
    prepared.payload = {...payload, enabled: on};
  }
  return prepared;
}

/**
 * A widget designed in Widget Studio, on the dashboard: fetches its data sources on a timer (the backend asks every
 * source in one go), keeps a short history of every number it charts, shows the widget state whose condition holds,
 * and runs the elements' actions, the controls' values and the buttons on list rows, with a short note of the result.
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
  private i18n = inject(TranslateService);

  rawData = signal<unknown>(null);
  isLoading = signal(true);
  failed = signal(false);
  /** The last refresh failed, but the previous answer is still shown. */
  stale = signal(false);
  executingElementId = signal<string | null>(null);
  /** The result of the last action, shown for a moment at the bottom of the widget. */
  readonly note = signal<{ok: boolean; text: string} | null>(null);
  private noteTimer: ReturnType<typeof setTimeout> | undefined;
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

  readonly sources = computed(() => widgetSources(this.parsedSettings()));
  /** Each source's data after its operations, and the errors of those that failed. */
  readonly answers = computed<SourceAnswers>(() => {
    const raw = this.rawData();
    return raw === null ? {data: {}, errors: {}} : splitAnswer(raw, this.sources());
  });

  readonly followTheme = computed(() => this.parsedSettings().followAppTheme !== false);
  readonly state = computed(() => activeSourceState(this.parsedSettings().widgetStates, this.answers().data, this.sources()));
  readonly banner = computed(() => {
    const state = this.state();
    return state?.banner ? interpolate(state.banner, this.answers().data[sourceIdOf(state.sourceId, this.sources())], widgetLocale()) : '';
  });
  readonly empty = computed(() => {
    if (this.isLoading() || this.failed()) return false;
    const bound = this.parsedSettings().elements.filter(el => !!el.props.bindPath);
    return bound.length > 0 && bound.every(el => isEmptyAnswer(this.dataFor(el)));
  });

  ngOnInit() {
    this.fetchData();
    const intervalSec = this.parsedSettings().dataSource?.refreshIntervalSec;
    if (intervalSec && intervalSec >= 2) {
      const timer = setInterval(() => this.fetchData(false), intervalSec * 1000);
      this.destroyRef.onDestroy(() => clearInterval(timer));
    }
    this.destroyRef.onDestroy(() => clearTimeout(this.noteTimer));
  }

  /** The data of the element's source. */
  dataFor(element: CustomElementConfig): unknown {
    return this.answers().data[sourceIdOf(element.props.sourceId, this.sources())];
  }

  errorFor(element: CustomElementConfig): string | null {
    return this.answers().errors[sourceIdOf(element.props.sourceId, this.sources())] ?? null;
  }

  fetchData(showSpinner = true) {
    const s = this.parsedSettings();
    if (!this.sources().some(source => !!source.endpoint)) {
      this.isLoading.set(false);
      return;
    }
    if (showSpinner) this.isLoading.set(true);
    this.dataService.getWidgetData<unknown>(this.widgetId()).subscribe({
      next: data => {
        this.rawData.set(data);
        for (const source of this.sources()) {
          const elements = s.elements.filter(el => sourceIdOf(el.props.sourceId, this.sources()) === source.id);
          this.history.record(elements, this.answers().data[source.id]);
        }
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

  executeAction(element: CustomElementConfig) {
    this.run(element, prepareAction(element, this.dataFor(element)));
  }

  onToggle(event: {element: CustomElementConfig; on: boolean}) {
    this.run(event.element, prepareToggle(event.element, this.dataFor(event.element), event.on));
  }

  onSend(event: {element: CustomElementConfig; value: unknown}) {
    this.run(event.element, prepareAction(event.element, this.dataFor(event.element), {value: event.value}));
  }

  onItemAction(event: {element: CustomElementConfig; action: ItemAction; item: unknown}) {
    this.run(event.element, prepareAction(event.element, this.dataFor(event.element), {item: event.item, itemAction: event.action}));
  }

  private run(element: CustomElementConfig, action: PreparedAction | null) {
    if (!action?.endpoint) return;
    if (action.confirm && !window.confirm(this.i18n.instant('APP.STUDIO.CONFIRM_RUN', {name: action.label}))) return;
    this.executingElementId.set(element.id);
    this.dataService.executeWidgetAction(this.widgetId(), 'CUSTOM_ACTION', {
      actionEndpoint: action.endpoint,
      actionMethod: action.method,
      actionPayload: action.payload ?? {}
    }).subscribe({
      next: () => {
        this.executingElementId.set(null);
        this.showNote(true, action.successText || this.i18n.instant('APP.STUDIO.ACTION_DONE', {name: action.label}));
        if (action.refreshAfter) this.fetchData(false);
      },
      error: err => {
        this.executingElementId.set(null);
        const reason = err?.error?.message || err?.message || '';
        this.showNote(false, this.i18n.instant('APP.STUDIO.ACTION_FAILED', {name: action.label}) + (reason ? `: ${reason}` : ''));
      }
    });
  }

  private showNote(ok: boolean, text: string) {
    clearTimeout(this.noteTimer);
    this.note.set({ok, text});
    this.noteTimer = setTimeout(() => this.note.set(null), ok ? 2500 : 6000);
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
