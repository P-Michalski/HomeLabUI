import {Component, computed, inject, OnInit, signal} from '@angular/core';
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

/** The passkeys of the signed-in account: adding one, renaming and removing them. */
@Component({
  selector: 'app-account-passkeys',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, InputTextModule, FormsModule],
  template: `
    <section class="rounded-lg border border-gray-200 bg-white p-4 md:p-6" aria-labelledby="passkeys-heading">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0 flex-1">
          <h2 id="passkeys-heading" class="m-0 text-xl font-bold">{{ 'APP.SECURITY.PASSKEYS_HEADING' | translate }}</h2>
          <p class="m-0 mt-1 text-sm text-color-secondary">{{ 'APP.SECURITY.PASSKEYS_INTRO' | translate }}</p>
        </div>
        @if (supported && !adding()) {
          <p-button [label]="'APP.SECURITY.PASSKEY_ADD' | translate" icon="pi pi-plus" size="small" (onClick)="startAdding()"/>
        }
      </div>

      @if (!supported) {
        <p class="m-0 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{{ 'APP.SECURITY.PASSKEYS_UNSUPPORTED' | translate }}</p>
      }

      @if (adding()) {
        <form class="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-surface-200 p-3" (ngSubmit)="add()">
          <label class="flex min-w-0 flex-1 flex-col gap-1 text-sm font-semibold">
            {{ 'APP.SECURITY.PASSKEY_NAME' | translate }}
            <input pInputText name="name" [(ngModel)]="newName" maxlength="60" required class="w-full"/>
          </label>
          <p-button [label]="'APP.COMMON.CANCEL' | translate" severity="secondary" [text]="true" (onClick)="adding.set(false)"/>
          <p-button type="submit" [label]="'APP.SECURITY.PASSKEY_CREATE' | translate" icon="pi pi-key" [disabled]="!newName.trim()" [loading]="busy() === 'add'"/>
        </form>
      }

      <ul class="m-0 flex list-none flex-col divide-y divide-gray-100 p-0" data-testid="passkeys">
        @for (passkey of passkeys(); track passkey.id) {
          <li class="flex flex-wrap items-center gap-3 py-3">
            <i class="pi pi-key text-xl text-gray-500" aria-hidden="true"></i>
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
          <li class="py-3 text-sm text-color-secondary">{{ 'APP.SECURITY.NO_PASSKEYS' | translate }}</li>
        }
      </ul>
      @if (error()) {
        <small class="mt-2 block text-red-600" role="alert">{{ error() }}</small>
      }
    </section>
  `,
})
export class AccountPasskeysComponent implements OnInit {
  private service = inject(PasskeyService);
  private auth = inject(AuthService);
  private messages = inject(MessageService);
  private translate = inject(TranslateService);
  private language = inject(LanguageService);

  supported = this.service.supported();
  passkeys = signal<PasskeyInfo[]>([]);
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

  day(iso: string): string {
    return new Date(iso).toLocaleDateString(this.locale(), {day: 'numeric', month: 'short', year: 'numeric'});
  }

  /** Suggests the device's name, such as "Chrome · Windows", which the person can change. */
  startAdding() {
    const {browser, system} = describeUserAgent(navigator.userAgent);
    this.newName = (system ? `${browser} · ${system}` : browser).slice(0, 60);
    this.error.set(null);
    this.adding.set(true);
  }

  add() {
    if (!this.newName.trim()) return;
    this.busy.set('add');
    this.error.set(null);
    this.service.add(this.newName.trim()).subscribe({
      next: () => {
        this.busy.set(null);
        this.adding.set(false);
        this.messages.add({severity: 'success', summary: this.t('APP.SECURITY.PASSKEY_ADDED_TOAST')});
        this.load();
        this.auth.fetchCurrentUser().subscribe();
      },
      error: error => {
        this.busy.set(null);
        if (passkeyCancelled(error)) return;
        this.error.set(error?.error?.message ?? (error instanceof DOMException && error.name === 'InvalidStateError'
          ? this.t('APP.SECURITY.PASSKEY_EXISTS') : this.t('APP.SECURITY.PASSKEY_FAILED')));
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
