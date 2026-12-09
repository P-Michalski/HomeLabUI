import {Component, computed, inject, input} from '@angular/core';
import {DomSanitizer, SafeHtml} from '@angular/platform-browser';
import {avatarPreset} from './avatar-presets';

/**
 * The picture of an account: the preset it picked (a dog or another icon), or else its initials on the theme's
 * colour. Only the app's own presets are drawn, so an avatar address can never load anything from elsewhere.
 */
@Component({
  selector: 'app-user-avatar',
  standalone: true,
  template: `
    @if (svg(); as picture) {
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

  avatarUrl = input<string | null | undefined>(null);
  initials = input('?');
  /** Width and height in rem. */
  size = input(2);
  label = input('');

  /** The presets are the app's own markup, never text a user typed, so they can be trusted. */
  svg = computed<SafeHtml | null>(() => {
    const preset = avatarPreset(this.avatarUrl());
    return preset ? this.sanitizer.bypassSecurityTrustHtml(preset.svg) : null;
  });
}
