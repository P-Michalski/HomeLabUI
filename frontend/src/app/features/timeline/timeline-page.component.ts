import {Component, computed, DestroyRef, inject, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {HttpClient, HttpParams} from '@angular/common/http';
import {NgTemplateOutlet} from '@angular/common';
import {RouterLink} from '@angular/router';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {catchError, interval, of} from 'rxjs';
import {environment} from '../../../environments/environment';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {translateWidgetText, widgetLocale} from '../../core/i18n/widget-text';
import {byDay, EventKind, foldFlapping, KIND_ICON, KINDS, Row, search, Timeline, TimelineEvent} from './timeline';

type Range = '1h' | '6h' | '24h' | '7d' | '30d';
const RANGE_MS: Record<Range, number> = {'1h': 3_600_000, '6h': 6 * 3_600_000, '24h': 86_400_000, '7d': 7 * 86_400_000, '30d': 30 * 86_400_000};
/** "What happened before" shows this long before an event (and a minute after it). */
const CONTEXT_MS = 30 * 60_000;

/**
 * The event timeline: problems starting and ending, actions, installed updates, automations, sign-ins and changes,
 * in one stream. A strip shows when things happened; "What happened before" narrows the view to the half hour before
 * an event, to see what led to it.
 */
@Component({
  selector: 'app-timeline-page',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ButtonModule, UserMenuComponent, NgTemplateOutlet],
  templateUrl: './timeline-page.component.html',
})
export class TimelinePageComponent implements OnInit {
  private http = inject(HttpClient);
  private translate = inject(TranslateService);
  private destroyRef = inject(DestroyRef);

  readonly ranges: Range[] = ['1h', '6h', '24h', '7d', '30d'];
  readonly kinds = KINDS;
  readonly kindIcon = KIND_ICON;

  range = signal<Range>('24h');
  /** When set, the view is the half hour before this event instead of a range ending now. */
  context = signal<TimelineEvent | null>(null);
  hiddenKinds = signal<Set<EventKind>>(new Set());
  integration = signal<string>('');
  text = signal('');
  timeline = signal<Timeline | null>(null);
  integrations = signal<{id: string; name: string}[]>([]);
  failed = signal(false);
  loading = signal(false);
  hovered = signal<number | null>(null);

  /** Kinds seen in the range, remembered across reloads so a hidden kind keeps its chip. */
  counts = signal<Map<EventKind, number>>(new Map());
  fold = signal(true);
  openFlaps = signal<Set<string>>(new Set());
  shown = computed(() => search(this.timeline()?.events ?? [], this.text(), event => this.title(event)));
  days = computed(() => byDay(this.shown(), widgetLocale()).map(day => ({day: day.day, rows: this.fold() ? foldFlapping(day.events) : day.events.map(event => ({event}))})));
  strip = computed(() => (this.timeline()?.buckets ?? []).map(bucket => ({...bucket, start: Date.parse(bucket.start), end: Date.parse(bucket.end)})));

  ngOnInit() {
    this.http.get<{id: string; name: string}[]>(`${environment.apiUrl}/integrations`).pipe(catchError(() => of([])))
      .subscribe(list => this.integrations.set([...list].sort((a, b) => a.name.localeCompare(b.name))));
    this.load();
    // A view that ends now follows new events; a fixed one (a context) does not change.
    interval(60_000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.context() && document.visibilityState === 'visible') this.load();
    });
  }

  load() {
    const anchor = this.context();
    const to = anchor ? Date.parse(anchor.time) + 60_000 : Date.now();
    const from = anchor ? to - 60_000 - CONTEXT_MS : to - RANGE_MS[this.range()];
    let params = new HttpParams().set('from', new Date(from).toISOString()).set('to', new Date(to).toISOString());
    if (this.integration()) params = params.set('integration', this.integration());
    // Kinds are filtered on the server, so the strip counts only what is shown.
    const hidden = this.hiddenKinds();
    if (hidden.size) params = params.set('kinds', KINDS.filter(kind => !hidden.has(kind)).join(','));
    this.loading.set(true);
    this.http.get<Timeline>(`${environment.apiUrl}/timeline`, {params}).pipe(catchError(() => of(null))).subscribe(timeline => {
      this.loading.set(false);
      this.failed.set(timeline === null);
      if (!timeline) return;
      this.timeline.set(timeline);
      if (!hidden.size) {
        const counts = new Map<EventKind, number>();
        for (const event of timeline.events) counts.set(event.kind, (counts.get(event.kind) ?? 0) + 1);
        this.counts.set(counts);
      }
    });
  }

  setRange(range: Range) {
    this.range.set(range);
    this.context.set(null);
    this.load();
  }

  setIntegration(id: string) {
    this.integration.set(id);
    this.load();
  }

  toggleKind(kind: EventKind) {
    const hidden = new Set(this.hiddenKinds());
    if (hidden.has(kind)) hidden.delete(kind); else hidden.add(kind);
    this.hiddenKinds.set(hidden);
    this.load();
  }

  toggleFlap(key: string) {
    const open = new Set(this.openFlaps());
    if (open.has(key)) open.delete(key); else open.add(key);
    this.openFlaps.set(open);
  }

  isEvent(row: Row): row is {event: TimelineEvent} {
    return 'event' in row;
  }

  flapSpan(events: TimelineEvent[]): string {
    return `${this.time(events[events.length - 1])} – ${this.time(events[0])}`;
  }

  showBefore(event: TimelineEvent) {
    this.context.set(event);
    this.hiddenKinds.set(new Set());
    this.text.set('');
    this.load();
  }

  leaveContext() {
    this.context.set(null);
    this.load();
  }

  /** A problem's own title, or the audit action in the user's language. */
  title(event: TimelineEvent): string {
    if (event.kind.startsWith('PROBLEM_')) return translateWidgetText(event.title);
    const key = `APP.AUDIT.ACTIONS.${event.title}`;
    const text = this.translate.instant(key);
    return text === key ? event.title : text;
  }

  tr(text: string | null): string {
    return text ? translateWidgetText(text) : '';
  }

  time(event: TimelineEvent): string {
    return new Date(event.time).toLocaleTimeString(widgetLocale(), {hour: '2-digit', minute: '2-digit', second: '2-digit'});
  }

  bucketLabel(index: number): string {
    const bucket = this.strip()[index];
    if (!bucket) return '';
    const format = (ms: number) => new Date(ms).toLocaleString(widgetLocale(), {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
    return `${format(bucket.start)} – ${format(bucket.end)}`;
  }

  stripClass(tone: string | null): string {
    return tone === 'bad' ? 'bg-red-500' : tone === 'warning' ? 'bg-amber-400' : tone === 'good' ? 'bg-green-500' : tone === 'info' ? 'bg-sky-400' : 'bg-gray-200';
  }

  iconFor(kind: string): string {
    return KIND_ICON[kind as EventKind] ?? 'pi-circle';
  }

  toneClass(tone: string): string {
    return tone === 'bad' ? 'text-red-600' : tone === 'warning' ? 'text-amber-600' : tone === 'good' ? 'text-green-600' : 'text-sky-600';
  }
}
