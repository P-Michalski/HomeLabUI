import {Component, ElementRef, inject, OnInit, signal, ViewChild} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {PasswordModule} from 'primeng/password';
import {InputOtpModule} from 'primeng/inputotp';
import {InputTextModule} from 'primeng/inputtext';
import {MessageService} from 'primeng/api';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {AuthService} from '../../../core/services/auth/auth.service';
import {UserService} from '../../../core/services/user/user.service';
import {passwordMatchValidator} from '../../validators/password-match.validator';
import {QrCodeService} from '../../../core/services/qr-code.service';
import {AccountSecurityService, MfaStatus} from '../../../core/services/security/account-security.service';

/** What the two-step login section is asking for at the moment. */
type MfaMode = 'idle' | 'setup' | 'regenerate' | 'disable';

/** Password and two-step login of the signed-in user. */
@Component({
  selector: 'app-user-security',
  standalone: true,
  imports: [TranslatePipe, CommonModule, ReactiveFormsModule, ButtonModule, PasswordModule, InputOtpModule, InputTextModule],
  templateUrl: './user-security.component.html',
  styleUrl: './user-security.component.scss',
})
export class UserSecurityComponent implements OnInit {
  private authService = inject(AuthService);
  private userService = inject(UserService);
  private security = inject(AccountSecurityService);
  private qrCodeService = inject(QrCodeService);
  private fb = inject(FormBuilder);
  private messageService = inject(MessageService);
  private translate = inject(TranslateService);

  user = this.authService.currentUser;
  pwdLoading = signal(false);
  mfaLoading = signal(false);
  mfaStatus = signal<MfaStatus | null>(null);
  mfaMode = signal<MfaMode>('idle');
  /** The secret for typing into an app by hand, read from the QR code's address. */
  manualSecret = signal<string | null>(null);
  /** Shown once, right after they are created. */
  backupCodes = signal<string[] | null>(null);
  mfaError = signal<string | null>(null);

  @ViewChild('qrCodeContainer') qrCodeContainer?: ElementRef;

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

  /** A 6-digit code from the app, or for turning off also a backup code. */
  codeForm = this.fb.group({
    code: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(11)]]
  });

  ngOnInit() {
    this.loadMfaStatus();
  }

  private t(key: string, params?: object): string {
    return this.translate.instant(key, params);
  }

  private loadMfaStatus() {
    this.security.mfaStatus().subscribe({next: status => this.mfaStatus.set(status)});
  }

  changePassword() {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    this.pwdLoading.set(true);
    const {currentPassword, newPassword} = this.passwordForm.value;
    this.userService.changePassword({currentPassword, newPassword} as any).subscribe({
      next: () => {
        this.messageService.add({severity: 'success', summary: this.t('APP.SECURITY.PASSWORD_CHANGED'), detail: this.t('APP.SECURITY.PASSWORD_CHANGED_DETAIL')});
        this.passwordForm.reset();
        this.pwdLoading.set(false);
      },
      error: error => {
        this.messageService.add({severity: 'error', summary: this.t('APP.SECURITY.PASSWORD_FAILED'), detail: error.error?.message});
        this.pwdLoading.set(false);
      }
    });
  }

  private openMode(mode: MfaMode) {
    this.codeForm.reset();
    this.mfaError.set(null);
    this.mfaMode.set(mode);
  }

  cancelMode() {
    this.openMode('idle');
    this.manualSecret.set(null);
  }

  startMfaSetup() {
    this.mfaLoading.set(true);
    this.security.mfaSetup().subscribe({
      next: res => {
        this.mfaLoading.set(false);
        this.openMode('setup');
        this.manualSecret.set(new URL(res.qrCodeUri).searchParams.get('secret'));
        // The container appears only after the mode changes.
        setTimeout(() => {
          if (this.qrCodeContainer) this.qrCodeService.renderQrCode(res.qrCodeUri, this.qrCodeContainer.nativeElement);
        });
      },
      error: error => {
        this.mfaLoading.set(false);
        this.mfaError.set(error.error?.message ?? this.t('APP.SECURITY.MFA_FAILED'));
      }
    });
  }

  startRegenerate() {
    this.openMode('regenerate');
  }

  startDisable() {
    this.openMode('disable');
  }

  submitCode() {
    if (this.codeForm.invalid || this.mfaLoading()) return;
    const code = this.codeForm.value.code!.trim();
    const mode = this.mfaMode();
    this.mfaLoading.set(true);
    this.mfaError.set(null);
    const request = mode === 'setup' ? this.security.enableMfa(code)
      : mode === 'regenerate' ? this.security.regenerateBackupCodes(code)
        : this.security.disableMfa(code);
    request.subscribe({
      next: (response: any) => {
        this.mfaLoading.set(false);
        this.manualSecret.set(null);
        this.openMode('idle');
        if (response?.codes) {
          this.backupCodes.set(response.codes);
        }
        if (mode === 'disable') {
          this.backupCodes.set(null);
          this.messageService.add({severity: 'info', summary: this.t('APP.SECURITY.MFA_TURNED_OFF')});
        } else if (mode === 'setup') {
          this.messageService.add({severity: 'success', summary: this.t('APP.SECURITY.MFA_TURNED_ON')});
        }
        this.loadMfaStatus();
        this.authService.fetchCurrentUser().subscribe();
      },
      error: error => {
        this.mfaLoading.set(false);
        this.mfaError.set(error.error?.message ?? this.t('APP.SECURITY.MFA_FAILED'));
      }
    });
  }

  copyBackupCodes() {
    navigator.clipboard?.writeText(this.backupCodesText()).then(
      () => this.messageService.add({severity: 'success', summary: this.t('APP.SECURITY.CODES_COPIED')}),
      () => undefined);
  }

  downloadBackupCodes() {
    const blob = new Blob([this.backupCodesText()], {type: 'text/plain'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'homelabui-backup-codes.txt';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  private backupCodesText(): string {
    return `${this.t('APP.SECURITY.CODES_FILE_HEADER', {email: this.user()?.email ?? ''})}\n\n${(this.backupCodes() ?? []).join('\n')}\n`;
  }

  closeBackupCodes() {
    this.backupCodes.set(null);
  }
}
