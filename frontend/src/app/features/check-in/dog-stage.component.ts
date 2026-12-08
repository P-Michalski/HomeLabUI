import {Component, effect, ElementRef, input, OnDestroy, output, untracked, viewChild} from '@angular/core';
import {CompanionConfig, resolveDog} from './dog/companion';
import {DogRig, DogView, neutralState} from './dog/dog-rig';
import {findStyle} from './dog/styles';
import {CLICK_REACTIONS, DogActor, pet, SHOWCASE} from './dog/dog-actor';
import {solvePose, standingPose} from './dog/pose';
import {EffectLayer} from './dog/effects';
import {DEG} from './dog/geometry';

const SVG_NS = 'http://www.w3.org/2000/svg';
const W = 240, H = 170, GROUND = 150;
/** How flat the turntable looks: the viewer is a little above the dog. */
const TILT = 0.2;
const TABLE = 92;

/**
 * A dog on its own little stage. Three uses:
 * - a still portrait for the pickers, seen from three quarters (the default),
 * - a live dog that wanders about (`animated`),
 * - a turntable (`animated` and `turntable`): the dog stays where it is and only breathes, blinks and wags until
 *   an animation is asked for with play(); dragging turns the view all the way round it.
 */
@Component({
  selector: 'app-dog-stage',
  standalone: true,
  template: `<svg #svg class="block h-full w-full" [class.dog-turntable]="turntable()" [attr.viewBox]="viewBox"
                  preserveAspectRatio="xMidYMax meet" (pointerdown)="press($event)" (pointermove)="drag($event)"
                  (pointerup)="release($event)" (pointercancel)="release($event)"></svg>`,
  styles: `
    :host { display: block; }
    .dog-turntable { cursor: grab; touch-action: none; user-select: none; }
    .dog-turntable:active { cursor: grabbing; }
  `,
})
export class DogStageComponent implements OnDestroy {
  config = input.required<CompanionConfig>();
  animated = input(false);
  turntable = input(false);
  /** The angle a still portrait is seen from, in degrees: 0 is a strict profile, 90 the front. */
  angle = input(27);
  /** Turns the turntable slowly on its own. */
  autoRotate = input(false);
  /** Bark text for the live preview. */
  bark = input('Woof!');
  /** The showcase animation now playing on the turntable, or null when the dog is just standing. */
  playing = output<string | null>();

  readonly viewBox = `0 0 ${W} ${H}`;
  private svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private actor?: DogActor;
  private rig?: DogView;
  private shadow?: SVGEllipseElement;
  private ticks?: SVGPathElement;
  private frame = 0;
  private last = 0;
  private readonly effects = new EffectLayer(() => this.bark());

  // The turntable: where the view is, how fast it is still turning after a flick, and the drag in progress.
  private view = 0.22;
  private spin = 0;
  private grab: {id: number; x: number; moved: number; at: number} | null = null;
  private current: string | null = null;
  private currentAction: unknown = null;

  constructor() {
    effect(() => {
      const config = this.config();
      const animated = this.animated();
      const turntable = this.turntable();
      const angle = this.angle();
      untracked(() => this.build(config, animated, turntable, angle));
    });
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.frame);
  }

  /** Plays one of the showcase animations on the turntable (see SHOWCASE). */
  play(id: string) {
    const actor = this.actor;
    const item = SHOWCASE.find(entry => entry.id === id);
    if (!actor || !item) return;
    const action = item.make();
    actor.lift = 0;
    actor.play(action);
    this.current = id;
    this.currentAction = action;
    this.playing.emit(id);
  }

  /** Stops what the dog is doing: back to standing. */
  stop() {
    const actor = this.actor;
    if (!actor) return;
    actor.action?.end?.(actor);
    actor.action = null;
    this.setCurrent(null);
  }

  /** Turns the view to an angle (radians; 0 shows the dog from its side, π/2 from the front). */
  lookFrom(angle: number) {
    // The short way round.
    let gap = (angle - this.view) % (Math.PI * 2);
    if (gap > Math.PI) gap -= Math.PI * 2;
    if (gap < -Math.PI) gap += Math.PI * 2;
    this.target = this.view + gap;
    this.spin = 0;
  }

  private target: number | null = null;

  private setCurrent(id: string | null) {
    if (this.current === id) return;
    this.current = id;
    this.currentAction = null;
    this.playing.emit(id);
  }

  private build(config: CompanionConfig, animated: boolean, turntable: boolean, angle: number) {
    const spec = resolveDog(config);
    const rig = new DogRig(spec, findStyle(config.style).id);
    const svg = this.svg().nativeElement;
    const m = rig.metrics;
    const shadow = document.createElementNS(SVG_NS, 'ellipse') as SVGEllipseElement;
    shadow.setAttribute('fill', 'rgba(20,10,0,0.16)');
    const fx = document.createElementNS(SVG_NS, 'g') as SVGGElement;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.shadow = shadow;
    this.rig = rig;

    if (!animated) {
      // A portrait: three quarters on, head turned a little to the viewer, filling its tile.
      const a = angle * DEG, cos = Math.abs(Math.cos(a)), sin = Math.abs(Math.sin(a));
      const front = m.bodyLength - m.centerX + m.chestDepth * 0.4 + 32 * m.headScale;
      const back = m.centerX + m.chestDepth * 0.5 + 8;
      const width = (front + back) * cos + m.chestDepth * 0.9 * sin + 10;
      const scale = Math.min((GROUND - 24) / m.height, (W - 30) / width);
      const state = neutralState();
      const pose = standingPose();
      pose.headYaw = 14;
      pose.tail = 8;
      solvePose(pose, m, state);
      state.scale = scale;
      state.yaw = a;
      state.x = W / 2 - ((front - back) / 2) * Math.cos(a) * scale;
      state.y = GROUND;
      svg.replaceChildren(shadow, rig.root, fx);
      rig.render(state);
      this.placeShadow(rig, W / 2 - ((front - back) / 2) * Math.cos(a) * scale + ((m.bodyLength * 0.45 - m.centerX) * Math.cos(a)) * scale, 0);
      this.actor = undefined;
      return;
    }

    const fit = Math.min((GROUND - 30) / m.height, (W - 56) / m.length);
    // The live preview shows the size as chosen (next to a Labrador).
    const scale = Math.min(fit, Math.min((GROUND - 16) / 132, (W - 52) / 160) * spec.shape.size);
    const previous = this.actor;
    this.effects.attach(fx);
    this.effects.scale = turntable ? scale * 0.8 : scale;
    // Bubbles and puffs go the way the dog is seen to face, which on the turntable is not the way it thinks it faces.
    const seenFacing = () => rig.bodyPoint([m.bodyLength, 0])[0] >= rig.bodyPoint([0, 0])[0] ? 1 : -1;
    const actor = new DogActor(rig, turntable ? {emit: (kind, at) => this.effects.emit(kind, at, seenFacing())} : this.effects);
    actor.scale = scale;

    if (turntable) {
      const table = document.createElementNS(SVG_NS, 'g') as SVGGElement;
      table.setAttribute('pointer-events', 'none');
      table.innerHTML = `<ellipse cx="${W / 2}" cy="${GROUND + 2}" rx="${TABLE}" ry="${TABLE * TILT}" fill="currentColor" fill-opacity=".055"/>
        <ellipse cx="${W / 2}" cy="${GROUND + 2}" rx="${TABLE - 9}" ry="${(TABLE - 9) * TILT}" fill="none" stroke="currentColor"
          stroke-opacity=".1" stroke-width=".8"/>
        <path fill="none" stroke="currentColor" stroke-opacity=".34" stroke-width="2.2" stroke-linecap="round"/>`;
      this.ticks = table.querySelector('path') as SVGPathElement;
      // A wide transparent sheet, so the dog can be turned by dragging anywhere on the stage.
      const sheet = document.createElementNS(SVG_NS, 'rect');
      sheet.setAttribute('width', String(W));
      sheet.setAttribute('height', String(H));
      sheet.setAttribute('fill', 'transparent');
      svg.replaceChildren(sheet, table, shadow, rig.root, fx);
      actor.autoIdle = false;
      actor.bounds = {left: -1000, right: 1000, ground: GROUND};
      actor.placeAt(W / 2, GROUND, 1);
      actor.viewYaw = this.view;
      this.current = null;
      this.currentAction = null;
      this.playing.emit(null);
    } else {
      this.ticks = undefined;
      svg.replaceChildren(shadow, rig.root, fx);
      actor.bounds = {left: 8, right: W - 8, ground: GROUND};
      actor.placeAt(previous?.x ?? W * 0.3, GROUND, previous?.facing ?? 1);
    }
    this.actor = actor;
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (turntable) this.turn(actor, dt);
      actor.update(dt);
      this.effects.update(dt);
      this.placeShadow(rig, rig.bodyPoint([m.bodyLength * 0.45, 0])[0], actor.lift);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  /** One frame of the turntable: a flick keeps turning and slows down; the marks on the table go round. */
  private turn(actor: DogActor, dt: number) {
    if (this.target !== null) {
      const gap = this.target - this.view;
      this.view += gap * (1 - Math.exp(-9 * dt));
      if (Math.abs(gap) < 0.004) {
        this.view = this.target;
        this.target = null;
      }
    } else if (!this.grab) {
      this.view += this.spin * dt;
      this.spin *= Math.exp(-2.6 * dt);
      if (Math.abs(this.spin) < 0.02) this.spin = 0;
      if (this.autoRotate() && !this.spin) this.view += 0.55 * dt;
    }
    actor.viewYaw = this.view;
    if (this.current && actor.action !== this.currentAction) this.setCurrent(null);
    const ticks = this.ticks;
    if (!ticks) return;
    let d = '';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + this.view;
      const x = W / 2 + Math.cos(a) * (TABLE - 9), y = GROUND + 2 + Math.sin(a) * (TABLE - 9) * TILT;
      // Every sixth mark is longer, so a full turn can be told from a quarter.
      const len = i % 6 === 0 ? 5 : 0.01;
      d += `M${x.toFixed(1)} ${y.toFixed(1)}l${(Math.cos(a) * len).toFixed(1)} ${(Math.sin(a) * len * TILT).toFixed(1)}`;
    }
    ticks.setAttribute('d', d);
  }

  private placeShadow(rig: DogView, x: number, lift: number) {
    const rx = Math.max(6, rig.groundSpan() * Math.max(0.45, 1 - lift / 120));
    this.shadow?.setAttribute('cx', x.toFixed(1));
    this.shadow?.setAttribute('cy', String(GROUND + 1.5));
    this.shadow?.setAttribute('rx', rx.toFixed(1));
    this.shadow?.setAttribute('ry', Math.max(3, rx * 0.16).toFixed(1));
  }

  press(event: PointerEvent) {
    if (!this.actor) return;
    if (!this.turntable()) {
      this.poke(event);
      return;
    }
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    this.grab = {id: event.pointerId, x: event.clientX, moved: 0, at: performance.now()};
    this.spin = 0;
    this.target = null;
  }

  drag(event: PointerEvent) {
    const grab = this.grab;
    if (!grab || grab.id !== event.pointerId) return;
    const svg = this.svg().nativeElement;
    // A drag across the whole stage is about a full turn.
    const perPixel = (Math.PI * 2.2) / Math.max(120, svg.clientWidth);
    const dx = event.clientX - grab.x;
    const now = performance.now();
    const dt = Math.max(0.008, (now - grab.at) / 1000);
    grab.x = event.clientX;
    grab.at = now;
    grab.moved += Math.abs(dx);
    // The near side of the dog follows the pointer.
    this.view -= dx * perPixel;
    this.spin = this.spin * 0.5 + (-dx * perPixel / dt) * 0.5;
  }

  release(event: PointerEvent) {
    const grab = this.grab;
    if (!grab || grab.id !== event.pointerId) return;
    this.grab = null;
    if (performance.now() - grab.at > 120) this.spin = 0;
    this.spin = Math.max(-9, Math.min(9, this.spin));
    // A press that did not drag is a pat, as on the dashboard.
    if (grab.moved < 4) this.poke(event);
  }

  /** A click on the dog gets a reaction, as on the dashboard. */
  private poke(event: PointerEvent) {
    const actor = this.actor;
    if (!actor || !actor.interruptible) return;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    if (!hit?.closest('.dog')) return;
    const action = Math.random() < 0.25 ? pet() : CLICK_REACTIONS[Math.floor(Math.random() * CLICK_REACTIONS.length)]();
    actor.play(action);
    if (this.turntable()) this.setCurrent(null);
  }
}
