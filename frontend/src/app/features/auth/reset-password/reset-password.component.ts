import {BrandLogoComponent} from '../../../shared/components/brand-logo/brand-logo.component';
import {Component, inject, OnInit, signal} from '@angular/core';
import {AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators} from '@angular/forms';
import {CommonModule} from '@angular/common';
import {ActivatedRoute, Router, RouterModule} from '@angular/router';
import {CardModule} from 'primeng/card';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {PasswordModule} from 'primeng/password';
import {MessageModule} from 'primeng/message';
import {AuthService} from '../../../core/services/auth/auth.service';
import {passwordMatchValidator} from '../../../shared/validators/password-match.validator';
import {TranslatePipe} from '@ngx-translate/core';

@Component({
  selector: 'app-reset-password',
  imports: [BrandLogoComponent, 
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    CardModule,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    MessageModule,
    TranslatePipe
  ],
  standalone: true,
  templateUrl: './reset-password.component.html',
  styleUrl: './reset-password.component.scss',
})
export class ResetPasswordComponent implements OnInit {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  public isLoading = signal(false);
  public errorMessage = signal<string | null>(null);
  public successMessage = signal<string | null>(null);
  private token: string | null = null;
  /** A new account made by an administrator: the link sets the first password, not a new one. */
  public setup = signal(false);

  public resetPasswordForm = this.fb.group({
    newPassword: ['', [
      Validators.required,
      Validators.minLength(8),
      Validators.pattern(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
    ]],
    confirmPassword: ['', [Validators.required]]
  }, {validators: passwordMatchValidator('newPassword', 'confirmPassword')});

  ngOnInit() {
    this.route.queryParams.subscribe(params => {
      this.token = params['token'];
      this.setup.set(params['setup'] === '1');
      if (!this.token) {
        this.errorMessage.set('Invalid or expired token');
        this.resetPasswordForm.disable();
      }
    });
  }

  onSubmit() {
    if (this.resetPasswordForm.invalid || !this.token) return;

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.authService.resetPassword({
      token: this.token,
      newPassword: this.resetPasswordForm.value.newPassword!
    }).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.successMessage.set('Password reset successfully');
        this.resetPasswordForm.reset();

        setTimeout(() => {
          this.router.navigate(['/login']);
        }, 3000);
      },
      error: (error) => {
        this.isLoading.set(false);
        if (error.status === 400) {
          this.errorMessage.set(error.error?.message || 'Invalid or expired token');
        } else {
          this.errorMessage.set('An error occurred');
        }
      }
    });
  }
}
