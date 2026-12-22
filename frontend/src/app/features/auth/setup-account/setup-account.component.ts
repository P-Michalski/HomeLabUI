import {BrandLogoComponent} from '../../../shared/components/brand-logo/brand-logo.component';
import {Component, inject, OnInit, signal} from '@angular/core';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {Router} from '@angular/router';
import {CardModule} from 'primeng/card';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {PasswordModule} from 'primeng/password';
import {MessageModule} from 'primeng/message';
import {FloatLabelModule} from 'primeng/floatlabel';
import {TranslatePipe} from '@ngx-translate/core';
import {AuthService} from '../../../core/services/auth/auth.service';
import {UserResponse} from '../../../core/models/user/user.model';
import {passwordMatchValidator} from '../../../shared/validators/password-match.validator';
import {LanguagePickerComponent} from '../../../shared/components/language-picker/language-picker.component';

/** The documented first-start credentials; the server refuses them too, this only gives an earlier hint. */
const DEFAULT_USERNAME = 'admin';
const DEFAULT_EMAIL = 'admin@homelabui.local';

/** What the server's refusal says, as a translation key. */
function errorKey(message: string): string {
  if (message.includes('login other than')) return 'AUTH.SETUP.ERR_DEFAULT_USERNAME';
  if (message.includes('own e-mail')) return 'AUTH.SETUP.ERR_DEFAULT_EMAIL';
  if (message.includes('password other than')) return 'AUTH.SETUP.ERR_DEFAULT_PASSWORD';
  if (message.includes('Username is already')) return 'AUTH.SETUP.ERR_USERNAME_TAKEN';
  if (message.includes('Email is already')) return 'AUTH.SETUP.ERR_EMAIL_TAKEN';
  return 'COMMON.ERRORS.GENERIC_ERROR';
}

/**
 * First sign-in of the built-in administrator: its login, e-mail and password are the same on every installation,
 * so they are replaced before the app does anything else. The server allows nothing else until then.
 */
@Component({
  selector: 'app-setup-account',
  standalone: true,
  imports: [BrandLogoComponent, ReactiveFormsModule, CardModule, ButtonModule, InputTextModule, PasswordModule, MessageModule,
    FloatLabelModule, TranslatePipe, LanguagePickerComponent],
  template: `
    <div class="fixed top-4 right-4 z-50">
      <app-language-picker></app-language-picker>
    </div>
    <div class="min-h-screen flex flex-col items-center justify-center gap-6 bg-surface-50 dark:bg-surface-950 p-4">
      <app-brand-logo variant="stacked" class="w-40 sm:w-44" alt="HomeLabUI"/>
      <p-card class="w-full max-w-md shadow-xl" [header]="'AUTH.SETUP.HEADER' | translate">
        <p class="m-0 mb-4 text-sm text-surface-600 dark:text-surface-400">{{ 'AUTH.SETUP.INTRO' | translate }}</p>

        @if (errorMessage()) {
          <p-message severity="error" [text]="errorMessage()! | translate" styleClass="w-full mb-4 block"></p-message>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-5">
          <p-floatlabel variant="on" class="w-full">
            <input pInputText id="setup-username" formControlName="username" autocomplete="username" class="w-full"/>
            <label for="setup-username">{{ 'AUTH.SETUP.USERNAME' | translate }}</label>
          </p-floatlabel>

          <p-floatlabel variant="on" class="w-full">
            <input pInputText id="setup-email" type="email" formControlName="email" autocomplete="email" class="w-full"/>
            <label for="setup-email">{{ 'AUTH.SETUP.EMAIL' | translate }}</label>
          </p-floatlabel>

          <div class="flex flex-col gap-1">
            <p-floatlabel variant="on" class="w-full">
              <p-password id="setup-password" formControlName="password" [toggleMask]="true" [feedback]="false"
                          autocomplete="new-password" styleClass="w-full" inputStyleClass="w-full"></p-password>
              <label for="setup-password">{{ 'AUTH.SETUP.PASSWORD' | translate }}</label>
            </p-floatlabel>
            <small class="text-surface-500">{{ 'AUTH.SETUP.PASSWORD_RULES' | translate }}</small>
          </div>

          <div class="flex flex-col gap-1">
            <p-floatlabel variant="on" class="w-full">
              <p-password id="setup-confirm" formControlName="confirmPassword" [toggleMask]="true" [feedback]="false"
                          autocomplete="new-password" styleClass="w-full" inputStyleClass="w-full"></p-password>
              <label for="setup-confirm">{{ 'AUTH.SETUP.CONFIRM' | translate }}</label>
            </p-floatlabel>
            @if (form.hasError('passwordsMismatch') && form.get('confirmPassword')?.touched) {
              <small class="text-red-500">{{ 'AUTH.SETUP.MISMATCH' | translate }}</small>
            }
          </div>

          <p-button type="submit" [label]="'AUTH.SETUP.SUBMIT' | translate" [loading]="saving()" [disabled]="form.invalid"
                    styleClass="w-full"></p-button>
          <p-button [label]="'AUTH.SETUP.LOGOUT' | translate" icon="pi pi-sign-out" severity="secondary" [text]="true"
                    styleClass="w-full" (onClick)="auth.logout()"></p-button>
        </form>
      </p-card>
    </div>
  `,
})
export class SetupAccountComponent implements OnInit {
  private fb = inject(FormBuilder);
  public auth = inject(AuthService);
  private router = inject(Router);

  saving = signal(false);
  errorMessage = signal<string | null>(null);

  form = this.fb.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(50)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [
      Validators.required,
      Validators.minLength(8),
      Validators.pattern(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/),
    ]],
    confirmPassword: ['', [Validators.required]],
  }, {validators: passwordMatchValidator('password', 'confirmPassword')});

  ngOnInit() {
    const user = this.auth.currentUser();
    const check = user ? Promise.resolve(user) : new Promise(resolve => this.auth.fetchCurrentUser().subscribe({next: resolve, error: () => resolve(null)}));
    check.then(current => {
      // Accounts with their own credentials have nothing to do here.
      if (current && !(current as UserResponse).credentialsChangeRequired) {
        this.router.navigate(['/dashboard']);
      }
    });
  }

  submit() {
    if (this.form.invalid) return;
    const {username, email, password} = this.form.getRawValue();
    if (username!.trim().toLowerCase() === DEFAULT_USERNAME) {
      this.errorMessage.set('AUTH.SETUP.ERR_DEFAULT_USERNAME');
      return;
    }
    if (email!.trim().toLowerCase() === DEFAULT_EMAIL) {
      this.errorMessage.set('AUTH.SETUP.ERR_DEFAULT_EMAIL');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set(null);
    this.auth.replaceInitialCredentials({username: username!.trim(), email: email!.trim(), password: password!}).subscribe({
      next: user => {
        this.saving.set(false);
        this.router.navigate([user?.twoStepSetupRequired ? '/security' : '/dashboard']);
      },
      error: error => {
        this.saving.set(false);
        this.errorMessage.set(errorKey(error?.error?.message ?? ''));
      },
    });
  }
}
