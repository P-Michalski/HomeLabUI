import {inject, Injectable, signal} from '@angular/core';
import {UserService} from '../../../core/services/user/user.service';

/**
 * The picture the signed-in account uploaded, loaded once per version ("upload:<time>") with the session's token
 * and kept as an object URL, since an <img> cannot send the token itself.
 */
@Injectable({providedIn: 'root'})
export class UploadedAvatarService {
  private users = inject(UserService);
  private version: string | null = null;
  private readonly current = signal<string | null>(null);

  /** The object URL of the picture for this avatar address, or null while it loads or when there is none. */
  urlFor(avatarUrl: string): string | null {
    if (avatarUrl !== this.version) {
      this.version = avatarUrl;
      this.users.avatar().subscribe({
        next: blob => {
          if (this.version !== avatarUrl) return;
          this.replace(URL.createObjectURL(blob));
        },
        error: () => {
          if (this.version === avatarUrl) this.replace(null);
        },
      });
    }
    return this.current();
  }

  private replace(url: string | null) {
    const old = this.current();
    this.current.set(url);
    if (old) URL.revokeObjectURL(old);
  }
}
