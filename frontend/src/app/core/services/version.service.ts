import {inject, Injectable, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {environment} from '../../../environments/environment';

export interface ReleaseInfo {
  version: string;
  name: string;
  url: string;
  publishedAt: string | null;
  notes: string;
}

export interface VersionInfo {
  /** "1.2.3" for a release; "dev" or a commit for other builds. */
  version: string;
  release: boolean;
  /** The newest published release, when the server could read it. */
  latest: ReleaseInfo | null;
  updateAvailable: boolean;
}

/** Which HomeLabUI runs and whether a newer release is out; read once per session. */
@Injectable({providedIn: 'root'})
export class VersionService {
  private http = inject(HttpClient);
  readonly info = signal<VersionInfo | null>(null);
  private loading = false;

  load() {
    if (this.info() || this.loading) return;
    this.loading = true;
    this.http.get<VersionInfo>(`${environment.apiUrl}/version`).subscribe({
      next: info => this.info.set(info),
      error: () => this.loading = false,
    });
  }
}
