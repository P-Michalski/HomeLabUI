import {computed, inject, Injectable, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {catchError, forkJoin, map, Observable, of, Subscription, switchMap, timer} from 'rxjs';
import {IntegrationService} from '../integrations/integration.service';
import {WidgetDataService} from '../integrations/widget-data.service';
import {IntegrationResponse} from '../../models/integrations/integration.model';
import {FoundProblem, PROBLEM_SOURCES, ProblemSeverity} from './problem-sources';
import {environment} from '../../../../environments/environment';

const CHECK_EVERY_MS = 30_000;
/** The source name of "this integration could not be checked"; its title holds the error reason. */
export const UNREACHABLE_SOURCE = 'UNREACHABLE';

/** A problem as the backend keeps it in the problem log. */
export interface Problem {
  id: number;
  integrationId: string | null;
  integrationName: string;
  source: string;
  severity: ProblemSeverity;
  title: string;
  detail: string | null;
  firstSeen: string;
  lastSeen: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
}

interface Report {
  fingerprint: string;
  integrationId: string;
  integrationName: string;
  source: string;
  severity: ProblemSeverity;
  title: string;
  detail?: string;
}

interface CheckedSource {
  integrationId: string;
  source: string;
}

interface CheckResult {
  reports: Report[];
  checked: CheckedSource[];
}

/**
 * Watches every integration that reports alerts or failures and keeps the problem log up to date.
 *
 * Every 30 seconds while a dashboard or the log is open, it reads the problem sources (reusing the widget
 * data endpoints and presenters) and sends the result to the backend, which opens new problems, refreshes
 * ongoing ones and closes those a working source no longer reports. Accepted problems stay in the log
 * but no longer count as new.
 */
@Injectable({providedIn: 'root'})
export class ProblemsService {
  private http = inject(HttpClient);
  private integrationService = inject(IntegrationService);
  private dataService = inject(WidgetDataService);
  private api = `${environment.apiUrl}/problems`;
  private polling?: Subscription;
  private users = 0;

  /** Every open problem, accepted or not. */
  readonly open = signal<Problem[]>([]);
  readonly checked = signal(false);
  readonly checking = signal(false);
  readonly lastCheck = signal<Date | null>(null);

  readonly active = computed(() => sortBySeverity(this.open().filter(problem => !problem.acknowledgedAt)));
  readonly acknowledged = computed(() => sortBySeverity(this.open().filter(problem => !!problem.acknowledgedAt)));
  readonly count = computed(() => this.active().length);
  readonly badCount = computed(() => this.active().filter(problem => problem.severity === 'bad').length);

  /** Starts watching while at least one view (dashboard, kiosk, problem log) needs it. */
  start() {
    this.users++;
    if (!this.polling) this.poll();
  }

  stop() {
    this.users = Math.max(0, this.users - 1);
    if (this.users === 0) {
      this.polling?.unsubscribe();
      this.polling = undefined;
    }
  }

  /** Checks again now, and restarts the interval from here. */
  refresh() {
    if (this.polling) this.poll();
  }

  acknowledge(problem: Problem) {
    this.http.post<Problem>(`${this.api}/${problem.id}/acknowledge`, {}).subscribe(updated => this.replace(updated));
  }

  unacknowledge(problem: Problem) {
    this.http.delete<Problem>(`${this.api}/${problem.id}/acknowledge`).subscribe(updated => this.replace(updated));
  }

  acknowledgeAll() {
    this.http.post(`${this.api}/acknowledge-all`, {}).pipe(switchMap(() => this.http.get<Problem[]>(`${this.api}/open`)))
      .subscribe(open => this.open.set(open));
  }

  history(): Observable<Problem[]> {
    return this.http.get<Problem[]>(`${this.api}/history`);
  }

  clearHistory(): Observable<unknown> {
    return this.http.delete(`${this.api}/history`);
  }

  private replace(updated: Problem) {
    this.open.update(list => list.map(problem => problem.id === updated.id ? updated : problem));
  }

  private poll() {
    this.polling?.unsubscribe();
    this.polling = timer(0, CHECK_EVERY_MS).pipe(switchMap(() => this.checkAndSync())).subscribe(open => {
      if (open) this.open.set(open);
      this.checked.set(true);
      this.checking.set(false);
      this.lastCheck.set(new Date());
    });
  }

  /** Reads every source, then records the result in the log. Returns null when the backend is unavailable. */
  private checkAndSync(): Observable<Problem[] | null> {
    this.checking.set(true);
    return this.integrationService.getAllowedIntegrations().pipe(
      switchMap(integrations => {
        const watched = integrations.filter(integration => integration.isActive !== false && PROBLEM_SOURCES[integration.type]);
        const checks = watched.map(integration => this.checkIntegration(integration));
        return (checks.length ? forkJoin(checks) : of([] as CheckResult[])).pipe(
          switchMap(results => this.http.post<Problem[]>(`${this.api}/sync`, {
            problems: results.flatMap(result => result.reports),
            checked: results.flatMap(result => result.checked),
            knownIntegrations: integrations.map(integration => integration.id),
          })),
        );
      }),
      catchError(() => of(null)),
    );
  }

  /** Reads all problem sources of one integration; a failing source makes the integration a problem itself. */
  private checkIntegration(integration: IntegrationResponse): Observable<CheckResult> {
    const sources = PROBLEM_SOURCES[integration.type]!;
    return forkJoin(sources.map(source => this.dataService.previewWidgetData<unknown>(integration.id, source.widgetType).pipe(
      map(data => ({source: source.widgetType, found: source.read(data) as FoundProblem[] | null, error: null as unknown})),
      catchError(error => of({source: source.widgetType, found: null, error})),
    ))).pipe(map(results => {
      const reports: Report[] = [];
      const checked: CheckedSource[] = [];
      for (const result of results) {
        if (result.found === null) continue;
        checked.push({integrationId: integration.id, source: result.source});
        for (const found of result.found) {
          reports.push({
            fingerprint: `${integration.id}|${result.source}|${stableTitle(found.title)}`,
            integrationId: integration.id,
            integrationName: integration.name,
            source: result.source,
            severity: found.severity,
            title: found.title,
            detail: found.detail,
          });
        }
      }
      const failed = results.find(result => result.found === null);
      if (failed) {
        const error = failed.error as {error?: {reason?: string; message?: string}} | null;
        reports.push({
          fingerprint: `${integration.id}|${UNREACHABLE_SOURCE}`,
          integrationId: integration.id,
          integrationName: integration.name,
          source: UNREACHABLE_SOURCE,
          severity: 'warning',
          title: error?.error?.reason ?? 'UNKNOWN',
          detail: error?.error?.message,
        });
      } else {
        checked.push({integrationId: integration.id, source: UNREACHABLE_SOURCE});
      }
      return {reports, checked};
    }));
  }
}

function sortBySeverity(problems: Problem[]): Problem[] {
  return [...problems].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'bad' ? -1 : 1));
}

/**
 * The part of a title that identifies a problem. Numbers are left out, so "Node memory at 89.0%" and
 * "Node memory at 89.1%" stay one ongoing problem instead of closing and reopening on every reading.
 */
export function stableTitle(title: string): string {
  return title.replace(/\d+(?:[.,]\d+)*/g, '#');
}
