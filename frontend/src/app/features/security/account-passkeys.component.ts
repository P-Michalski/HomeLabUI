import {Component, computed, inject, input, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {MessageService} from 'primeng/api';
import {AuthService} from '../../core/services/auth/auth.service';
import {passkeyCancelled, PasskeyInfo, PasskeyService} from '../../core/services/auth/passkey.service';
import {LanguageService} from '../../core/services/language.service';
import {localeFor} from '../../core/i18n/widget-text';
import {describeUserAgent} from '../../core/services/security/account-security.service';

/**
 * The passkeys of the signed-in account: adding one, renaming and removing them. With securityKeys it shows only
 * hardware security keys (YubiKey and the like) and adds new ones as such; without, every other passkey.
 */
@Component({
  selector: 'app-account-passkeys',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, InputTextModule, FormsModule],
  template: `
    <section [class]="embedded() ? '' : 'rounded-lg border border-gray-200 bg-white p-4 md:p-6'" [attr.aria-labelledby]="headingId()"
             [attr.data-testid]="securityKeys() ? 'security-keys-section' : 'passkeys-section'">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0 flex-1">
          <h2 [id]="headingId()" class="m-0 text-xl font-bold">{{ text('HEADING') | translate }}</h2>
          <p class="m-0 mt-1 text-sm text-color-secondary">{{ text('INTRO') | translate }}</p>
        </div>
        @if (supported && !adding()) {
          <p-button [label]="text('ADD') | translate" [icon]="securityKeys() ? 'pi pi-lock' : 'pi pi-plus'" size="small" (onClick)="startAdding()"/>
        }
      </div>

      @if (!supported) {
        <p class="m-0 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{{ 'APP.SECURITY.PASSKEYS_UNSUPPORTED' | translate }}</p>
      }

      @if (adding()) {
        @if (securityKeys()) {
          <ol class="m-0 mb-3 flex flex-col gap-1 rounded-lg border border-blue-200 bg-blue-50 py-3 pl-8 pr-3 text-sm text-blue-900">
            <li>{{ 'APP.SECURITY.KEY_STEP_NAME' | translate }}</li>
            <li>{{ 'APP.SECURITY.KEY_STEP_INSERT' | translate }}</li>
            <li>{{ 'APP.SECURITY.KEY_STEP_PIN' | translate }}</li>
          </ol>
        }
        <form class="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-surface-200 p-3" (ngSubmit)="add()">
          <label class="flex min-w-0 flex-1 flex-col gap-1 text-sm font-semibold">
            {{ 'APP.SECURITY.PASSKEY_NAME' | translate }}
            <input pInputText name="name" [(ngModel)]="newName" maxlength="60" required class="w-full"/>
          </label>
          <p-button [label]="'APP.COMMON.CANCEL' | translate" severity="secondary" [text]="true" (onClick)="adding.set(false)"/>
          <p-button type="submit" [label]="text('CREATE') | translate" icon="pi pi-key" [disabled]="!newName.trim()" [loading]="busy() === 'add'"/>
        </form>
      }

      <ul class="m-0 flex list-none flex-col divide-y divide-gray-100 p-0" [attr.data-testid]="securityKeys() ? 'security-keys' : 'passkeys'">
        @for (passkey of shown(); track passkey.id) {
          <li class="flex flex-wrap items-center gap-3 py-3">
            <i class="pi text-xl text-gray-500" [class]="securityKeys() ? 'pi-lock' : 'pi-key'" aria-hidden="true"></i>
            <div class="min-w-0 flex-1">
              @if (renaming() === passkey.id) {
                <form class="flex flex-wrap items-center gap-2" (ngSubmit)="rename(passkey)">
                  <input pInputText name="rename" [(ngModel)]="renameTo" maxlength="60" required class="min-w-0 flex-1"
                         [attr.aria-label]="'APP.SECURITY.PASSKEY_NAME' | translate"/>
                  <p-button type="submit" size="small" [label]="'APP.SECURITY.PASSKEY_SAVE' | translate" [disabled]="!renameTo.trim()"/>
                  <p-button size="small" severity="secondary" [text]="true" [label]="'APP.COMMON.CANCEL' | translate" (onClick)="renaming.set(null)"/>
                </form>
              } @else {
                <div class="flex flex-wrap items-center gap-2 font-semibold">
                  {{ passkey.name }}
                  @for (transport of keyTransports(passkey); track transport) {
                    <span class="rounded bg-surface-100 px-2 py-0.5 text-xs font-semibold uppercase text-color-secondary">{{ transport }}</span>
                  }
                  @if (passkey.synced) {
                    <span class="rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700">{{ 'APP.SECURITY.PASSKEY_SYNCED' | translate }}</span>
                  }
                </div>
                <div class="text-sm text-color-secondary">
                  {{ 'APP.SECURITY.PASSKEY_ADDED' | translate: {date: day(passkey.createdAt)} }} ·
                  {{ passkey.lastUsedAt ? ('APP.SECURITY.PASSKEY_USED' | translate: {date: day(passkey.lastUsedAt)}) : ('APP.SECURITY.PASSKEY_NEVER_USED' | translate) }}
                </div>
              }
            </div>
            @if (renaming() !== passkey.id) {
              <p-button icon="pi pi-pencil" size="small" severity="secondary" [text]="true" [ariaLabel]="('APP.SECURITY.PASSKEY_RENAME' | translate) + ': ' + passkey.name"
                        (onClick)="startRenaming(passkey)"/>
              <p-button icon="pi pi-trash" size="small" severity="danger" [text]="true" [loading]="busy() === passkey.id"
                        [ariaLabel]="('APP.SECURITY.PASSKEY_REMOVE' | translate) + ': ' + passkey.name" (onClick)="remove(passkey)"/>
            }
          </li>
        } @empty {
          <li class="py-3 text-sm text-color-secondary">{{ text('NONE') | translate }}</li>
        }
      </ul>
      @if (error()) {
        <small class="mt-2 block text-red-600" role="alert">{{ error() }}</small>
      }
    </section>
  `,
})
export class AccountPasskeysComponent implements OnInit {
  /** Hardware security keys (YubiKey) instead of the other passkeys. */
  securityKeys = input(false);
  /** Inside another card, without a frame of its own. */
  embedded = input(false);

  private service = inject(PasskeyService);
  private auth = inject(AuthService);
  private messages = inject(MessageService);
  private translate = inject(TranslateService);
  private language = inject(LanguageService);

  supported = this.service.supported();
  passkeys = signal<PasskeyInfo[]>([]);
  shown = computed(() => this.passkeys().filter(passkey => !!passkey.securityKey === this.securityKeys()));
  headingId = computed(() => this.securityKeys() ? 'security-keys-heading' : 'passkeys-heading');
  adding = signal(false);
  renaming = signal<string | null>(null);
  busy = signal<string | null>(null);
  error = signal<string | null>(null);
  newName = '';
  renameTo = '';
  private locale = computed(() => localeFor(this.language.currentLanguage()));

  ngOnInit() {
    this.load();
  }

  private load() {
    this.service.list().subscribe({next: passkeys => this.passkeys.set(passkeys)});
  }

  private t(key: string, params?: object): string {
    return this.translate.instant(key, params);
  }

  /** The translation key of a text, which differs for security keys. */
  text(part: 'HEADING' | 'INTRO' | 'ADD' | 'CREATE' | 'NONE' | 'ADDED_TOAST' | 'EXISTS'): string {
    const passkeyKeys = {HEADING: 'PASSKEYS_HEADING', INTRO: 'PASSKEYS_INTRO', ADD: 'PASSKEY_ADD', CREATE: 'PASSKEY_CREATE',
      NONE: 'NO_PASSKEYS', ADDED_TOAST: 'PASSKEY_ADDED_TOAST', EXISTS: 'PASSKEY_EXISTS'};
    return `APP.SECURITY.${this.securityKeys() ? 'KEYS_' + part : passkeyKeys[part]}`;
  }

  /** How a security key connects, such as USB or NFC. */
  keyTransports(passkey: PasskeyInfo): string[] {
    return this.securityKeys() ? passkey.transports.filter(transport => ['usb', 'nfc', 'ble'].includes(transport)) : [];
  }

  day(iso: string): string {
    return new Date(iso).toLocaleDateString(this.locale(), {day: 'numeric', month: 'short', year: 'numeric'});
  }

  /** Suggests the device's name, such as "Chrome · Windows", which the person can change. */
  startAdding() {
    const {browser, system} = describeUserAgent(navigator.userAgent);
    this.newName = this.securityKeys()
      ? `YubiKey ${this.shown().length + 1}`
      : (system ? `${browser} · ${system}` : browser).slice(0, 60);
    this.error.set(null);
    this.adding.set(true);
  }

  add() {
    if (!this.newName.trim()) return;
    this.busy.set('add');
    this.error.set(null);
    this.service.add(this.newName.trim(), this.securityKeys()).subscribe({
      next: () => {
        this.busy.set(null);
        this.adding.set(false);
        this.messages.add({severity: 'success', summary: this.t(this.text('ADDED_TOAST'))});
        this.load();
        this.auth.fetchCurrentUser().subscribe();
      },
      error: error => {
        this.busy.set(null);
        if (passkeyCancelled(error)) return;
        this.error.set(error?.error?.message ?? (error instanceof DOMException && error.name === 'InvalidStateError'
          ? this.t(this.text('EXISTS')) : this.t('APP.SECURITY.PASSKEY_FAILED')));
      }
    });
  }

  startRenaming(passkey: PasskeyInfo) {
    this.renameTo = passkey.name;
    this.renaming.set(passkey.id);
  }

  rename(passkey: PasskeyInfo) {
    if (!this.renameTo.trim()) return;
    this.service.rename(passkey.id, this.renameTo.trim()).subscribe({
      next: () => {
        this.renaming.set(null);
        this.load();
      },
      error: error => this.error.set(error?.error?.message ?? this.t('APP.SECURITY.PASSKEY_FAILED')),
    });
  }

  remove(passkey: PasskeyInfo) {
    if (!confirm(this.t('APP.SECURITY.PASSKEY_REMOVE_CONFIRM', {name: passkey.name}))) return;
    this.busy.set(passkey.id);
    this.error.set(null);
    this.service.remove(passkey.id).subscribe({
      next: () => {
        this.busy.set(null);
        this.load();
        this.auth.fetchCurrentUser().subscribe();
      },
      error: error => {
        this.busy.set(null);
        this.error.set(error?.error?.message ?? this.t('APP.SECURITY.PASSKEY_FAILED'));
      }
    });
  }
}
