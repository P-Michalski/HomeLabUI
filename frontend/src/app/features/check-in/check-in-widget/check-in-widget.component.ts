import {
  AfterViewInit, Component, computed, effect, ElementRef, inject, input, OnDestroy, signal, untracked, viewChild
} from '@angular/core';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {NgTemplateOutlet} from '@angular/common';
import {PopoverModule} from 'primeng/popover';
import {TooltipModule} from 'primeng/tooltip';
import {CheckInStore, LentDog} from '../check-in.service';
import {
  barDogScale, COMPANION_MODES, CompanionConfig, CompanionMode, resolveDog, TOY_SIZES, ToySize, toyScaleFor
} from '../dog/companion';
import {FormsModule} from '@angular/forms';
import {SelectButtonModule} from 'primeng/selectbutton';
import {DogRig, DogView} from '../dog/dog-rig';
import {findStyle, STYLE_FILTERS, toyFilter} from '../dog/styles';
import {
  Action, catchConfetti, celebrate, CLICK_REACTIONS, DogActor, fetch, FetchPhase, happyHop, pet, sit
} from '../dog/dog-actor';
import {EffectLayer} from '../dog/effects';
import {ThrownToy} from '../dog/thrown-toy';
import {findToy, Toy, TOYS, ToyId} from '../dog/toys';
import {ConfettiBurst} from '../dog/confetti';
import {clamp, Vec} from '../dog/geometry';
import {CompanionEditorComponent} from '../companion-editor/companion-editor.component';
import {LanguageService} from '../../../core/services/language.service';
import {labelIn} from '../dog/breeds';
import {ToySvgPipe} from '../toy-svg.pipe';
import {UnlockScreenComponent} from '../unlock-screen/unlock-screen.component';
import {Achievement, achievementFor, ACHIEVEMENTS, progressOf} from '../dog/achievements';
import {RoomHit, RoomSize, RoomView} from '../dog/room-view';
import {
  BOWL_STYLES, BowlStyle, DECORATIONS, DecorationId, defaultPlacement, FloorId, FLOORS, RoomConfig, RoomItem, WallId, WALLS
} from '../dog/room';
import {eatFrom} from '../dog/dog-actor';
import {RewardArtComponent} from '../reward-art.component';
import {Reward} from '../dog/achievements';

const SVG_NS = 'http://www.w3.org/2000/svg';

interface StageLayers {
  shadow: SVGEllipseElement;
  dog: SVGGElement;
  toy: SVGGElement;
  /** Above the dog: a toy in its mouth. */
  held: SVGGElement;
  fx: SVGGElement;
}

interface Overlay extends StageLayers {
  root: HTMLDivElement;
  svg: SVGSVGElement;
  chip: HTMLDivElement;
}

/** How far the dog may be told apart from a click on its head, in head units. */
const HEAD_HIT = 26;

/**
 * Daily check-in with an animated dog. The dog idles, reacts to clicks, celebrates a check-in by trying to catch
 * the confetti, and fetches a toy thrown out of the widget: it leaves the widget, runs across (and off) the screen
 * to wherever the toy landed, and brings it back.
 */
@Component({
  selector: 'app-check-in-widget',
  standalone: true,
  imports: [NgTemplateOutlet, TranslatePipe, PopoverModule, TooltipModule, CompanionEditorComponent, ToySvgPipe, UnlockScreenComponent,
    RewardArtComponent, FormsModule, SelectButtonModule],
  templateUrl: './check-in-widget.component.html',
  styleUrl: './check-in-widget.component.scss',
})
export class CheckInWidgetComponent implements AfterViewInit, OnDestroy {
  widgetId = input<string>();

  readonly store = inject(CheckInStore);
  private i18n = inject(TranslateService);
  private language = inject(LanguageService);

  private scene = viewChild.required<ElementRef<HTMLDivElement>>('scene');
  private stage = viewChild.required<ElementRef<SVGSVGElement>>('stage');
  private checkInButton = viewChild<ElementRef<HTMLElement>>('checkInButton');

  readonly toys = TOYS;
  readonly status = this.store.status;
  /** The dog as shown: only rewards already earned. */
  readonly companion = this.store.companionView;
  /** The dog as saved, for the editor. */
  readonly savedCompanion = this.store.companion;
  /** The unlock being shown, if any. */
  readonly unlock = signal<Achievement | null>(null);
  readonly unlockedRewards = this.store.unlocked;
  private unlockTimer?: ReturnType<typeof setInterval>;
  private readonly hostToken = {};
  readonly streak = computed(() => this.status()?.currentStreak ?? 0);
  readonly checkedIn = computed(() => this.status()?.checkedInToday ?? false);
  readonly streakLabel = computed(() => {
    this.language.currentLanguage();
    return this.i18n.instant(`APP.CHECK_IN.DAYS_${pluralForm(this.streak(), this.language.currentLanguage())}`);
  });
  readonly currentToy = computed(() => findToy(this.companion().toy));
  /**
   * The dog is on the bottom bar (the user keeps it there, or the widget is scrolled away): the widget shows the room
   * without it. The same answer the bar goes by, so the dog is never in both places.
   */
  readonly onBar = this.store.onBar;
  /** With more than one check-in widget on the screen, the dog lives in one of them only. */
  readonly isHome = computed(() => this.store.dogHome() === this.hostToken);
  /** The dog is not in this widget (on the bar, or in another check-in widget). */
  readonly dogAway = computed(() => this.onBar() || !this.isHome());
  readonly mode = this.store.mode;
  readonly modes = COMPANION_MODES;
  /** How big the toy is next to the dog, as the user picked (medium by default). */
  readonly toySize = computed<ToySize>(() => this.companion().toySize ?? 'medium');
  readonly toySizes = computed(() => {
    this.language.currentLanguage();
    return TOY_SIZES.map(value => ({value, label: this.i18n.instant('APP.CHECK_IN.TOY_SIZE.' + value.toUpperCase())}));
  });
  /** The breed's size with the user's change: the toy follows it. */
  private readonly dogSize = computed(() => resolveDog(this.companion()).shape.size);

  setToySize(toySize: ToySize) {
    if (!toySize || toySize === this.toySize()) return;
    this.store.saveCompanion({...this.savedCompanion(), toySize}).subscribe({error: () => this.error.set('APP.CHECK_IN.SAVE_ERROR')});
  }

  private showDog() {
    if (!this.layers) return;
    const away = this.dogAway();
    this.layers.dog.style.display = away ? 'none' : '';
    this.layers.shadow.style.visibility = away ? 'hidden' : '';
    // Nothing of the dog stays behind either (a "z" from a nap, a bark).
    if (away) this.effects.clear();
  }

  setMode(mode: CompanionMode) {
    if (mode === this.mode()) return;
    this.store.saveCompanion({...this.savedCompanion(), mode}).subscribe({error: () => this.error.set('APP.CHECK_IN.SAVE_ERROR')});
  }
  /** The reward nearest to being earned, for the progress line under the counter. */
  readonly nextReward = computed(() => {
    const progress = this.store.progress();
    let best: {kind: 'total' | 'streak'; have: number; need: number; percent: number} | null = null;
    for (const achievement of ACHIEVEMENTS) {
      const have = progressOf(achievement, progress);
      if (have >= achievement.threshold) continue;
      if (!best || achievement.threshold - have < best.need - best.have) {
        best = {kind: achievement.kind, have, need: achievement.threshold, percent: Math.round((have / achievement.threshold) * 100)};
      }
    }
    return best;
  });
  readonly away = signal(false);
  readonly caught = signal<number | null>(null);
  readonly bump = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly editorOpen = signal(false);
  readonly hint = signal(true);
  readonly playing = signal(false);

  private rig?: DogView;
  private actor?: DogActor;
  private toy?: ThrownToy;
  private readonly effects = new EffectLayer(() => this.i18n.instant('APP.CHECK_IN.BARK'));
  private layers?: StageLayers;
  private overlay?: Overlay;
  /** A dog (this widget's, or the bar's when lent) is out on the overlay. */
  private onOverlay = false;
  /** The bar's dog, while it fetches a toy thrown out of this widget. */
  private lent?: LentDog;
  /** Where the toy lay in the widget before it was thrown, in stage pixels. */
  private toyHomeX = 0;
  /** Where this widget pinned the dog (see CheckInStore.pinned). */
  private pin: 'widget' | 'bar' | null = null;
  /** Whether most of the widget can be seen. */
  private inView = false;
  /** The bar's dog has dropped the toy and is on its way back to the bar: the toy can be thrown again meanwhile. */
  private lentReturning = false;
  /** This widget's dog, out fetching, dropped the toy on the bar (the widget could not be seen): it stays there. */
  private dropOnBar = false;
  /** This widget's dog's spot on the bar while it takes the toy there, in pixels from the bar's left edge. */
  private barX: number | null = null;
  /** The pointer, on the screen, while the toy is held up. */
  private pointer: Vec = [0, 0];
  /** A toy left outside the widget fades out before it is back in the widget. */
  private toyFade = 1;
  private confetti?: ConfettiBurst;
  private size = {w: 0, h: 0, ground: 0};
  private homeX = 0;
  private frame = 0;
  private lastTime = 0;
  private visible = true;
  private observers: {disconnect(): void}[] = [];
  private drag: {id: number; samples: {t: number; x: number; y: number}[]} | null = null;
  private lastReaction = -1;
  private caughtTimer?: ReturnType<typeof setTimeout>;
  private viewReady = false;
  private builtFor = '';
  private placed = false;

  /* Room: the dog's room in the scene, and its editing. */
  private roomView?: RoomView;
  private roomSize: RoomSize = {w: 0, h: 0, ground: 0, floorTop: 0};
  readonly editing = signal(false);
  /** The room being edited (saved on Done). */
  readonly draftRoom = signal<RoomConfig | null>(null);
  readonly selected = signal<number | null>(null);
  readonly roomError = signal<string | null>(null);
  readonly floors = FLOORS;
  readonly walls = WALLS;
  readonly decorations = DECORATIONS;
  readonly bowlStyles = BOWL_STYLES;
  readonly shownRoom = computed(() => this.draftRoom() ?? this.store.room());
  private roomDrag: {id: number; hit: RoomHit; dx: number; dy: number} | null = null;
  private lastLevels = 0;

  constructor() {
    this.store.load();
    this.store.widgetsMounted.update(n => n + 1);
    // On the bar for good: the room stays, the dog is out walking the app.
    effect(() => {
      this.dogAway();
      untracked(() => this.showDog());
    });
    // The first check-in widget on the screen is the dog's home; when it goes, the next one is.
    effect(() => {
      if (this.store.dogHome() === null) untracked(() => this.store.dogHome.set(this.hostToken));
    });
    effect(() => {
      if (this.isHome()) untracked(() => this.store.widgetInView.set(this.inView));
    });
    // A new look rebuilds the dog (once it is back home, if it is out fetching).
    // The room follows saved changes, edits and the selection.
    effect(() => {
      this.shownRoom();
      this.selected();
      this.editing();
      untracked(() => this.renderRoom());
    });
    effect(() => {
      const config = this.companion();
      untracked(() => {
        if (this.viewReady && !this.ownDogOut && JSON.stringify(config) !== this.builtFor) this.buildDog(config);
      });
    });
  }

  ngAfterViewInit() {
    const stage = this.stage().nativeElement;
    stage.insertAdjacentHTML('afterbegin', `<defs>${STYLE_FILTERS}${SHADOW_PAINT}</defs>`);
    this.layers = makeLayers(stage);
    this.roomView = new RoomView(stage, this.layers.shadow, this.layers.held);
    this.viewReady = true;
    this.measure();
    this.buildDog(this.companion());
    this.showDog();

    const resize = new ResizeObserver(() => this.measure());
    resize.observe(this.scene().nativeElement);
    // Whether the widget can be seen: it keeps the dog going, and in the mixed mode the dog walks out onto the
    // bottom of the screen while the widget is scrolled away.
    const visibility = new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      this.visible = entry.isIntersecting;
      this.inView = entry.intersectionRatio >= 0.4;
      if (this.isHome()) this.store.widgetInView.set(this.inView);
      if (this.visible) this.start();
    }, {threshold: [0, 0.4]});
    visibility.observe(this.scene().nativeElement);
    this.observers.push(resize, visibility);
    this.start();
    this.watchUnlocks();
  }

  /** Shows the next unlock once the dog has finished celebrating and fetching. */
  private watchUnlocks() {
    this.unlockTimer = setInterval(() => {
      const pending = this.store.pendingUnlocks();
      const host = this.store.unlockHost();
      if (!pending.length) {
        if (host === this.hostToken) this.store.unlockHost.set(null);
        if (this.unlock()) this.unlock.set(null);
        return;
      }
      if (host && host !== this.hostToken) return;
      const busy = this.confetti || this.onOverlay || this.drag || this.editorOpen()
        || ['celebrate', 'catchConfetti', 'fetch'].includes(this.actor?.action?.name ?? '');
      if (!this.unlock() && busy) return;
      this.store.unlockHost.set(this.hostToken);
      if (this.unlock()?.id !== pending[0].id) this.unlock.set(pending[0]);
    }, 500);
  }

  readonly pendingCount = computed(() => this.store.pendingUnlocks().length);

  equipUnlock() {
    const achievement = this.unlock();
    if (!achievement) return;
    this.unlock.set(null);
    this.store.acknowledge([achievement.id], achievement.rewards).subscribe({error: () => this.error.set('APP.CHECK_IN.SAVE_ERROR')});
  }

  closeUnlock() {
    const achievement = this.unlock();
    if (!achievement) return;
    this.unlock.set(null);
    this.store.acknowledge([achievement.id]).subscribe({error: () => this.error.set('APP.CHECK_IN.SAVE_ERROR')});
  }

  skipUnlocks() {
    this.unlock.set(null);
    this.store.acknowledge(this.store.pendingUnlocks().map(a => a.id)).subscribe({error: () => this.error.set('APP.CHECK_IN.SAVE_ERROR')});
  }

  /** Whether a toy can be picked: everyday toys always, rewards once earned. */
  toyAvailable(toy: Toy): boolean {
    return !toy.mesh || this.unlockedRewards().has(toy.id);
  }

  toyRequirement(toy: Toy): string {
    const achievement = achievementFor(toy.id);
    if (!achievement) return '';
    return this.i18n.instant(achievement.kind === 'total' ? 'APP.CHECK_IN.ACHIEVEMENT.TOTAL' : 'APP.CHECK_IN.ACHIEVEMENT.STREAK',
      {count: achievement.threshold});
  }

  ngOnDestroy() {
    // A dog out on the screen is not lost with the widget: the bar's dog goes back to the bar, and in the mixed mode
    // this widget's dog goes onto the bar, each with the toy if it carries it.
    const held = this.toy?.state === 'held' ? this.toy : undefined;
    if (this.lent) this.returnLent(held);
    else if (this.ownDogOut && this.mode() === 'mixed') this.handOverToBar(held);
    this.onOverlay = false;
    this.confetti?.destroy();
    this.confetti = undefined;
    this.updatePin();
    this.store.widgetsMounted.update(n => Math.max(0, n - 1));
    if (this.isHome()) {
      this.store.widgetInView.set(false);
      this.store.dogHome.set(null);
    }
    // The widget may have been removed from its board: ask again whether the dog still has a home.
    this.store.load();
    clearInterval(this.unlockTimer);
    if (this.store.unlockHost() === this.hostToken) this.store.unlockHost.set(null);
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.observers.forEach(observer => observer.disconnect());
    this.overlay?.root.remove();
    clearTimeout(this.caughtTimer);
  }

  /* ------------------------------------------------------------------ dog and scene ------------------------------- */

  private measure() {
    const scene = this.scene().nativeElement;
    const w = scene.clientWidth, h = scene.clientHeight;
    if (w === 0 || h === 0) return;
    const ground = h - Math.max(12, Math.min(30, h * 0.11));
    this.size = {w, h, ground};
    this.roomSize = {w, h, ground, floorTop: RoomView.floorTop(h, ground)};
    const stage = this.stage().nativeElement;
    stage.setAttribute('width', String(w));
    stage.setAttribute('height', String(h));
    stage.setAttribute('viewBox', `0 0 ${w} ${h}`);
    // The first real size places the dog and its toy; later resizes keep them where they are.
    const first = !this.placed;
    this.placed = true;
    if (this.actor && !this.ownDogOut) {
      this.actor.scale = this.dogScale();
      this.actor.bounds = {left: 4, right: w - 4, ground, confine: true};
      const [lo, hi] = this.actor.footRange();
      this.actor.placeAt(first ? lo + (hi - lo) * 0.3 : clamp(this.actor.x, lo, hi), ground);
      this.effects.scale = this.actor.scale;
    }
    if (this.toy && !this.onOverlay && this.toy.node.parentNode === this.layers?.toy) {
      this.toy.scale = this.toyTarget();
      this.toy.placeAt([first ? w * 0.84 : clamp(this.toy.floor[0], w * 0.08, w - 12), ground]);
    }
    this.renderRoom();
  }

  /* ------------------------------------------------------------------ room ----------------------------------------- */

  renderRoom() {
    if (!this.roomView || !this.roomSize.w) return;
    this.lastLevels = performance.now();
    this.roomView.render(this.shownRoom(), this.roomSize, this.store.levelsNow(), this.selected(), this.editing());
  }

  /** Bowls in stage pixels, and whether the dog would find anything in them. */
  private bowlX(bowl: 'food' | 'water'): number {
    return this.shownRoom().bowls[bowl] * this.size.w;
  }

  startEditing() {
    if (this.onOverlay || this.confetti) return;
    this.draftRoom.set(structuredClone(this.store.room()));
    this.selected.set(null);
    this.roomError.set(null);
    this.editing.set(true);
    // The dog sits out of the way while its room changes.
    this.actor?.play(sit(3600));
    this.renderRoom();
  }

  finishEditing(save: boolean) {
    const draft = this.draftRoom();
    this.editing.set(false);
    this.selected.set(null);
    if (save && draft) {
      this.store.saveRoom(draft).subscribe({
        next: () => this.roomError.set(null),
        error: response => this.roomError.set(response?.error?.message ?? 'APP.CHECK_IN.ROOM.SAVE_ERROR'),
      });
    }
    this.draftRoom.set(null);
    this.actor?.play(happyHop(2));
    this.renderRoom();
  }

  private updateDraft(change: (room: RoomConfig) => RoomConfig) {
    const draft = this.draftRoom();
    if (!draft) return;
    this.draftRoom.set(change(structuredClone(draft)));
    this.renderRoom();
  }

  surface(type: 'floor' | 'wall'): {style: string; color: string} {
    return this.shownRoom()[type];
  }

  itemAvailable(item: RoomItem<string>): boolean {
    return !item.reward || this.unlockedRewards().has(item.id);
  }

  setFloor(id: FloorId) {
    const item = FLOORS.find(f => f.id === id)!;
    if (!this.itemAvailable(item)) return;
    this.updateDraft(room => ({...room, floor: {style: id, color: item.color!}}));
  }

  setWall(id: WallId) {
    const item = WALLS.find(w => w.id === id)!;
    if (!this.itemAvailable(item)) return;
    this.updateDraft(room => ({...room, wall: {style: id, color: item.color!}}));
  }

  setSurfaceColor(surface: 'floor' | 'wall', color: string) {
    this.updateDraft(room => ({...room, [surface]: {...room[surface], color}}));
  }

  setBowls(style: BowlStyle) {
    if (!this.itemAvailable(BOWL_STYLES.find(b => b.id === style)!)) return;
    this.updateDraft(room => ({...room, bowls: {...room.bowls, style}}));
  }

  addDecoration(id: DecorationId) {
    if (!this.itemAvailable(DECORATIONS.find(d => d.id === id)!)) return;
    this.updateDraft(room => ({...room, decorations: [...room.decorations, defaultPlacement(id)].slice(-40)}));
    this.selected.set(this.draftRoom()!.decorations.length - 1);
    this.renderRoom();
  }

  scaleSelected(factor: number) {
    const index = this.selected();
    if (index === null) return;
    this.updateDraft(room => {
      room.decorations[index].s = clamp(room.decorations[index].s * factor, 0.4, 2.5);
      return room;
    });
  }

  flipSelected() {
    const index = this.selected();
    if (index === null) return;
    this.updateDraft(room => {
      room.decorations[index].flip = !room.decorations[index].flip;
      return room;
    });
  }

  removeSelected() {
    const index = this.selected();
    if (index === null) return;
    this.selected.set(null);
    this.updateDraft(room => ({...room, decorations: room.decorations.filter((_, i) => i !== index)}));
  }

  rewardOfRoomItem(type: 'floor' | 'wall' | 'decoration' | 'bowls', id: string): Reward {
    return {type, id} as Reward;
  }

  roomItemRequirement(id: string): string {
    return this.toyRequirement({id} as Toy);
  }

  private onRoomPointerDown(event: PointerEvent, hit: RoomHit | null): boolean {
    if (!this.editing()) {
      if (hit?.kind === 'bowl') {
        this.refillBowl(hit.bowl);
        return true;
      }
      return false;
    }
    event.preventDefault();
    if (!hit) {
      this.selected.set(null);
      this.renderRoom();
      return true;
    }
    const [x, y] = this.scenePoint(event);
    const room = this.draftRoom()!;
    const [ox, oy] = hit.kind === 'decoration'
      ? [room.decorations[hit.index].x * this.size.w, room.decorations[hit.index].y * this.size.h]
      : [room.bowls[hit.bowl] * this.size.w, this.size.ground];
    this.roomDrag = {id: event.pointerId, hit, dx: ox - x, dy: oy - y};
    this.selected.set(hit.kind === 'decoration' ? hit.index : null);
    this.scene().nativeElement.setPointerCapture(event.pointerId);
    this.renderRoom();
    return true;
  }

  private onRoomPointerMove(event: PointerEvent) {
    const drag = this.roomDrag;
    if (!drag || drag.id !== event.pointerId) return;
    const [x, y] = this.scenePoint(event);
    const nx = clamp((x + drag.dx) / this.size.w, 0, 1), ny = clamp((y + drag.dy) / this.size.h, 0, 1);
    this.updateDraft(room => {
      if (drag.hit.kind === 'decoration') {
        room.decorations[drag.hit.index].x = nx;
        room.decorations[drag.hit.index].y = ny;
      } else {
        room.bowls[drag.hit.bowl] = nx;
      }
      return room;
    });
  }

  refillBowl(bowl: 'food' | 'water') {
    if (this.store.levelsNow()[bowl] > 0.95) {
      if (!this.dogAway()) this.actor?.play(eatFrom(bowl, () => this.bowlX(bowl), true));
      return;
    }
    this.store.refill(bowl).subscribe({
      next: () => this.renderRoom(),
      error: () => this.error.set('APP.CHECK_IN.ROOM.REFILL_ERROR'),
    });
    this.renderRoom();
    const [x] = [this.bowlX(bowl)];
    this.effects.emit('sparkle', [x, this.size.ground - 14], 1);
    // A full bowl is hard to resist.
    if (this.actor?.interruptible && !this.dogAway()) this.actor.play(eatFrom(bowl, () => this.bowlX(bowl), true));
  }

  private dogScale(): number {
    if (!this.rig) return 1;
    const {w, h} = this.size;
    const m = this.rig.metrics;
    const reference = Math.min((h * 0.62) / 125, (w * 0.5) / 150);
    const breedSize = resolveDog(this.companion()).shape.size;
    return Math.max(0.2, Math.min(reference * breedSize, (h * 0.86) / m.height, (w * 0.62) / m.length));
  }

  /**
   * The toy's size for the dog that plays with it now: this widget's dog, or the bar's (smaller) dog while the dog is
   * on the bar; it follows the dog's size and the size the user picked.
   */
  private toyTarget(): number {
    const dogScale = this.lent?.actor.scale
      ?? (this.dogAway() && this.onBar() ? barDogScale(this.dogSize()) : this.actor?.scale ?? this.dogScale());
    return toyScaleFor(dogScale, this.dogSize(), this.toySize());
  }

  /** Draws the dog in its style. */
  private buildDog(config: CompanionConfig) {
    if (!this.layers) return;
    this.builtFor = JSON.stringify(config);
    this.installDog(new DogRig(resolveDog(config), findStyle(config.style).id), config);
  }

  private installDog(view: DogView, config: CompanionConfig) {
    if (!this.layers) return;
    const previous = this.actor;
    this.rig?.root.remove();
    this.rig = view;
    this.layers.dog.appendChild(this.rig.root);
    this.actor = new DogActor(this.rig, this.effects);
    // Now and then (rarely) the dog eats or drinks, or sits hopefully by an empty bowl.
    this.actor.extraIdles = () => {
      if (this.editing()) return [];
      const levels = this.store.levelsNow();
      return (['food', 'water'] as const).map(bowl => [levels[bowl] > 0.08 ? 0.3 : 0.15,
        () => eatFrom(bowl, () => this.bowlX(bowl), this.store.levelsNow()[bowl] > 0.08)] as [number, () => Action]);
    };
    const {w, ground} = this.size;
    this.actor.scale = this.dogScale();
    this.actor.bounds = {left: 4, right: w - 4, ground, confine: true};
    const [lo, hi] = this.actor.footRange(previous?.facing ?? 1);
    this.actor.placeAt(clamp(previous?.x ?? lo + (hi - lo) * 0.3, lo, hi), ground, previous?.facing ?? 1);
    this.effects.attach(this.layers.fx);
    this.effects.scale = this.actor.scale;
    this.actor.update(0.016);

    const toy = findToy(config.toy);
    this.toy?.setStyleFilter(toyFilter(findStyle(config.style).id));
    if (!this.toy || this.toy.toy.id !== toy.id) {
      const at = this.toy?.floor[0] ?? w * 0.8;
      this.toy?.node.remove();
      this.toy = new ThrownToy(toy);
      this.toy.scale = this.toyTarget();
      this.toy.setStyleFilter(toyFilter(findStyle(config.style).id));
      this.layers.toy.appendChild(this.toy.node);
      this.toy.placeAt([clamp(at, w * 0.1, w - 12), ground]);
    }
  }

  private start() {
    if (this.frame || !this.viewReady) return;
    this.lastTime = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.tick(dt);
      // Off screen and nothing going on outside the widget: rest until it is visible again.
      if (!this.visible && !this.onOverlay && !this.overlay && !this.confetti && !this.drag) {
        this.frame = 0;
        return;
      }
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  /** This widget's own dog is out on the overlay (not the bar's). */
  private get ownDogOut(): boolean {
    return this.onOverlay && !this.lent;
  }

  private tick(dt: number) {
    if (!this.lent && (!this.actor || !this.rig)) return;
    if (!this.layers) return;
    const toy = this.toy;
    // The dog seen: the bar's while it is lent here, this widget's while it is home (not while it is on the bar,
    // where the bar draws and moves it: hidden here, it does nothing, so nothing of it shows).
    if (this.lent) this.lent.actor.update(dt);
    else if (!this.dogAway()) this.actor!.update(dt);
    const actor = this.lent?.actor ?? this.actor!, rig = this.lent?.rig ?? this.rig!;
    // This widget's dog, out on the screen, grows or shrinks to the size it will have where it is going.
    if (this.ownDogOut) {
      const target = this.homeOnBar() ? barDogScale(this.dogSize()) : this.dogScale();
      actor.scale += (target - actor.scale) * (1 - Math.exp(-4 * dt));
      this.effects.scale = actor.scale;
    }
    if (toy) {
      // The toy keeps to the size of the dog playing with it.
      toy.scale += (this.toyTarget() - toy.scale) * (1 - Math.exp(-6 * dt));
      toy.update(dt);
      const stage = this.onOverlay && this.overlay ? this.overlay : this.layers;
      if (toy.state === 'held') {
        if (toy.node.parentNode !== stage.held) stage.held.appendChild(toy.node);
        toy.hold(actor.mouth(), rig.headAngle(), actor.facing);
      } else if (toy.node.parentNode === stage.held) {
        stage.toy.appendChild(toy.node);
      }
      // Once the dog has let go of it (it is home, or the bar's dog is on its way back) and the toy has settled, the
      // toy comes back into the widget: at once when it lies in the widget, after fading out when it lies elsewhere.
      const letGo = !this.onOverlay || this.lentReturning;
      if (letGo && this.overlay && toy.node.parentNode === this.overlay.toy && toy.still) {
        const rect = this.scene().nativeElement.getBoundingClientRect();
        const inWidget = this.widgetSeen() && toy.floor[0] > rect.left - 30 && toy.floor[0] < rect.right + 30
          && Math.abs(toy.floor[1] - (rect.top + this.size.ground)) < 60;
        this.toyFade = inWidget ? 0 : this.toyFade - dt * 1.6;
        toy.node.style.opacity = this.toyFade > 0 ? this.toyFade.toFixed(2) : '';
        if (this.toyFade <= 0) {
          this.toyFade = 1;
          this.layers.toy.appendChild(toy.node);
          toy.placeAt([clamp(toy.floor[0] - rect.left, this.size.w * 0.08, this.size.w - 12), this.size.ground]);
          if (!this.onOverlay) this.removeOverlay();
        }
      }
    }
    this.effects.update(dt);
    this.lent?.effects.update(dt);
    if (performance.now() - this.lastLevels > 30_000) this.renderRoom();
    if (this.confetti && !this.confetti.update(dt)) this.confetti = undefined;
    if (this.onOverlay && this.overlay) this.updateShadow(actor, rig, this.overlay);
    else if (!this.dogAway()) this.updateShadow(actor, rig, this.layers);
    this.layers.shadow.style.display = this.onOverlay ? 'none' : '';
    if (this.onOverlay) this.updateChip(actor);
    this.updatePin();
  }

  /** Keeps the dog where it is while it is busy here (see CheckInStore.pinned). */
  private updatePin() {
    const want = this.lent ? 'bar' : this.onOverlay || this.confetti ? 'widget' : null;
    if (want === this.pin) return;
    if (want || this.store.pinned() === this.pin) this.store.pinned.set(want);
    this.pin = want;
  }

  private updateShadow(actor: DogActor, rig: DogView, layers: StageLayers) {
    const m = rig.metrics;
    const [cx] = rig.bodyPoint([m.bodyLength * 0.45, 0]);
    // The shadow follows the dog's footprint as it turns, and shrinks and fades as it leaves the ground.
    const height = Math.max(0.45, 1 - actor.lift / 120);
    const rx = Math.max(6, rig.groundSpan() * 1.12 * height);
    layers.shadow.setAttribute('cx', cx.toFixed(1));
    layers.shadow.setAttribute('cy', (actor.y + 1.5).toFixed(1));
    layers.shadow.setAttribute('rx', rx.toFixed(1));
    layers.shadow.setAttribute('ry', Math.max(3, rx * 0.2).toFixed(1));
    layers.shadow.setAttribute('opacity', (0.45 + 0.55 * height).toFixed(2));
  }

  /* ------------------------------------------------------------------ clicks ---------------------------------------- */

  onPointerDown(event: PointerEvent) {
    const actor = this.actor, rig = this.rig, toy = this.toy;
    // While a dog is out only the toy can be thrown again, once the bar's dog has brought it back.
    if (!actor || !rig || (this.onOverlay && !this.lentReturning)) return;
    const target = event.target as Element;
    const point = this.scenePoint(event);
    this.pointer = [event.clientX, event.clientY];
    this.hint.set(false);
    if (!this.onOverlay && this.roomView && this.onRoomPointerDown(event, this.roomView.hit(target))) return;
    // On the bar, the dog is not here to react; a thrown toy is still fetched (by the dog from the bar).
    const away = this.dogAway();

    if (toy && target.closest('.ci-toy') && toy.still && (away || actor.interruptible)) {
      event.preventDefault();
      this.scene().nativeElement.setPointerCapture(event.pointerId);
      this.drag = {id: event.pointerId, samples: [{t: performance.now(), x: event.clientX, y: event.clientY}]};
      if (toy.node.parentNode === this.layers?.toy) this.toyHomeX = toy.floor[0];
      this.ensureOverlay();
      this.overlay!.toy.appendChild(toy.node);
      toy.dragTo([event.clientX, event.clientY]);
      if (this.lent) {
        // The bar's dog, on its way back, stops and watches the toy.
        this.lentReturning = false;
        this.lent.actor.play(watchToy(() => this.pointer));
      } else if (!away) {
        actor.play(watchToy(() => this.scenePoint({clientX: this.pointer[0], clientY: this.pointer[1]})));
      }
      this.start();
      return;
    }

    if (away || this.onOverlay || !actor.interruptible) return;
    actor.boredFor = 0;
    if (target.closest('.dog')) {
      const [mx, my] = actor.mouth();
      const headReach = HEAD_HIT * rig.metrics.headScale * actor.scale;
      if (Math.hypot(point[0] - mx, point[1] - my) < headReach * 1.4 && point[1] < my + headReach * 0.3) {
        actor.play(pet());
        return;
      }
      let pick = Math.floor(Math.random() * CLICK_REACTIONS.length);
      if (pick === this.lastReaction) pick = (pick + 1) % CLICK_REACTIONS.length;
      this.lastReaction = pick;
      actor.play(CLICK_REACTIONS[pick]());
      return;
    }
    // A click on the ground calls the dog over.
    actor.play(goTo(point[0]));
  }

  onPointerMove(event: PointerEvent) {
    if (this.roomDrag) {
      this.onRoomPointerMove(event);
      return;
    }
    if (!this.drag || event.pointerId !== this.drag.id || !this.toy) return;
    const now = performance.now();
    this.drag.samples.push({t: now, x: event.clientX, y: event.clientY});
    this.pointer = [event.clientX, event.clientY];
    this.drag.samples = this.drag.samples.filter(sample => now - sample.t < 120);
    this.toy.dragTo([event.clientX, event.clientY]);
  }

  onPointerUp(event: PointerEvent) {
    if (this.roomDrag?.id === event.pointerId) {
      this.roomDrag = null;
      return;
    }
    if (!this.drag || event.pointerId !== this.drag.id || !this.toy || !this.actor) return;
    const samples = this.drag.samples;
    this.drag = null;
    const last = samples[samples.length - 1];
    const first = samples.find(sample => last.t - sample.t < 90) ?? samples[0];
    const dt = Math.max(16, last.t - first.t) / 1000;
    const velocity: Vec = samples.length > 1 ? [(last.x - first.x) / dt, (last.y - first.y) / dt] : [0, 0];
    const rect = this.scene().nativeElement.getBoundingClientRect();
    const groundScreen = rect.top + this.size.ground;
    const overScene = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY <= groundScreen
      && event.clientY >= rect.top - 40;
    this.toy.launch([event.clientX, event.clientY], velocity, overScene ? groundScreen : null);
    this.goFetch();
  }

  private scenePoint(event: {clientX: number; clientY: number}): Vec {
    const rect = this.scene().nativeElement.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  /* ------------------------------------------------------------------ fetch ------------------------------------------ */

  private ensureOverlay() {
    if (this.overlay) return;
    const root = document.createElement('div');
    root.className = 'hl-dog-overlay';
    Object.assign(root.style, {position: 'fixed', inset: '0', pointerEvents: 'none', overflow: 'hidden', zIndex: '1050'});
    const svg = document.createElementNS(SVG_NS, 'svg') as SVGSVGElement;
    Object.assign(svg.style, {position: 'absolute', inset: '0', width: '100%', height: '100%', overflow: 'visible'});
    root.appendChild(svg);
    const chip = document.createElement('div');
    chip.className = 'hl-dog-chip';
    chip.style.display = 'none';
    root.appendChild(chip);
    document.body.appendChild(root);
    svg.insertAdjacentHTML('afterbegin', `<defs>${STYLE_FILTERS}${SHADOW_PAINT}</defs>`);
    this.overlay = {root, svg, chip, ...makeLayers(svg)};
  }

  private removeOverlay() {
    this.overlay?.root.remove();
    this.overlay = undefined;
  }

  /** The dog leaves the widget for the overlay over the whole screen, and goes after the toy. */
  private goFetch() {
    if (this.dogAway()) {
      this.fetchWithBarDog();
      return;
    }
    const actor = this.actor, rig = this.rig, toy = this.toy;
    if (!actor || !rig || !toy) return;
    this.ensureOverlay();
    const overlay = this.overlay!;
    overlay.shadow.style.display = '';
    const rect = this.scene().nativeElement.getBoundingClientRect();
    this.homeX = actor.x;
    overlay.dog.appendChild(rig.root);
    actor.placeAt(rect.left + actor.x, rect.top + actor.y);
    actor.bounds = {...actor.bounds, confine: false};
    this.effects.attach(overlay.fx);
    this.onOverlay = true;
    this.away.set(true);
    this.playing.set(true);
    this.barX = null;
    this.dropOnBar = false;
    // Back into the widget; if the widget cannot be seen any more (scrolled away), onto the bar in the mixed mode.
    const home = (): Vec => {
      if (this.homeOnBar()) {
        this.barX ??= actor.x - this.store.barArea.left;
        return this.store.barPoint(this.barX);
      }
      const r = this.scene().nativeElement.getBoundingClientRect();
      return [r.left + this.homeX, r.top + this.size.ground];
    };
    actor.play(fetch(toy, home, phase => this.onFetchPhase(phase)), happyHop(2), sit(3));
    this.start();
  }

  /** Whether the widget can be seen well enough to bring the toy back into it. */
  private widgetSeen(): boolean {
    const scene = this.scene().nativeElement;
    if (!scene.isConnected || !this.inView) return false;
    const rect = scene.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  /**
   * Where a dog out fetching takes the toy: into the widget while it can be seen; otherwise onto the bar, for the
   * bar's dog always, for this widget's dog in the mixed mode (in the widget mode it lives in the widget only).
   */
  private homeOnBar(): boolean {
    if (this.widgetSeen()) return false;
    return !!this.lent || (this.mode() === 'mixed' && this.store.onDashboard());
  }

  /**
   * The dog is on the bar: the bar lends it, it runs from there after the toy, brings it back into the widget and
   * goes back to the bar. No dog of the widget's own shows up. If the bar has no dog to lend (it is hidden, or the
   * dog is busy helping), the toy just lands and comes back into the widget.
   */
  private fetchWithBarDog() {
    const toy = this.toy;
    if (!toy) return;
    this.ensureOverlay();
    const overlay = this.overlay!;
    overlay.shadow.style.display = '';
    // Still out (on its way back to the bar): it turns round and goes again.
    let lent = this.lent;
    if (!lent) {
      lent = (this.onBar() ? this.store.barDog?.lend() : null) ?? undefined;
      if (!lent) {
        this.start();
        return;
      }
      this.lent = lent;
      overlay.dog.appendChild(lent.rig.root);
      lent.actor.placeAt(lent.origin[0] + lent.actor.x, lent.origin[1] + lent.actor.y);
      lent.actor.bounds = {...lent.actor.bounds, confine: false};
      lent.effects.attach(overlay.fx);
    }
    const dog = lent;
    this.lentReturning = false;
    this.onOverlay = true;
    this.away.set(true);
    this.playing.set(true);
    this.updatePin();
    const dropX = clamp(this.toyHomeX || this.size.w * 0.8, this.size.w * 0.15, this.size.w * 0.85);
    // Into the widget while it can be seen; otherwise the toy goes onto the bar with the dog.
    const home = (): Vec => {
      if (this.homeOnBar()) return dog.home();
      const r = this.scene().nativeElement.getBoundingClientRect();
      return [r.left + dropX, r.top + this.size.ground];
    };
    const dropped = (phase: FetchPhase) => {
      if (phase !== 'done') return;
      // The toy is down: it can be thrown again while the dog goes back.
      this.lentReturning = true;
      this.away.set(false);
      this.playing.set(false);
    };
    dog.actor.play(fetch(toy, home, dropped), happyHop(1), backTo(() => dog.home(), () => this.returnLent()));
    this.start();
  }

  /** The bar's dog is back on the bar (or on its way there, with the toy if it still carries it). */
  private returnLent(toy?: ThrownToy) {
    const lent = this.lent;
    if (!lent) return;
    this.lent = undefined;
    this.lentReturning = false;
    lent.giveBack(toy);
    this.onOverlay = false;
    this.away.set(false);
    this.playing.set(false);
    if (this.overlay) {
      this.overlay.chip.style.display = 'none';
      this.overlay.shadow.style.display = 'none';
    }
    this.updatePin();
  }

  /**
   * This widget's dog goes onto the bar from where it is on the screen (it took the toy there, or the widget went
   * away); here it is back home, hidden while it is on the bar.
   */
  private handOverToBar(toy?: ThrownToy) {
    const actor = this.actor;
    if (!actor) return;
    this.store.barArrival = {at: [actor.x, actor.y], facing: actor.facing, toy, time: performance.now()};
    this.enterWidget(this.homeX);
  }

  private onFetchPhase(phase: FetchPhase) {
    if (phase === 'drop') this.dropOnBar = this.homeOnBar();
    if (phase !== 'done' || !this.actor) return;
    if (this.dropOnBar) {
      this.handOverToBar();
      return;
    }
    const rect = this.scene().nativeElement.getBoundingClientRect();
    this.enterWidget(this.actor.x - rect.left);
  }

  /** Home: the dog is back into the widget, at `x`. */
  private enterWidget(x: number) {
    if (!this.actor || !this.rig || !this.layers) return;
    this.layers.dog.appendChild(this.rig.root);
    this.actor.scale = this.dogScale();
    this.effects.scale = this.actor.scale;
    this.actor.placeAt(x, this.size.ground);
    this.actor.bounds = {left: 4, right: this.size.w - 4, ground: this.size.ground, confine: true};
    this.effects.attach(this.layers.fx);
    this.onOverlay = false;
    this.away.set(false);
    this.playing.set(false);
    if (this.overlay) {
      this.overlay.chip.style.display = 'none';
      this.overlay.shadow.style.display = 'none';
    }
    this.updatePin();
    // The look may have changed while the dog was out.
    if (this.rig && JSON.stringify(this.companion()) !== this.builtFor) this.buildDog(this.companion());
  }

  /** While the dog is off the screen, a chip at the edge shows where it is and how far. */
  private updateChip(actor: DogActor) {
    const chip = this.overlay?.chip;
    if (!chip) return;
    const w = window.innerWidth, h = window.innerHeight, margin = 70;
    const x = actor.x, y = actor.y;
    const outside = x < -10 || x > w + 10 || y < 0 || y > h + 40;
    if (!outside) {
      chip.style.display = 'none';
      return;
    }
    const cx = clamp(x, margin, w - margin), cy = clamp(y, margin, h - margin);
    const angle = Math.atan2(y - cy, x - cx) * 180 / Math.PI;
    const meters = Math.max(1, Math.round(Math.hypot(x - cx, y - cy) / 40));
    chip.style.display = 'flex';
    chip.style.left = `${cx}px`;
    chip.style.top = `${cy}px`;
    chip.innerHTML = `<span class="hl-dog-chip-arrow" style="transform: rotate(${angle.toFixed(0)}deg)">➜</span>`
      + `<span>${escapeHtml(this.companion().name)} · ${meters} m</span>`;
  }

  /* ------------------------------------------------------------------ check-in ---------------------------------- */

  checkIn() {
    if (this.busy() || this.checkedIn() || (this.onOverlay && !this.lentReturning)) return;
    if (this.dogAway()) {
      // The dog celebrates on the bar (see the assistant); the counter still bumps here.
      this.busy.set(true);
      this.store.checkIn().subscribe({
        next: () => {
          this.busy.set(false);
          this.bump.set(true);
          setTimeout(() => this.bump.set(false), 900);
        },
        error: () => {
          this.busy.set(false);
          this.error.set('APP.CHECK_IN.ERROR');
        },
      });
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.store.checkIn().subscribe({
      next: () => {
        this.busy.set(false);
        this.bump.set(true);
        setTimeout(() => this.bump.set(false), 900);
        this.celebrate();
      },
      error: () => {
        this.busy.set(false);
        this.error.set('APP.CHECK_IN.ERROR');
      },
    });
  }

  /** The dog hops and barks, confetti bursts out of the button, and the dog tries to catch as much as it can. */
  private celebrate() {
    const actor = this.actor;
    if (!actor) return;
    const sceneEl = this.scene().nativeElement;
    const floor = () => {
      const rect = sceneEl.getBoundingClientRect();
      return {left: rect.left, right: rect.right, ground: rect.top + this.size.ground, bottom: window.innerHeight + 80};
    };
    this.confetti?.destroy();
    const burst = new ConfettiBurst(floor);
    burst.toStage = ([x, y]) => {
      const rect = sceneEl.getBoundingClientRect();
      return [x - rect.left, y - rect.top];
    };
    this.confetti = burst;
    const button = this.checkInButton()?.nativeElement.getBoundingClientRect();
    const from: Vec = button ? [button.left + button.width / 2, button.top + 4] : [window.innerWidth / 2, window.innerHeight / 2];
    burst.fire(from, 150, Math.min(1.25, Math.max(0.75, sceneEl.clientHeight / 320)));
    this.caught.set(0);
    clearTimeout(this.caughtTimer);
    actor.play(celebrate(), catchConfetti(burst, () => this.caught.update(n => (n ?? 0) + 1)), happyHop(2), sit(4));
    this.caughtTimer = setTimeout(() => this.caught.set(null), 16000);
    this.start();
  }

  /* ------------------------------------------------------------------ editor and toys ---------------------------- */

  chooseToy(toy: Toy) {
    if (toy.id === this.companion().toy || !this.toyAvailable(toy)) return;
    this.store.saveCompanion({...this.savedCompanion(), toy: toy.id as ToyId}).subscribe({error: () => this.error.set('APP.CHECK_IN.SAVE_ERROR')});
  }

  toyLabel(toy: Toy): string {
    return labelIn(toy.label, this.language.currentLanguage());
  }

  /** The toy's name inside a sentence. */
  toyInSentence(toy: Toy): string {
    const label = this.toyLabel(toy);
    return label.charAt(0).toLowerCase() + label.slice(1);
  }

  openEditor() {
    this.editorOpen.set(true);
  }

  saveCompanion(config: CompanionConfig) {
    this.store.saveCompanion(config).subscribe({error: () => this.error.set('APP.CHECK_IN.SAVE_ERROR')});
  }
}

/** A soft contact shadow: dark under the dog, fading out to nothing. */
const SHADOW_PAINT = `<radialGradient id="ci-shadow"><stop offset="0" stop-color="#140a00" stop-opacity=".34"/>
  <stop offset=".55" stop-color="#140a00" stop-opacity=".2"/><stop offset="1" stop-color="#140a00" stop-opacity="0"/></radialGradient>`;

function makeLayers(svg: SVGSVGElement): StageLayers {
  const g = () => document.createElementNS(SVG_NS, 'g') as SVGGElement;
  const shadow = document.createElementNS(SVG_NS, 'ellipse') as SVGEllipseElement;
  shadow.setAttribute('fill', 'url(#ci-shadow)');
  const toy = g(), dog = g(), held = g(), fx = g();
  svg.append(shadow, toy, dog, held, fx);
  return {shadow, dog, toy, held, fx};
}

/** While a toy is held up, the dog crouches, wags and watches it. */
function watchToy(where: () => Vec): Action {
  return {
    name: 'watchToy',
    interruptible: true,
    update: dog => {
      const [x] = where();
      if (Math.abs(x - dog.x) > dog.px(10)) dog.facing = x > dog.x ? 1 : -1;
      dog.excitement = 1;
      return false;
    },
    pose: (dog, p) => {
      const m = dog.metrics;
      p.bodyRot += 12;
      p.bodyY += 3;
      p.legs.frontFar = {foot: {dx: m.chestDepth * 0.35, dy: 0}};
      p.legs.frontNear = {foot: {dx: m.chestDepth * 0.45, dy: 0}};
      p.neck -= 22;
      p.head -= 12;
      p.ears -= 0.8;
      p.tail += 30;
      p.jaw = 0.3;
      p.tongue = 0.5;
    },
  };
}

/** Runs back to a point on the screen (the dog's spot on the bar), then calls `then`; gives up after a while. */
function backTo(where: () => Vec, then: () => void): Action {
  let time = 0;
  return {
    name: 'backTo',
    interruptible: false,
    update(dog, dt) {
      time += dt;
      const [x, y] = where();
      if (dog.moveTo(x, y, 210, dt) || time > 10) {
        then();
        return true;
      }
      return false;
    },
    pose: (_dog, p) => {
      p.tail += 15;
    },
  };
}

function goTo(x: number): Action {
  return {
    name: 'goTo',
    interruptible: true,
    update: (dog, dt) => dog.moveTo(clamp(x, dog.bounds.left + dog.px(30), dog.bounds.right - dog.px(30)), dog.bounds.ground, 90, dt),
    pose: (_dog, p) => {
      p.ears -= 0.4;
      p.tail += 15;
    },
  };
}

/** Polish has three plural forms for "days"; English has two. */
export function pluralForm(n: number, language: string): 'ONE' | 'FEW' | 'MANY' {
  if (n === 1) return 'ONE';
  if (language !== 'pl') return 'MANY';
  const tens = n % 100, ones = n % 10;
  return ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? 'FEW' : 'MANY';
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]!));
}
