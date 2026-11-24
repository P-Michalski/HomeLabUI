import {Component, computed, inject, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {HttpErrorResponse} from '@angular/common/http';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {PasswordModule} from 'primeng/password';
import {MessageService} from 'primeng/api';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {BackupService, BackupSummary, RestoreMode, RestoreReport, summarize} from '../../core/services/backup/backup.service';
import {LanguageService} from '../../core/services/language.service';
import {localeFor} from '../../core/i18n/widget-text';

const MIN_PASSPHRASE = 12;

/**
 * Backing up the configuration and restoring it, for administrators. A restore is always previewed first: the
 * server runs it and rolls it back, and the page shows what it would create, change and keep.
 */
@Component({
  selector: 'app-backup-page',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe, ButtonModule, PasswordModule, UserMenuComponent],
  template: `
    <div class="hl-page min-h-screen bg-gray-100 p-4 pb-16 md:p-8">
      <div class="mx-auto flex max-w-4xl flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0 flex-1">
            <h1 class="m-0 text-2xl font-bold text-color">{{ 'APP.BACKUP.TITLE' | translate }}</h1>
            <p class="m-0 mt-1 text-sm text-color-secondary">{{ 'APP.BACKUP.INTRO' | translate }}</p>
          </div>
          <div class="flex items-center gap-2">
            <p-button [label]="'APP.APPEARANCE.BACK' | translate" icon="pi pi-arrow-left" severity="secondary" routerLink="/dashboard"/>
            <app-user-menu></app-user-menu>
          </div>
        </div>

        <section class="rounded-lg border border-gray-200 bg-white p-4 md:p-6" aria-labelledby="export-heading">
          <h2 id="export-heading" class="m-0 text-xl font-bold">{{ 'APP.BACKUP.EXPORT_HEADING' | translate }}</h2>
          <p class="m-0 mb-3 mt-1 text-sm text-color-secondary">{{ 'APP.BACKUP.EXPORT_INTRO' | translate }}</p>
          <label class="mb-3 flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" [(ngModel)]="withSecrets" name="withSecrets" data-testid="with-secrets"/>
            {{ 'APP.BACKUP.WITH_SECRETS' | translate }}
          </label>
          @if (withSecrets) {
            <div class="mb-3 grid gap-3 md:grid-cols-2">
              <label class="flex flex-col gap-1 text-sm font-semibold">
                {{ 'APP.BACKUP.PASSPHRASE' | translate }}
                <p-password [(ngModel)]="exportPassphrase" name="exportPassphrase" [feedback]="false" [toggleMask]="true" styleClass="w-full" inputStyleClass="w-full"
                            autocomplete="new-password" inputId="export-passphrase"/>
              </label>
              <label class="flex flex-col gap-1 text-sm font-semibold">
                {{ 'APP.BACKUP.PASSPHRASE_AGAIN' | translate }}
                <p-password [(ngModel)]="exportPassphraseAgain" name="exportPassphraseAgain" [feedback]="false" [toggleMask]="true" styleClass="w-full"
                            inputStyleClass="w-full" autocomplete="new-password" inputId="export-passphrase-again"/>
              </label>
              <small class="text-color-secondary md:col-span-2">{{ 'APP.BACKUP.PASSPHRASE_HINT' | translate: {count: minPassphrase} }}</small>
            </div>
          }
          <p-button [label]="'APP.BACKUP.DOWNLOAD' | translate" icon="pi pi-download" [disabled]="!canExport()" [loading]="exporting()"
                    (onClick)="download()" data-testid="download"/>
        </section>

        <section class="rounded-lg border border-gray-200 bg-white p-4 md:p-6" aria-labelledby="restore-heading">
          <h2 id="restore-heading" class="m-0 text-xl font-bold">{{ 'APP.BACKUP.RESTORE_HEADING' | translate }}</h2>
          <p class="m-0 mb-3 mt-1 text-sm text-color-secondary">{{ 'APP.BACKUP.RESTORE_INTRO' | translate }}</p>
          <input type="file" accept="application/json,.json" (change)="readFile($event)" [attr.aria-label]="'APP.BACKUP.FILE' | translate" data-testid="file"/>

          @if (fileError()) {
            <p class="m-0 mt-3 text-sm text-red-600" role="alert">{{ 'APP.BACKUP.NOT_A_BACKUP' | translate }}</p>
          }
          @if (summary(); as info) {
            <div class="mt-3 rounded border border-gray-200 bg-gray-50 p-3 text-sm" data-testid="summary">
              <div class="font-semibold">{{ 'APP.BACKUP.MADE' | translate: {date: when(info.createdAt), user: info.createdBy ?? '?'} }}</div>
              <div class="mt-1 text-color-secondary">
                @for (section of sectionNames; track section) {
                  @if (info.counts[section]) { <span class="mr-3">{{ 'APP.BACKUP.SECTION.' + section | translate }}: {{ info.counts[section] }}</span> }
                }
              </div>
              <div class="mt-1">{{ (info.secrets ? 'APP.BACKUP.HAS_SECRETS' : 'APP.BACKUP.NO_SECRETS') | translate }}</div>
            </div>
            <div class="mt-3 flex flex-wrap items-end gap-3">
              @if (info.secrets) {
                <label class="flex min-w-[16rem] flex-col gap-1 text-sm font-semibold">
                  {{ 'APP.BACKUP.PASSPHRASE' | translate }}
                  <p-password [(ngModel)]="restorePassphrase" name="restorePassphrase" [feedback]="false" [toggleMask]="true" styleClass="w-full"
                              inputStyleClass="w-full" autocomplete="off" inputId="restore-passphrase" (ngModelChange)="report.set(null)"/>
                </label>
              }
              <fieldset class="m-0 flex flex-col gap-1 border-0 p-0 text-sm">
                <legend class="mb-1 font-semibold">{{ 'APP.BACKUP.MODE' | translate }}</legend>
                <label class="flex items-center gap-2"><input type="radio" name="mode" value="MERGE" [(ngModel)]="mode" (ngModelChange)="report.set(null)"/>
                  {{ 'APP.BACKUP.MERGE' | translate }}</label>
                <label class="flex items-center gap-2"><input type="radio" name="mode" value="REPLACE" [(ngModel)]="mode" (ngModelChange)="report.set(null)"/>
                  {{ 'APP.BACKUP.REPLACE' | translate }}</label>
              </fieldset>
              <p-button [label]="'APP.BACKUP.PREVIEW' | translate" icon="pi pi-eye" severity="secondary" [outlined]="true" [loading]="restoring() === 'preview'"
                        (onClick)="run(true)" data-testid="preview"/>
            </div>
          }

          @if (restoreError()) {
            <p class="m-0 mt-3 text-sm text-red-600" role="alert">{{ restoreError() }}</p>
          }
          @if (report(); as result) {
            <div class="mt-4" data-testid="report">
              <h3 class="m-0 mb-2 text-base font-bold">{{ (result.preview ? 'APP.BACKUP.WOULD' : 'APP.BACKUP.DID') | translate }}</h3>
              <table class="w-full border-collapse text-sm">
                <thead class="text-left text-xs uppercase text-gray-500">
                  <tr><th class="py-1"></th><th>{{ 'APP.BACKUP.CREATED' | translate }}</th><th>{{ 'APP.BACKUP.UPDATED' | translate }}</th><th>{{ 'APP.BACKUP.KEPT' | translate }}</th></tr>
                </thead>
                <tbody>
                  @for (entry of reportRows(); track entry.section) {
                    <tr class="border-t border-gray-100">
                      <td class="py-1 font-semibold">{{ 'APP.BACKUP.SECTION.' + entry.section | translate }}</td>
                      <td>{{ entry.counts.created }}</td><td>{{ entry.counts.updated }}</td><td>{{ entry.counts.skipped }}</td>
                    </tr>
                  }
                </tbody>
              </table>
              @if (result.warnings.length) {
                <ul class="m-0 mt-3 list-disc rounded border border-amber-300 bg-amber-50 py-2 pl-6 pr-2 text-sm text-amber-900">
                  @for (warning of result.warnings; track $index) { <li>{{ warning }}</li> }
                </ul>
              }
              @if (result.preview) {
                <p-button class="mt-3 inline-block" [label]="'APP.BACKUP.RESTORE' | translate" icon="pi pi-upload" [loading]="restoring() === 'restore'"
                          (onClick)="run(false)" data-testid="restore"/>
              }
            </div>
          }
        </section>
      </div>
    </div>
  `,
})
export class BackupPageComponent {
  private api = inject(BackupService);
  private translate = inject(TranslateService);
  private messages = inject(MessageService);
  private language = inject(LanguageService);

  readonly minPassphrase = MIN_PASSPHRASE;
  readonly sectionNames = ['plugins', 'integrations', 'users', 'permissions', 'dashboards', 'automations', 'notificationSettings', 'notificationChannels'];
  withSecrets = false;
  exportPassphrase = '';
  exportPassphraseAgain = '';
  restorePassphrase = '';
  mode: RestoreMode = 'MERGE';
  exporting = signal(false);
  restoring = signal<'preview' | 'restore' | null>(null);
  fileText = signal<string | null>(null);
  fileError = signal(false);
  summary = computed<BackupSummary | null>(() => this.fileText() ? summarize(this.fileText()!) : null);
  report = signal<RestoreReport | null>(null);
  restoreError = signal<string | null>(null);
  reportRows = computed(() => Object.entries(this.report()?.sections ?? {}).map(([section, counts]) => ({section, counts})));
  private locale = computed(() => localeFor(this.language.currentLanguage()));

  canExport(): boolean {
    return !this.withSecrets || (this.exportPassphrase.length >= MIN_PASSPHRASE && this.exportPassphrase === this.exportPassphraseAgain);
  }

  when(iso: string | null): string {
    return iso ? new Date(iso).toLocaleString(this.locale(), {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'}) : '?';
  }

  private messageOf(error: HttpErrorResponse): string {
    return error.error?.message ?? this.translate.instant('APP.BACKUP.FAILED');
  }

  download() {
    this.exporting.set(true);
    this.api.export(this.withSecrets ? this.exportPassphrase : null).subscribe({
      next: text => {
        this.exporting.set(false);
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([text], {type: 'application/json'}));
        link.download = `homelabui-backup-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        URL.revokeObjectURL(link.href);
        this.messages.add({severity: 'success', summary: this.translate.instant('APP.BACKUP.DOWNLOADED')});
      },
      error: error => {
        this.exporting.set(false);
        this.messages.add({severity: 'error', summary: this.messageOf(error)});
      },
    });
  }

  readFile(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    this.report.set(null);
    this.restoreError.set(null);
    if (!file) return;
    file.text().then(text => {
      this.fileText.set(text);
      this.fileError.set(summarize(text) === null);
    });
  }

  run(preview: boolean) {
    const text = this.fileText();
    if (!text) return;
    if (!preview && !confirm(this.translate.instant('APP.BACKUP.CONFIRM'))) return;
    this.restoring.set(preview ? 'preview' : 'restore');
    this.restoreError.set(null);
    this.api.restore(text, this.summary()?.secrets ? this.restorePassphrase || null : null, this.mode, preview).subscribe({
      next: report => {
        this.restoring.set(null);
        this.report.set(report);
        if (!preview) this.messages.add({severity: 'success', summary: this.translate.instant('APP.BACKUP.RESTORED')});
      },
      error: error => {
        this.restoring.set(null);
        this.restoreError.set(this.messageOf(error));
      },
    });
  }
}
