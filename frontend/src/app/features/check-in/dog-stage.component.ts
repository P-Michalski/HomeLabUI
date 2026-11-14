import {Component, effect, ElementRef, input, OnDestroy, untracked, viewChild} from '@angular/core';
import {CompanionConfig, resolveDog} from './dog/companion';
import {DogView, neutralState} from './dog/dog-rig';
import {createDogView} from './dog/view-factory';
import {findStyle} from './dog/styles';
import {CLICK_REACTIONS, DogActor, pet} from './dog/dog-actor';
import {solvePose, standingPose} from './dog/pose';
import {EffectLayer} from './dog/effects';

const SVG_NS = 'http://www.w3.org/2000/svg';
const W = 240, H = 170, GROUND = 152;

/**
 * A dog on its own little stage: a still portrait for the breed and coat pickers, or a live, clickable preview
 * in the editor that follows every change.
 */
@Component({
  selector: 'app-dog-stage',
  standalone: true,
  template: `<svg #svg class="block h-full w-full" [attr.viewBox]="viewBox" preserveAspectRatio="xMidYMax meet"
                  (pointerdown)="poke($event)"></svg>`,
  styles: `:host { display: block; }`,
})
export class DogStageComponent implements OnDestroy {
  config = input.required<CompanionConfig>();
  animated = input(false);
  /** Bark text for the live preview. */
  bark = input('Woof!');

  readonly viewBox = `0 0 ${W} ${H}`;
  private svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private actor?: DogActor;
  private shadow?: SVGEllipseElement;
  private frame = 0;
  private last = 0;
  private readonly effects = new EffectLayer(() => this.bark());

  constructor() {
    effect(() => {
      const config = this.config();
      const animated = this.animated();
      untracked(() => this.build(config, animated));
    });
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.frame);
    this.buildToken++;
    this.view?.dispose?.();
  }

  private buildToken = 0;
  private view?: DogView;

  private build(config: CompanionConfig, animated: boolean) {
    const token = ++this.buildToken;
    const spec = resolveDog(config);
    void createDogView(spec, findStyle(config.style).id).then(view => {
      if (token !== this.buildToken) {
        view.dispose?.();
        return;
      }
      this.view?.dispose?.();
      this.view = view;
      this.show(view, spec, animated);
    });
  }

  private show(rig: DogView, spec: ReturnType<typeof resolveDog>, animated: boolean) {
    const svg = this.svg().nativeElement;
    const m = rig.metrics;
    const fit = Math.min((GROUND - 26) / m.height, (W - 44) / m.length);
    // The live preview shows the size as chosen (next to a Labrador); portraits always fill their tile.
    const scale = animated ? Math.min(fit, Math.min((GROUND - 12) / 125, (W - 40) / 150) * spec.shape.size) : fit;
    const shadow = document.createElementNS(SVG_NS, 'ellipse') as SVGEllipseElement;
    shadow.setAttribute('fill', 'rgba(20,10,0,0.14)');
    const fx = document.createElementNS(SVG_NS, 'g') as SVGGElement;
    svg.replaceChildren(shadow, rig.root, fx);
    this.shadow = shadow;
    cancelAnimationFrame(this.frame);
    this.frame = 0;

    if (!animated) {
      const state = neutralState();
      solvePose(standingPose(), m, state);
      state.scale = scale;
      const front = m.bodyLength - m.centerX + m.chestDepth * 0.4 + 32 * m.headScale;
      const back = m.centerX + m.chestDepth * 0.5 + 8;
      state.x = W / 2 - (front - back) / 2 * scale;
      state.y = GROUND;
      rig.render(state);
      this.placeShadow(rig, state.x, scale);
      this.actor = undefined;
      return;
    }

    const previous = this.actor;
    this.effects.attach(fx);
    this.effects.scale = scale;
    const actor = new DogActor(rig, this.effects);
    actor.scale = scale;
    actor.bounds = {left: 8, right: W - 8, ground: GROUND};
    actor.placeAt(previous?.x ?? W * 0.3, GROUND, previous?.facing ?? 1);
    this.actor = actor;
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      actor.update(dt);
      this.effects.update(dt);
      this.placeShadow(rig, actor.x, scale, actor.lift);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  private placeShadow(rig: DogView, x: number, scale: number, lift = 0) {
    const m = rig.metrics;
    const [cx] = rig.bodyPoint([m.bodyLength * 0.45, 0]);
    const rx = m.length * 0.42 * scale * Math.max(0.45, 1 - lift / 120);
    this.shadow?.setAttribute('cx', String(cx || x));
    this.shadow?.setAttribute('cy', String(GROUND + 1));
    this.shadow?.setAttribute('rx', rx.toFixed(1));
    this.shadow?.setAttribute('ry', (rx * 0.13).toFixed(1));
  }

  /** In the preview, a click gets a reaction, as on the dashboard. */
  poke(event: PointerEvent) {
    const actor = this.actor;
    if (!actor || !actor.interruptible) return;
    const onDog = (event.target as Element).closest('.dog');
    if (!onDog) return;
    actor.play(Math.random() < 0.25 ? pet() : CLICK_REACTIONS[Math.floor(Math.random() * CLICK_REACTIONS.length)]());
  }
}
