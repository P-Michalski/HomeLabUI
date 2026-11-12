import {computed, inject, Injectable, signal} from '@angular/core';
import {catchError, forkJoin, map, Observable, of, Subscription, switchMap, timer} from 'rxjs';
import {IntegrationService} from '../integrations/integration.service';
import {WidgetDataService} from '../integrations/widget-data.service';
import {IntegrationResponse} from '../../models/integrations/integration.model';
import {PROBLEM_SOURCES, ProblemSeverity} from './problem-sources';

const CHECK_EVERY_MS = 60_000;

/** A problem as the problems bar shows it. */
export interface Problem {
  id: string;
  severity: ProblemSeverity;
  title: string;
  detail?: string;
  integrationId: string;
  integrationName: string;
  /** True when the integration itself could not be checked, rather than reporting a problem. */
  unreachable?: boolean;
  /** The backend's reason for an unreachable integration (AUTH, UNREACHABLE…), for the error hint. */
  reason?: string;
}

/**
 * Collects problems from every integration that reports alerts or failures (Alertmanager, Prometheus,
 * Pulse, Uptime Kuma, TrueNAS, download clients…) into one list, checked once a minute while the
 * dashboard is open. It reuses the widget data endpoints, so it needs no backend of its own.
 */
@Injectable({providedIn: 'root'})
export class ProblemsService {
  private integrationService = inject(IntegrationService);
  private dataService = inject(WidgetDataService);
  private polling?: Subscription;
  private users = 0;

  readonly problems = signal<Problem[]>([]);
  readonly checked = signal(false);
  readonly checking = signal(false);
  readonly badCount = computed(() => this.problems().filter(problem => problem.severity === 'bad').length);
  readonly count = computed(() => this.problems().length);

  /** Starts checking while at least one view (dashboard, kiosk) needs the list. */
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

  /** Checks again now, and restarts the minute from here. */
  refresh() {
    if (this.polling) this.poll();
  }

  private poll() {
    this.polling?.unsubscribe();
    this.polling = timer(0, CHECK_EVERY_MS).pipe(switchMap(() => this.checkAll())).subscribe(problems => {
      this.problems.set(problems);
      this.checked.set(true);
      this.checking.set(false);
    });
  }

  private checkAll(): Observable<Problem[]> {
    this.checking.set(true);
    return this.integrationService.getAllowedIntegrations().pipe(
      switchMap(integrations => {
        const checks = integrations
          .filter(integration => integration.isActive !== false && PROBLEM_SOURCES[integration.type])
          .flatMap(integration => PROBLEM_SOURCES[integration.type]!.map(source => this.check(integration, source.widgetType, source.read)));
        return checks.length ? forkJoin(checks).pipe(map(lists => lists.flat())) : of([]);
      }),
      // An integration with several sources (Prometheus) is listed as unreachable once.
      map(problems => problems.filter((problem, index) => !problem.unreachable
        || problems.findIndex(other => other.unreachable && other.integrationId === problem.integrationId) === index)),
      map(problems => problems.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'bad' ? -1 : 1))),
      catchError(() => of(this.problems())),
    );
  }

  private check(integration: IntegrationResponse, widgetType: string,
                read: (data: unknown) => {severity: ProblemSeverity; title: string; detail?: string}[]): Observable<Problem[]> {
    return this.dataService.previewWidgetData<unknown>(integration.id, widgetType).pipe(
      map(data => read(data).map((found, index) => ({
        ...found,
        id: `${integration.id}:${widgetType}:${index}:${found.title}`,
        integrationId: integration.id,
        integrationName: integration.name,
      }))),
      // An integration that cannot be checked is a problem too: its alerts would go unseen.
      catchError(error => of([{
        id: `${integration.id}:${widgetType}:unreachable`,
        severity: 'warning' as const,
        title: integration.name,
        integrationId: integration.id,
        integrationName: integration.name,
        unreachable: true,
        reason: error?.error?.reason,
        detail: error?.error?.message,
      }])),
    );
  }
}
