import {environment} from '../../../../environments/environment';
import {Component, inject, OnInit, signal} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {CommonModule} from '@angular/common';
import {ActivatedRoute, Router, RouterModule} from '@angular/router';
import {CardModule} from 'primeng/card';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {PasswordModule} from 'primeng/password';
import {DividerModule} from 'primeng/divider';
import {MessageModule} from 'primeng/message';
import {AuthService} from '../../../core/services/auth/auth.service';
import {passwordMatchValidator} from '../../../shared/validators/password-match.validator';
import {LanguagePickerComponent} from '../../../shared/components/language-picker/language-picker.component';
import {FloatLabelModule} from 'primeng/floatlabel';
import {TranslateModule} from '@ngx-translate/core';
import {InvitationInfo, UserAdminService} from '../../../core/services/user/user-admin.service';
import {widgetLocale} from '../../../core/i18n/widget-text';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    CardModule,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    DividerModule,
    MessageModule,
    LanguagePickerComponent,
    FloatLabelModule,
    TranslateModule
  ],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
})
/**
 * Sign-up from an invitation link (/register?invite=...). Without a working invitation the page only explains that
 * an administrator makes accounts; with one, it signs up with a password or with GitHub or Google.
 */
export class RegisterComponent implements OnInit {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  public router = inject(Router);
  private route = inject(ActivatedRoute);
  private invitations = inject(UserAdminService);

  /** checking, no invitation in the address, a link that does not work, or a usable invitation. */
  /** Only the providers the server has set up get a button. */
  public providers = toSignal(this.authService.signInProviders, {initialValue: [] as string[]});
  public state = signal<'checking' | 'none' | 'invalid' | 'ready'>('checking');
  public invitation = signal<InvitationInfo | null>(null);
  private token: string | null = null;

  public isLoading = signal(false);
  public errorMessage = signal<string | null>(null);
  public successMessage = signal<string | null>(null);

  public registerForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    username: ['', [
      Validators.required,
      Validators.minLength(3),
      Validators.maxLength(50)
    ]],
    password: ['', [
      Validators.required,
      Validators.minLength(8),
      Validators.pattern(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
    ]],
    confirmPassword: ['', [Validators.required]]
  }, {
    validators: passwordMatchValidator('password', 'confirmPassword')
  });

  ngOnInit() {
    this.token = this.route.snapshot.queryParamMap.get('invite');
    if (!this.token) {
      this.state.set('none');
      return;
    }
    this.invitations.describeInvitation(this.token).subscribe({
      next: info => {
        this.invitation.set(info);
        if (info.email) {
          this.registerForm.patchValue({email: info.email});
          this.registerForm.get('email')?.disable();
        }
        this.state.set('ready');
      },
      error: () => this.state.set('invalid'),
    });
  }

  expires(): string {
    const info = this.invitation();
    return info ? new Date(info.expiresAt).toLocaleString(widgetLocale(), {dateStyle: 'medium', timeStyle: 'short'}) : '';
  }

  public onSubmit() {
    if (this.registerForm.invalid) return;

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    const payload = {
      email: this.registerForm.getRawValue().email!,
      username: this.registerForm.value.username!,
      password: this.registerForm.value.password!,
      invitationToken: this.token!
    }

    this.authService.register(payload).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/dashboard']);
      },
      error: (error) => {
        this.isLoading.set(false);
        const message: string = error.error?.message ?? '';
        if (message.includes('invitation')) {
          this.errorMessage.set(message.includes('another e-mail') ? 'AUTH.REGISTER.ERRORS.INVITATION_EMAIL' : 'AUTH.REGISTER.INVALID_INVITATION');
        } else if (error.status === 400 || error.status === 409) {
          this.errorMessage.set('AUTH.REGISTER.ERRORS.EMAIL_IN_USE');
        } else {
          this.errorMessage.set('COMMON.ERRORS.GENERIC_ERROR');
        }
      }
    });
  }

  /** The invitation goes into a short cookie first, so the provider's sign-in can make the account with it. */
  private signUpWith(provider: 'github' | 'google') {
    if (!this.token) return;
    this.isLoading.set(true);
    this.invitations.startProviderSignUp(this.token).subscribe({
      next: () => window.location.href = `${environment.backendUrl}/oauth2/authorization/${provider}`,
      error: () => {
        this.isLoading.set(false);
        this.state.set('invalid');
      },
    });
  }

  public loginWithGithub() {
    this.signUpWith('github');
  }

  public loginWithGoogle() {
    this.signUpWith('google');
  }
}
