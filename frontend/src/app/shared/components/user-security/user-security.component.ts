import {Component, ElementRef, inject, signal, ViewChild} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {PasswordModule} from 'primeng/password';
import {InputOtpModule} from 'primeng/inputotp';
import {AuthService} from '../../../core/services/auth/auth.service';
import {UserService} from '../../../core/services/user/user.service';
import {MessageService} from 'primeng/api';
import {passwordMatchValidator} from '../../validators/password-match.validator';
import {MfaService} from '../../../core/services/mfa/mfa.service';
import {QrCodeService} from '../../../core/services/qr-code.service';
import {TranslatePipe} from '@ngx-translate/core';

@Component({
  selector: 'app-user-security',
  standalone: true,
  imports: [TranslatePipe, 
    CommonModule,
    ReactiveFormsModule,
    ButtonModule,
    PasswordModule,
    InputOtpModule,
  ],
  templateUrl: './user-security.component.html',
  styleUrl: './user-security.component.scss',
})
export class UserSecurityComponent {
  private authService = inject(AuthService);
  private userService = inject(UserService);
  private mfaService = inject(MfaService);
  private qrCodeService = inject(QrCodeService);
  private fb = inject(FormBuilder);
  private messageService = inject(MessageService);

  user = this.authService.currentUser;
  pwdLoading = signal(false);
  mfaLoading = signal(false);
  mfaQrUri = signal<string | null>(null);

  @ViewChild('qrCodeContainer') qrCodeContainer!: ElementRef;

  passwordForm = this.fb.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [
      Validators.required,
      Validators.minLength(8),
      Validators.pattern(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
    ]],
    confirmNewPassword: ['', Validators.required],
  }, {
    validators: passwordMatchValidator('newPassword', 'confirmNewPassword')
  });

  mfaForm = this.fb.group({
    code: ['', [
      Validators.required,
      Validators.minLength(6),
      Validators.maxLength(6)
    ]]
  })

  changePassword() {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    this.pwdLoading.set(true);

    const {currentPassword, newPassword} = this.passwordForm.value;

    this.userService.changePassword({currentPassword, newPassword} as any).subscribe({
      next: () => {
        this.messageService.add({severity: 'success', summary: 'Success', detail: 'Password changed successfully'});
        this.passwordForm.reset();
        this.pwdLoading.set(false);
      },
      error: (error) => {
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: error.error?.message || 'Password change failed'
        });
        this.pwdLoading.set(false);
      }
    });
  }

  startMfaSetup() {
    this.mfaService.setupMfa().subscribe({
      next: (res) => {
        this.mfaQrUri.set(res.qrCodeUri);
        setTimeout(() => {
          this.qrCodeService.renderQrCode(res.qrCodeUri, this.qrCodeContainer.nativeElement);
        }, 100);
      }
    });
  }

  enableMfa() {
    if (this.mfaForm.invalid) return;

    this.mfaLoading.set(true);
    this.mfaService.enableMfa({code: this.mfaForm.value.code!}).subscribe({
      next: () => {
        this.messageService.add({severity: 'success', summary: 'Success', detail: 'MFA enabled successfully'});
        this.mfaQrUri.set(null);
        this.authService.fetchCurrentUser().subscribe();
        this.mfaLoading.set(false);
      },
      error: (error) => {
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: error.error?.message || 'MFA enable failed'
        });
        this.mfaLoading.set(false);
      }
    })
  }
}
