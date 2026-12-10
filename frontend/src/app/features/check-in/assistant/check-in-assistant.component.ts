import {Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, signal, untracked, viewChild} from '@angular/core';
import {NavigationEnd, Router} from '@angular/router';
import {toSignal} from '@angular/core/rxjs-interop';
import {filter, map} from 'rxjs';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {BAR_GROUND, BAR_HEIGHT, BarDog, CheckInStore, LentDog} from '../check-in.service';
import {barDogScale, CompanionConfig, resolveDog} from '../dog/companion';
import {ThrownToy} from '../dog/thrown-toy';
import {DogRig, DogView} from '../dog/dog-rig';
import {findStyle} from '../dog/styles';
import {Action, celebrate, CLICK_REACTIONS, DogActor, happyHop, pet, sit, sitPose} from '../dog/dog-actor';
import {EffectLayer} from '../dog/effects';
import {clamp, Vec} from '../dog/geometry';
import {STUDIO_HELP_STEPS, STUDIO_TOUR_STEPS, TourKind, TourService} from '../../../core/services/tour.service';
import {LayoutService} from '../../../core/services/layout.service';
import {LabIconComponent} from '../../../shared/components/lab-icon/lab-icon.component';

const SVG_NS = 'http://www.w3.org/2000/svg';
const GROUND = BAR_GROUND;
/** How long the dog has to be held before it waits for a question, in milliseconds. */
const HOLD_MS = 1600;
/** The tour's steps the dog can explain, in the order the help lists them. */
const HELP_STEPS = ['BOARDS', 'ADD_WIDGET', 'INTEGRATIONS', 'MONITORING', 'AUTOMATION', 'USERS', 'SETTINGS', 'ACCOUNT'];

/**
 * The check-in dog as a little assistant. While the check-in widget is on one of the user's boards but cannot be
 * seen (or the user keeps the dog on the bar), the dog walks along the bottom of the window, over the page and out
 * of the way of clicks. Holding it fills a ring round the pointer; once full, the dog sits and waits for a
 * question, and an answer is shown the way the tour shows it, with the dog running over to the right place.
 */
@Component({
  selector: 'app-check-in-assistant',
  standalone: true,
  imports: [TranslatePipe, LabIconComponent],
  templateUrl: './check-in-assistant.component.html',
  styleUrl: './check-in-assistant.component.scss',
})
export class CheckInAssistantComponent {
  readonly store = inject(CheckInStore);
  private tour = inject(TourService);
  private layout = inject(LayoutService);
  private router = inject(Router);
  private i18n = inject(TranslateService);
  private host = inject(ElementRef<HTMLElement>);
  private stageRef = viewChild<ElementRef<SVGSVGElement>>('stage');
  private panelRef = viewChild<ElementRef<HTMLElement>>('panel');

  readonly shown = computed(() => this.store.onBar() && !this.layout.chromeHidden());
  readonly name = computed(() => this.store.companionView().name);
  /** The ring round the pointer while the dog is held. */
  readonly hold = signal<{x: number; y: number; progress: number} | null>(null);
  /** Where the help opens (above the dog), while the dog waits for a question. */
  readonly panel = signal<{left: number; bottom: number} | null>(null);
  private readonly url = toSignal(
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), map(event => event.urlAfterRedirects)),
    {initialValue: this.router.url});
  /** In Widget Studio the dog answers questions about the studio, from the studio's tutorial. */
  readonly inStudio = computed(() => this.url().startsWith('/widget-builder'));
  private readonly helpKind = computed<TourKind>(() => this.inStudio() ? 'studio' : 'app');
  readonly questions = computed(() => {
    if (this.inStudio()) return STUDIO_HELP_STEPS;
    const ids = new Set(this.tour.steps().map(step => step.id));
    return HELP_STEPS.filter(id => ids.has(id));
  });
  /** Where the questions' texts are: the app's help or the studio's. */
  readonly questionPrefix = computed(() => this.inStudio() ? 'APP.STUDIO.HELP.Q.' : 'APP.CHECK_IN.ASSISTANT.Q.');

  private rig?: DogView;
  private actor?: DogActor;
  private builtFor = '';
  private shadow?: SVGEllipseElement;
  private fx?: SVGGElement;
  private readonly effects = new EffectLayer(() => this.i18n.instant('APP.CHECK_IN.BARK'));
  private frame = 0;
  private last = 0;
  private width = 0;
  private left = 0;
  /** Where the bar is: beside the navigation, as wide as the page. */
  readonly barLeft = signal(0);
  readonly barWidth = signal(0);
  private press: {id: number; x: number; y: number; at: number} | null = null;
  /** What the dog is busy with for the help: waiting for a question, or showing an answer. */
  private helping: 'waiting' | 'guiding' | null = null;
  private lastCheers = -1;
  /** The dog is out of the bar, lent to a widget (fetching a toy): the widget moves and draws it meanwhile. */
  private lent = false;
  private readonly barDog: BarDog = {lend: () => this.lend()};
  /** A toy the dog brought onto the bar (from a widget that went away): it drops it, and the toy fades away. */
  private carried?: {toy: ThrownToy; fade: number};

  constructor() {
    effect(() => {
      const shown = this.shown();
      const config = this.store.companionView();
      untracked(() => this.update(shown, config));
    });
    // A check-in made while the dog is out here is celebrated here.
    effect(() => {
      const cheers = this.store.cheers();
      untracked(() => {
        if (this.lastCheers >= 0 && cheers > this.lastCheers && this.actor && this.shown() && !this.helping && !this.lent) {
          this.actor.play(celebrate(), happyHop(2), sit(3));
        }
        this.lastCheers = cheers;
      });
    });
    // Once the explained step is closed, the dog goes back to its walk.
    effect(() => {
      const active = this.tour.active();
      untracked(() => {
        if (!active && this.helping === 'guiding') this.release();
      });
    });
    const onVisibility = () => {
      if (!document.hidden) this.start();
    };
    document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() => {
      if (this.store.barDog === this.barDog) this.store.barDog = null;
      cancelAnimationFrame(this.frame);
      document.removeEventListener('visibilitychange', onVisibility);
    });
    this.store.load();
  }

  /* ------------------------------------------------------------------ the dog ----------------------------------- */

  private update(shown: boolean, config: CompanionConfig) {
    this.store.barDog = shown ? this.barDog : (this.store.barDog === this.barDog ? null : this.store.barDog);
    // Where the bar is, also while it is hidden: a widget's dog may need to come onto it.
    this.measure();
    // Out with a widget: it comes back as it is, and is redrawn here (if need be) once back.
    if (this.lent) return;
    if (!shown) {
      this.closeHelp();
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      return;
    }
    // The stage is drawn by the template once shown; build on the next frame.
    this.measure();
    requestAnimationFrame(() => {
      if (!this.shown() || this.lent) return;
      if (JSON.stringify(config) !== this.builtFor || !this.actor || !this.rig?.root.isConnected) this.build(config);
      this.start();
    });
  }

  private build(config: CompanionConfig) {
    const svg = this.stageRef()?.nativeElement;
    if (!svg) return;
    this.builtFor = JSON.stringify(config);
    const spec = resolveDog(config);
    const rig = new DogRig(spec, findStyle(config.style).id);
    const previous = this.actor;
    this.measure();
    const shadow = document.createElementNS(SVG_NS, 'ellipse') as SVGEllipseElement;
    shadow.setAttribute('fill', 'url(#as-shadow)');
    const fx = document.createElementNS(SVG_NS, 'g') as SVGGElement;
    svg.replaceChildren(svg.querySelector('defs') ?? this.defs(), shadow, rig.root, fx);
    this.shadow = shadow;
    this.fx = fx;
    this.rig = rig;
    const actor = new DogActor(rig, this.effects);
    actor.scale = barDogScale(spec.shape.size);
    actor.bounds = {left: 6, right: this.width - 6, ground: GROUND, confine: true};
    this.effects.attach(fx);
    this.effects.scale = actor.scale;
    const arrival = this.store.takeArrival();
    if (arrival) {
      // Comes over from where it was on the screen (a widget's fetch), carrying the toy, if any.
      const rect = svg.getBoundingClientRect();
      actor.placeAt(clamp(arrival.at[0] - rect.left, 6, this.width - 6), arrival.at[1] - rect.top, arrival.facing);
      this.carry(arrival.toy);
      actor.play(goHome(arrival.toy));
    } else if (previous) {
      actor.placeAt(previous.x, GROUND, previous.facing);
    } else {
      // Walks in from the side it is nearer to.
      const [lo, hi] = actor.walkRange();
      actor.placeAt(lo, GROUND, 1);
      const target = lo + (hi - lo) * (0.25 + Math.random() * 0.4);
      actor.play(walkTo(target));
    }
    this.actor = actor;
    this.last = performance.now();
  }

  private defs(): SVGDefsElement {
    const defs = document.createElementNS(SVG_NS, 'defs') as SVGDefsElement;
    defs.innerHTML = `<radialGradient id="as-shadow"><stop offset="0" stop-color="#140a00" stop-opacity=".3"/>
      <stop offset=".6" stop-color="#140a00" stop-opacity=".16"/><stop offset="1" stop-color="#140a00" stop-opacity="0"/></radialGradient>`;
    return defs;
  }

  private measure() {
    // The bar spans the page, not the navigation beside it.
    const main = this.host.nativeElement.parentElement as HTMLElement | null;
    const rect = main?.getBoundingClientRect();
    this.left = rect?.left ?? 0;
    this.width = Math.max(200, rect?.width ?? window.innerWidth);
    this.barLeft.set(this.left);
    this.barWidth.set(this.width);
    this.store.barArea = {left: this.left, width: this.width};
    if (this.actor) this.actor.bounds = {...this.actor.bounds, right: this.width - 6};
  }

  @HostListener('window:resize')
  onResize() {
    this.measure();
  }

  /* ------------------------------------------------------------------ lending the dog to a widget --------------- */

  private lend(): LentDog | null {
    const actor = this.actor, rig = this.rig, svg = this.stageRef()?.nativeElement;
    if (this.lent || !actor || !rig || !svg || !rig.root.isConnected || !this.shown() || this.helping || this.panel()) return null;
    this.cancelHold();
    this.lent = true;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (this.shadow) this.shadow.style.display = 'none';
    const homeX = actor.x;
    const origin = (): Vec => {
      const rect = svg.getBoundingClientRect();
      return [rect.left, rect.top];
    };
    const [ox, oy] = origin();
    return {
      actor, rig, effects: this.effects, origin: [ox, oy],
      home: () => {
        const [left, top] = origin();
        return [left + homeX, top + GROUND];
      },
      giveBack: toy => this.takeBack(actor, rig, origin(), toy),
    };
  }

  /** The dog is home from a widget's errand: back onto the bar, where it is on the screen now. */
  private takeBack(actor: DogActor, rig: DogView, [left, top]: Vec, toy?: ThrownToy) {
    if (!this.lent) return;
    this.lent = false;
    const svg = this.stageRef()?.nativeElement;
    const fx = this.fx;
    if (!svg || !this.shown() || this.actor !== actor || !fx || fx.parentNode !== svg) {
      // The bar went away meanwhile: drawn afresh when it is back.
      toy?.node.remove();
      rig.root.remove();
      this.effects.clear();
      this.actor = undefined;
      this.rig = undefined;
      this.builtFor = '';
      this.update(this.shown(), this.store.companionView());
      return;
    }
    svg.insertBefore(rig.root, fx);
    this.effects.attach(fx);
    if (this.shadow) this.shadow.style.display = '';
    // Where it is now; away from the bar (the widget went away while it was out), it walks back down, with the toy.
    const x = clamp(actor.x - left, 6, this.width - 6), y = actor.y - top;
    actor.placeAt(x, y);
    actor.bounds = {left: 6, right: this.width - 6, ground: GROUND, confine: true};
    if (toy || Math.abs(y - GROUND) > 1) {
      this.carry(toy);
      actor.play(goHome(toy));
    } else {
      actor.placeAt(x, GROUND);
    }
    this.update(this.shown(), this.store.companionView());
    this.start();
  }

  /** Takes over a toy in the dog's mouth, drawn above the dog. */
  private carry(toy?: ThrownToy) {
    this.carried?.toy.node.remove();
    this.carried = undefined;
    const svg = this.stageRef()?.nativeElement;
    if (!toy || !svg || !this.fx) {
      toy?.node.remove();
      return;
    }
    toy.node.style.opacity = '';
    svg.insertBefore(toy.node, this.fx);
    this.carried = {toy, fade: 1};
  }

  private updateCarried(dt: number) {
    const carried = this.carried, actor = this.actor, rig = this.rig;
    if (!carried) return;
    const toy = carried.toy;
    if (toy.state === 'held' && actor && rig) {
      toy.hold(actor.mouth(), rig.headAngle(), actor.facing);
      return;
    }
    toy.update(dt);
    // Lying on the bar, it fades away: it is back in its widget.
    if (!toy.still) return;
    carried.fade -= dt * 1.6;
    toy.node.style.opacity = Math.max(0, carried.fade).toFixed(2);
    if (carried.fade <= 0) {
      toy.node.remove();
      this.carried = undefined;
    }
  }

  private start() {
    if (this.frame || !this.actor || document.hidden || this.lent) return;
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (!this.shown() || document.hidden || !this.actor || !this.rig || this.lent) {
        this.frame = 0;
        return;
      }
      this.actor.update(dt);
      this.updateCarried(dt);
      this.effects.update(dt);
      this.updateHold();
      this.placeShadow();
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  private placeShadow() {
    const rig = this.rig, actor = this.actor;
    if (!rig || !actor || !this.shadow) return;
    const m = rig.metrics;
    const [cx] = rig.bodyPoint([m.bodyLength * 0.45, 0]);
    const height = Math.max(0.45, 1 - actor.lift / 120);
    const rx = Math.max(5, rig.groundSpan() * 1.1 * height);
    this.shadow.setAttribute('cx', cx.toFixed(1));
    this.shadow.setAttribute('cy', String(GROUND + 1.5));
    this.shadow.setAttribute('rx', rx.toFixed(1));
    this.shadow.setAttribute('ry', Math.max(2.5, rx * 0.2).toFixed(1));
  }

  /* ------------------------------------------------------------------ holding the dog ---------------------------- */

  pointerDown(event: PointerEvent) {
    if (!(event.target as Element).closest('.dog') || !this.actor || this.lent) return;
    event.preventDefault();
    if (this.helping === 'waiting') return;
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    this.press = {id: event.pointerId, x: event.clientX, y: event.clientY, at: performance.now()};
    this.hold.set({x: event.clientX, y: event.clientY, progress: 0});
    // It stops and looks up, expecting something.
    if (this.actor.interruptible && !this.helping) this.actor.play(attend());
  }

  pointerMove(event: PointerEvent) {
    const press = this.press;
    if (!press || press.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12) this.cancelHold();
  }

  pointerUp(event: PointerEvent) {
    const press = this.press;
    if (!press || press.id !== event.pointerId) return;
    const quick = performance.now() - press.at < 300;
    this.cancelHold();
    // A click is a pat, as in the widget.
    if (quick && this.actor && !this.helping) {
      this.actor.play(Math.random() < 0.25 ? pet() : CLICK_REACTIONS[Math.floor(Math.random() * CLICK_REACTIONS.length)]());
    }
  }

  private cancelHold() {
    if (this.press && this.actor?.action?.name === 'attend') this.actor.play(sit(1.2));
    this.press = null;
    this.hold.set(null);
  }

  private updateHold() {
    const press = this.press;
    if (!press) return;
    const progress = Math.min(1, (performance.now() - press.at) / HOLD_MS);
    this.hold.set({x: press.x, y: press.y, progress});
    if (progress >= 1) {
      this.press = null;
      this.hold.set(null);
      this.openHelp();
    }
  }

  readonly ringLength = 2 * Math.PI * 17;

  /* ------------------------------------------------------------------ help -------------------------------------- */

  private openHelp() {
    const actor = this.actor;
    if (!actor || this.lent) return;
    this.helping = 'waiting';
    actor.play(waitForCommand());
    const x = this.left + actor.x;
    this.panel.set({left: clamp(x - 150, 8, window.innerWidth - 316), bottom: BAR_HEIGHT - 8});
    setTimeout(() => this.panelRef()?.nativeElement.querySelector<HTMLElement>('button')?.focus(), 30);
  }

  /** Closes the help; the dog stands up and walks on. */
  closeHelp() {
    if (!this.panel() && this.helping !== 'waiting') return;
    this.panel.set(null);
    if (this.helping === 'waiting') this.release();
  }

  private release() {
    this.helping = null;
    if (this.actor) {
      this.actor.faceViewer = false;
      this.actor.play(sit(0.8));
    }
  }

  @HostListener('document:pointerdown', ['$event'])
  outside(event: PointerEvent) {
    if (!this.panel()) return;
    const target = event.target as Node;
    if (this.panelRef()?.nativeElement.contains(target)) return;
    if ((target as Element).closest?.('app-check-in-assistant .dog')) return;
    this.closeHelp();
  }

  @HostListener('document:keydown.escape')
  escape() {
    this.closeHelp();
  }

  /** Answers a question: the dog runs to what it is about, and the tour explains it. */
  async ask(id: string) {
    this.panel.set(null);
    const actor = this.actor;
    if (!actor || this.lent) return;
    const kind = this.helpKind();
    if (id === 'TOUR') {
      this.helping = 'guiding';
      actor.faceViewer = false;
      actor.play(waitForCommand());
      if (kind === 'studio') this.tour.startStudio();
      else this.tour.start();
      return;
    }
    const steps = kind === 'studio' ? STUDIO_TOUR_STEPS : this.tour.steps();
    const step = steps.find(s => s.id === id);
    if (!step) return;
    this.helping = 'guiding';
    // Adding a widget is explained on a board.
    if (id === 'ADD_WIDGET' && !this.router.url.startsWith('/dashboard')) await this.router.navigateByUrl('/dashboard');
    const target = step.target ? document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`) : null;
    const rect = target?.getBoundingClientRect();
    // A target beside the bar (the navigation) is as near as the dog can get, facing either way.
    const [lo, hi] = actor.walkRange();
    const x = rect && rect.width ? clamp(rect.left + rect.width / 2 - this.left, lo, hi) : actor.x;
    actor.faceViewer = false;
    actor.play(runTo(x, () => this.tour.explain(id, kind)), waitForCommand());
  }
}

/**
 * Comes down onto the bar from wherever it is on the screen, straight down; drops the toy it carries, if any, once
 * there.
 */
function goHome(toy?: ThrownToy): Action {
  let t = 0, dropped = !toy;
  return {
    name: 'goHome', interruptible: false,
    update(dog, dt) {
      if (!dog.moveTo(dog.x, dog.bounds.ground, 210, dt)) return false;
      if (dropped) return true;
      t += dt;
      if (t > 0.3) {
        toy!.drop(dog.mouth(), dog.bounds.ground);
        dropped = true;
      }
      return false;
    },
    pose(_dog, p) {
      p.tail += 15;
      if (!dropped) {
        p.jaw = t > 0.25 ? 0.6 : 0.12;
        p.neck += 40 * Math.sin(Math.min(1, t / 0.3) * Math.PI / 2);
      }
    },
  };
}

/** Walks to a point of the bar. */
function walkTo(x: number): Action {
  return {
    name: 'walkTo', interruptible: true,
    update: (dog, dt) => dog.moveTo(x, dog.bounds.ground, 52, dt),
    pose: () => undefined,
  };
}

/**
 * Runs to a point of the bar, then calls `then`. It also stops (and calls `then`) once it no longer gets any closer,
 * say against the edge of the bar, or after a few seconds whatever happens, so the answer always comes.
 */
function runTo(x: number, then: () => void): Action {
  let done = false, best = Infinity, stuck = 0, time = 0;
  const finish = () => {
    if (done) return;
    done = true;
    then();
  };
  return {
    name: 'runTo', interruptible: false,
    update(dog, dt) {
      time += dt;
      if (dog.moveTo(x, dog.bounds.ground, 230, dt)) finish();
      const gap = Math.abs(dog.x - x);
      if (gap < best - 0.5) {
        best = gap;
        stuck = 0;
      } else {
        stuck += dt;
      }
      if (stuck > 0.35 || time > 4) finish();
      return done;
    },
    pose: () => undefined,
  };
}

/** Stops, looks up at the viewer and waits a moment (while it is being held). */
function attend(): Action {
  let t = 0;
  return {
    name: 'attend', interruptible: true, rate: 9,
    update(_dog, dt) {
      t += dt;
      return t > 8;
    },
    pose(_dog, p) {
      p.headYaw += 40;
      p.head -= 8;
      p.ears -= 0.4;
      p.tail += 14;
    },
  };
}

/** Sits facing the viewer, ears up, tail going: waiting for a command (or showing an answer). */
function waitForCommand(): Action {
  let t = 0;
  return {
    name: 'standby', interruptible: false, rate: 8,
    update(dog, dt) {
      t += dt;
      dog.faceViewer = true;
      return false;
    },
    pose(dog, p) {
      sitPose(dog, p, 1);
      p.headRoll += Math.sin(t * 0.9) * 8;
      p.ears -= 0.5;
      p.tail += Math.sin(t * 9) * 10;
      p.jaw = 0.25;
      p.tongue = 0.35;
    },
    end(dog) {
      dog.faceViewer = false;
    },
  };
}
