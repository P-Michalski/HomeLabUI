import {ActivatedRoute} from '@angular/router';
import {HttpClient} from '@angular/common/http';
import {environment} from '../../../../environments/environment';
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

type LoginStep = 'LOGIN' | 'MFA' | 'FORGOT_PASSWORD';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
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
    HapticDirective
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent implements OnInit {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);
  private haptics = inject(HapticsService);

  public currentStep = signal<LoginStep>('LOGIN');
  public isLoading = signal(false);
  public errorMessage = signal<string | null>(null);
  public successMessage = signal<string | null>(null);

  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);
  /** False when the server does not accept new accounts. */
  public registrationEnabled = signal(true);

  ngOnInit() {
    const oauthErrors: Record<string, string> = {
      oauth_failed: 'AUTH.LOGIN.ERR_OAUTH_FAILED',
      oauth_account_exists: 'AUTH.LOGIN.ERR_OAUTH_ACCOUNT_EXISTS',
      registration_closed: 'AUTH.LOGIN.ERR_REGISTRATION_CLOSED',
    };
    const error = this.route.snapshot.queryParamMap.get('error');
    if (error && oauthErrors[error]) this.errorMessage.set(oauthErrors[error]);
    this.http.get<{registrationEnabled: boolean}>(`${environment.apiUrl}/auth/config`)
      .subscribe({next: config => this.registrationEnabled.set(config.registrationEnabled), error: () => undefined});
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

        this.router.navigate(['/dashboard']);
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

  public loginWithGithub() {
    window.location.href = `${environment.backendUrl}/oauth2/authorization/github`;
  }

  public loginWithGoogle() {
    window.location.href = `${environment.backendUrl}/oauth2/authorization/google`;
  }
}
