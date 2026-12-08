import {Component, computed, inject} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {NotificationSettingsComponent} from './notification-settings.component';
import {MailSettingsComponent} from './mail-settings.component';
import {AuthService} from '../../core/services/auth/auth.service';

/** Where and when problems are sent: reached from the account menu and from the bell. */
@Component({
  selector: 'app-notifications-page',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ButtonModule, UserMenuComponent, NotificationSettingsComponent, MailSettingsComponent],
  template: `
    <div class="hl-page min-h-screen bg-gray-100 p-4 pb-16 md:p-8">
      <div class="mx-auto flex max-w-4xl flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 class="m-0 text-2xl font-bold text-color">{{ 'APP.NOTIFY.TITLE' | translate }}</h1>
            <p class="m-0 mt-1 text-sm text-color-secondary">{{ 'APP.NOTIFY.INTRO' | translate }}</p>
          </div>
          <div class="flex items-center gap-2">
            <p-button [label]="'APP.MENU.PROBLEM_LOG' | translate" icon="pi pi-bell" severity="secondary" [text]="true" routerLink="/problems"/>
            <p-button [label]="'APP.APPEARANCE.BACK' | translate" icon="pi pi-arrow-left" severity="secondary" routerLink="/dashboard"/>
            <app-user-menu></app-user-menu>
          </div>
        </div>
        <app-notification-settings></app-notification-settings>
        @if (isAdmin()) {
          <!-- The mail server is shared by the whole installation, so only administrators set it. -->
          <app-mail-settings></app-mail-settings>
        }
      </div>
    </div>
  `,
})
export class NotificationsPageComponent {
  private auth = inject(AuthService);
  readonly isAdmin = computed(() => this.auth.currentUser()?.role === 'ADMIN');
}
