import {computed, inject, Injectable, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {catchError, interval, Observable, of, startWith, Subscription, switchMap} from 'rxjs';
import {environment} from '../../../../environments/environment';
import {LiveService} from '../live/live.service';

const READ_EVERY_MS = 30_000;
/** The source name of "this integration could not be checked"; its title holds the error reason. */
export const UNREACHABLE_SOURCE = 'UNREACHABLE';

export type ProblemSeverity = 'bad' | 'warning';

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

/**
 * Shows the problem log kept by the backend.
 *
 * The backend checks every integration once a minute, also while no browser is open. While a dashboard or
 * the log is open, the backend sends the open problems over the live stream whenever they change; only while the
 * stream is down does this service read them every 30 seconds. "Check now" asks the backend to check right away.
 * Accepted problems stay in the log but no longer count as new.
 */
@Injectable({providedIn: 'root'})
export class ProblemsService {
  private http = inject(HttpClient);
  private live = inject(LiveService);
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

  constructor() {
    this.live.problems$.subscribe(open => {
      this.open.set(open);
      this.lastCheck.set(new Date());
      this.checked.set(true);
    });
  }

  /** Starts reading while at least one view (dashboard, kiosk, problem log) needs it. */
  start() {
    this.users++;
    if (!this.polling) this.poll(false);
  }

  stop() {
    this.users = Math.max(0, this.users - 1);
    if (this.users === 0) {
      this.polling?.unsubscribe();
      this.polling = undefined;
    }
  }

  /** Asks the backend to check every integration now, and restarts the interval from here. */
  refresh() {
    if (this.polling) this.poll(true);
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

  private poll(checkFirst: boolean) {
    this.polling?.unsubscribe();
    // The first read always happens; later ones only while the live stream is down.
    this.polling = interval(READ_EVERY_MS).pipe(
      startWith(-1),
      switchMap((tick: number) => tick === -1 || !this.live.connected() ? this.read(checkFirst && tick === -1) : of(null)),
    ).subscribe(open => {
      if (open) {
        this.open.set(open);
        this.lastCheck.set(new Date());
      }
      this.checked.set(true);
      this.checking.set(false);
    });
  }

  /** Returns null when the backend is unavailable, so the last known list stays. */
  private read(checkNow: boolean): Observable<Problem[] | null> {
    this.checking.set(checkNow);
    const request = checkNow ? this.http.post<Problem[]>(`${this.api}/check`, {}) : this.http.get<Problem[]>(`${this.api}/open`);
    return request.pipe(catchError(() => of(null)));
  }
}

function sortBySeverity(problems: Problem[]): Problem[] {
  return [...problems].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'bad' ? -1 : 1));
}
