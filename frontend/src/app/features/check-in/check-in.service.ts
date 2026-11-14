import {inject, Injectable, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {catchError, Observable, tap, throwError} from 'rxjs';
import {environment} from '../../../environments/environment';
import {CompanionConfig, defaultCompanion, sanitizeCompanion} from './dog/companion';

export interface CheckInStatus {
  checkedInToday: boolean;
  currentStreak: number;
  longestStreak: number;
  totalDays: number;
  lastCheckIn: string | null;
  /** The saved dog, or null before the user changed anything. */
  companion: Record<string, unknown> | null;
}

/** Today in the user's own calendar, as the backend expects it (yyyy-mm-dd). */
export function localToday(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

@Injectable({providedIn: 'root'})
export class CheckInService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/check-in`;

  status(): Observable<CheckInStatus> {
    return this.http.get<CheckInStatus>(this.apiUrl, {params: {today: localToday()}});
  }

  checkIn(): Observable<CheckInStatus> {
    return this.http.post<CheckInStatus>(this.apiUrl, {today: localToday()});
  }

  saveCompanion(config: CompanionConfig): Observable<Record<string, unknown>> {
    return this.http.put<Record<string, unknown>>(`${this.apiUrl}/companion`, config);
  }
}

/**
 * The check-in and the dog, shared by every check-in widget on the screen and the dog editor, so a check-in or a
 * new look shows everywhere at once.
 */
@Injectable({providedIn: 'root'})
export class CheckInStore {
  private api = inject(CheckInService);
  readonly status = signal<CheckInStatus | null>(null);
  readonly companion = signal<CompanionConfig>(defaultCompanion());
  readonly loadFailed = signal(false);
  private loading = false;

  load() {
    if (this.loading) return;
    this.loading = true;
    this.api.status().subscribe({
      next: status => {
        this.loading = false;
        this.loadFailed.set(false);
        this.status.set(status);
        if (status.companion) this.companion.set(sanitizeCompanion(status.companion));
      },
      error: () => {
        this.loading = false;
        this.loadFailed.set(true);
      },
    });
  }

  checkIn(): Observable<CheckInStatus> {
    return this.api.checkIn().pipe(tap(status => this.status.set(status)));
  }

  /** Shows the new dog straight away; puts the old one back if saving fails. */
  saveCompanion(config: CompanionConfig): Observable<unknown> {
    const previous = this.companion();
    this.companion.set(config);
    return this.api.saveCompanion(config).pipe(catchError(error => {
      this.companion.set(previous);
      return throwError(() => error);
    }));
  }
}
