import {computed, inject, Injectable, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {catchError, forkJoin, Observable, tap, throwError} from 'rxjs';
import {environment} from '../../../environments/environment';
import {CompanionConfig, defaultCompanion, sanitizeCompanion} from './dog/companion';
import {Achievement, Progress, Reward} from './dog/achievements';
import {BOWL_RATES, defaultPlacement, defaultRoom, FLOORS, RoomConfig, WALLS} from './dog/room';
import {sanitizeRoom} from './dog/room-config';
import {findToy, isRewardToy} from './dog/toys';
import {findAccessory, GearSlot} from './dog/accessories';
import type {DogActor} from './dog/dog-actor';
import type {DogView} from './dog/dog-rig';
import type {EffectLayer} from './dog/effects';
import type {Vec} from './dog/geometry';
import type {ThrownToy} from './dog/thrown-toy';

/** Height of the strip along the bottom of the window the dog walks in, in pixels, and its ground line in it. */
export const BAR_HEIGHT = 124;
export const BAR_GROUND = BAR_HEIGHT - 10;

/** A dog coming onto the bar from somewhere on the screen (a widget's fetch the widget could not finish). */
export interface BarArrival {
  /** Where it is on the screen, and which way it faces. */
  at: Vec;
  facing: number;
  /** The toy in its mouth, if it carries one: it drops it on the bar. */
  toy?: ThrownToy;
  /** When (performance.now()): an arrival not taken up at once is dropped. */
  time: number;
}

/**
 * The dog from the bottom bar, lent to a check-in widget for a while (to fetch a toy thrown out of the widget),
 * so there is always only the one dog. The widget moves it in screen pixels and gives it back once it is home.
 */
export interface LentDog {
  actor: DogActor;
  rig: DogView;
  effects: EffectLayer;
  /** Where the bar's stage is on the screen: the dog's own point plus this is its point on the screen. */
  origin: Vec;
  /** Its spot on the bar, in screen pixels. */
  home(): Vec;
  /**
   * The dog is back with the bar, from its point on the screen now: away from its spot (the widget went away), it
   * walks there, and drops the toy it carries, if any.
   */
  giveBack(toy?: ThrownToy): void;
}

/** The bottom bar's dog, as the bar offers it to the widgets. */
export interface BarDog {
  /** Lends the dog out, or null when it cannot be (not on the screen, busy helping). */
  lend(): LentDog | null;
}

export interface AchievementState extends Achievement {
  unlocked: boolean;
  seen: boolean;
}

export interface CheckInStatus {
  checkedInToday: boolean;
  currentStreak: number;
  longestStreak: number;
  totalDays: number;
  lastCheckIn: string | null;
  /** The saved dog, or null before the user changed anything. */
  companion: Record<string, unknown> | null;
  /** The saved room, or null for the default one. */
  room: Record<string, unknown> | null;
  /** How full the bowls are (0..1) at the moment the status was read. */
  bowls: {food: number; water: number};
  /** Every achievement, with what the server decided: reached or not, unlock shown or not. */
  achievements: AchievementState[];
  unlockedRewards: string[];
  /** Everything unlocked whatever the progress (the default administrator). */
  unlockAll: boolean;
  /** Whether the check-in widget is on one of the user's dashboards. */
  onDashboard?: boolean;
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

  saveRoom(room: RoomConfig): Observable<Record<string, unknown>> {
    return this.http.put<Record<string, unknown>>(`${this.apiUrl}/room`, room);
  }

  markSeen(ids: string[]): Observable<string[]> {
    return this.http.post<string[]>(`${this.apiUrl}/achievements/seen`, {ids});
  }

  refill(bowl: 'food' | 'water'): Observable<{food: number; water: number}> {
    return this.http.post<{food: number; water: number}>(`${this.apiUrl}/bowls/${bowl}/refill`, {});
  }
}

/**
 * The check-in, the dog and its room, shared by every check-in widget on the screen and the editor, so a
 * check-in or a change shows everywhere at once. What is unlocked is decided by the server; the server also
 * checks everything saved.
 */
@Injectable({providedIn: 'root'})
export class CheckInStore {
  private api = inject(CheckInService);
  readonly status = signal<CheckInStatus | null>(null);
  readonly companion = signal<CompanionConfig>(defaultCompanion());
  readonly room = signal<RoomConfig>(defaultRoom());
  /** Bowl levels as last read from the server, and when; they go down with time from there. */
  readonly bowls = signal<{food: number; water: number; at: number}>({food: 1, water: 1, at: Date.now()});
  readonly loadFailed = signal(false);

  /* Where the dog is: in the widget or walking along the bottom of the screen (the assistant). */
  /** Where the user wants the dog (see CompanionConfig.mode). */
  readonly mode = computed(() => this.companion().mode ?? 'mixed');
  /** Widgets on the page now, and whether one of them can be seen. */
  readonly widgetsMounted = signal(0);
  readonly widgetInView = signal(false);
  /** The widget is on one of the user's dashboards, so the dog may walk the whole app. */
  readonly onDashboard = computed(() => (this.status()?.onDashboard ?? false) || this.widgetsMounted() > 0);
  /**
   * Keeps the dog where it is while it is busy (out fetching, celebrating) whatever the scrolling says, so it never
   * shows in the widget and on the bar at once.
   */
  readonly pinned = signal<'widget' | 'bar' | null>(null);
  /** The dog is on the bottom bar right now. */
  readonly onBar = computed(() => {
    const pinned = this.pinned();
    if (pinned) return pinned === 'bar';
    if (!this.status() || !this.onDashboard()) return false;
    const mode = this.mode();
    return mode === 'bar' || (mode === 'mixed' && !this.widgetInView());
  });
  /** The check-in widget the dog lives in, when more than one is on the screen. */
  readonly dogHome = signal<object | null>(null);
  /** The bar's dog while the bar is shown (see the assistant). */
  barDog: BarDog | null = null;
  /** Where the bar is across the screen, in pixels (kept by the assistant). */
  barArea = {left: 0, width: typeof window === 'undefined' ? 1024 : window.innerWidth};
  /** A widget's dog going onto the bar (see BarArrival), for the bar to take up as it shows the dog. */
  barArrival: BarArrival | null = null;

  /** A point on the bar's ground line, on the screen, at `x` pixels from the bar's left edge (kept on the bar). */
  barPoint(x: number): Vec {
    const {left, width} = this.barArea;
    return [left + Math.min(Math.max(x, 40), width - 40), window.innerHeight - BAR_HEIGHT + BAR_GROUND];
  }

  /** Takes the arrival up, if one is waiting (and fresh). */
  takeArrival(): BarArrival | null {
    const arrival = this.barArrival;
    this.barArrival = null;
    return arrival && performance.now() - arrival.time < 1500 ? arrival : null;
  }
  /** Counts check-ins made here, so the dog on the bar can celebrate too. */
  readonly cheers = signal(0);
  private loading = false;

  readonly progress = computed<Progress>(() => ({
    totalDays: this.status()?.totalDays ?? 0,
    longestStreak: this.status()?.longestStreak ?? 0,
  }));
  /** Ids of the rewards earned so far, as the server says. */
  readonly unlocked = computed(() => new Set(this.status()?.unlockedRewards ?? []));
  readonly achievements = computed<AchievementState[]>(() => this.status()?.achievements ?? []);
  /** Achievements reached whose unlock has not been shown yet, smallest first. */
  readonly pendingUnlocks = computed<AchievementState[]>(() =>
    this.achievements().filter(a => a.unlocked && !a.seen).sort((a, b) => a.threshold - b.threshold));
  /** The dog as it may be shown: rewards it has not earned are left off. */
  readonly companionView = computed<CompanionConfig>(() => {
    const config = this.companion();
    const unlocked = this.unlocked();
    const gear = Object.fromEntries(Object.entries(config.gear ?? {}).filter(([, id]) => unlocked.has(id as string)));
    const toy = findToy(config.toy);
    return {...config, gear, toy: isRewardToy(toy) && !unlocked.has(toy.id) ? 'vial' : config.toy};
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
        this.apply(status);
      },
      error: () => {
        this.loading = false;
        this.loadFailed.set(true);
      },
    });
  }

  private apply(status: CheckInStatus) {
    this.status.set(status);
    if (status.companion) this.companion.set(sanitizeCompanion(status.companion));
    this.room.set(sanitizeRoom(status.room));
    if (status.bowls) this.bowls.set({...status.bowls, at: Date.now()});
  }

  checkIn(): Observable<CheckInStatus> {
    return this.api.checkIn().pipe(tap(status => {
      this.apply(status);
      this.cheers.update(n => n + 1);
    }));
  }

  /**
   * Marks unlocks as seen. With `equip`, also puts the rewards to use: an accessory on, a toy picked, a floor,
   * wall or bowls set, a decoration placed in the room.
   */
  acknowledge(ids: string[], equip: Reward[] = []): Observable<unknown> {
    this.status.update(status => status && {
      ...status, achievements: status.achievements.map(a => ids.includes(a.id) ? {...a, seen: true} : a),
    });
    const saves: Observable<unknown>[] = [this.api.markSeen(ids)];
    let dog = this.companion();
    let room = this.room();
    for (const reward of equip) {
      if (reward.type === 'toy') dog = {...dog, toy: reward.id};
      if (reward.type === 'accessory') {
        const item = findAccessory(reward.id);
        if (item) dog = {...dog, gear: {...(dog.gear ?? {}), [item.slot as GearSlot]: item.id}};
      }
      if (reward.type === 'floor') room = {...room, floor: {style: reward.id, color: FLOORS.find(f => f.id === reward.id)?.color ?? room.floor.color}};
      if (reward.type === 'wall') room = {...room, wall: {style: reward.id, color: WALLS.find(w => w.id === reward.id)?.color ?? room.wall.color}};
      if (reward.type === 'decoration') room = {...room, decorations: [...room.decorations, defaultPlacement(reward.id)]};
      if (reward.type === 'bowls') room = {...room, bowls: {...room.bowls, style: reward.id}};
    }
    if (dog !== this.companion()) saves.push(this.saveCompanion(dog));
    if (room !== this.room()) saves.push(this.saveRoom(room));
    return forkJoin(saves);
  }

  /** Shows the new dog straight away; puts the old one back if the server refuses it. */
  saveCompanion(config: CompanionConfig): Observable<unknown> {
    const previous = this.companion();
    this.companion.set(config);
    return this.api.saveCompanion(config).pipe(catchError(error => {
      this.companion.set(previous);
      return throwError(() => error);
    }));
  }

  saveRoom(room: RoomConfig): Observable<unknown> {
    const previous = this.room();
    this.room.set(room);
    return this.api.saveRoom(room).pipe(catchError(error => {
      this.room.set(previous);
      return throwError(() => error);
    }));
  }

  refill(bowl: 'food' | 'water'): Observable<unknown> {
    this.bowls.update(b => ({...this.levelsNow(), [bowl]: 1, at: Date.now()}) as typeof b);
    return this.api.refill(bowl).pipe(tap(levels => this.bowls.set({...levels, at: Date.now()})));
  }

  /** Bowl levels right now, going down from the last reading at the same rates as on the server. */
  levelsNow(): {food: number; water: number} {
    const b = this.bowls();
    const hours = (Date.now() - b.at) / 3_600_000;
    return {food: Math.max(0, b.food - hours * BOWL_RATES.food), water: Math.max(0, b.water - hours * BOWL_RATES.water)};
  }
}
