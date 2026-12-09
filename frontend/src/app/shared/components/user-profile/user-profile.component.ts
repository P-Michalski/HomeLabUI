import {Component, computed, effect, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormBuilder, FormsModule, ReactiveFormsModule, Validators} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {AuthService} from '../../../core/services/auth/auth.service';
import {UserService} from '../../../core/services/user/user.service';
import {MessageService} from 'primeng/api';
import {UserProfileUpdateRequest} from '../../../core/models/user/profile/profile.model';
import {UserResponse} from '../../../core/models/user/user.model';
import {TranslatePipe} from '@ngx-translate/core';
import {TranslateService} from '@ngx-translate/core';
import {SelectModule} from 'primeng/select';
import {LanguageService} from '../../../core/services/language.service';
import {UserAvatarComponent} from '../user-avatar/user-avatar.component';
import {AVATAR_PRESETS, AvatarGroup, presetAvatarUrl} from '../user-avatar/avatar-presets';

@Component({
  selector: 'app-user-profile',
  standalone: true,
  imports: [TranslatePipe, 
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    SelectModule,
    ButtonModule,
    InputTextModule,
    UserAvatarComponent
  ],
  templateUrl: './user-profile.component.html',
  styleUrl: './user-profile.component.scss',
})
export class UserProfileComponent {
  private authService = inject(AuthService);
  private userService = inject(UserService);
  private fb = inject(FormBuilder);
  private messageService = inject(MessageService);
  private i18n = inject(TranslateService);
  languageService = inject(LanguageService);

  loading = signal(false);
  user = this.authService.currentUser;

  /** The picture picked here; saved with the rest of the form. Null shows the initials. */
  avatarUrl = signal<string | null>(null);
  readonly avatarGroups: {id: AvatarGroup; presets: {url: string; name: string}[]}[] = (['dogs', 'animals', 'other'] as AvatarGroup[])
    .map(group => ({id: group, presets: AVATAR_PRESETS.filter(preset => preset.group === group)
      .map(preset => ({url: presetAvatarUrl(preset.id), name: preset.name}))}));
  avatarChanged = computed(() => (this.avatarUrl() ?? null) !== (this.user()?.avatarUrl ?? null));
  initials = computed(() => {
    const u = this.user();
    if (!u) return '?';
    return u.firstName && u.lastName ? `${u.firstName[0]}${u.lastName[0]}` : u.username.substring(0, 2).toUpperCase();
  });

  profileForm = this.fb.group({
    firstName: ['', [
      Validators.maxLength(50),
    ]],
    lastName: ['', [
      Validators.maxLength(50),
    ]],
    description: ['', [
      Validators.maxLength(2000),
    ]]
  });

  constructor() {
    effect(() => {
      const currentUser = this.user();
      if (currentUser) {
        this.profileForm.patchValue({
          firstName: currentUser.firstName || '',
          lastName: currentUser.lastName || '',
          description: currentUser.description || ''
        });
        this.avatarUrl.set(currentUser.avatarUrl || null);
      }
    });
  }

  pickAvatar(url: string | null) {
    this.avatarUrl.set(url);
  }

  saveProfile() {
    if (this.profileForm.invalid) return;

    this.loading.set(true);
    const formValue = this.profileForm.value;
    const request: UserProfileUpdateRequest = {
      firstName: formValue.firstName ?? undefined,
      lastName: formValue.lastName ?? undefined,
      description: formValue.description ?? undefined,
      // An empty address removes the picture; the language (set by the switch above) goes back unchanged.
      avatarUrl: this.avatarUrl() ?? '',
      locale: this.user()?.locale ?? this.languageService.currentLanguage(),
    };

    this.userService.updateProfile(request).subscribe({
      next: (updatedUser) => {
        this.authService.currentUser.set(updatedUser);
        this.messageService.add({severity: 'success', summary: this.i18n.instant('APP.COMMON.SUCCESS'), detail: this.i18n.instant('APP.PROFILE.SAVED')});
        this.loading.set(false);
      },
      error: () => {
        this.messageService.add({severity: 'error', summary: this.i18n.instant('APP.COMMON.ERROR'), detail: this.i18n.instant('APP.PROFILE.SAVE_FAILED')});
        this.loading.set(false);
      }
    });
  }
}
