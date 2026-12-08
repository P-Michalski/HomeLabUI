import {Component, computed, effect, ElementRef, input, OnDestroy, untracked, viewChild} from '@angular/core';
import {findToy, Toy} from './dog/toys';
import {renderMesh, multiply3, rotation} from './dog/mesh3d';
import {Reward} from './dog/achievements';
import {CompanionConfig} from './dog/companion';
import {findAccessory} from './dog/accessories';
import {DogStageComponent} from './dog-stage.component';
import {ToySvgPipe} from './toy-svg.pipe';
import {bowlArt, decorationArt, defaultRoom, FLOORS, renderSurfaces, WALLS} from './dog/room';

/**
 * Shows a reward: a 3D toy turning slowly on the spot (or still, in long lists), a drawn toy, or the user's dog
 * wearing an accessory (turning slowly too, so the accessory is seen from every side).
 */
@Component({
  selector: 'app-reward-art',
  standalone: true,
  imports: [DogStageComponent, ToySvgPipe],
  template: `
    @if (accessoryConfig(); as config) {
      <app-dog-stage class="block h-full w-full" [config]="config" [animated]="spin()" [turntable]="true" [autoRotate]="true"></app-dog-stage>
    } @else if (toy(); as item) {
      <svg #svg class="block h-full w-full" viewBox="-21 -21 42 42" [innerHTML]="item.mesh ? '' : (item.svg | toySvg)"></svg>
    } @else if (roomArt(); as art) {
      <svg class="block h-full w-full" [attr.viewBox]="art.viewBox" [innerHTML]="art.svg | toySvg"></svg>
    }`,
  styles: `:host { display: block; }`,
})
export class RewardArtComponent implements OnDestroy {
  reward = input.required<Reward>();
  /** The dog to dress up for an accessory. */
  dog = input<CompanionConfig | null>(null);
  /** Turn a 3D toy round and let the dog move; off for long lists. */
  spin = input(false);

  private svg = viewChild<ElementRef<SVGSVGElement>>('svg');
  private frame = 0;

  readonly toy = computed<Toy | null>(() => this.reward().type === 'toy' ? findToy(this.reward().id) : null);
  /** Room rewards: a swatch of a floor or wall, a decoration, or the pair of bowls. */
  readonly roomArt = computed<{viewBox: string; svg: string} | null>(() => {
    const reward = this.reward();
    switch (reward.type) {
      case 'floor':
      case 'wall': {
        const room = defaultRoom();
        if (reward.type === 'floor') room.floor = {style: reward.id, color: FLOORS.find(f => f.id === reward.id)!.color!};
        else room.wall = {style: reward.id, color: WALLS.find(w => w.id === reward.id)!.color!};
        const id = `swatch-${reward.id}`;
        const svg = renderSurfaces(room, 100, 80, reward.type === 'floor' ? 20 : 66, id, 0.8);
        return {viewBox: '0 0 100 80', svg: `<clipPath id="${id}-c"><rect width="100" height="80" rx="10"/></clipPath><g clip-path="url(#${id}-c)">${svg}</g>`};
      }
      case 'decoration':
        return {viewBox: '-45 -85 90 90', svg: decorationArt(reward.id)};
      case 'bowls':
        return {viewBox: '-36 -22 72 26', svg: `<g transform="translate(-16 0)">${bowlArt('food', reward.id, 0.8)}</g><g transform="translate(16 0)">${bowlArt('water', reward.id, 0.8)}</g>`};
      default:
        return null;
    }
  });

  readonly accessoryConfig = computed<CompanionConfig | null>(() => {
    const reward = this.reward();
    const dog = this.dog();
    if (reward.type !== 'accessory' || !dog) return null;
    const item = findAccessory(reward.id);
    return item ? {...dog, gear: {...(dog.gear ?? {}), [item.slot]: item.id}} : null;
  });

  constructor() {
    effect(() => {
      const toy = this.toy();
      const svg = this.svg()?.nativeElement;
      const spin = this.spin();
      untracked(() => this.draw(toy, svg, spin));
    });
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.frame);
  }

  private draw(toy: Toy | null, svg: SVGSVGElement | undefined, spin: boolean) {
    cancelAnimationFrame(this.frame);
    if (!toy?.mesh || !svg) return;
    const mesh = toy.mesh, base = toy.restRot!, scale = toy.meshScale ?? 1;
    if (!spin) {
      svg.innerHTML = renderMesh(mesh, base, scale);
      return;
    }
    const start = performance.now();
    const loop = (now: number) => {
      const t = (now - start) / 1000;
      svg.innerHTML = renderMesh(mesh, multiply3(rotation(Math.sin(t * 1.3) * 0.12, t * 1.4, 0), base), scale);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }
}
