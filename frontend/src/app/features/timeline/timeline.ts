/** The event timeline from GET /api/timeline, and the pure helpers the page uses. */

export type Tone = 'bad' | 'warning' | 'good' | 'info';
export type EventKind = 'PROBLEM_STARTED' | 'PROBLEM_ENDED' | 'PROBLEM_ACKNOWLEDGED' | 'ACTION' | 'UPDATE' | 'AUTOMATION' | 'SIGN_IN'
  | 'ACCOUNT' | 'INTEGRATION' | 'DASHBOARD' | 'ADMIN';

export interface TimelineEvent {
  id: string;
  time: string;
  kind: EventKind;
  tone: Tone;
  title: string;
  detail: string | null;
  integrationId: string | null;
  integrationName: string | null;
  actor: string | null;
}

export interface ServerBucket {
  start: string;
  end: string;
  count: number;
  tone: Tone | null;
}

export interface Timeline {
  from: string;
  to: string;
  events: TimelineEvent[];
  truncated: boolean;
  /** Counted on the server over every event of the range, also the ones cut from the list. */
  buckets: ServerBucket[];
}

/** A list row: one event, or a problem that kept starting and ending (flapping), folded into one row. */
export type Row = {event: TimelineEvent} | {flap: {key: string; title: string; integrationName: string | null; events: TimelineEvent[]}};

/**
 * Folds problems that started and ended again and again (an integration that keeps dropping out) into one row at
 * the time of their latest event, so they do not bury everything else. Other events stay as they are.
 */
export function foldFlapping(events: TimelineEvent[], threshold = 4): Row[] {
  const groups = new Map<string, TimelineEvent[]>();
  for (const event of events) {
    if (!event.kind.startsWith('PROBLEM_')) continue;
    const key = `${event.integrationId ?? ''}|${event.title}`;
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  const rows: Row[] = [];
  const placed = new Set<string>();
  for (const event of events) {
    const key = `${event.integrationId ?? ''}|${event.title}`;
    const group = event.kind.startsWith('PROBLEM_') ? groups.get(key) : undefined;
    if (!group || group.length < threshold) {
      rows.push({event});
    } else if (!placed.has(key)) {
      placed.add(key);
      rows.push({flap: {key, title: event.title, integrationName: event.integrationName, events: group}});
    }
  }
  return rows;
}

export const KINDS: EventKind[] = ['PROBLEM_STARTED', 'PROBLEM_ENDED', 'PROBLEM_ACKNOWLEDGED', 'ACTION', 'UPDATE', 'AUTOMATION', 'SIGN_IN',
  'ACCOUNT', 'INTEGRATION', 'DASHBOARD', 'ADMIN'];

export const KIND_ICON: Record<EventKind, string> = {
  PROBLEM_STARTED: 'pi-exclamation-circle',
  PROBLEM_ENDED: 'pi-check-circle',
  PROBLEM_ACKNOWLEDGED: 'pi-eye',
  ACTION: 'pi-bolt',
  UPDATE: 'pi-download',
  AUTOMATION: 'pi-sitemap',
  SIGN_IN: 'pi-sign-in',
  ACCOUNT: 'pi-user',
  INTEGRATION: 'pi-link',
  DASHBOARD: 'pi-th-large',
  ADMIN: 'pi-shield',
};

const TONE_ORDER: Tone[] = ['info', 'good', 'warning', 'bad'];

export interface Bucket {
  start: number;
  end: number;
  count: number;
  /** The worst tone among the bucket's events, or null when it has none. */
  tone: Tone | null;
}

/** Splits [from, to) into equal buckets and counts the events of each, for the strip above the list. */
export function buckets(events: TimelineEvent[], from: number, to: number, count: number): Bucket[] {
  const size = (to - from) / count;
  const result: Bucket[] = Array.from({length: count}, (_, i) => ({start: from + i * size, end: from + (i + 1) * size, count: 0, tone: null}));
  for (const event of events) {
    const time = Date.parse(event.time);
    const index = Math.min(count - 1, Math.floor((time - from) / size));
    if (index < 0) continue;
    const bucket = result[index];
    bucket.count++;
    if (!bucket.tone || TONE_ORDER.indexOf(event.tone) > TONE_ORDER.indexOf(bucket.tone)) bucket.tone = event.tone;
  }
  return result;
}

/** Events grouped by local day (newest day first), keeping their order. */
export function byDay(events: TimelineEvent[], locale: string): {day: string; events: TimelineEvent[]}[] {
  const groups: {day: string; events: TimelineEvent[]}[] = [];
  for (const event of events) {
    const day = new Date(event.time).toLocaleDateString(locale, {weekday: 'long', day: 'numeric', month: 'long'});
    const last = groups[groups.length - 1];
    if (last?.day === day) last.events.push(event); else groups.push({day, events: [event]});
  }
  return groups;
}

/** Events whose title, detail, integration or actor contain every word. */
export function search(events: TimelineEvent[], text: string, label: (event: TimelineEvent) => string): TimelineEvent[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return events;
  return events.filter(event => {
    const haystack = `${label(event)} ${event.detail ?? ''} ${event.integrationName ?? ''} ${event.actor ?? ''}`.toLowerCase();
    return words.every(word => haystack.includes(word));
  });
}
