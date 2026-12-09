import {CustomWidgetSettings, DataStep, WidgetDataSource, WidgetStateRule} from './custom-widget.model';
import {evaluateCondition, interpolate, queryArray, resolvePath, testCondition} from './custom-widget-data';
import {evaluateExpression} from './custom-widget-expr';

/**
 * A widget's data sources: several requests, each with its own operations on the answer, and the templates of the
 * actions that send values back. Pure functions, shared by the studio and the dashboard.
 */

export const MAIN_SOURCE_ID = 'main';
export const MAX_SOURCES = 6;

/** The widget's sources; a widget made before there were several has one, its dataSource.endpoint read with GET. */
export function widgetSources(settings: Partial<CustomWidgetSettings> | undefined): WidgetDataSource[] {
  const list = (settings?.dataSources ?? []).filter(source => !!source && !!source.id);
  if (list.length) return list;
  return [{id: MAIN_SOURCE_ID, name: '', endpoint: settings?.dataSource?.endpoint || '/', method: 'GET'}];
}

/** The id an element or state reads: its own when the widget has that source, otherwise the first one. */
export function sourceIdOf(sourceId: string | undefined, sources: WidgetDataSource[]): string {
  return sourceId && sources.some(source => source.id === sourceId) ? sourceId : sources[0]?.id ?? MAIN_SOURCE_ID;
}

/** What the widget read: each source's data (after its operations) and the error of each that failed. */
export interface SourceAnswers {
  data: Record<string, unknown>;
  errors: Record<string, string>;
}

/**
 * Splits the backend's answer. A widget with sources gets `{"$multi": 1, "sources": {...}, "errors": {...}}`; an older
 * one gets its single answer as it is.
 */
export function splitAnswer(raw: unknown, sources: WidgetDataSource[]): SourceAnswers {
  const data: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && (raw as Record<string, unknown>)['$multi']) {
    const envelope = raw as {sources?: Record<string, unknown>; errors?: Record<string, string>};
    for (const source of sources) {
      if (envelope.errors?.[source.id]) errors[source.id] = envelope.errors[source.id];
      data[source.id] = applyDataSteps(envelope.sources?.[source.id] ?? null, source.steps);
    }
    return {data, errors};
  }
  const first = sources[0];
  if (first) data[first.id] = applyDataSteps(raw, first.steps);
  return {data, errors};
}

/** The first widget state whose condition holds for the data of its source, or null for the normal look. */
export function activeSourceState(states: WidgetStateRule[] | undefined, data: Record<string, unknown>,
                                  sources: WidgetDataSource[]): WidgetStateRule | null {
  if (!states?.length) return null;
  return states.find(state => {
    const value = data[sourceIdOf(state.sourceId, sources)];
    return value !== undefined && value !== null && !!state.when?.op && evaluateCondition(value, state.when);
  }) ?? null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Operations on an answer
// ---------------------------------------------------------------------------------------------------------------------

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** An object's entries as a list: `{"sda": {...}}` becomes `[{"key": "sda", ...}]`, `{"a": 1}` becomes `[{"key": "a", "value": 1}]`. */
function entries(value: unknown): unknown {
  if (!isObject(value)) return value;
  return Object.entries(value).map(([key, entry]) => (isObject(entry) ? {key, ...entry} : {key, value: entry}));
}

function compute(current: unknown, root: unknown, step: DataStep): unknown {
  const target = step.target?.trim();
  if (!target || !step.expression?.trim()) return current;
  const evaluate = (scope: Record<string, unknown>) => {
    try {
      return evaluateExpression(step.expression!, scope);
    } catch {
      return null;
    }
  };
  if (Array.isArray(current)) {
    return current.map(item => {
      const base = isObject(item) ? item : {value: item};
      return {...base, [target]: evaluate({root, item, ...base})};
    });
  }
  const base = isObject(current) ? current : {value: current};
  return {...base, [target]: evaluate({root, ...base})};
}

function group(current: unknown, step: DataStep): unknown {
  if (!Array.isArray(current)) return current;
  const groups = new Map<string, {key: string; count: number; sum?: number; items: unknown[]}>();
  for (const item of current) {
    const raw = step.path ? resolvePath(item, step.path) : item;
    const key = raw === null || raw === undefined || raw === '' ? '—' : String(raw);
    const entry = groups.get(key) ?? {key, count: 0, items: [] as unknown[]};
    entry.count++;
    entry.items.push(item);
    if (step.sumPath) {
      const n = Number(resolvePath(item, step.sumPath));
      if (!Number.isNaN(n)) entry.sum = (entry.sum ?? 0) + n;
    }
    groups.set(key, entry);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

const VALUELESS_OPS = ['empty', 'not_empty', 'truthy', 'falsy'];

function isBlankFilter(condition: NonNullable<DataStep['condition']>): boolean {
  const noValue = condition.value === undefined || condition.value === null || String(condition.value) === '';
  return !condition.path && noValue && !VALUELESS_OPS.includes(condition.op);
}

/**
 * Applies a source's operations, in order: keep a part of the answer, filter, sort or cut a list, add computed fields,
 * turn an object into a list, group a list or flatten nested lists. A step that does not fit the data leaves it as is.
 */
export function applyDataSteps(data: unknown, steps: DataStep[] | undefined): unknown {
  if (!steps?.length) return data;
  let current = data;
  for (const step of steps) {
    switch (step.kind) {
      case 'pick':
        if (step.path?.trim() && step.path.trim() !== '$') current = resolvePath(current, step.path) ?? null;
        break;
      case 'filter':
        // A filter that is not filled in yet (no field and no value to compare) keeps everything.
        if (Array.isArray(current) && step.condition?.op && !isBlankFilter(step.condition)) {
          const condition = step.condition;
          current = current.filter(item => testCondition(condition.path ? resolvePath(item, condition.path) : item, condition));
        }
        break;
      case 'sort':
        if (Array.isArray(current)) current = queryArray(current, {sortBy: step.path || '$', sortDir: step.dir ?? 'asc'});
        break;
      case 'limit':
        if (Array.isArray(current) && step.limit && step.limit > 0) current = current.slice(0, step.limit);
        break;
      case 'compute':
        current = compute(current, data, step);
        break;
      case 'entries':
        current = entries(current);
        break;
      case 'group':
        current = group(current, step);
        break;
      case 'flatten':
        if (Array.isArray(current)) {
          current = current.flatMap(item => {
            const inner = step.path ? resolvePath(item, step.path) : item;
            return Array.isArray(inner) ? inner : [inner];
          });
        }
        break;
    }
  }
  return current;
}

// ---------------------------------------------------------------------------------------------------------------------
// Action templates
// ---------------------------------------------------------------------------------------------------------------------

/**
 * What an action's placeholders can name: the fields of the data, of the list row (which win) and `value`, the value a
 * control sends. `root.x` and `item.x` name the data and the row explicitly.
 */
export function actionScope(data: unknown, item?: unknown, value?: unknown): Record<string, unknown> {
  return {
    ...(isObject(data) ? data : {}),
    ...(isObject(item) ? item : {}),
    root: data,
    ...(item !== undefined ? {item} : {}),
    ...(value !== undefined ? {value} : {})
  };
}

const WHOLE_PLACEHOLDER = /^\{\{\s*([^}|]+?)\s*}}$/;

/** An action's address with its placeholders filled; the values are encoded, so `/vms/{{name}}` stays one path. */
export function fillEndpoint(endpoint: string | undefined, scope: Record<string, unknown>): string {
  if (!endpoint) return '';
  return endpoint.replace(/\{\{\s*([^}|]+?)\s*}}/g, (_, path: string) => {
    const value = resolvePath(scope, path.trim());
    return value === null || value === undefined ? '' : encodeURIComponent(typeof value === 'object' ? JSON.stringify(value) : String(value));
  });
}

/**
 * An action's body with its placeholders filled. A text that is only one placeholder (`"{{value}}"`) takes the value
 * as it is, a number or true/false included; other texts get the values written in.
 */
export function fillPayload(payload: unknown, scope: Record<string, unknown>, locale?: string): unknown {
  if (typeof payload === 'string') {
    const whole = WHOLE_PLACEHOLDER.exec(payload);
    if (whole) {
      const value = resolvePath(scope, whole[1].trim());
      return value === undefined ? null : value;
    }
    return payload.includes('{{') ? interpolate(payload, scope, locale) : payload;
  }
  if (Array.isArray(payload)) return payload.map(entry => fillPayload(entry, scope, locale));
  if (isObject(payload)) {
    return Object.fromEntries(Object.entries(payload).map(([key, entry]) => [key, fillPayload(entry, scope, locale)]));
  }
  return payload;
}

/** The choices of a SELECT: "a, b" or "Low=1, High=2". */
export function parseOptions(text: string | undefined): {label: string; value: string}[] {
  return (text ?? '')
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      const at = part.indexOf('=');
      return at > 0 ? {label: part.slice(0, at).trim(), value: part.slice(at + 1).trim()} : {label: part, value: part};
    });
}
