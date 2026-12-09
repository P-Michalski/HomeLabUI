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
import {AvatarCropperComponent} from '../user-avatar/avatar-cropper.component';
import {AVATAR_ACCEPT, AvatarFileError, loadAvatarFile} from '../user-avatar/avatar-file';
import {UPLOADED_AVATAR_PREFIX} from '../user-avatar/user-avatar.component';
import {Observable, of, switchMap} from 'rxjs';

/** The avatar address of a cropped picture that is uploaded when the profile is saved. */
const PENDING_UPLOAD = UPLOADED_AVATAR_PREFIX + 'pending';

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
    UserAvatarComponent,
    AvatarCropperComponent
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
  readonly accept = AVATAR_ACCEPT;
  readonly pendingUpload = PENDING_UPLOAD;
  /** A picked file waiting to be placed in the circle. */
  cropImage = signal<HTMLImageElement | null>(null);
  /** The cropped picture, uploaded on save, and an object URL to show it until then. */
  croppedPicture = signal<{blob: Blob; url: string} | null>(null);
  fileError = signal<string | null>(null);
  /** The account's own picture, as a choice next to the icons: the new crop, or the one uploaded before. */
  ownPicture = computed<string | null>(() => this.croppedPicture() ? PENDING_UPLOAD
    : this.user()?.avatarUrl?.startsWith(UPLOADED_AVATAR_PREFIX) ? this.user()!.avatarUrl! : null);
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

  /** The picture to show for an avatar address: the unsaved crop for the pending one. */
  imageFor(url: string | null): string | null {
    return url === PENDING_UPLOAD ? this.croppedPicture()?.url ?? null : null;
  }

  async onFileChosen(event: Event) {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    field.value = '';
    if (!file) return;
    this.fileError.set(null);
    try {
      this.releaseCropImage();
      this.cropImage.set(await loadAvatarFile(file));
    } catch (error) {
      const problem = error instanceof AvatarFileError ? error.problem : 'BROKEN';
      this.fileError.set(this.i18n.instant('APP.PROFILE.AVATAR_FILE_ERRORS.' + problem));
    }
  }

  onCropped(blob: Blob) {
    const old = this.croppedPicture();
    if (old) URL.revokeObjectURL(old.url);
    this.croppedPicture.set({blob, url: URL.createObjectURL(blob)});
    this.avatarUrl.set(PENDING_UPLOAD);
    this.releaseCropImage();
  }

  cancelCrop() {
    this.releaseCropImage();
  }

  private releaseCropImage() {
    const image = this.cropImage();
    if (image?.src.startsWith('blob:')) URL.revokeObjectURL(image.src);
    this.cropImage.set(null);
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

    // A new picture is uploaded first; the profile then points at it.
    const picture = this.croppedPicture();
    const upload: Observable<string> = this.avatarUrl() === PENDING_UPLOAD && picture
      ? this.userService.uploadAvatar(picture.blob).pipe(switchMap(user => of(user.avatarUrl ?? '')))
      : of(request.avatarUrl ?? '');
    upload.pipe(switchMap(avatarUrl => this.userService.updateProfile({...request, avatarUrl}))).subscribe({
      next: (updatedUser) => {
        if (picture && updatedUser.avatarUrl?.startsWith(UPLOADED_AVATAR_PREFIX)) {
          URL.revokeObjectURL(picture.url);
          this.croppedPicture.set(null);
        }
        this.authService.currentUser.set(updatedUser);
        this.messageService.add({severity: 'success', summary: this.i18n.instant('APP.COMMON.SUCCESS'), detail: this.i18n.instant('APP.PROFILE.SAVED')});
        this.loading.set(false);
      },
      error: (error) => {
        this.messageService.add({severity: 'error', summary: this.i18n.instant('APP.COMMON.ERROR'),
          detail: error?.error?.message ?? this.i18n.instant('APP.PROFILE.SAVE_FAILED')});
        this.loading.set(false);
      }
    });
  }
}
