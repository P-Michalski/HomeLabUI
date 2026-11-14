import {Vec} from './geometry';
import {Catchable, ConfettiField} from './dog-actor';

const COLORS = ['#ff5d8f', '#ffd166', '#06d6a0', '#4cc9f0', '#8b5cf6', '#f97316', '#ef4444', '#a3e635'];
const GRAVITY = 430;

/** Where pieces land: the scene's ground between its edges; anything else falls off the bottom of the window. */
export interface ConfettiFloor {
  left: number;
  right: number;
  ground: number;
  bottom: number;
}

/**
 * One piece of confetti. Its flight is a closed formula (gravity against paper drag, plus a sideways flutter),
 * so where it will be at any moment is known exactly; the dog plans its catches on that.
 */
class Piece implements Catchable {
  alive = true;
  landedAt: number | null = null;
  landing: Vec | null = null;
  private readonly terminal: number;

  constructor(readonly id: number, private readonly x0: number, private readonly y0: number,
              private readonly vx: number, private readonly vy: number, private readonly drag: number,
              private readonly flutter: number, private readonly flutterRate: number, private readonly phase: number,
              readonly born: number, readonly color: string, readonly shape: number, readonly size: number,
              readonly spin: number, private readonly floor: ConfettiFloor, private readonly clock: () => number) {
    this.terminal = GRAVITY / drag;
  }

  /** Position `age` seconds after it was fired, before landing. */
  private flight(age: number): Vec {
    const decay = 1 - Math.exp(-this.drag * age);
    const x = this.x0 + (this.vx / this.drag) * decay
      + this.flutter * Math.sin(this.flutterRate * age + this.phase) * Math.min(1, age * 1.5);
    const y = this.y0 + this.terminal * age + ((this.vy - this.terminal) / this.drag) * decay;
    return [x, y];
  }

  private floorAt(x: number): number {
    return x >= this.floor.left && x <= this.floor.right ? this.floor.ground : this.floor.bottom;
  }

  at(time: number): Vec {
    if (this.landing && this.landedAt !== null && time >= this.landedAt) return this.landing;
    const age = Math.max(0, time - this.born);
    const p = this.flight(age);
    const falling = this.terminal + (this.vy - this.terminal) * Math.exp(-this.drag * age) > 0;
    if (falling && p[1] >= this.floorAt(p[0])) {
      // Find the landing moment once, so later look-ups are fixed.
      let lo = Math.max(0, age - 0.2), hi = age;
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        const q = this.flight(mid);
        if (q[1] >= this.floorAt(q[0])) hi = mid; else lo = mid;
      }
      const q = this.flight(hi);
      this.landedAt = this.born + hi;
      this.landing = [q[0], this.floorAt(q[0])];
      return this.landing;
    }
    return p;
  }

  get landed(): boolean {
    return this.landedAt !== null && this.clock() >= this.landedAt;
  }

  predict(t: number): Vec {
    return this.at(this.clock() + t);
  }
}

/**
 * A confetti burst drawn on a canvas over the whole window. Pieces fly out of the check-in button, flutter down
 * and settle on the scene's floor, where they fade after a while.
 */
export class ConfettiBurst implements ConfettiField {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly pieces: Piece[] = [];
  private time = 0;
  private finished = false;
  /** Converts between window and dog-stage coordinates (the scene moves if the page scrolls). */
  toStage: (p: Vec) => Vec = p => p;

  constructor(private readonly floor: () => ConfettiFloor, private readonly random: () => number = Math.random) {
    this.canvas = document.createElement('canvas');
    Object.assign(this.canvas.style, {
      position: 'fixed', inset: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: '1100',
    });
    document.body.appendChild(this.canvas);
    this.context = this.canvas.getContext('2d')!;
    this.resize();
  }

  private resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(window.innerWidth * ratio);
    this.canvas.height = Math.round(window.innerHeight * ratio);
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  /** Fires `count` pieces from a point, spread at random over an upward cone. */
  fire(from: Vec, count: number, power = 1) {
    const floor = this.floor();
    for (let i = 0; i < count; i++) {
      const angle = (-90 + (this.random() - 0.5) * 120) * Math.PI / 180;
      const speed = (520 + this.random() * 820) * power;
      this.pieces.push(new Piece(
        this.pieces.length, from[0] + (this.random() - 0.5) * 20, from[1],
        Math.cos(angle) * speed, Math.sin(angle) * speed,
        3.6 + this.random() * 1.6, 10 + this.random() * 24, 2.5 + this.random() * 4, this.random() * Math.PI * 2,
        this.time + this.random() * 0.08, COLORS[Math.floor(this.random() * COLORS.length)],
        Math.floor(this.random() * 3), 5 + this.random() * 5, (this.random() - 0.5) * 18, floor, () => this.time,
      ));
    }
  }

  /** Pieces still in the air above the scene, in dog-stage coordinates. */
  catchables(): Catchable[] {
    const floor = this.floor();
    return this.pieces
      .filter(piece => piece.alive && !piece.landed && this.time >= piece.born)
      .filter(piece => {
        const [x] = piece.predict(0);
        return x > floor.left && x < floor.right;
      })
      .map(piece => ({
        id: piece.id,
        get alive() {
          return piece.alive && !piece.landed;
        },
        predict: (t: number) => this.toStage(piece.predict(t)),
        piece,
      }));
  }

  caught(target: Catchable) {
    const piece = this.pieces.find(p => p.id === target.id);
    if (piece) piece.alive = false;
  }

  active(): boolean {
    return this.pieces.some(piece => piece.alive && !piece.landed);
  }

  /** Advances and draws; returns false once everything has settled and faded. */
  update(dt: number): boolean {
    if (this.finished) return false;
    this.time += dt;
    if (this.canvas.width !== Math.round(window.innerWidth * Math.min(2, window.devicePixelRatio || 1))) this.resize();
    const ctx = this.context;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    let visible = 0;
    for (const piece of this.pieces) {
      if (!piece.alive || this.time < piece.born) continue;
      const [x, y] = piece.at(this.time);
      let alpha = 1;
      if (piece.landedAt !== null && this.time > piece.landedAt) {
        alpha = Math.max(0, 1 - (this.time - piece.landedAt - 3.5) / 1.2);
        if (alpha <= 0) continue;
      }
      if (y > window.innerHeight + 40) continue;
      visible++;
      const age = this.time - piece.born;
      const flat = piece.landedAt !== null && this.time > piece.landedAt;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(flat ? piece.spin * 0.1 : age * piece.spin * 0.6);
      ctx.scale(1, flat ? 0.35 : Math.cos(age * piece.spin));
      ctx.fillStyle = piece.color;
      if (piece.shape === 0) {
        ctx.fillRect(-piece.size / 2, -piece.size / 3, piece.size, piece.size * 0.66);
      } else if (piece.shape === 1) {
        ctx.beginPath();
        ctx.arc(0, 0, piece.size * 0.38, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-piece.size * 0.7, -1.4, piece.size * 1.4, 2.8);
      }
      ctx.restore();
    }
    if (visible === 0 && this.time > 1) {
      this.destroy();
      return false;
    }
    return true;
  }

  destroy() {
    this.finished = true;
    this.canvas.remove();
  }
}
