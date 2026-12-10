import {BrandLogoComponent} from '../../../shared/components/brand-logo/brand-logo.component';
import {Component, inject, OnInit, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {CardModule} from 'primeng/card';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {PasswordModule} from 'primeng/password';
import {AuthService} from '../../../core/services/auth/auth.service';
import {Router, RouterModule} from '@angular/router';
import {DividerModule} from 'primeng/divider';
import {MessageModule} from 'primeng/message';
import {InputOtpModule} from 'primeng/inputotp';
import {FloatLabelModule} from 'primeng/floatlabel';
import {LanguagePickerComponent} from '../../../shared/components/language-picker/language-picker.component';
import {TranslateModule} from '@ngx-translate/core';
import {HapticDirective} from '../../../shared/directives/haptic.directive';
import {HapticsService} from '../../../core/services/haptics.service';
import {passkeyCancelled, PasskeyService} from '../../../core/services/auth/passkey.service';
import {PwaService} from '../../../core/services/pwa/pwa.service';
import {PwaInstallButtonComponent} from '../../../shared/components/pwa/pwa-install-button.component';

type LoginStep = 'LOGIN' | 'MFA' | 'FORGOT_PASSWORD';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [BrandLogoComponent, 
    CommonModule,
    ReactiveFormsModule,
    CardModule,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    DividerModule,
    MessageModule,
    InputOtpModule,
    RouterModule,
    FloatLabelModule,
    LanguagePickerComponent,
    TranslateModule,
    HapticDirective,
    PwaInstallButtonComponent
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent implements OnInit {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);
  private haptics = inject(HapticsService);
  private passkeys = inject(PasskeyService);
  /** On a phone or tablet without the app, the form offers to install it (PWA). */
  public pwa = inject(PwaService);

  /** Passkeys need a browser that supports them and a secure address (HTTPS or localhost). */
  public passkeySupported = this.passkeys.supported();
  public passkeyLoading = signal(false);
  public securityKeyLoading = signal(false);

  public currentStep = signal<LoginStep>('LOGIN');
  public isLoading = signal(false);
  public errorMessage = signal<string | null>(null);
  public successMessage = signal<string | null>(null);

  /** Shown only when the server can send the reset link by e-mail. */
  public passwordResetByEmail = signal(false);

  ngOnInit() {
    // "Forgot password" only works when an administrator set up the mail server.
    this.authService.features().subscribe(features => this.passwordResetByEmail.set(features.passwordResetByEmail));
    this.mfaForm.get('mfaCode')?.valueChanges.subscribe(value => {
      this.haptics.soft();
      if (value && value.toString().length === 6) {
        setTimeout(() => {
          if (this.mfaForm.valid && !this.isLoading()) {
            this.onSubmit();
          }
        }, 100);
      }
    });
  }

  public loginForm = this.fb.group({
    login: ['', [Validators.required]],
    password: ['', [Validators.required]]
  });

  public mfaForm = this.fb.group({
    mfaCode: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(6)]],
    backupCode: ['']
  });

  /** Someone without the phone can sign in with one of the backup codes instead. */
  public useBackupCode = signal(false);

  toggleBackupCode() {
    this.useBackupCode.update(value => !value);
    this.errorMessage.set(null);
  }

  public forgotPasswordForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]]
  })

  onSubmit() {
    if (this.currentStep() === 'MFA' && (this.useBackupCode() ? !this.mfaForm.value.backupCode?.trim() : this.mfaForm.controls.mfaCode.invalid)) return;
    if (this.currentStep() === 'LOGIN' && this.loginForm.invalid) return;

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const payload = {
      login: this.loginForm.value.login!,
      password: this.loginForm.value.password!,
      mfaCode: this.currentStep() !== 'MFA' ? undefined
        : this.useBackupCode() ? this.mfaForm.value.backupCode!.trim() : this.mfaForm.value.mfaCode!
    };

    this.authService.login(payload).subscribe({
      next: (response) => {
        this.isLoading.set(false);
        this.haptics.soft();

        if (response.mfaRequired) {
          this.currentStep.set('MFA');
          return;
        }

        this.afterSignIn();
      },
      error: (error) => {
        this.isLoading.set(false);
        if (error.status === 401 || error.status === 403) {
          this.haptics.error();
          this.errorMessage.set('AUTH.LOGIN.ERRORS.INVALID_CREDENTIALS');
        } else {
          this.haptics.error();
          this.errorMessage.set('COMMON.ERRORS.GENERIC_ERROR');
        }
      }
    });
  }

  /**
   * The built-in administrator with the first-start credentials replaces them first; an account whose administrator
   * requires two-step login, and which has none yet, goes to set it up first.
   */
  private afterSignIn() {
    const user = this.authService.currentUser();
    this.router.navigate([user?.credentialsChangeRequired ? '/setup-account' : user?.twoStepSetupRequired ? '/security' : '/dashboard']);
  }

  /** Signs in with a passkey, or with securityKey with a hardware key such as a YubiKey. */
  public signInWithPasskey(securityKey = false) {
    const loading = securityKey ? this.securityKeyLoading : this.passkeyLoading;
    loading.set(true);
    this.errorMessage.set(null);
    this.passkeys.signIn(securityKey).subscribe({
      next: () => {
        loading.set(false);
        this.haptics.success();
        this.afterSignIn();
      },
      error: error => {
        loading.set(false);
        if (passkeyCancelled(error)) return;
        this.haptics.error();
        this.errorMessage.set(error?.status === 429 ? 'COMMON.ERRORS.GENERIC_ERROR' : 'AUTH.LOGIN.ERR_PASSKEY');
      }
    });
  }

  public onForgotPasswordSubmit() {
    if (this.forgotPasswordForm.invalid) return;

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.authService.requestPasswordReset({email: this.forgotPasswordForm.value.email!}).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.haptics.success();
        this.successMessage.set('AUTH.FORGOT.SUCCESS_MSG');
        this.forgotPasswordForm.reset();
      },
      error: (error) => {
        this.isLoading.set(false);
        this.haptics.error();
        this.errorMessage.set('COMMON.ERRORS.GENERIC_ERROR');
      }
    })
  }

  public goToLogin() {
    this.currentStep.set('LOGIN');
    this.errorMessage.set(null);
    this.successMessage.set(null);
  }

  public goToForgotPassword() {
    this.currentStep.set('FORGOT_PASSWORD');
    this.errorMessage.set(null);
    this.successMessage.set(null);
  }

}
