import {ChangeDetectionStrategy, Component, computed, input, output, signal} from '@angular/core';
import {NgClass, NgTemplateOutlet} from '@angular/common';
import {TooltipModule} from 'primeng/tooltip';
import {CustomElementConfig, ItemAction, StatusTone, TableColumn} from '../../../../core/models/integrations/custom-widget.model';
import {parseOptions} from '../../../../core/models/integrations/custom-widget-sources';
import {
  applyElementRules,
  chartSeries,
  formatValue,
  interpolate,
  itemField,
  numeric,
  percentOf,
  resolveItems,
  resolveValue,
  sparkPath,
  statusTone,
  testCondition,
  TONE_COLORS
} from '../../../../core/models/integrations/custom-widget-data';
import {themedElement} from '../../../../core/models/integrations/custom-widget-theme';
import {widgetLocale} from '../../../../core/i18n/widget-text';

interface ListRow {
  /** The list element the row shows, for its actions. */
  item: unknown;
  label: string;
  value: string;
  tone: StatusTone | null;
  icon: string | null;
}

interface DonutSlice {
  label: string;
  value: string;
  color: string;
  dash: string;
  offset: number;
}

/** Colours for the slices of a donut and the bars of a chart, after the element's own accent. */
const SERIES = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16'];

/**
 * One Widget Studio element, drawn from the data its widget fetched. The same component draws the element on the
 * dashboard, on the studio's canvas, in the studio's palette and under the pointer while dragging, so all four look
 * exactly alike. The element's states (rules) are applied first, then the app theme when the widget follows it.
 */
@Component({
  selector: 'app-custom-element',
  standalone: true,
  imports: [NgClass, NgTemplateOutlet, TooltipModule],
  templateUrl: './custom-element.component.html',
  styleUrls: ['./custom-element.component.scss', './custom-element-controls.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[style]': 'boxStyle()',
    '[class]': 'hostClass()',
    '[attr.data-element-type]': 'element().type'
  }
})
export class CustomElementComponent {
  element = input.required<CustomElementConfig>();
  data = input<unknown>(undefined);
  /** Past values of the element's number, oldest first, for charts and trends. */
  history = input<number[]>([]);
  followTheme = input(true);
  /** The studio: no clicks run actions, and hidden elements stay visible but faded. */
  design = input(false);
  busy = input(false);
  /** Why the element's data source failed, shown as a mark in its corner. */
  sourceError = input<string | null>(null);

  action = output<CustomElementConfig>();
  toggle = output<{element: CustomElementConfig; on: boolean}>();
  /** A control sent the value the user picked. */
  send = output<{element: CustomElementConfig; value: unknown}>();
  /** A button on a row of a list or table. */
  itemAction = output<{element: CustomElementConfig; action: ItemAction; item: unknown}>();

  readonly locale = computed(() => widgetLocale());

  private readonly applied = computed(() => applyElementRules(this.element(), this.data()));
  readonly hidden = computed(() => this.applied().hidden);
  /** The element as it is drawn: after its states and the theme. */
  readonly el = computed(() => {
    const element = this.applied().element;
    return this.followTheme() ? themedElement(element) : element;
  });

  readonly hostClass = computed(() => {
    const el = this.el();
    const classes = ['cw-element', `cw-${el.type.toLowerCase()}`];
    if (el.style.animation && el.style.animation !== 'none') classes.push(`cw-anim-${el.style.animation}`);
    if (this.hidden()) classes.push(this.design() ? 'cw-hidden-design' : 'cw-hidden');
    return classes.join(' ');
  });

  readonly boxStyle = computed(() => {
    const st = this.el().style || {};
    const border = st.borderStyle || 'solid';
    const button = this.el().type === 'BUTTON';
    return {
      'background-color': button ? 'transparent' : (st.backgroundColor || 'transparent'),
      'color': st.textColor || 'var(--p-text-color)',
      'border-radius': st.borderRadius || '8px',
      'border': button || border === 'none' ? 'none' : `${st.borderWidth || '1px'} ${border} ${st.borderColor || 'transparent'}`,
      'opacity': st.opacity !== undefined && st.opacity !== null ? String(st.opacity / 100) : '1',
      'text-align': st.textAlign || 'center'
    } as Record<string, string>;
  });

  // --- Values ---------------------------------------------------------------------------------------------------

  readonly value = computed(() => {
    const el = this.el();
    return resolveValue(this.data(), el.props.bindPath, el.props.query);
  });

  readonly text = computed(() => {
    const el = this.el();
    return formatValue(this.value(), {...el.props.format, unit: el.props.unit, locale: this.locale()});
  });

  /** Text props may hold {{path}} placeholders. */
  fill(text: string | undefined): string {
    return interpolate(text, this.data(), this.locale());
  }

  readonly percent = computed(() => percentOf(this.value(), this.data(), this.el().props));
  readonly percentText = computed(() => {
    const el = this.el();
    if (el.props.maxPath || el.props.max !== undefined || el.props.min !== undefined) {
      return `${Math.round(this.percent())}%`;
    }
    const n = numeric(this.value());
    if (n === null) return el.props.format?.fallback ?? '—';
    return formatValue(n, {format: el.props.format?.format ?? 'number', decimals: el.props.format?.decimals ?? 0,
      scale: el.props.format?.scale, unit: el.props.format?.format === 'percent' ? undefined : (el.props.unit ?? '%'),
      locale: this.locale()}).replace(' %', '%');
  });

  readonly tone = computed<StatusTone>(() => {
    const el = this.el();
    return statusTone(this.value(), el.props.okValues, el.props.warnValues);
  });
  readonly isOn = computed(() => this.tone() === 'ok');

  toneColor(tone: StatusTone | null): string {
    return TONE_COLORS[tone ?? 'unknown'];
  }

  // --- Lists ------------------------------------------------------------------------------------------------------

  readonly items = computed(() => {
    const el = this.el();
    return resolveItems(this.data(), el.props.bindPath, el.props.query);
  });

  readonly rows = computed<ListRow[]>(() => {
    const el = this.el();
    const p = el.props;
    return this.items().map(item => ({
      item,
      label: formatValue(itemField(item, p.itemLabelPath), {fallback: ''}),
      value: p.itemValuePath !== undefined && p.itemValuePath !== null && p.itemValuePath !== ''
        ? formatValue(itemField(item, p.itemValuePath), {...p.itemFormat, unit: p.unit, locale: this.locale()})
        : '',
      tone: p.itemStatusPath ? statusTone(itemField(item, p.itemStatusPath), p.okValues, p.warnValues) : null,
      icon: p.itemIconPath ? String(itemField(item, p.itemIconPath) ?? '') || null : null
    }));
  });

  /** The row buttons that apply to this row. */
  actionsFor(item: unknown): ItemAction[] {
    const actions = this.el().props.itemActions ?? [];
    return actions.filter(action => !action.when?.op
      || testCondition(action.when.path ? itemField(item, action.when.path) : item, action.when));
  }

  readonly hasItemActions = computed(() => !!this.el().props.itemActions?.length);

  runItem(event: Event, action: ItemAction, item: unknown) {
    event.stopPropagation();
    if (this.design() || this.busy()) return;
    this.itemAction.emit({element: this.element(), action, item});
  }

  // --- Controls ---------------------------------------------------------------------------------------------------

  /** What the user typed or moved to, before it is sent; null shows the value from the data. */
  readonly draft = signal<string | null>(null);

  readonly controlValue = computed(() => {
    const draft = this.draft();
    if (draft !== null) return draft;
    const value = this.value();
    return value === null || value === undefined || typeof value === 'object' ? '' : String(value);
  });

  readonly selectOptions = computed(() => {
    const p = this.el().props;
    if (p.optionsPath) {
      return resolveItems(this.data(), p.optionsPath).map(item => {
        const value = itemField(item, p.itemValuePath || p.itemLabelPath);
        const label = itemField(item, p.itemLabelPath || p.itemValuePath);
        return {value: value === null || value === undefined ? '' : String(value), label: formatValue(label, {fallback: ''})};
      });
    }
    return parseOptions(p.options);
  });

  readonly sliderNumber = computed(() => {
    const n = numeric(this.controlValue());
    return n === null ? (this.el().props.min ?? 0) : n;
  });

  readonly sliderText = computed(() => {
    const el = this.el();
    return formatValue(this.sliderNumber(), {...el.props.format, unit: el.props.unit, locale: this.locale()});
  });

  typed(value: string) {
    this.draft.set(value);
  }

  /** Sends the control's value with its action; numbers go as numbers. */
  submit(event?: Event, value?: string) {
    event?.preventDefault();
    event?.stopPropagation();
    if (this.design() || this.busy()) return;
    const raw = value ?? this.controlValue();
    if (value !== undefined) this.draft.set(value);
    const el = this.el();
    const numberLike = el.type === 'SLIDER' || el.props.inputType === 'number';
    const n = numeric(raw);
    this.send.emit({element: this.element(), value: numberLike && n !== null ? n : raw});
    if (el.type === 'INPUT' && el.props.inputType === 'password') this.draft.set('');
  }

  cell(item: unknown, column: TableColumn): string {
    return formatValue(itemField(item, column.path), {format: column.format, unit: column.unit, locale: this.locale(), fallback: '—'});
  }

  cellTone(item: unknown, column: TableColumn): StatusTone {
    const p = this.el().props;
    return statusTone(itemField(item, column.path), p.okValues, p.warnValues);
  }

  // --- Charts -----------------------------------------------------------------------------------------------------

  /** A list of numbers from the data, or the values kept over time when the path holds one number. */
  readonly series = computed<number[]>(() => {
    const el = this.el();
    const items = this.items();
    if (items.length) return chartSeries(items, el.props.itemValuePath);
    const history = this.history();
    if (history.length) return history;
    const n = numeric(this.value());
    return n === null ? [] : [n];
  });

  readonly seriesLabels = computed(() => {
    const p = this.el().props;
    return this.items().map(item => formatValue(itemField(item, p.itemLabelPath), {fallback: ''}));
  });

  readonly linePath = computed(() => sparkPath(this.series(), false));
  readonly areaPath = computed(() => sparkPath(this.series(), true));
  readonly lastValue = computed(() => {
    const s = this.series();
    const el = this.el();
    return s.length ? formatValue(s[s.length - 1], {...el.props.format, unit: el.props.unit, locale: this.locale()}) : '—';
  });

  readonly bars = computed(() => {
    const s = this.series();
    const labels = this.seriesLabels();
    const max = Math.max(...s.map(Math.abs), 0) || 1;
    return s.map((v, i) => ({height: Math.max(3, (Math.abs(v) / max) * 100), label: labels[i] ?? '', value: v}));
  });

  readonly donut = computed<DonutSlice[]>(() => {
    const el = this.el();
    const p = el.props;
    const values = this.items().map(item => Math.max(0, numeric(itemField(item, p.itemValuePath)) ?? 0));
    const total = values.reduce((a, b) => a + b, 0) || 1;
    const circumference = 2 * Math.PI * 15.9155;
    let offset = 0;
    return this.items().map((item, i) => {
      const share = values[i] / total;
      const slice = {
        label: formatValue(itemField(item, p.itemLabelPath), {fallback: ''}),
        value: formatValue(itemField(item, p.itemValuePath), {...p.itemFormat, locale: this.locale()}),
        color: i === 0 && el.style.accentColor ? el.style.accentColor : SERIES[i % SERIES.length],
        dash: `${(share * circumference).toFixed(3)} ${circumference.toFixed(3)}`,
        offset: -offset
      };
      offset += share * circumference;
      return slice;
    });
  });

  /** The change since the previous refresh, for STAT_TREND. */
  readonly trend = computed(() => {
    const h = this.history();
    const now = numeric(this.value());
    if (now === null || h.length < 2) return null;
    const before = h[h.length - 2];
    const diff = now - before;
    const pct = before !== 0 ? (diff / Math.abs(before)) * 100 : 0;
    return {diff, up: diff > 0, flat: diff === 0, text: `${diff > 0 ? '+' : ''}${formatValue(diff, {...this.el().props.format, locale: this.locale()})}`,
      pct: `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`};
  });

  // --- Links, images and actions -----------------------------------------------------------------------------------

  readonly url = computed(() => {
    const url = this.fill(this.el().props.url).trim();
    // Only web addresses and the app's own files: no javascript: or data: links.
    return /^(https?:\/\/|\/|[\w.-]+\/)/i.test(url) && !/^javascript:/i.test(url) ? url : '';
  });

  iconAnim(): string {
    const anim = this.el().style.iconAnimation;
    return anim && anim !== 'none' ? `cw-anim-${anim}` : '';
  }

  run(event: Event) {
    event.stopPropagation();
    if (this.design() || this.busy()) return;
    this.action.emit(this.element());
  }

  flip(event: Event) {
    event.stopPropagation();
    if (this.design() || this.busy()) return;
    this.toggle.emit({element: this.element(), on: !this.isOn()});
  }

  openLink(event: Event) {
    if (this.design()) event.preventDefault();
  }
}
