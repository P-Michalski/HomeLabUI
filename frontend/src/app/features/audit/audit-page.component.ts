import {Component, computed, inject, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {
  AccountSecurityService,
  AUDIT_CATEGORIES,
  AuditCategory,
  AuditEvent,
  describeUserAgent
} from '../../core/services/security/account-security.service';
import {LanguageService} from '../../core/services/language.service';
import {localeFor} from '../../core/i18n/widget-text';

const PAGE_SIZE = 50;

/** The audit log for administrators: who signed in, changed what, or ran which action, with filters. */
@Component({
  selector: 'app-audit-page',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe, ButtonModule, UserMenuComponent],
  template: `
    <div class="hl-page min-h-screen bg-gray-100 p-4 pb-16 md:p-8">
      <div class="mx-auto flex max-w-6xl flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 class="m-0 text-2xl font-bold text-color">{{ 'APP.AUDIT.TITLE' | translate }}</h1>
            <p class="m-0 mt-1 text-sm text-color-secondary">{{ 'APP.AUDIT.INTRO' | translate }}</p>
          </div>
          <div class="flex items-center gap-2">
            <p-button [label]="'APP.APPEARANCE.BACK' | translate" icon="pi pi-arrow-left" severity="secondary" routerLink="/dashboard"/>
            <app-user-menu></app-user-menu>
          </div>
        </div>

        <form class="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-4" (ngSubmit)="search(0)" role="search">
          <label class="flex flex-col gap-1 text-sm font-semibold">
            {{ 'APP.AUDIT.USER' | translate }}
            <input name="user" [(ngModel)]="user" class="rounded border border-gray-300 px-2 py-1.5 font-normal" autocomplete="off"/>
          </label>
          <label class="flex flex-col gap-1 text-sm font-semibold">
            {{ 'APP.AUDIT.CATEGORY' | translate }}
            <select name="category" [(ngModel)]="category" class="rounded border border-gray-300 bg-white px-2 py-1.5 font-normal">
              <option [ngValue]="null">{{ 'APP.AUDIT.ALL' | translate }}</option>
              @for (option of categories; track option) {
                <option [ngValue]="option">{{ 'APP.AUDIT.CATEGORIES.' + option | translate }}</option>
              }
            </select>
          </label>
          <label class="flex flex-col gap-1 text-sm font-semibold">
            {{ 'APP.AUDIT.RESULT' | translate }}
            <select name="success" [(ngModel)]="success" class="rounded border border-gray-300 bg-white px-2 py-1.5 font-normal">
              <option [ngValue]="null">{{ 'APP.AUDIT.ALL' | translate }}</option>
              <option [ngValue]="true">{{ 'APP.AUDIT.SUCCESS' | translate }}</option>
              <option [ngValue]="false">{{ 'APP.AUDIT.FAILED' | translate }}</option>
            </select>
          </label>
          <label class="flex flex-col gap-1 text-sm font-semibold">
            {{ 'APP.AUDIT.FROM' | translate }}
            <input type="date" name="from" [(ngModel)]="from" class="rounded border border-gray-300 px-2 py-1.5 font-normal"/>
          </label>
          <label class="flex flex-col gap-1 text-sm font-semibold">
            {{ 'APP.AUDIT.TO' | translate }}
            <input type="date" name="to" [(ngModel)]="to" class="rounded border border-gray-300 px-2 py-1.5 font-normal"/>
          </label>
          <p-button type="submit" [label]="'APP.AUDIT.SEARCH' | translate" icon="pi pi-search" [loading]="loading()"/>
          <p-button [label]="'APP.AUDIT.CLEAR' | translate" severity="secondary" [text]="true" (onClick)="clear()"/>
        </form>

        <div class="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table class="w-full border-collapse text-left text-sm">
            <caption class="sr-only">{{ 'APP.AUDIT.TITLE' | translate }}</caption>
            <thead class="bg-gray-50 text-xs uppercase text-color-secondary">
              <tr>
                <th scope="col" class="px-3 py-2">{{ 'APP.AUDIT.WHEN' | translate }}</th>
                <th scope="col" class="px-3 py-2">{{ 'APP.AUDIT.USER' | translate }}</th>
                <th scope="col" class="px-3 py-2">{{ 'APP.AUDIT.WHAT' | translate }}</th>
                <th scope="col" class="px-3 py-2">{{ 'APP.AUDIT.TARGET' | translate }}</th>
                <th scope="col" class="px-3 py-2">{{ 'APP.AUDIT.FROM_WHERE' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (event of events(); track event.id) {
                <tr class="border-t border-gray-100 align-top">
                  <td class="whitespace-nowrap px-3 py-2 text-color-secondary">{{ when(event.createdAt) }}</td>
                  <td class="px-3 py-2 font-medium">{{ event.username ?? '—' }}</td>
                  <td class="px-3 py-2">
                    <span class="flex items-center gap-2">
                      <i class="pi text-xs" [class]="event.success ? 'pi-check-circle text-green-600' : 'pi-times-circle text-red-600'"
                         [attr.aria-label]="(event.success ? 'APP.AUDIT.SUCCESS' : 'APP.AUDIT.FAILED') | translate"></i>
                      {{ 'APP.AUDIT.ACTIONS.' + event.action | translate }}
                    </span>
                    @if (event.details) {
                      <span class="block break-words text-xs text-color-secondary">{{ event.details }}</span>
                    }
                  </td>
                  <td class="break-words px-3 py-2">{{ event.target ?? '' }}</td>
                  <td class="px-3 py-2 text-color-secondary">
                    {{ event.ipAddress ?? '' }}
                    <span class="block text-xs">{{ device(event) }}</span>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="px-3 py-6 text-center text-color-secondary">{{ (loading() ? 'APP.AUDIT.LOADING' : 'APP.AUDIT.EMPTY') | translate }}</td></tr>
              }
            </tbody>
          </table>
        </div>

        <div class="flex items-center justify-between text-sm text-color-secondary">
          <span>{{ 'APP.AUDIT.SHOWING' | translate: {from: firstShown(), to: lastShown(), total: total()} }}</span>
          <div class="flex gap-2">
            <p-button icon="pi pi-chevron-left" severity="secondary" [text]="true" [disabled]="page() === 0 || loading()"
                      [ariaLabel]="'APP.AUDIT.PREVIOUS' | translate" (onClick)="search(page() - 1)"/>
            <p-button icon="pi pi-chevron-right" severity="secondary" [text]="true" [disabled]="lastShown() >= total() || loading()"
                      [ariaLabel]="'APP.AUDIT.NEXT' | translate" (onClick)="search(page() + 1)"/>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class AuditPageComponent implements OnInit {
  private security = inject(AccountSecurityService);
  private language = inject(LanguageService);

  readonly categories = AUDIT_CATEGORIES;
  user = '';
  category: AuditCategory | null = null;
  success: boolean | null = null;
  from = '';
  to = '';

  events = signal<AuditEvent[]>([]);
  total = signal(0);
  page = signal(0);
  loading = signal(false);
  firstShown = computed(() => this.total() === 0 ? 0 : this.page() * PAGE_SIZE + 1);
  lastShown = computed(() => this.page() * PAGE_SIZE + this.events().length);
  private locale = computed(() => localeFor(this.language.currentLanguage()));

  ngOnInit() {
    this.search(0);
  }

  search(page: number) {
    this.loading.set(true);
    // The "to" day is included, so the search ends at the start of the next day, in local time.
    const to = this.to ? new Date(new Date(`${this.to}T00:00:00`).getTime() + 86_400_000).toISOString() : null;
    const from = this.from ? new Date(`${this.from}T00:00:00`).toISOString() : null;
    this.security.auditLog({user: this.user, category: this.category, success: this.success, from, to}, page, PAGE_SIZE).subscribe({
      next: result => {
        this.events.set(result.items);
        this.total.set(result.total);
        this.page.set(result.page);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  clear() {
    this.user = '';
    this.category = null;
    this.success = null;
    this.from = '';
    this.to = '';
    this.search(0);
  }

  when(iso: string): string {
    return new Date(iso).toLocaleString(this.locale(), {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit'});
  }

  device(event: AuditEvent): string {
    if (!event.userAgent) return '';
    const {browser, system} = describeUserAgent(event.userAgent);
    return system ? `${browser} · ${system}` : browser;
  }
}
