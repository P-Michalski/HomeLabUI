import {Component, inject, OnInit, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {ToggleSwitchModule} from 'primeng/toggleswitch';
import {MailSecurity, MailSettings, MailSettingsService} from '../../core/services/notifications/mail-settings.service';

/** The port that usually goes with each kind of encryption, filled in when the kind changes. */
const DEFAULT_PORTS: Record<MailSecurity, number> = {STARTTLS: 587, SSL: 465, NONE: 25};

interface Form {
  enabled: boolean;
  host: string;
  port: number;
  security: MailSecurity;
  username: string;
  password: string;
  clearPassword: boolean;
  fromAddress: string;
  fromName: string;
}

/**
 * The outgoing mail server (SMTP), shown to administrators under Notifications. Account e-mails (password reset,
 * account set-up, invitations) and e-mail notifications use it. The password is never sent back to the browser.
 */
@Component({
  selector: 'app-mail-settings',
  standalone: true,
  imports: [FormsModule, TranslatePipe, ButtonModule, ToggleSwitchModule, DatePipe],
  template: `
    <section class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm" aria-labelledby="mail-settings">
      <h2 id="mail-settings" class="m-0 mb-1 text-base font-semibold text-color">{{ 'MAIL.TITLE' | translate }}</h2>
      <p class="m-0 mb-3 text-sm text-color-secondary">{{ 'MAIL.INTRO' | translate }}</p>

      @if (form(); as f) {
        <form class="flex flex-col gap-3" (ngSubmit)="save()">
          <label class="flex items-center gap-2 text-sm text-gray-700">
            <p-toggleswitch name="enabled" [ngModel]="f.enabled" (ngModelChange)="patch({enabled: $event})"/>
            {{ 'MAIL.ENABLED' | translate }}
          </label>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_8rem]">
            <label class="flex flex-col gap-1 text-sm font-medium text-gray-700">
              {{ 'MAIL.HOST' | translate }}
              <input type="text" name="host" maxlength="255" autocomplete="off" placeholder="smtp.example.com"
                     class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm font-normal text-gray-800"
                     [ngModel]="f.host" (ngModelChange)="patch({host: $event})"/>
            </label>
            <label class="flex flex-col gap-1 text-sm font-medium text-gray-700">
              {{ 'MAIL.PORT' | translate }}
              <input type="number" name="port" min="1" max="65535"
                     class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm font-normal text-gray-800"
                     [ngModel]="f.port" (ngModelChange)="patch({port: +$event})"/>
            </label>
          </div>

          <div class="flex flex-col gap-1">
            <span class="text-sm font-medium text-gray-700">{{ 'MAIL.SECURITY' | translate }}</span>
            <div class="flex flex-wrap gap-1" role="radiogroup" [attr.aria-label]="'MAIL.SECURITY' | translate">
              @for (option of securityOptions; track option) {
                <button type="button" role="radio" [attr.aria-checked]="f.security === option" (click)="setSecurity(option)"
                        class="cursor-pointer rounded border px-3 py-1.5 text-sm"
                        [class]="f.security === option ? 'border-primary bg-primary text-primary-contrast' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'">
                  {{ ('MAIL.SECURITY_' + option) | translate }}
                </button>
              }
            </div>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label class="flex flex-col gap-1 text-sm font-medium text-gray-700">
              {{ 'MAIL.USERNAME' | translate }}
              <input type="text" name="username" maxlength="255" autocomplete="off"
                     class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm font-normal text-gray-800"
                     [ngModel]="f.username" (ngModelChange)="patch({username: $event})"/>
            </label>
            <label class="flex flex-col gap-1 text-sm font-medium text-gray-700">
              {{ 'MAIL.PASSWORD' | translate }}
              <input type="password" name="password" maxlength="500" autocomplete="new-password"
                     class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm font-normal text-gray-800"
                     [disabled]="f.clearPassword" [ngModel]="f.password" (ngModelChange)="patch({password: $event})"/>
              @if (saved()?.passwordSet) {
                <span class="text-xs font-normal text-color-secondary">{{ 'MAIL.PASSWORD_SET' | translate }}</span>
                <label class="flex items-center gap-1 text-xs font-normal text-gray-600">
                  <input type="checkbox" name="clearPassword" [ngModel]="f.clearPassword" (ngModelChange)="patch({clearPassword: $event})"/>
                  {{ 'MAIL.PASSWORD_CLEAR' | translate }}
                </label>
              }
            </label>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label class="flex flex-col gap-1 text-sm font-medium text-gray-700">
              {{ 'MAIL.FROM_ADDRESS' | translate }}
              <input type="email" name="fromAddress" maxlength="255" placeholder="homelab@example.com"
                     class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm font-normal text-gray-800"
                     [ngModel]="f.fromAddress" (ngModelChange)="patch({fromAddress: $event})"/>
            </label>
            <label class="flex flex-col gap-1 text-sm font-medium text-gray-700">
              {{ 'MAIL.FROM_NAME' | translate }}
              <input type="text" name="fromName" maxlength="100" placeholder="HomeLabUI"
                     class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm font-normal text-gray-800"
                     [ngModel]="f.fromName" (ngModelChange)="patch({fromName: $event})"/>
            </label>
          </div>

          <p class="m-0 text-xs text-color-secondary">{{ 'MAIL.GMAIL_HINT' | translate }}</p>

          @if (error(); as message) {
            <div class="rounded border border-red-200 bg-red-50 px-2 py-1.5 text-sm text-red-700" role="alert">{{ message | translate }}</div>
          }

          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs text-color-secondary">
              @if (saved()?.updatedAt) {
                {{ 'MAIL.UPDATED' | translate: {when: (saved()!.updatedAt | date: 'short'), who: saved()!.updatedBy} }}
              }
              @if (justSaved()) {
                <span class="ml-1 text-green-700"><i class="pi pi-check text-xs"></i> {{ 'MAIL.SAVED' | translate }}</span>
              }
            </span>
            <p-button type="submit" [label]="'MAIL.SAVE' | translate" icon="pi pi-check" size="small" [loading]="saving()"/>
          </div>
        </form>

        <div class="mt-4 flex flex-col gap-2 border-t border-gray-200 pt-3">
          <label class="flex flex-col gap-1 text-sm font-medium text-gray-700">
            {{ 'MAIL.TEST_TO' | translate }}
            <div class="flex flex-wrap gap-2">
              <input type="email" name="testTo" maxlength="255" class="min-w-0 flex-1 rounded border border-gray-300 bg-white px-2 py-1.5 text-sm font-normal text-gray-800"
                     [(ngModel)]="testTo"/>
              <p-button [label]="'MAIL.TEST' | translate" icon="pi pi-send" size="small" severity="secondary"
                        [loading]="testing()" [disabled]="!testTo || !saved()?.host" (onClick)="test()"/>
            </div>
          </label>
          @if (testResult(); as result) {
            <div class="rounded border px-2 py-1.5 text-sm" role="status"
                 [class]="result.ok ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'">
              {{ result.ok ? ('MAIL.TEST_OK' | translate) : result.message }}
            </div>
          }
        </div>
      } @else {
        <div class="text-sm text-color-secondary"><i class="pi pi-spin pi-spinner mr-2"></i>{{ 'MAIL.LOADING' | translate }}</div>
      }
    </section>
  `,
})
export class MailSettingsComponent implements OnInit {
  private service = inject(MailSettingsService);

  readonly securityOptions: MailSecurity[] = ['STARTTLS', 'SSL', 'NONE'];
  saved = signal<MailSettings | null>(null);
  form = signal<Form | null>(null);
  saving = signal(false);
  justSaved = signal(false);
  error = signal<string | null>(null);
  testing = signal(false);
  testResult = signal<{ok: boolean; message?: string} | null>(null);
  testTo = '';

  ngOnInit() {
    this.service.get().subscribe(settings => this.load(settings));
  }

  private load(settings: MailSettings) {
    this.saved.set(settings);
    this.form.set({
      enabled: settings.enabled,
      host: settings.host ?? '',
      port: settings.port,
      security: settings.security,
      username: settings.username ?? '',
      password: '',
      clearPassword: false,
      fromAddress: settings.fromAddress ?? '',
      fromName: settings.fromName ?? '',
    });
  }

  patch(change: Partial<Form>) {
    this.form.update(form => form ? {...form, ...change} : form);
    this.justSaved.set(false);
  }

  setSecurity(security: MailSecurity) {
    const form = this.form();
    if (!form) return;
    // Moving between the usual ports follows the encryption; a custom port stays.
    const usual = Object.values(DEFAULT_PORTS).includes(form.port);
    this.patch({security, port: usual ? DEFAULT_PORTS[security] : form.port});
  }

  save() {
    const form = this.form();
    if (!form) return;
    if (form.enabled && (!form.host.trim() || !form.fromAddress.trim())) {
      this.error.set('MAIL.ERR_REQUIRED');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.service.save({
      enabled: form.enabled,
      host: form.host.trim() || null,
      port: form.port,
      security: form.security,
      username: form.username.trim() || null,
      password: form.clearPassword ? '' : (form.password ? form.password : null),
      fromAddress: form.fromAddress.trim() || null,
      fromName: form.fromName.trim() || null,
    }).subscribe({
      next: settings => {
        this.saving.set(false);
        this.load(settings);
        this.justSaved.set(true);
      },
      error: error => {
        this.saving.set(false);
        this.error.set(error?.error?.message ?? 'COMMON.ERRORS.GENERIC_ERROR');
      },
    });
  }

  test() {
    if (!this.testTo) return;
    this.testing.set(true);
    this.testResult.set(null);
    this.service.test(this.testTo.trim()).subscribe({
      next: () => {
        this.testing.set(false);
        this.testResult.set({ok: true});
      },
      error: error => {
        this.testing.set(false);
        this.testResult.set({ok: false, message: error?.error?.message ?? error?.message});
      },
    });
  }
}
