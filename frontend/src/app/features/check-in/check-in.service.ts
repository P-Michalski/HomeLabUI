import {computed, inject, Injectable, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {catchError, Observable, tap, throwError} from 'rxjs';
import {environment} from '../../../environments/environment';
import {CompanionConfig, defaultCompanion, sanitizeCompanion} from './dog/companion';
import {Achievement, ACHIEVEMENTS, isUnlocked, Progress, Reward, unlockedRewards} from './dog/achievements';
import {findToy, isRewardToy} from './dog/toys';
import {findAccessory, GearSlot} from './dog/accessories';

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

  readonly progress = computed<Progress>(() => ({
    totalDays: this.status()?.totalDays ?? 0,
    longestStreak: Math.max(this.status()?.longestStreak ?? 0, this.status()?.currentStreak ?? 0),
  }));
  /** Ids of the toys and accessories earned so far. */
  readonly unlocked = computed(() => unlockedRewards(this.progress()));
  /** Achievements reached whose unlock has not been shown yet, oldest first. */
  readonly pendingUnlocks = computed<Achievement[]>(() => {
    if (!this.status()) return [];
    const seen = new Set(this.companion().seen ?? []);
    return ACHIEVEMENTS.filter(a => isUnlocked(a, this.progress()) && !seen.has(a.id))
      .sort((a, b) => a.threshold - b.threshold);
  });
  /** The dog as it may be shown: rewards it has not earned are left off. */
  readonly companionView = computed<CompanionConfig>(() => {
    const config = this.companion();
    const unlocked = this.unlocked();
    const gear = Object.fromEntries(Object.entries(config.gear ?? {}).filter(([, id]) => unlocked.has(id as string)));
    const toy = findToy(config.toy);
    return {...config, gear, toy: isRewardToy(toy) && !unlocked.has(toy.id) ? 'tennis' : config.toy};
  });
  /** Which widget shows the unlock screen, so two check-in widgets do not both show it. */
  readonly unlockHost = signal<object | null>(null);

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

  /**
   * Marks unlocks as shown, optionally putting the reward on (accessory) or picking it as the toy, and saves.
   */
  acknowledge(ids: string[], equip?: Reward): Observable<unknown> {
    const config = this.companion();
    const seen = [...new Set([...(config.seen ?? []), ...ids])];
    let next: CompanionConfig = {...config, seen};
    if (equip?.type === 'toy') next = {...next, toy: equip.id};
    if (equip?.type === 'accessory') {
      const item = findAccessory(equip.id);
      if (item) next = {...next, gear: {...(config.gear ?? {}), [item.slot as GearSlot]: item.id}};
    }
    return this.saveCompanion(next);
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
