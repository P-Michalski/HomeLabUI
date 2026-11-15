import {Component, computed, DestroyRef, inject, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {RouterLink} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {catchError, interval, of, Subscription} from 'rxjs';
import {environment} from '../../../environments/environment';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {translateWidgetText, widgetLocale} from '../../core/i18n/widget-text';
import {filterReport, IntegrationUpdates, KIND_ICON, latestJobs, safeNotesUrl, Update, UpdateJob, UpdateKind, UpdateReport, upToDate} from './update-center';

const REFRESH_MS = 5 * 60_000;

/**
 * The update center: every update the integrations report (servers, containers, apps, devices and the services
 * themselves) on one page, important ones marked, and a confirmed one-click install where the service can do it.
 */
@Component({
  selector: 'app-update-center-page',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ButtonModule, UserMenuComponent],
  templateUrl: './update-center-page.component.html',
})
export class UpdateCenterPageComponent implements OnInit {
  private http = inject(HttpClient);
  private destroyRef = inject(DestroyRef);

  readonly kinds: UpdateKind[] = ['SERVICE', 'HOST', 'CONTAINER', 'APP', 'DEVICE', 'COMPONENT'];
  readonly kindIcon = KIND_ICON;

  report = signal<UpdateReport | null>(null);
  loading = signal(false);
  failed = signal(false);
  text = signal('');
  kind = signal<UpdateKind | 'ALL'>('ALL');
  onlyImportant = signal(false);
  /** The update waiting for a second click to confirm it. */
  confirming = signal<string | null>(null);
  installing = signal<string | null>(null);
  installError = signal<{id: string; message: string} | null>(null);
  jobs = signal<UpdateJob[]>([]);
  jobById = computed(() => latestJobs(this.jobs()));
  /** The update whose manual instructions are open. */
  openHowTo = signal<string | null>(null);
  private jobPolling?: Subscription;

  shown = computed(() => {
    const report = this.report();
    return report ? filterReport(report, {text: this.text(), kind: this.kind(), onlyImportant: this.onlyImportant()}) : [];
  });
  current = computed(() => {
    const report = this.report();
    return report ? upToDate(report) : [];
  });

  ngOnInit() {
    this.load(false);
    this.loadJobs();
    interval(REFRESH_MS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (document.visibilityState === 'visible') this.load(false);
    });
  }

  load(fresh: boolean) {
    this.loading.set(true);
    this.http.get<UpdateReport>(`${environment.apiUrl}/updates`, {params: fresh ? {fresh: 'true'} : {}})
      .pipe(catchError(() => of(null)))
      .subscribe(report => {
        this.loading.set(false);
        this.failed.set(report === null && this.report() === null);
        if (report) this.report.set(report);
      });
  }

  /** Installs started from here, followed every few seconds while any of them runs. */
  loadJobs() {
    this.http.get<UpdateJob[]>(`${environment.apiUrl}/updates/jobs`).pipe(catchError(() => of(null))).subscribe(jobs => {
      if (!jobs) return;
      const finished = this.jobs().some(old => old.state === 'RUNNING' && jobs.some(job => job.id === old.id && job.state !== 'RUNNING'));
      this.jobs.set(jobs);
      if (finished) this.load(true);
      const running = jobs.some(job => job.state === 'RUNNING');
      if (running && !this.jobPolling) {
        this.jobPolling = interval(3000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadJobs());
      } else if (!running && this.jobPolling) {
        this.jobPolling.unsubscribe();
        this.jobPolling = undefined;
      }
    });
  }

  jobFor(integration: IntegrationUpdates, update: Update): UpdateJob | undefined {
    return this.jobById().get(this.id(integration, update));
  }

  toggleHowTo(id: string) {
    this.openHowTo.set(this.openHowTo() === id ? null : id);
  }

  jobTime(job: UpdateJob): string {
    return new Date(job.startedAt).toLocaleTimeString(widgetLocale(), {hour: '2-digit', minute: '2-digit'});
  }

  id(integration: IntegrationUpdates, update: Update): string {
    return `${integration.integrationId}|${update.key}`;
  }

  install(integration: IntegrationUpdates, update: Update) {
    const id = this.id(integration, update);
    if (this.confirming() !== id) {
      this.confirming.set(id);
      return;
    }
    this.confirming.set(null);
    this.installing.set(id);
    this.installError.set(null);
    this.http.post<UpdateJob>(`${environment.apiUrl}/updates/install`, {integrationId: integration.integrationId, key: update.key}).subscribe({
      next: () => {
        this.installing.set(null);
        this.loadJobs();
      },
      error: (error: HttpErrorResponse) => {
        this.installing.set(null);
        this.installError.set({id, message: error.error?.message ?? ''});
      },
    });
  }

  notes(update: Update): string | null {
    return safeNotesUrl(update.notesUrl);
  }

  updatedAt(): string {
    const report = this.report();
    return report ? new Date(report.generatedAt).toLocaleTimeString(widgetLocale(), {hour: '2-digit', minute: '2-digit'}) : '';
  }

  /** "Uptime Kuma" needs no "UPTIME_KUMA" under it; a renamed integration shows its type. */
  typeLabel(integration: IntegrationUpdates): string | null {
    const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (plain(integration.name).includes(plain(integration.type))) return null;
    return integration.type.toLowerCase().split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  }

  /** Texts from the integrations ("84 packages", "Cannot reach Pi-hole.") are English, translated like widget texts. */
  tr(text: string | null): string {
    return text ? translateWidgetText(text) : '';
  }

  names(list: IntegrationUpdates[]): string {
    return list.map(integration => integration.name).join(', ');
  }
}
