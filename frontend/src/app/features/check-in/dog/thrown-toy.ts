import {Vec} from './geometry';
import {FetchToy} from './dog-actor';
import {Toy} from './toys';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** No toy lands farther than this beyond the edge of the window, so the dog always comes back. */
const MAX_BEYOND_SCREEN = 2600;

type ToyState = 'rest' | 'flying' | 'sliding' | 'held' | 'dragged';

/**
 * A toy that can be dragged, thrown and carried. A throw is seen from above: the toy's point on the floor moves
 * with the throw while its height above the floor follows an arc, drawn as the toy rising off its shadow. A harder
 * throw goes higher and farther; each toy bounces, glides and slides its own way.
 */
export class ThrownToy implements FetchToy {
  readonly node: SVGGElement;
  private readonly shadow: SVGEllipseElement;
  private readonly body: SVGGElement;
  state: ToyState = 'rest';
  floor: Vec = [0, 0];
  z = 0;
  private velocity: Vec = [0, 0];
  private vz = 0;
  angle = 0;
  /** Pixels per toy unit. */
  scale = 1;

  constructor(readonly toy: Toy) {
    this.node = document.createElementNS(SVG_NS, 'g') as SVGGElement;
    this.node.classList.add('ci-toy');
    this.shadow = document.createElementNS(SVG_NS, 'ellipse') as SVGEllipseElement;
    this.shadow.setAttribute('fill', 'rgba(20,10,0,0.18)');
    this.body = document.createElementNS(SVG_NS, 'g') as SVGGElement;
    this.body.innerHTML = `<g class="ci-toy-art">${toy.svg}</g>`;
    this.body.setAttribute('filter', 'drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 1px #fff)');
    this.node.append(this.shadow, this.body);
  }

  placeAt(floor: Vec) {
    this.floor = [...floor];
    this.z = 0;
    this.velocity = [0, 0];
    this.vz = 0;
    this.state = 'rest';
    this.render();
  }

  /** Follows the pointer while dragged (no shadow on the floor). */
  dragTo(point: Vec) {
    this.state = 'dragged';
    this.floor = [...point];
    this.z = 0;
    this.angle = Math.sin(performance.now() / 120) * 8;
    this.render(true);
  }

  /**
   * Lets go of the toy. Above the scene's ground line the toy first falls to that line, so a short toss stays in
   * the scene; elsewhere the screen itself is the floor.
   */
  launch(from: Vec, velocity: Vec, groundBelow: number | null) {
    const speed = Math.hypot(velocity[0], velocity[1]);
    const limit = 3600;
    const k = speed > limit ? limit / speed : 1;
    this.velocity = [velocity[0] * k, velocity[1] * k];
    const hang = this.toy.physics.hang;
    if (groundBelow !== null && groundBelow > from[1]) {
      this.floor = [from[0], groundBelow];
      this.z = groundBelow - from[1];
      // In the scene, an upward flick throws the toy up rather than "away".
      this.vz = Math.max(0, -this.velocity[1]) * 0.6;
      this.velocity[1] = 0;
    } else {
      this.floor = [...from];
      this.z = 0;
      this.vz = 140 + Math.min(speed * k, limit) * 0.22 * hang;
    }
    this.state = 'flying';
  }

  update(dt: number) {
    if (this.state === 'flying' || this.state === 'sliding') {
      const p = this.toy.physics;
      const gravity = 1500 / (p.hang * p.hang);
      if (this.state === 'flying') {
        this.vz -= gravity * dt;
        this.z += this.vz * dt;
        const air = Math.exp(-0.25 * dt / p.hang);
        this.velocity = [this.velocity[0] * air, this.velocity[1] * air];
        if (this.z <= 0) {
          this.z = 0;
          if (-this.vz > 140) {
            this.vz = -this.vz * p.bounce;
            this.velocity = [this.velocity[0] * 0.78, this.velocity[1] * 0.78];
          } else {
            this.vz = 0;
            this.state = 'sliding';
          }
        }
      } else {
        const slow = Math.exp(-p.friction * dt);
        this.velocity = [this.velocity[0] * slow, this.velocity[1] * slow];
        if (Math.hypot(this.velocity[0], this.velocity[1]) < 12) {
          this.velocity = [0, 0];
          this.state = 'rest';
        }
      }
      this.floor = [this.floor[0] + this.velocity[0] * dt, this.floor[1] + this.velocity[1] * dt];
      const speed = Math.hypot(this.velocity[0], this.velocity[1]);
      this.angle += p.spin * 360 * dt * Math.min(1, speed / 900) * (this.velocity[0] >= 0 ? 1 : -1);
      this.keepWithinReach();
    }
    if (this.state !== 'held') this.render(this.state === 'dragged');
  }

  private keepWithinReach() {
    const w = window.innerWidth, h = window.innerHeight;
    const [x, y] = this.floor;
    const cx = Math.max(-MAX_BEYOND_SCREEN, Math.min(w + MAX_BEYOND_SCREEN, x));
    const cy = Math.max(-MAX_BEYOND_SCREEN, Math.min(h + MAX_BEYOND_SCREEN, y));
    if (cx !== x || cy !== y) {
      this.floor = [cx, cy];
      this.velocity = [0, 0];
      if (this.z <= 0) this.state = 'rest';
    }
  }

  /** Carried in the mouth: drawn at the mouth, turned with the head. */
  hold(mouth: Vec, headAngle: number, facing: number) {
    const [gx, gy] = this.toy.grip;
    const s = this.scale;
    this.body.setAttribute('transform', `translate(${mouth[0].toFixed(1)} ${mouth[1].toFixed(1)}) rotate(${headAngle.toFixed(1)}) `
      + `scale(${(s * (facing >= 0 ? 1 : -1)).toFixed(3)} ${s.toFixed(3)}) translate(${-gx} ${-gy})`);
    this.shadow.setAttribute('opacity', '0');
  }

  render(dragged = false) {
    const s = this.scale;
    const [x, y] = this.floor;
    this.body.setAttribute('transform', `translate(${x.toFixed(1)} ${(y - this.z - 9 * s).toFixed(1)}) rotate(${this.angle.toFixed(1)}) scale(${(dragged ? s * 1.15 : s).toFixed(3)})`);
    const shrink = Math.max(0.35, 1 - this.z / 300);
    this.shadow.setAttribute('cx', x.toFixed(1));
    this.shadow.setAttribute('cy', y.toFixed(1));
    this.shadow.setAttribute('rx', (11 * s * shrink).toFixed(1));
    this.shadow.setAttribute('ry', (3.2 * s * shrink).toFixed(1));
    this.shadow.setAttribute('opacity', dragged ? '0' : String(Math.max(0.3, shrink)));
  }

  /* FetchToy */

  position(): Vec {
    return this.floor;
  }

  height(): number {
    return this.z;
  }

  grabbable(): boolean {
    return this.state === 'rest' || (this.state === 'sliding' && Math.hypot(this.velocity[0], this.velocity[1]) < 90);
  }

  pickUp() {
    this.state = 'held';
    this.velocity = [0, 0];
  }

  drop(mouth: Vec, floorY: number) {
    this.floor = [mouth[0], floorY];
    this.z = Math.max(0, floorY - mouth[1]);
    this.velocity = [0, 0];
    this.vz = 0;
    this.state = 'flying';
  }

  /** Whether it is lying still where it landed. */
  get still(): boolean {
    return this.state === 'rest';
  }
}
