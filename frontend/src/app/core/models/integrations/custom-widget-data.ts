import {
  ArrayQuery,
  CustomElementConfig,
  DataCondition,
  StatusTone,
  ValueFormatting,
  WidgetStateRule
} from './custom-widget.model';

/**
 * How a Widget Studio design reads the data its GET request answered: paths into the JSON, lists and their filters,
 * formats, conditions and the states built on them. Pure functions, shared by the studio and the dashboard, so the
 * preview and the real widget always agree.
 */

// ---------------------------------------------------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Splits a path such as `$.data.items[0].name`, `items.0.name`, `items[-1]` or `items.length` into its steps.
 * A leading `$` (JSONPath style) and empty steps are ignored.
 */
export function pathSteps(path: string): string[] {
  return path
    .trim()
    .replace(/^\$\.?/, '')
    .replace(/\[(-?\d+)]/g, '.$1')
    .replace(/\[['"]([^'"\]]+)['"]]/g, '.$1')
    .split('.')
    .map(step => step.trim())
    .filter(step => step.length > 0);
}

/**
 * The value at a path, or undefined when the path does not exist. On arrays a number picks an element (negative ones
 * count from the end) and `length` (or `count`) is the number of elements. An empty path or `$` is the whole answer.
 */
export function resolvePath(data: unknown, path: string | undefined | null): unknown {
  if (path === undefined || path === null) return undefined;
  let current: any = data;
  for (const step of pathSteps(path)) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current)) {
      if (step === 'length' || step === 'count') {
        current = current.length;
        continue;
      }
      const index = Number(step);
      if (Number.isInteger(index)) {
        current = current[index < 0 ? current.length + index : index];
        continue;
      }
      return undefined;
    }
    if (typeof current !== 'object') return undefined;
    current = current[step];
  }
  return current;
}

/** Joins a base path and a relative one, for fields inside the elements of a list. */
export function joinPath(base: string, relative: string): string {
  const b = base.replace(/^\$\.?/, '');
  if (!relative) return b;
  return b ? `${b}.${relative}` : relative;
}

// ---------------------------------------------------------------------------------------------------------------------
// The field explorer
// ---------------------------------------------------------------------------------------------------------------------

export type FieldKind = 'string' | 'number' | 'boolean' | 'null' | 'object' | 'array';

export interface DataField {
  path: string;
  kind: FieldKind;
  /** How deep in the answer, for indenting the list. */
  depth: number;
  /** A short sample of the value. */
  preview: string;
  /** For arrays: how many elements, and whether they are objects (so the element fields are listed too). */
  length?: number;
}

export function fieldKind(value: unknown): FieldKind {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'object') return 'object';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  return 'string';
}

export function previewValue(value: unknown, max = 40): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.length}]`;
  if (typeof value === 'object') return `{${Object.keys(value as object).length}}`;
  const text = String(value);
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}

/**
 * Every field of a sample answer, in reading order. Arrays are listed once; the fields of their elements appear under
 * them with the first element's index (`items[0].name`), and `items.length` is offered for counts.
 */
export function listFields(data: unknown, maxDepth = 6, maxFields = 400): DataField[] {
  const fields: DataField[] = [];
  const visit = (value: unknown, path: string, depth: number) => {
    if (fields.length >= maxFields) return;
    const kind = fieldKind(value);
    if (path) {
      fields.push({
        path, kind, depth, preview: previewValue(value),
        ...(kind === 'array' ? {length: (value as unknown[]).length} : {})
      });
    }
    if (depth >= maxDepth) return;
    if (kind === 'array') {
      const array = value as unknown[];
      if (path) fields.push({path: `${path}.length`, kind: 'number', depth: depth + 1, preview: String(array.length)});
      if (array.length > 0) visit(array[0], path ? `${path}[0]` : '[0]', depth + 1);
    } else if (kind === 'object') {
      for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
        const safe = /^[A-Za-z_$][\w$-]*$/.test(key) ? key : `['${key}']`;
        visit(child, path ? (safe.startsWith('[') ? `${path}${safe}` : `${path}.${safe}`) : safe, depth + 1);
      }
    }
  };
  visit(data, '', 0);
  return fields;
}

/** The fields of one element of a list, relative to that element: what a list row or a table column can show. */
export function listItemFields(data: unknown, arrayPath: string | undefined): DataField[] {
  const array = resolvePath(data, arrayPath ?? '');
  if (!Array.isArray(array) || array.length === 0) return [];
  const first = array[0];
  if (first === null || typeof first !== 'object') {
    return [{path: '', kind: fieldKind(first), depth: 0, preview: previewValue(first)}];
  }
  return listFields(first, 3);
}

/** The arrays of an answer: what a list, table, chart or status grid can show. */
export function arrayFields(data: unknown): DataField[] {
  const fields = listFields(data).filter(f => f.kind === 'array');
  if (Array.isArray(data)) fields.unshift({path: '$', kind: 'array', depth: 0, preview: `[${data.length}]`, length: data.length});
  return fields;
}

// ---------------------------------------------------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------------------------------------------------

const toNumber = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value.trim().replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  return null;
};

const isEmpty = (value: unknown) =>
  value === null || value === undefined || value === '' ||
  (Array.isArray(value) && value.length === 0) ||
  (typeof value === 'object' && !Array.isArray(value) && Object.keys(value as object).length === 0);

const TRUTHY = new Set(['true', 'yes', 'on', 'up', 'ok', 'online', 'running', 'enabled', 'active', 'healthy', '1']);

export function isTruthy(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return TRUTHY.has(value.trim().toLowerCase());
  return !isEmpty(value);
}

/** Compares as numbers when both sides are numbers, as text (case-insensitive) otherwise. */
function equals(value: unknown, operand: string): boolean {
  const a = toNumber(value);
  const b = toNumber(operand);
  if (a !== null && b !== null && typeof value !== 'boolean') return a === b;
  if (typeof value === 'boolean') return value === isTruthy(operand);
  return String(value ?? '').trim().toLowerCase() === operand.trim().toLowerCase();
}

/** Whether a value meets a condition. A condition without an operator always holds. */
export function testCondition(value: unknown, condition: Pick<DataCondition, 'op' | 'value' | 'value2'>): boolean {
  const operand = condition.value ?? '';
  switch (condition.op) {
    case 'eq':
      return equals(value, operand);
    case 'neq':
      return !equals(value, operand);
    case 'in':
      return operand.split(',').some(part => equals(value, part));
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const a = toNumber(value);
      const b = toNumber(operand);
      if (a === null || b === null) return false;
      return condition.op === 'gt' ? a > b : condition.op === 'gte' ? a >= b : condition.op === 'lt' ? a < b : a <= b;
    }
    case 'between': {
      const a = toNumber(value);
      const lo = toNumber(operand);
      const hi = toNumber(condition.value2 ?? '');
      return a !== null && lo !== null && hi !== null && a >= Math.min(lo, hi) && a <= Math.max(lo, hi);
    }
    case 'contains':
      return Array.isArray(value)
        ? value.some(item => equals(item, operand))
        : String(value ?? '').toLowerCase().includes(operand.toLowerCase());
    case 'not_contains':
      return !testCondition(value, {op: 'contains', value: operand});
    case 'starts_with':
      return String(value ?? '').toLowerCase().startsWith(operand.toLowerCase());
    case 'matches':
      try {
        return new RegExp(operand, 'i').test(String(value ?? ''));
      } catch {
        return false;
      }
    case 'empty':
      return isEmpty(value);
    case 'not_empty':
      return !isEmpty(value);
    case 'truthy':
      return isTruthy(value);
    case 'falsy':
      return !isTruthy(value);
    default:
      return true;
  }
}

/** A condition against the data: its own path, or the element's binding when it has none. */
export function evaluateCondition(data: unknown, condition: DataCondition, fallbackPath?: string): boolean {
  const path = condition.path?.trim() ? condition.path : fallbackPath;
  const value = path ? resolveValue(data, path) : data;
  return testCondition(value, condition);
}

// ---------------------------------------------------------------------------------------------------------------------
// Lists: filter, sort, limit, aggregate
// ---------------------------------------------------------------------------------------------------------------------

/** The elements of a list after the element's filter, sort and limit. Not a list: an empty array. */
export function queryArray(source: unknown, query?: ArrayQuery): unknown[] {
  if (!Array.isArray(source)) return [];
  let items = source.slice();
  if (query?.filter?.op) {
    const filter = query.filter;
    items = items.filter(item => testCondition(filter.path ? resolvePath(item, filter.path) : item, filter));
  }
  if (query?.sortBy !== undefined && query.sortBy !== null && query.sortBy !== '') {
    const key = query.sortBy;
    const direction = query.sortDir === 'desc' ? -1 : 1;
    items.sort((a, b) => {
      const va = key === '$' ? a : resolvePath(a, key);
      const vb = key === '$' ? b : resolvePath(b, key);
      const na = toNumber(va);
      const nb = toNumber(vb);
      if (na !== null && nb !== null) return (na - nb) * direction;
      return String(va ?? '').localeCompare(String(vb ?? '')) * direction;
    });
  }
  if (query?.limit && query.limit > 0) items = items.slice(0, query.limit);
  return items;
}

/** One value out of a list: a count, a sum, an average, the smallest or largest, the first or last, or all joined. */
export function aggregate(items: unknown[], query?: ArrayQuery): unknown {
  const kind = query?.aggregate ?? 'none';
  const pick = (item: unknown) => (query?.aggregatePath ? resolvePath(item, query.aggregatePath) : item);
  switch (kind) {
    case 'count':
      return items.length;
    case 'sum':
    case 'avg':
    case 'min':
    case 'max': {
      const numbers = items.map(pick).map(toNumber).filter((n): n is number => n !== null);
      if (numbers.length === 0) return null;
      if (kind === 'sum') return numbers.reduce((a, b) => a + b, 0);
      if (kind === 'avg') return numbers.reduce((a, b) => a + b, 0) / numbers.length;
      return kind === 'min' ? Math.min(...numbers) : Math.max(...numbers);
    }
    case 'first':
      return items.length ? pick(items[0]) : null;
    case 'last':
      return items.length ? pick(items[items.length - 1]) : null;
    case 'join':
      return items.map(pick).filter(v => v !== null && v !== undefined).join(', ');
    default:
      return items;
  }
}

/**
 * The value an element shows: the value at its path, and when that is a list and the element asks for one value,
 * the list filtered and aggregated.
 */
export function resolveValue(data: unknown, path: string | undefined, query?: ArrayQuery): unknown {
  if (path === undefined || path === null || path === '') return undefined;
  const raw = path.trim() === '$' ? data : resolvePath(data, path);
  if (Array.isArray(raw) && query && (query.aggregate ?? 'none') !== 'none') {
    return aggregate(queryArray(raw, query), query);
  }
  return raw;
}

/** The list an element shows (list, table, chart, status grid), with its filter, sort and limit. */
export function resolveItems(data: unknown, path: string | undefined, query?: ArrayQuery): unknown[] {
  if (!path) return [];
  const raw = path.trim() === '$' ? data : resolvePath(data, path);
  if (Array.isArray(raw)) return queryArray(raw, {...query, aggregate: 'none'});
  // An object of objects ({"sda": {...}, "sdb": {...}}) is shown as a list of its entries.
  if (raw && typeof raw === 'object') {
    return queryArray(Object.entries(raw as Record<string, unknown>).map(([key, value]) =>
      value && typeof value === 'object' && !Array.isArray(value) ? {key, ...(value as object)} : {key, value}), {...query, aggregate: 'none'});
  }
  return [];
}

/** A field of a list element: the element itself for an empty path or `$`. */
export function itemField(item: unknown, path: string | undefined): unknown {
  if (!path || path === '$') return item;
  return resolvePath(item, path);
}

// ---------------------------------------------------------------------------------------------------------------------
// Formats
// ---------------------------------------------------------------------------------------------------------------------

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
const BIT_UNITS = ['b/s', 'Kb/s', 'Mb/s', 'Gb/s', 'Tb/s'];

function round(n: number, decimals: number | undefined, fallback: number, locale?: string): string {
  const d = decimals ?? fallback;
  return n.toLocaleString(locale, {minimumFractionDigits: decimals ?? 0, maximumFractionDigits: d});
}

function scaled(n: number, units: string[], base: number, decimals: number | undefined, locale?: string): string {
  let i = 0;
  let v = Math.abs(n);
  while (v >= base && i < units.length - 1) {
    v /= base;
    i++;
  }
  return `${n < 0 ? '-' : ''}${round(v, decimals, v < 10 && i > 0 ? 1 : 0, locale)} ${units[i]}`;
}

/** Seconds as "3d 4h", "2h 5m", "45s". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

/** A date from an ISO text, or a Unix time in seconds or milliseconds. */
export function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  const n = toNumber(value);
  if (n !== null) {
    const ms = n < 1e11 ? n * 1000 : n;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value === 'string' && value.trim()) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

export function formatRelative(date: Date, now = Date.now(), locale?: string): string {
  const diff = (date.getTime() - now) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale, {numeric: 'auto'});
  if (abs < 60) return rtf.format(Math.round(diff), 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day');
  if (abs < 86400 * 365) return rtf.format(Math.round(diff / (86400 * 30)), 'month');
  return rtf.format(Math.round(diff / (86400 * 365)), 'year');
}

export interface FormatOptions extends ValueFormatting {
  unit?: string;
  locale?: string;
  now?: number;
  /** Text for yes / no in the boolean format. */
  yes?: string;
  no?: string;
}

/**
 * A value as text, in the element's format. Missing values become the fallback (a dash by default). Objects and
 * lists that reach a text element are shown as short JSON, so a wrong binding is visible rather than blank.
 */
export function formatValue(value: unknown, options: FormatOptions = {}): string {
  const fallback = options.fallback ?? '—';
  if (value === null || value === undefined || value === '') return fallback;
  const format = options.format ?? 'auto';
  const unit = options.unit ? ` ${options.unit}` : '';
  const prefix = options.prefix ?? '';
  let n = toNumber(value);
  if (n !== null && options.scale !== undefined && options.scale !== null && options.scale !== 1 && typeof value !== 'boolean') {
    n = n * options.scale;
  }
  const withAffixes = (text: string, addUnit = true) => `${prefix}${text}${addUnit ? unit : ''}`;
  switch (format) {
    case 'number':
      return n === null ? withAffixes(String(value)) : withAffixes(round(n, options.decimals, 2, options.locale));
    case 'percent':
      return n === null ? withAffixes(String(value)) : withAffixes(`${round(n, options.decimals, 1, options.locale)}%`, false);
    case 'bytes':
      return n === null ? withAffixes(String(value)) : withAffixes(scaled(n, BYTE_UNITS, 1024, options.decimals, options.locale), false);
    case 'bitrate':
      return n === null ? withAffixes(String(value)) : withAffixes(scaled(n, BIT_UNITS, 1000, options.decimals, options.locale), false);
    case 'duration':
      return n === null ? withAffixes(String(value)) : withAffixes(formatDuration(n), false);
    case 'relative': {
      const date = toDate(value);
      return date ? withAffixes(formatRelative(date, options.now, options.locale), false) : withAffixes(String(value));
    }
    case 'datetime':
    case 'date':
    case 'time': {
      const date = toDate(value);
      if (!date) return withAffixes(String(value));
      const text = format === 'date' ? date.toLocaleDateString(options.locale)
        : format === 'time' ? date.toLocaleTimeString(options.locale, {hour: '2-digit', minute: '2-digit'})
          : date.toLocaleString(options.locale, {dateStyle: 'short', timeStyle: 'short'});
      return withAffixes(text, false);
    }
    case 'boolean':
      return withAffixes(isTruthy(value) ? (options.yes ?? 'Yes') : (options.no ?? 'No'), false);
    case 'uppercase':
      return withAffixes(String(value).toUpperCase());
    case 'lowercase':
      return withAffixes(String(value).toLowerCase());
    case 'text':
      return withAffixes(typeof value === 'object' ? JSON.stringify(value) : String(value));
    default: {
      if (typeof value === 'object') {
        const json = JSON.stringify(value);
        return json.length > 60 ? json.slice(0, 59) + '…' : json;
      }
      if (typeof value === 'number' || (n !== null && options.scale !== undefined)) {
        const v = n ?? (value as number);
        return withAffixes(Number.isInteger(v) && options.decimals === undefined ? v.toLocaleString(options.locale)
          : round(v, options.decimals, 2, options.locale));
      }
      if (typeof value === 'boolean') return withAffixes(String(value));
      return withAffixes(String(value));
    }
  }
}

/**
 * Text with `{{path}}` placeholders filled from the data, for titles such as "{{name}} – {{version}}". A placeholder may
 * name a format after a bar: `{{memory.used | bytes}}`, `{{uptime|duration}}`, `{{ratio|percent:1}}`.
 */
export function interpolate(template: string | undefined, data: unknown, locale?: string): string {
  if (!template) return '';
  if (!template.includes('{{')) return template;
  return template.replace(/\{\{\s*([^}|]+?)\s*(?:\|\s*([a-z]+)(?::(\d+))?\s*)?}}/gi, (_, path: string, format?: string, decimals?: string) =>
    formatValue(resolveValue(data, path.trim()), {
      format: (format?.toLowerCase() as ValueFormatting['format']) ?? 'auto',
      decimals: decimals !== undefined ? Number(decimals) : undefined,
      locale,
      fallback: '—'
    }));
}

// ---------------------------------------------------------------------------------------------------------------------
// Numbers for gauges, bars and charts
// ---------------------------------------------------------------------------------------------------------------------

/** A value as a share of its range, 0..100. The range is 0..100 unless the element sets a minimum, a maximum or a path to the maximum. */
export function percentOf(value: unknown, data: unknown, props: CustomElementConfig['props']): number {
  const n = toNumber(value);
  if (n === null) return 0;
  const min = props.min ?? 0;
  const maxFromPath = props.maxPath ? toNumber(resolvePath(data, props.maxPath)) : null;
  const max = maxFromPath ?? props.max ?? 100;
  if (max === min) return 0;
  return Math.max(0, Math.min(100, ((n - min) / (max - min)) * 100));
}

export function numeric(value: unknown): number | null {
  return toNumber(value);
}

/** The numbers of a chart: the list's values, or one number per poll kept by the widget. */
export function chartSeries(items: unknown[], valuePath?: string): number[] {
  return items.map(item => toNumber(itemField(item, valuePath))).filter((n): n is number => n !== null);
}

/** An SVG polyline (or area) through the points, in a 100 × 40 box. */
export function sparkPath(values: number[], area = false, width = 100, height = 40): string {
  if (values.length === 0) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const points = values.map((v, i) => [values.length > 1 ? i * step : width / 2, height - 2 - ((v - min) / span) * (height - 4)]);
  const line = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
  return area ? `${line} L${points[points.length - 1][0].toFixed(2)} ${height} L${points[0][0].toFixed(2)} ${height} Z` : line;
}

// ---------------------------------------------------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------------------------------------------------

const OK_WORDS = ['true', 'yes', 'on', 'up', 'ok', 'online', 'running', 'enabled', 'active', 'healthy', 'connected', 'success', 'passed', 'green', '1'];
const WARN_WORDS = ['warning', 'warn', 'degraded', 'paused', 'pending', 'starting', 'restarting', 'updating', 'unknown', 'yellow', 'busy'];

const csv = (text: string | undefined) => (text ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

/**
 * Good, warning or bad for a status value. The element can name its own words (`okValues`, `warnValues`); otherwise
 * common words decide: running/online/healthy are good, paused/degraded/pending a warning, anything else bad.
 */
export function statusTone(value: unknown, okValues?: string, warnValues?: string): StatusTone {
  if (value === null || value === undefined) return 'unknown';
  const text = typeof value === 'boolean' ? String(value) : String(value).trim().toLowerCase();
  const ok = csv(okValues);
  const warn = csv(warnValues);
  if (ok.length || warn.length) {
    if (ok.includes(text)) return 'ok';
    if (warn.includes(text)) return 'warn';
    return 'bad';
  }
  if (typeof value === 'number') return value > 0 ? 'ok' : 'bad';
  if (OK_WORDS.includes(text)) return 'ok';
  if (WARN_WORDS.includes(text)) return 'warn';
  return 'bad';
}

export const TONE_COLORS: Record<StatusTone, string> = {
  ok: '#10b981',
  warn: '#f59e0b',
  bad: '#ef4444',
  unknown: '#94a3b8',
  info: '#3b82f6'
};

// ---------------------------------------------------------------------------------------------------------------------
// States
// ---------------------------------------------------------------------------------------------------------------------

export interface AppliedElement {
  element: CustomElementConfig;
  hidden: boolean;
  /** The ids of the rules that matched, for the studio's preview. */
  matched: string[];
}

/**
 * An element after its states: every rule whose condition holds, in order, changes the colours, the text or the icon,
 * or hides the element. Later rules win where they overlap. Without data (still loading) no rule applies.
 */
export function applyElementRules(element: CustomElementConfig, data: unknown): AppliedElement {
  const rules = element.rules ?? [];
  if (!rules.length || data === undefined || data === null) return {element, hidden: false, matched: []};
  let result = element;
  let hidden = false;
  const matched: string[] = [];
  for (const rule of rules) {
    if (!rule.when?.op) continue;
    if (!evaluateCondition(data, rule.when, element.props.bindPath)) continue;
    matched.push(rule.id);
    if (rule.hide) hidden = true;
    const style = Object.fromEntries(Object.entries(rule.style ?? {}).filter(([, v]) => v !== undefined && v !== ''));
    result = {
      ...result,
      props: {
        ...result.props,
        ...(rule.text ? {text: rule.text} : {}),
        ...(rule.label ? {label: rule.label} : {}),
        ...(rule.icon ? {icon: rule.icon} : {})
      },
      style: {...result.style, ...style}
    };
  }
  return {element: result, hidden, matched};
}

/** The first widget state whose condition holds, or null for the normal look. */
export function activeWidgetState(states: WidgetStateRule[] | undefined, data: unknown): WidgetStateRule | null {
  if (!states?.length || data === undefined || data === null) return null;
  return states.find(state => state.when?.op && evaluateCondition(data, state.when)) ?? null;
}

/** Whether an answer counts as "no data": nothing, an empty list or an empty object. */
export function isEmptyAnswer(data: unknown): boolean {
  return isEmpty(data);
}
