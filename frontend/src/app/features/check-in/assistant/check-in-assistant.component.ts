import {Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, signal, untracked, viewChild} from '@angular/core';
import {NavigationEnd, Router} from '@angular/router';
import {toSignal} from '@angular/core/rxjs-interop';
import {filter, map} from 'rxjs';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {CheckInStore} from '../check-in.service';
import {CompanionConfig, resolveDog} from '../dog/companion';
import {DogRig, DogView} from '../dog/dog-rig';
import {findStyle} from '../dog/styles';
import {Action, celebrate, CLICK_REACTIONS, DogActor, happyHop, pet, sit, sitPose} from '../dog/dog-actor';
import {EffectLayer} from '../dog/effects';
import {clamp} from '../dog/geometry';
import {STUDIO_HELP_STEPS, STUDIO_TOUR_STEPS, TourKind, TourService} from '../../../core/services/tour.service';
import {LayoutService} from '../../../core/services/layout.service';
import {LabIconComponent} from '../../../shared/components/lab-icon/lab-icon.component';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Height of the strip along the bottom of the window the dog walks in, in pixels. */
const BAR_HEIGHT = 124;
const GROUND = BAR_HEIGHT - 10;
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
        if (this.lastCheers >= 0 && cheers > this.lastCheers && this.actor && this.shown() && !this.helping) {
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
      cancelAnimationFrame(this.frame);
      document.removeEventListener('visibilitychange', onVisibility);
    });
    this.store.load();
  }

  /* ------------------------------------------------------------------ the dog ----------------------------------- */

  private update(shown: boolean, config: CompanionConfig) {
    if (!shown) {
      this.closeHelp();
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      return;
    }
    // The stage is drawn by the template once shown; build on the next frame.
    this.measure();
    requestAnimationFrame(() => {
      if (!this.shown()) return;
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
    this.rig = rig;
    const actor = new DogActor(rig, this.effects);
    actor.scale = clamp(0.7 * spec.shape.size, 0.42, 0.86);
    actor.bounds = {left: 6, right: this.width - 6, ground: GROUND, confine: true};
    this.effects.attach(fx);
    this.effects.scale = actor.scale;
    if (previous) {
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
    if (this.actor) this.actor.bounds = {...this.actor.bounds, right: this.width - 6};
  }

  @HostListener('window:resize')
  onResize() {
    this.measure();
  }

  private start() {
    if (this.frame || !this.actor || document.hidden) return;
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (!this.shown() || document.hidden || !this.actor || !this.rig) {
        this.frame = 0;
        return;
      }
      this.actor.update(dt);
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
    if (!(event.target as Element).closest('.dog') || !this.actor) return;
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
    if (!actor) return;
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
    if (!actor) return;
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
