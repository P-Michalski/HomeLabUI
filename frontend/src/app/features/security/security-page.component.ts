import {Component, inject} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {UserSecurityComponent} from '../../shared/components/user-security/user-security.component';
import {AccountSessionsComponent} from './account-sessions.component';
import {AccountPasskeysComponent} from './account-passkeys.component';
import {AuthService} from '../../core/services/auth/auth.service';

/** Everything about keeping the account safe: password, two-step login, security keys, passkeys, signed-in devices and recent events. */
@Component({
  selector: 'app-security-page',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ButtonModule, UserMenuComponent, UserSecurityComponent, AccountPasskeysComponent, AccountSessionsComponent],
  template: `
    <div class="hl-page min-h-screen bg-gray-100 p-4 pb-16 md:p-8">
      <div class="mx-auto flex max-w-4xl flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 class="m-0 text-2xl font-bold text-color">{{ 'APP.SECURITY.TITLE' | translate }}</h1>
            <p class="m-0 mt-1 text-sm text-color-secondary">{{ 'APP.SECURITY.INTRO' | translate }}</p>
          </div>
          <div class="flex items-center gap-2">
            <p-button [label]="'APP.APPEARANCE.BACK' | translate" icon="pi pi-arrow-left" severity="secondary" routerLink="/dashboard"/>
            <app-user-menu></app-user-menu>
          </div>
        </div>
        @if (user()?.twoStepSetupRequired) {
          <div class="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-900" role="alert" data-haptic-error="off" data-testid="two-step-required">
            <i class="pi pi-shield mt-0.5 text-xl" aria-hidden="true"></i>
            <div>
              <p class="m-0 font-semibold">{{ 'APP.SECURITY.TWO_STEP_REQUIRED' | translate }}</p>
              <p class="m-0 mt-1 text-sm">{{ 'APP.SECURITY.TWO_STEP_REQUIRED_TEXT' | translate }}</p>
            </div>
          </div>
        }
        <section class="rounded-lg border border-gray-200 bg-white p-4 md:p-6">
          <app-user-security></app-user-security>
          <hr class="my-8 border-surface-200 dark:border-surface-700"/>
          <!-- Hardware security keys (YubiKey) next to the password: they sign in on their own, with the key's PIN. -->
          <app-account-passkeys [securityKeys]="true" [embedded]="true"></app-account-passkeys>
        </section>
        <app-account-passkeys></app-account-passkeys>
        <app-account-sessions></app-account-sessions>
      </div>
    </div>
  `,
})
export class SecurityPageComponent {
  user = inject(AuthService).currentUser;
}
