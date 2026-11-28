import {Component, computed, inject, OnInit, signal} from '@angular/core';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {MessageService} from 'primeng/api';
import {AuthService} from '../../core/services/auth/auth.service';
import {
  AccountSecurityService,
  AccountSession,
  AuditEvent,
  describeUserAgent
} from '../../core/services/security/account-security.service';
import {LanguageService} from '../../core/services/language.service';
import {localeFor} from '../../core/i18n/widget-text';

/** The devices signed in to this account, and its recent sign-ins and security changes. */
@Component({
  selector: 'app-account-sessions',
  standalone: true,
  imports: [TranslatePipe, ButtonModule],
  template: `
    <section class="rounded-lg border border-gray-200 bg-white p-4 md:p-6" aria-labelledby="sessions-heading">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="sessions-heading" class="m-0 text-xl font-bold">{{ 'APP.SECURITY.SESSIONS_HEADING' | translate }}</h2>
          <p class="m-0 mt-1 text-sm text-color-secondary">{{ 'APP.SECURITY.SESSIONS_INTRO' | translate }}</p>
        </div>
        @if (otherSessions() > 0) {
          <p-button [label]="'APP.SECURITY.END_OTHERS' | translate" icon="pi pi-sign-out" size="small" severity="danger" [outlined]="true"
                    [loading]="busy() === 'others'" (onClick)="endOthers()"/>
        }
      </div>
      <ul class="m-0 flex list-none flex-col divide-y divide-gray-100 p-0">
        @for (session of shownSessions(); track session.id) {
          <li class="flex flex-wrap items-center gap-3 py-3">
            <i class="pi text-xl text-gray-500" [class]="isPhone(session) ? 'pi-mobile' : 'pi-desktop'" aria-hidden="true"></i>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2 font-semibold">
                {{ device(session) }}
                @if (session.current) {
                  <span class="rounded bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-700">{{ 'APP.SECURITY.THIS_DEVICE' | translate }}</span>
                }
              </div>
              <div class="text-sm text-color-secondary">
                {{ session.ipAddress ?? '?' }} ·
                {{ 'APP.SECURITY.LAST_ACTIVE' | translate }} {{ when(session.lastUsedAt, true) }} ·
                {{ 'APP.SECURITY.SIGNED_IN' | translate }} {{ day(session.createdAt) }}
              </div>
            </div>
            <p-button [label]="(session.current ? 'APP.SECURITY.SIGN_OUT_HERE' : 'APP.SECURITY.END_SESSION') | translate" size="small"
                      severity="secondary" [outlined]="true" [loading]="busy() === session.id" (onClick)="end(session)"
                      [ariaLabel]="('APP.SECURITY.END_SESSION' | translate) + ': ' + device(session)"/>
          </li>
        } @empty {
          <li class="py-3 text-sm text-color-secondary">{{ 'APP.SECURITY.NO_SESSIONS' | translate }}</li>
        }
      </ul>
      @if (sessions().length > shownSessions().length) {
        <p-button [label]="'APP.SECURITY.SHOW_ALL_SESSIONS' | translate: {count: sessions().length}" severity="secondary" [text]="true"
                  size="small" (onClick)="showAll.set(true)"/>
      }
    </section>

    <section class="rounded-lg border border-gray-200 bg-white p-4 md:p-6" aria-labelledby="events-heading">
      <h2 id="events-heading" class="m-0 text-xl font-bold">{{ 'APP.SECURITY.EVENTS_HEADING' | translate }}</h2>
      <p class="m-0 mb-3 mt-1 text-sm text-color-secondary">{{ 'APP.SECURITY.EVENTS_INTRO' | translate }}</p>
      <ul class="m-0 flex list-none flex-col divide-y divide-gray-100 p-0">
        @for (event of events(); track event.id) {
          <li class="flex flex-wrap items-center gap-3 py-2 text-sm">
            <i class="pi" [class]="event.success ? 'pi-check-circle text-green-600' : 'pi-times-circle text-red-600'"
               [attr.aria-label]="(event.success ? 'APP.AUDIT.SUCCESS' : 'APP.AUDIT.FAILED') | translate"></i>
            <span class="min-w-0 flex-1 font-medium">{{ 'APP.AUDIT.ACTIONS.' + event.action | translate }}</span>
            <span class="text-color-secondary">{{ deviceOf(event.userAgent) }} · {{ event.ipAddress ?? '?' }}</span>
            <span class="whitespace-nowrap text-color-secondary">{{ when(event.createdAt, false) }}</span>
          </li>
        } @empty {
          <li class="py-3 text-sm text-color-secondary">{{ 'APP.SECURITY.NO_EVENTS' | translate }}</li>
        }
      </ul>
    </section>
  `,
  host: {class: 'flex flex-col gap-4'},
})
export class AccountSessionsComponent implements OnInit {
  private security = inject(AccountSecurityService);
  private auth = inject(AuthService);
  private messages = inject(MessageService);
  private translate = inject(TranslateService);
  private language = inject(LanguageService);

  sessions = signal<AccountSession[]>([]);
  events = signal<AuditEvent[]>([]);
  busy = signal<string | null>(null);
  showAll = signal(false);
  /** The current device first, then the most recently used ones. */
  shownSessions = computed(() => {
    const sorted = [...this.sessions()].sort((a, b) => Number(b.current) - Number(a.current));
    return this.showAll() ? sorted : sorted.slice(0, 5);
  });
  otherSessions = computed(() => this.sessions().filter(session => !session.current).length);
  locale = computed(() => localeFor(this.language.currentLanguage()));

  ngOnInit() {
    this.load();
  }

  load() {
    this.security.sessions().subscribe({next: sessions => this.sessions.set(sessions)});
    this.security.securityEvents(20).subscribe({next: events => this.events.set(events)});
  }

  /** "14 Nov 2026, 10:42" or "14 lis 2026, 10:42", in the language of the app. */
  when(iso: string, withYear: boolean): string {
    return new Date(iso).toLocaleString(this.locale(), {day: 'numeric', month: 'short', year: withYear ? 'numeric' : undefined, hour: '2-digit', minute: '2-digit'});
  }

  day(iso: string): string {
    return new Date(iso).toLocaleDateString(this.locale(), {day: 'numeric', month: 'short', year: 'numeric'});
  }

  device(session: AccountSession): string {
    return this.deviceOf(session.userAgent);
  }

  deviceOf(userAgent: string | null): string {
    const {browser, system} = describeUserAgent(userAgent);
    return system ? `${browser} · ${system}` : browser;
  }

  isPhone(session: AccountSession): boolean {
    return /Android|iPhone|iPad|Mobile/.test(session.userAgent ?? '');
  }

  end(session: AccountSession) {
    this.busy.set(session.id);
    this.security.endSession(session.id).subscribe({
      next: () => {
        this.busy.set(null);
        if (session.current) {
          this.auth.logout();
          return;
        }
        this.messages.add({severity: 'success', summary: this.translate.instant('APP.SECURITY.SESSION_ENDED')});
        this.load();
      },
      error: () => this.busy.set(null),
    });
  }

  endOthers() {
    this.busy.set('others');
    this.security.endOtherSessions().subscribe({
      next: result => {
        this.busy.set(null);
        this.messages.add({severity: 'success', summary: this.translate.instant('APP.SECURITY.OTHERS_ENDED', {count: result.ended})});
        this.load();
      },
      error: () => this.busy.set(null),
    });
  }
}
