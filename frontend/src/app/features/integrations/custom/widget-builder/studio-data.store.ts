import {computed, inject, Injectable, signal} from '@angular/core';
import {TranslateService} from '@ngx-translate/core';
import {firstValueFrom} from 'rxjs';

import {WidgetDataSource} from '../../../../core/models/integrations/custom-widget.model';
import {applyDataSteps, MAIN_SOURCE_ID, MAX_SOURCES, sourceIdOf} from '../../../../core/models/integrations/custom-widget-sources';
import {arrayFields, DataField, listFields} from '../../../../core/models/integrations/custom-widget-data';
import {CustomRequestResult, WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {SourceStatus} from './studio-sources.component';
import {StudioLogEntry} from './studio-console.component';
import {studioDemoData} from './studio-demo-data';
import {newId} from './studio-helpers';

const MAX_LOG = 60;

/**
 * The studio's data: the widget's sources, a sample answer of each (the example data, a real answer or one the user
 * pasted), what each source's operations make of it, and the requests the studio sent with their results. One per
 * studio; the sources are edited in place by the panels and `touch()` makes the change visible.
 */
@Injectable()
export class StudioDataStore {
  private readonly dataService = inject(WidgetDataService);
  private readonly i18n = inject(TranslateService);

  readonly integrationId = signal('');
  readonly sources = signal<WidgetDataSource[]>([{id: MAIN_SOURCE_ID, name: '', endpoint: '/', method: 'GET'}]);
  /** Bumped after a change in place (a step, an endpoint), so everything that reads the sources reads them again. */
  readonly version = signal(0);
  readonly activeId = signal(MAIN_SOURCE_ID);
  /** Each source's sample, before its operations. */
  readonly raw = signal<Record<string, unknown>>({[MAIN_SOURCE_ID]: studioDemoData()});
  readonly status = signal<Record<string, SourceStatus>>({[MAIN_SOURCE_ID]: {kind: 'demo', loading: false}});
  readonly log = signal<StudioLogEntry[]>([]);
  private logId = 0;

  /** Each source's data as the elements get it: the sample after the source's operations. */
  readonly data = computed<Record<string, unknown>>(() => {
    this.version();
    const raw = this.raw();
    const out: Record<string, unknown> = {};
    for (const source of this.sources()) out[source.id] = applyDataSteps(raw[source.id], source.steps);
    return out;
  });

  /** The error of each source whose last test failed. */
  readonly errors = computed<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const [id, status] of Object.entries(this.status())) {
      if (status.result && !status.result.ok) out[id] = status.result.error || `HTTP ${status.result.status}`;
    }
    return out;
  });

  readonly fieldsBySource = computed<Record<string, DataField[]>>(() => {
    const out: Record<string, DataField[]> = {};
    for (const [id, data] of Object.entries(this.data())) out[id] = listFields(data);
    return out;
  });

  readonly active = computed(() => this.sources().find(s => s.id === this.activeId()) ?? this.sources()[0]);
  readonly activeData = computed(() => this.data()[this.active()?.id ?? MAIN_SOURCE_ID]);
  readonly activeFields = computed(() => this.fieldsOf(this.activeId()));
  readonly activeArrays = computed(() => arrayFields(this.activeData()));
  readonly activeKind = computed(() => this.status()[this.activeId()]?.kind ?? 'demo');
  readonly multiple = computed(() => this.sources().length > 1);
  readonly canAdd = computed(() => this.sources().length < MAX_SOURCES);
  readonly testing = computed(() => Object.values(this.status()).some(s => s.loading));

  idOf(sourceId: string | undefined): string {
    return sourceIdOf(sourceId, this.sources());
  }

  dataOf(sourceId: string | undefined): unknown {
    return this.data()[this.idOf(sourceId)];
  }

  errorOf(sourceId: string | undefined): string | null {
    return this.errors()[this.idOf(sourceId)] ?? null;
  }

  fieldsOf(sourceId: string | undefined): DataField[] {
    return this.fieldsBySource()[this.idOf(sourceId)] ?? [];
  }

  nameOf(source: WidgetDataSource | undefined): string {
    if (!source) return '';
    const index = this.sources().indexOf(source);
    return source.name?.trim() || (index <= 0 ? this.i18n.instant('APP.STUDIO.MAIN_SOURCE') : `#${index + 1}`);
  }

  touch() {
    this.sources.update(list => [...list]);
    this.version.update(v => v + 1);
  }

  /** Replaces the sources (a design was opened); samples of sources that stay are kept, new ones get the example. */
  setSources(sources: WidgetDataSource[]) {
    const list = structuredClone(sources.length ? sources : [{id: MAIN_SOURCE_ID, name: '', endpoint: '/', method: 'GET' as const}]);
    const raw = {...this.raw()};
    const status = {...this.status()};
    for (const source of list) {
      if (!(source.id in raw)) {
        raw[source.id] = studioDemoData();
        status[source.id] = {kind: 'demo', loading: false};
      }
    }
    this.raw.set(raw);
    this.status.set(status);
    this.sources.set(list);
    if (!list.some(s => s.id === this.activeId())) this.activeId.set(list[0].id);
    this.version.update(v => v + 1);
  }

  add(): string | null {
    if (!this.canAdd()) return null;
    const id = newId('src');
    this.sources.update(list => [...list, {id, name: '', endpoint: '/', method: 'GET'}]);
    this.raw.update(raw => ({...raw, [id]: studioDemoData()}));
    this.status.update(status => ({...status, [id]: {kind: 'demo', loading: false}}));
    this.activeId.set(id);
    return id;
  }

  remove(id: string) {
    if (this.sources().length <= 1) return;
    this.sources.update(list => list.filter(s => s.id !== id));
    if (this.activeId() === id) this.activeId.set(this.sources()[0].id);
    this.version.update(v => v + 1);
  }

  setSample(id: string, data: unknown, kind: SourceStatus['kind']) {
    this.raw.update(raw => ({...raw, [id]: data}));
    this.status.update(status => ({...status, [id]: {...status[id], kind, loading: false, ...(kind !== 'live' ? {result: undefined} : {})}}));
  }

  /**
   * Sends a source's request through the integration and keeps the answer as its sample. Resolves with the result,
   * failed or not; the sample stays as it was when the request failed.
   */
  async testSource(id: string): Promise<CustomRequestResult | null> {
    const source = this.sources().find(s => s.id === id);
    const integrationId = this.integrationId();
    if (!source || !integrationId) return null;
    this.status.update(status => ({...status, [id]: {...(status[id] ?? {kind: 'demo'}), loading: true}}));
    const method = source.method || 'GET';
    const body = method === 'GET' ? null : source.body ?? null;
    const result = await this.send('source', this.nameOf(source), method, source.endpoint || '/', body);
    this.status.update(status => ({...status, [id]: {kind: result.ok ? 'live' : status[id]?.kind ?? 'demo', loading: false, result}}));
    if (result.ok) this.raw.update(raw => ({...raw, [id]: result.data}));
    return result;
  }

  /** Tests every source, side by side. */
  testAll(): Promise<Array<CustomRequestResult | null>> {
    return Promise.all(this.sources().map(source => this.testSource(source.id)));
  }

  /** Sends a request through the integration and writes it to the log; a failure of the call itself becomes a result. */
  async send(kind: StudioLogEntry['kind'], name: string, method: string, endpoint: string, body: unknown): Promise<CustomRequestResult> {
    const started = Date.now();
    let result: CustomRequestResult;
    try {
      result = await firstValueFrom(this.dataService.testCustomRequest(this.integrationId(), method, endpoint, body));
    } catch (err: any) {
      const status = typeof err?.status === 'number' ? err.status : 0;
      result = {
        ok: false, status, durationMs: Date.now() - started, data: null, contentType: null, truncated: false,
        error: err?.error?.message || err?.message || this.i18n.instant('APP.STUDIO.SAMPLE_FAILED')
      };
    }
    const answer = result.data === null || result.data === undefined ? '' : typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2);
    this.log.update(log => [{
      id: ++this.logId, at: Date.now(), kind, name, method, endpoint, ok: result.ok, status: result.status, durationMs: result.durationMs,
      error: result.error, sent: body ?? undefined, answer: answer.length > 4000 ? `${answer.slice(0, 4000)}…` : answer
    }, ...log].slice(0, MAX_LOG));
    return result;
  }

  clearLog() {
    this.log.set([]);
  }
}
