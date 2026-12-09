import {Component, computed, inject, input} from '@angular/core';
import {DomSanitizer, SafeHtml} from '@angular/platform-browser';
import {avatarPreset} from './avatar-presets';
import {UploadedAvatarService} from './uploaded-avatar.service';

/** The avatar address of a picture the account uploaded. */
export const UPLOADED_AVATAR_PREFIX = 'upload:';

/**
 * The picture of an account: a picture it uploaded, the preset it picked (a dog or another icon), or else its
 * initials on the theme's colour. Only the app's own presets and the account's own upload (from this server) are
 * shown, so an avatar address can never load anything from elsewhere.
 */
@Component({
  selector: 'app-user-avatar',
  standalone: true,
  template: `
    @if (photo(); as src) {
      <img class="block h-full w-full object-cover" [src]="src" [attr.alt]="label() || ''" draggable="false"/>
    } @else if (svg(); as picture) {
      <svg class="block h-full w-full" viewBox="0 0 64 64" role="img" [attr.aria-label]="label() || null" [innerHTML]="picture"></svg>
    } @else {
      <span class="avatar-initials" [attr.aria-label]="label() || null">{{ initials() }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
      overflow: hidden;
      border-radius: 999px;
    }

    .avatar-initials {
      display: flex;
      width: 100%;
      height: 100%;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      line-height: 1;
      background: var(--p-primary-color);
      color: var(--p-primary-contrast-color);
    }
  `,
  host: {
    '[style.width.rem]': 'size()',
    '[style.height.rem]': 'size()',
    '[style.font-size.rem]': 'size() * 0.38',
  },
})
export class UserAvatarComponent {
  private sanitizer = inject(DomSanitizer);
  private uploaded = inject(UploadedAvatarService);

  avatarUrl = input<string | null | undefined>(null);
  initials = input('?');
  /** Width and height in rem. */
  size = input(2);
  label = input('');
  /** A picture to show instead, such as a crop that is not saved yet (an object URL). */
  imageSrc = input<string | null>(null);

  photo = computed<string | null>(() => {
    const src = this.imageSrc();
    if (src) return src;
    const url = this.avatarUrl();
    return url?.startsWith(UPLOADED_AVATAR_PREFIX) ? this.uploaded.urlFor(url) : null;
  });

  /** The presets are the app's own markup, never text a user typed, so they can be trusted. */
  svg = computed<SafeHtml | null>(() => {
    const preset = avatarPreset(this.avatarUrl());
    return preset ? this.sanitizer.bypassSecurityTrustHtml(preset.svg) : null;
  });
}
