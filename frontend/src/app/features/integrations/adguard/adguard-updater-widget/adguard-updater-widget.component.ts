import {Component, DestroyRef, inject, input, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ButtonModule} from 'primeng/button';
import {catchError, first, of, switchMap, take, timer} from 'rxjs';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {AdGuardUpdateDto} from '../../../../core/models/integrations/adguard/adguard.model';

const RESTART_POLL_INTERVAL_MS = 5000;
const RESTART_POLL_ATTEMPTS = 24;

import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';

@Component({
  selector: 'app-adguard-updater-widget',
  standalone: true,
  imports: [WidgetTextPipe, ButtonModule],
  templateUrl: './adguard-updater-widget.component.html',
  styleUrl: './adguard-updater-widget.component.scss',
  host: {class: 'block h-full'},
})
export class AdguardUpdaterWidgetComponent implements OnInit {
  widgetId = input.required<string>();
  /** Whether the user may run actions on the widget's integration. */
  canExecute = input(false);
  private dataService = inject(WidgetDataService);
  private destroyRef = inject(DestroyRef);

  updateData = signal<AdGuardUpdateDto | null>(null);
  loadFailed = signal(false);
  isUpdating = signal(false);
  isChecking = signal(false);
  errorMessage = signal<string | null>(null);

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    this.dataService.getWidgetData<AdGuardUpdateDto>(this.widgetId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.updateData.set(data);
          this.loadFailed.set(false);
        },
        error: () => this.loadFailed.set(true),
      });
  }

  checkNow() {
    this.isChecking.set(true);
    this.errorMessage.set(null);

    this.dataService.executeWidgetAction(this.widgetId(), 'CHECK_UPDATES').subscribe({
      next: () => {
        this.isChecking.set(false);
        this.loadData();
      },
      error: () => {
        this.isChecking.set(false);
        this.errorMessage.set('Could not check for updates.');
      },
    });
  }

  triggerUpdate() {
    const previousVersion = this.updateData()?.currentVersion;
    this.isUpdating.set(true);
    this.errorMessage.set(null);

    this.dataService.executeWidgetAction(this.widgetId(), 'UPDATE_SYSTEM').subscribe({
      next: () => this.waitForNewVersion(previousVersion),
      error: () => {
        this.isUpdating.set(false);
        this.errorMessage.set('AdGuard did not accept the update.');
      },
    });
  }

  /** AdGuard restarts while updating, so failed requests here are expected. */
  private waitForNewVersion(previousVersion?: string) {
    timer(RESTART_POLL_INTERVAL_MS, RESTART_POLL_INTERVAL_MS).pipe(
      take(RESTART_POLL_ATTEMPTS),
      switchMap(() => this.dataService.getWidgetData<AdGuardUpdateDto>(this.widgetId())
        .pipe(catchError(() => of(null)))),
      first(data => data !== null && data.currentVersion !== previousVersion, null),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(data => {
      this.isUpdating.set(false);
      if (data) {
        this.updateData.set(data);
      } else {
        this.errorMessage.set('AdGuard has not reported the new version yet. Refresh the page in a moment.');
      }
    });
  }
}
