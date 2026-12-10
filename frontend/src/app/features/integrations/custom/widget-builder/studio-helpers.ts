import {
  CustomElementConfig,
  CustomElementType,
  PresetCategory,
  ValueFormat
} from '../../../../core/models/integrations/custom-widget.model';
import {DataField, fieldKind, listItemFields, resolvePath, toDate} from '../../../../core/models/integrations/custom-widget-data';

/** Translation keys of the palette's categories. */
export const CATEGORY_KEYS: Record<PresetCategory, string> = {
  'Buttons': 'BUTTONS',
  'Controls': 'CONTROLS',
  'Metrics': 'METRICS',
  'Status & Badges': 'STATUS',
  'Decor & Text': 'DECOR',
  'Lists & Tables': 'LISTS',
  'Charts': 'CHARTS'
};

export const ELEMENT_TYPES: CustomElementType[] = [
  'TEXT', 'METRIC', 'STAT_TREND', 'KEY_VALUE', 'GAUGE', 'PROGRESS', 'SPARKBAR', 'STATUS_DOT', 'BADGE', 'ALERT',
  'LIST', 'TABLE', 'STATUS_GRID', 'CHART', 'DONUT', 'BUTTON', 'TOGGLE', 'INPUT', 'SELECT', 'SLIDER', 'LINK', 'ICON', 'IMAGE', 'DIVIDER', 'TERMINAL'
];

/** Elements that run an action when used. */
export const ACTION_TYPES: CustomElementType[] = ['BUTTON', 'TOGGLE', 'INPUT', 'SELECT', 'SLIDER'];
/** Controls: they send the value the user picks as {{value}}. */
export const CONTROL_TYPES: CustomElementType[] = ['INPUT', 'SELECT', 'SLIDER'];

/** Elements that show one value at their path (and so can count, sum... a list). */
export const SINGLE_VALUE_TYPES: CustomElementType[] = ['METRIC', 'STAT_TREND', 'KEY_VALUE', 'GAUGE', 'PROGRESS', 'SPARKBAR', 'STATUS_DOT', 'TERMINAL', 'TOGGLE', 'SLIDER', 'SELECT', 'INPUT'];
/** Elements that show the elements of a list. */
export const LIST_TYPES: CustomElementType[] = ['LIST', 'TABLE', 'STATUS_GRID', 'DONUT'];
/** Elements whose main text is `text` (the others use `label`). */
export const TEXT_TYPES: CustomElementType[] = ['TEXT', 'BADGE', 'DIVIDER', 'ICON', 'TERMINAL', 'ALERT'];

/** A readable label from a field's path: `memory.used_bytes` becomes "Used bytes". */
export function labelFromPath(path: string): string {
  const last = path.replace(/\[\d+]/g, '').split('.').filter(Boolean).pop() ?? path;
  const words = last.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : path;
}

/** A likely format from the field's name and value: sizes, percentages, durations, dates. */
export function guessFormat(path: string, value: unknown): ValueFormat {
  const name = path.toLowerCase();
  if (typeof value === 'string' && /\d{4}-\d{2}-\d{2}/.test(value) && toDate(value)) return 'relative';
  if (typeof value !== 'number') return 'auto';
  if (/(bytes|_size|size$|memory|mem_|disk_used|disk_total|free$|used$|total$|capacity)/.test(name)) return value > 1024 * 64 ? 'bytes' : 'number';
  if (/(percent|pct|usage|ratio|load|cpu)/.test(name)) return value <= 1 && /ratio/.test(name) ? 'number' : 'percent';
  if (/(uptime|duration|seconds|_secs?$|elapsed)/.test(name)) return 'duration';
  if (/(_at$|time|timestamp|date|last_)/.test(name) && value > 1e9) return 'relative';
  if (/(speed|rate|bps|throughput|bandwidth)/.test(name)) return 'bitrate';
  return 'number';
}

/** The first field of a list element whose name fits, else the first of the wanted kind. */
function pickItemField(fields: DataField[], kinds: string[], names: RegExp): string | undefined {
  const flat = fields.filter(f => !f.path.includes('['));
  return flat.find(f => kinds.includes(f.kind) && names.test(f.path))?.path ?? flat.find(f => kinds.includes(f.kind))?.path;
}

/**
 * A new element for a field the user picked in the field explorer: a list for a list of objects, a chart for a list
 * of numbers, a status dot for a yes/no, a metric for a number, a row for a text. Placed by the caller.
 */
export function elementForField(field: DataField, data: unknown): Omit<CustomElementConfig, 'id' | 'position'> & {w: number; h: number} {
  const value = resolvePath(data, field.path);
  const label = labelFromPath(field.path);
  const base = {style: {borderWidth: '1px', borderStyle: 'solid' as const, borderRadius: '10px', backgroundColor: '#ffffff', textColor: '#1e293b', borderColor: '#e2e8f0', accentColor: '#3b82f6'}};
  if (field.kind === 'array') {
    const array = value as unknown[];
    const first = array?.[0];
    if (fieldKind(first) === 'number') {
      return {...base, type: 'CHART', w: 12, h: 4, props: {label, bindPath: field.path, chartKind: 'area'}};
    }
    const items = listItemFields(data, field.path);
    const itemLabelPath = pickItemField(items, ['string'], /(name|title|label|host|id)/i);
    const itemStatusPath = pickItemField(items.filter(f => /(status|state|health|online|up)/i.test(f.path)), ['string', 'boolean'], /./);
    const itemValuePath = pickItemField(items, ['number'], /(value|count|cpu|usage|percent|latency|size)/i);
    return {
      ...base, type: 'LIST', w: 12, h: 5,
      props: {label, bindPath: field.path, itemLabelPath, itemValuePath, itemStatusPath, query: {limit: 8}}
    };
  }
  if (field.kind === 'boolean' || /(status|state|health)$/i.test(field.path)) {
    return {...base, type: 'STATUS_DOT', w: 6, h: 2, props: {label, bindPath: field.path},
      style: {...base.style, backgroundColor: 'transparent', borderStyle: 'none', textAlign: 'left', fontSize: '12px', fontWeight: '700'}};
  }
  if (field.kind === 'number') {
    const format = guessFormat(field.path, value);
    if (format === 'percent' && typeof value === 'number' && value <= 100) {
      return {...base, type: 'GAUGE', w: 4, h: 5, props: {label, bindPath: field.path, format: {format}}};
    }
    return {...base, type: 'METRIC', w: 6, h: 3, props: {label, bindPath: field.path, format: {format}},
      style: {...base.style, fontSize: '20px', fontWeight: '700', textAlign: 'left'}};
  }
  return {...base, type: 'KEY_VALUE', w: 12, h: 2, props: {label, bindPath: field.path, format: {format: guessFormat(field.path, value)}},
    style: {...base.style, fontSize: '12px'}};
}

/**
 * Undo and redo for the studio: snapshots of the design as JSON. Changes that come quickly one after another (typing,
 * dragging a colour) are grouped into one step.
 */
export class DesignHistory {
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private current: string | null = null;
  private lastPush = 0;

  constructor(private readonly limit = 80, private readonly groupMs = 600) {}

  /** Records the design as it is now. Returns false when nothing changed. */
  record(snapshot: string, now = Date.now()): boolean {
    if (this.current === null) {
      this.current = snapshot;
      return false;
    }
    if (snapshot === this.current) return false;
    if (now - this.lastPush > this.groupMs) {
      this.undoStack.push(this.current);
      if (this.undoStack.length > this.limit) this.undoStack.shift();
    }
    this.lastPush = now;
    this.current = snapshot;
    this.redoStack = [];
    return true;
  }

  /** Starts again from this design, with no steps to undo. */
  reset(snapshot: string) {
    this.undoStack = [];
    this.redoStack = [];
    this.current = snapshot;
    this.lastPush = 0;
  }

  undo(): string | null {
    const previous = this.undoStack.pop();
    if (previous === undefined || this.current === null) return null;
    this.redoStack.push(this.current);
    this.current = previous;
    this.lastPush = 0;
    return previous;
  }

  redo(): string | null {
    const next = this.redoStack.pop();
    if (next === undefined || this.current === null) return null;
    this.undoStack.push(this.current);
    this.current = next;
    this.lastPush = 0;
    return next;
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }

  get canRedo() {
    return this.redoStack.length > 0;
  }
}

export function newId(prefix = 'el'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
