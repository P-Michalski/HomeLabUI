import {Component, computed, inject, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {HttpErrorResponse} from '@angular/common/http';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {PasswordModule} from 'primeng/password';
import {MessageService} from 'primeng/api';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {EncryptionStatus, SECRET_FIELD, SecretInfo, SecretsService, SecretStatus} from '../../core/services/secrets/secrets.service';
import {LanguageService} from '../../core/services/language.service';
import {localeFor} from '../../core/i18n/widget-text';

const STATUS_STYLE: Record<SecretStatus, string> = {
  EXPIRED: 'bg-red-100 text-red-700',
  EXPIRING: 'bg-amber-100 text-amber-800',
  ROTATION_OVERDUE: 'bg-amber-100 text-amber-800',
  ROTATION_DUE: 'bg-blue-100 text-blue-700',
  OK: 'bg-green-100 text-green-700',
  NONE: 'bg-gray-100 text-gray-600',
};

/** Rotation intervals offered; anything else can be typed. */
export const ROTATION_CHOICES = [30, 90, 180, 365];

/**
 * Secrets of the integrations for administrators: how old each is, when it expires, when it should be replaced, and
 * replacing it (tested against the service before it is saved). Also the key that encrypts them in the database.
 */
@Component({
  selector: 'app-secrets-page',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe, ButtonModule, DialogModule, InputTextModule, PasswordModule, UserMenuComponent],
  template: `
    <div class="hl-page min-h-screen bg-gray-100 p-4 pb-16 md:p-8">
      <div class="mx-auto flex max-w-6xl flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0 flex-1">
            <h1 class="m-0 text-2xl font-bold text-color">{{ 'APP.SECRETS.TITLE' | translate }}</h1>
            <p class="m-0 mt-1 text-sm text-color-secondary">{{ 'APP.SECRETS.INTRO' | translate }}</p>
          </div>
          <div class="flex items-center gap-2">
            <p-button [label]="'APP.SECRETS.REFRESH' | translate" icon="pi pi-sync" severity="secondary" [outlined]="true"
                      [loading]="refreshing()" (onClick)="refreshExpiries()"/>
            <p-button [label]="'APP.APPEARANCE.BACK' | translate" icon="pi pi-arrow-left" severity="secondary" routerLink="/dashboard"/>
            <app-user-menu></app-user-menu>
          </div>
        </div>

        @if (attention() > 0) {
          <div class="flex items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900" role="status">
            <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
            <span class="text-sm font-semibold">{{ 'APP.SECRETS.ATTENTION' | translate: {count: attention()} }}</span>
          </div>
        }

        <section class="overflow-x-auto rounded-lg border border-gray-200 bg-white" aria-labelledby="secrets-heading">
          <h2 id="secrets-heading" class="sr-only">{{ 'APP.SECRETS.TITLE' | translate }}</h2>
          <table class="w-full min-w-[760px] border-collapse text-sm" data-testid="secrets">
            <thead class="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th class="px-3 py-2">{{ 'APP.SECRETS.COL_INTEGRATION' | translate }}</th>
                <th class="px-3 py-2">{{ 'APP.SECRETS.COL_STATUS' | translate }}</th>
                <th class="px-3 py-2">{{ 'APP.SECRETS.COL_AGE' | translate }}</th>
                <th class="px-3 py-2">{{ 'APP.SECRETS.COL_EXPIRES' | translate }}</th>
                <th class="px-3 py-2">{{ 'APP.SECRETS.COL_ROTATION' | translate }}</th>
                <th class="px-3 py-2 text-right">{{ 'APP.SECRETS.COL_ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (secret of secrets(); track secret.integrationId) {
                <tr class="border-b border-gray-100 last:border-0" [attr.data-name]="secret.name">
                  <td class="px-3 py-2">
                    <div class="font-semibold">{{ secret.name }}</div>
                    <div class="text-xs text-gray-500">{{ secret.type }} · {{ secret.fields.length ? secret.fields.join(', ') : ('APP.SECRETS.NO_SECRET' | translate) }}</div>
                  </td>
                  <td class="px-3 py-2">
                    <span class="whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold" [class]="style(secret.status)">{{ 'APP.SECRETS.STATUS.' + secret.status | translate }}</span>
                  </td>
                  <td class="px-3 py-2 text-gray-700">
                    @if (secret.status !== 'NONE') {
                      {{ 'APP.SECRETS.DAYS' | translate: {count: secret.ageDays} }}
                    }
                  </td>
                  <td class="px-3 py-2 text-gray-700">
                    @if (secret.expiresAt) {
                      {{ day(secret.expiresAt) }}
                      <span class="ml-1 text-xs text-gray-500">{{ (secret.expirySource === 'SERVICE' ? 'APP.SECRETS.FROM_SERVICE' : 'APP.SECRETS.ENTERED') | translate }}</span>
                    } @else if (secret.status !== 'NONE') {
                      <span class="text-gray-400">{{ 'APP.SECRETS.UNKNOWN' | translate }}</span>
                    }
                  </td>
                  <td class="px-3 py-2 text-gray-700">
                    @if (secret.rotationDays) {
                      {{ 'APP.SECRETS.EVERY' | translate: {count: secret.rotationDays} }}
                      <div class="text-xs text-gray-500">{{ 'APP.SECRETS.NEXT' | translate: {date: day(secret.rotateBy!)} }}</div>
                    } @else if (secret.status !== 'NONE') {
                      <span class="text-gray-400">{{ 'APP.SECRETS.NO_POLICY' | translate }}</span>
                    }
                  </td>
                  <td class="px-3 py-2">
                    @if (secret.status !== 'NONE') {
                      <div class="flex justify-end gap-1">
                        <p-button icon="pi pi-calendar" severity="secondary" [text]="true" size="small" [ariaLabel]="'APP.SECRETS.POLICY' | translate"
                                  (onClick)="openPolicy(secret)" data-testid="policy"/>
                        <p-button icon="pi pi-refresh" [label]="'APP.SECRETS.ROTATE' | translate" size="small" [outlined]="true"
                                  (onClick)="openRotate(secret)" data-testid="rotate"/>
                      </div>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="px-3 py-6 text-center text-gray-500">{{ 'APP.SECRETS.EMPTY' | translate }}</td></tr>
              }
            </tbody>
          </table>
        </section>

        @if (encryption(); as key) {
          <section class="rounded-lg border border-gray-200 bg-white p-4 md:p-6" aria-labelledby="key-heading" data-testid="encryption">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0 flex-1">
                <h2 id="key-heading" class="m-0 text-xl font-bold">{{ 'APP.SECRETS.KEY_HEADING' | translate }}</h2>
                <p class="m-0 mt-1 text-sm text-color-secondary">{{ 'APP.SECRETS.KEY_INTRO' | translate }}</p>
              </div>
              <p-button [label]="'APP.SECRETS.REENCRYPT' | translate" icon="pi pi-lock" [outlined]="true" [loading]="reencrypting()"
                        [disabled]="!needsReencrypt()" (onClick)="reencrypt()"/>
            </div>
            <ul class="m-0 mt-3 flex list-none flex-wrap gap-2 p-0 text-sm">
              @for (entry of keyCounts(); track entry.id) {
                <li class="rounded border px-3 py-1.5" [class]="entry.id === key.currentKeyId ? 'border-green-300 bg-green-50' : entry.id === 'unreadable' ? 'border-red-300 bg-red-50' : 'border-amber-300 bg-amber-50'">
                  <span class="font-mono">{{ keyLabel(entry.id) }}</span>
                  @if (entry.id === key.currentKeyId) { <span class="text-xs text-green-700"> · {{ 'APP.SECRETS.CURRENT_KEY' | translate }}</span> }
                  · {{ 'APP.SECRETS.VALUES' | translate: {count: entry.count} }}
                </li>
              }
            </ul>
            <p class="m-0 mt-3 text-xs text-color-secondary">{{ 'APP.SECRETS.KEY_HOWTO' | translate }}</p>
          </section>
        }
      </div>
    </div>

    <p-dialog [visible]="!!rotating()" (visibleChange)="!$event && rotating.set(null)" [modal]="true" [style]="{width: '30rem'}"
              [header]="('APP.SECRETS.ROTATE_TITLE' | translate: {name: rotating()?.name})">
      @if (rotating(); as secret) {
        <form class="flex flex-col gap-3" (ngSubmit)="rotate(secret)">
          <p class="m-0 text-sm text-color-secondary">{{ 'APP.SECRETS.ROTATE_INTRO' | translate }}</p>
          @if (asksUsername(secret)) {
            <label class="flex flex-col gap-1 text-sm font-semibold">
              {{ 'APP.SECRETS.NEW_USERNAME' | translate }}
              <input pInputText name="username" [(ngModel)]="newUsername" autocomplete="off" [placeholder]="'APP.SECRETS.KEEP' | translate"/>
            </label>
          }
          <label class="flex flex-col gap-1 text-sm font-semibold">
            {{ 'APP.SECRETS.NEW_SECRET' | translate }}
            <p-password name="secret" [(ngModel)]="newSecret" [feedback]="false" [toggleMask]="true" styleClass="w-full" inputStyleClass="w-full"
                        autocomplete="new-password" inputId="new-secret"/>
          </label>
          <label class="flex flex-col gap-1 text-sm font-semibold">
            {{ 'APP.SECRETS.EXPIRES_ON' | translate }}
            <input pInputText type="date" name="expires" [(ngModel)]="newExpiry"/>
            <small class="font-normal text-color-secondary">{{ 'APP.SECRETS.EXPIRES_HINT' | translate }}</small>
          </label>
          @if (dialogError()) {
            <small class="text-red-600" role="alert">{{ dialogError() }}</small>
          }
          <div class="flex justify-end gap-2">
            <p-button [label]="'APP.COMMON.CANCEL' | translate" severity="secondary" [text]="true" (onClick)="rotating.set(null)"/>
            <p-button type="submit" [label]="'APP.SECRETS.TEST_AND_SAVE' | translate" icon="pi pi-check" [disabled]="!newSecret.trim()" [loading]="saving()"/>
          </div>
        </form>
      }
    </p-dialog>

    <p-dialog [visible]="!!policyFor()" (visibleChange)="!$event && policyFor.set(null)" [modal]="true" [style]="{width: '28rem'}"
              [header]="('APP.SECRETS.POLICY_TITLE' | translate: {name: policyFor()?.name})">
      @if (policyFor(); as secret) {
        <form class="flex flex-col gap-3" (ngSubmit)="savePolicy(secret)">
          <label class="flex flex-col gap-1 text-sm font-semibold">
            {{ 'APP.SECRETS.ROTATE_EVERY' | translate }}
            <select name="rotation" [(ngModel)]="policyDays" class="rounded border border-gray-300 bg-white px-2 py-1.5 font-normal">
              <option [ngValue]="null">{{ 'APP.SECRETS.NO_POLICY' | translate }}</option>
              @for (days of rotationChoices(); track days) {
                <option [ngValue]="days">{{ 'APP.SECRETS.EVERY' | translate: {count: days} }}</option>
              }
            </select>
          </label>
          <label class="flex flex-col gap-1 text-sm font-semibold">
            {{ 'APP.SECRETS.EXPIRES_ON' | translate }}
            <input pInputText type="date" name="expires" [(ngModel)]="policyExpiry" [disabled]="secret.expirySource === 'SERVICE'"/>
            @if (secret.expirySource === 'SERVICE') {
              <small class="font-normal text-color-secondary">{{ 'APP.SECRETS.SERVICE_REPORTS' | translate }}</small>
            }
          </label>
          @if (dialogError()) {
            <small class="text-red-600" role="alert">{{ dialogError() }}</small>
          }
          <div class="flex justify-end gap-2">
            <p-button [label]="'APP.COMMON.CANCEL' | translate" severity="secondary" [text]="true" (onClick)="policyFor.set(null)"/>
            <p-button type="submit" [label]="'APP.SECRETS.SAVE' | translate" [loading]="saving()"/>
          </div>
        </form>
      }
    </p-dialog>
  `,
})
export class SecretsPageComponent implements OnInit {
  private api = inject(SecretsService);
  private translate = inject(TranslateService);
  private messages = inject(MessageService);
  private language = inject(LanguageService);

  secrets = signal<SecretInfo[]>([]);
  encryption = signal<EncryptionStatus | null>(null);
  refreshing = signal(false);
  reencrypting = signal(false);
  saving = signal(false);
  dialogError = signal<string | null>(null);
  rotating = signal<SecretInfo | null>(null);
  policyFor = signal<SecretInfo | null>(null);
  newSecret = '';
  newUsername = '';
  newExpiry = '';
  policyDays: number | null = null;
  policyExpiry = '';
  private locale = computed(() => localeFor(this.language.currentLanguage()));

  /** Secrets that expired, expire soon or are past their rotation date. */
  attention = computed(() => this.secrets().filter(secret => ['EXPIRED', 'EXPIRING', 'ROTATION_OVERDUE'].includes(secret.status)).length);
  keyCounts = computed(() => Object.entries(this.encryption()?.values ?? {}).map(([id, count]) => ({id, count})));
  needsReencrypt = computed(() => this.keyCounts().some(entry => entry.id !== this.encryption()?.currentKeyId && entry.id !== 'unreadable'));
  /** The usual intervals, and the one already set if it is another. */
  rotationChoices = computed(() => {
    const current = this.policyFor()?.rotationDays;
    return current && !ROTATION_CHOICES.includes(current) ? [...ROTATION_CHOICES, current].sort((a, b) => a - b) : ROTATION_CHOICES;
  });

  ngOnInit() {
    this.load();
  }

  private load() {
    this.api.list().subscribe({next: secrets => this.secrets.set(secrets)});
    this.api.encryption().subscribe({next: status => this.encryption.set(status)});
  }

  private t(key: string, params?: object): string {
    return this.translate.instant(key, params);
  }

  private messageOf(error: HttpErrorResponse): string {
    return error.error?.message ?? this.t('APP.SECRETS.FAILED');
  }

  style(status: SecretStatus): string {
    return STATUS_STYLE[status] ?? STATUS_STYLE.NONE;
  }

  day(iso: string): string {
    return new Date(iso).toLocaleDateString(this.locale(), {day: 'numeric', month: 'short', year: 'numeric'});
  }

  keyLabel(id: string): string {
    return id === 'old-format' ? this.t('APP.SECRETS.OLD_FORMAT') : id === 'unreadable' ? this.t('APP.SECRETS.UNREADABLE') : id;
  }

  /** Login methods with a user name next to the secret, which a rotation can change too. */
  asksUsername(secret: SecretInfo): boolean {
    return secret.fields.includes('username');
  }

  openRotate(secret: SecretInfo) {
    this.newSecret = '';
    this.newUsername = '';
    this.newExpiry = '';
    this.dialogError.set(null);
    this.rotating.set(secret);
  }

  rotate(secret: SecretInfo) {
    const field = SECRET_FIELD[secret.authType ?? ''] ?? 'password';
    const credentials: Record<string, string> = {[field]: this.newSecret.trim()};
    if (this.newUsername.trim()) credentials['username'] = this.newUsername.trim();
    this.saving.set(true);
    this.dialogError.set(null);
    this.api.rotate(secret.integrationId, credentials, this.newExpiry || null).subscribe({
      next: () => {
        this.saving.set(false);
        this.rotating.set(null);
        this.messages.add({severity: 'success', summary: this.t('APP.SECRETS.ROTATED', {name: secret.name})});
        this.load();
      },
      error: error => {
        this.saving.set(false);
        this.dialogError.set(this.messageOf(error));
      },
    });
  }

  openPolicy(secret: SecretInfo) {
    this.policyDays = secret.rotationDays;
    this.policyExpiry = secret.expiresAt && secret.expirySource !== 'SERVICE' ? secret.expiresAt.slice(0, 10) : '';
    this.dialogError.set(null);
    this.policyFor.set(secret);
  }

  savePolicy(secret: SecretInfo) {
    this.saving.set(true);
    this.api.setPolicy(secret.integrationId, this.policyDays, this.policyExpiry || null).subscribe({
      next: () => {
        this.saving.set(false);
        this.policyFor.set(null);
        this.load();
      },
      error: error => {
        this.saving.set(false);
        this.dialogError.set(this.messageOf(error));
      },
    });
  }

  refreshExpiries() {
    this.refreshing.set(true);
    this.api.refresh().subscribe({
      next: result => {
        this.refreshing.set(false);
        this.messages.add({severity: 'info', summary: this.t('APP.SECRETS.REFRESHED', {count: result.updated})});
        this.load();
      },
      error: () => this.refreshing.set(false),
    });
  }

  reencrypt() {
    if (!confirm(this.t('APP.SECRETS.REENCRYPT_CONFIRM'))) return;
    this.reencrypting.set(true);
    this.api.reencrypt().subscribe({
      next: result => {
        this.reencrypting.set(false);
        this.encryption.set(result.status);
        this.messages.add({severity: 'success', summary: this.t('APP.SECRETS.REENCRYPTED', {count: result.reencrypted})});
        this.load();
      },
      error: error => {
        this.reencrypting.set(false);
        this.messages.add({severity: 'error', summary: this.messageOf(error)});
      },
    });
  }
}
