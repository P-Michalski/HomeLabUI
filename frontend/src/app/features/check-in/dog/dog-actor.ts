import {angleDiff, approach, clamp, DEG, Vec} from './geometry';
import {DogView, LegId, LEGS, neutralState, RigState} from './dog-rig';
import {Pose, solvePose, standingPose} from './pose';

/** Little drawings the dog makes: a bark bubble, hearts, sleep Zs, a sneeze puff, a sparkle on a catch. */
export type EffectKind = 'bark' | 'heart' | 'zzz' | 'puff' | 'sparkle' | 'note';

export interface EffectSink {
  emit(kind: EffectKind, at: Vec, facing: number): void;
}

/** Where the dog may walk: between left and right, standing on the ground line (stage pixels). */
export interface StageBounds {
  left: number;
  right: number;
  ground: number;
  /** Keeps the whole dog, nose to tail, between left and right (the widget); off on the overlay. */
  confine?: boolean;
}

/** Something the dog does for a while: an idle habit, a reaction, a game. */
export interface Action {
  readonly name: string;
  /** Advances the action; returns true when it is over. */
  update(dog: DogActor, dt: number): boolean;
  /** Shapes the frame's pose on top of standing and breathing. */
  pose(dog: DogActor, pose: Pose): void;
  /** How quickly the body follows the pose (higher is snappier). */
  rate?: number;
  /** A click or a check-in may cut it short. */
  interruptible?: boolean;
  /** Called when the action ends or is cut short. */
  end?(dog: DogActor): void;
}

type Gait = 'walk' | 'trot' | 'gallop';

const GRAVITY = 1500; // units / s²
/** How far from a strict profile the dog stands, in radians. */
const QUARTER_TURN = 0.3;

export class DogActor {
  x = 0;
  /** Ground point on the stage; in the scene it is the ground line, on the overlay any point of the screen. */
  y = 0;
  facing = 1;
  scale = 1;
  bounds: StageBounds = {left: 0, right: 300, ground: 200};

  /** Seconds since the dog was made. */
  time = 0;
  action: Action | null = null;
  /** Seconds since anyone played with the dog, for naps. */
  boredFor = 0;
  /** How happy the dog is right now (0..1), mostly tail wagging. */
  excitement = 0.3;

  // Movement this frame, set by moveTo.
  private moving = 0;
  private gait: Gait = 'walk';
  private gaitPhase = 0;
  private facingValue = 1;
  private idleFor = 0;
  private nextIdle = 2;
  private blinkIn = 2;
  private blinkFor = 0;

  // Jump physics, in units.
  lift = 0;
  private liftVelocity = 0;
  airborne = false;

  private readonly state: RigState = neutralState();
  private readonly target: RigState = neutralState();
  private snapNext = true;
  private readonly idleActions: [number, () => Action][];

  constructor(readonly rig: DogView, readonly effects: EffectSink, readonly random: () => number = Math.random) {
    this.idleActions = [
      [3, () => sit(4 + this.random() * 5)],
      [2.2, () => wander(this)],
      [1.6, () => sniff(this)],
      [1.4, () => headTilt()],
      [1.4, () => lookAround()],
      [1.1, () => scratch()],
      [0.9, () => yawn()],
      [0.9, () => stretch()],
      [0.8, () => shake()],
      [0.5, () => chaseTail(2)],
      [0.8, () => lieDown(5 + this.random() * 6, false)],
      [1, () => sleep(9 + this.random() * 9)],
      [1, () => lookAtYou()],
    ];
  }

  get metrics() {
    return this.rig.metrics;
  }

  /** Pixels per second for a speed in dog units per second. */
  px(units: number): number {
    return units * this.scale;
  }

  /** Places the dog without animating (first frame, or after moving between stages). */
  placeAt(x: number, y: number, facing = this.facing) {
    this.x = x;
    this.y = y;
    this.facing = facing;
    this.facingValue = facing;
    this.yaw = this.restYaw(facing);
  }

  private queue: Action[] = [];

  /** Starts an action now, ending the current one and anything queued. */
  play(action: Action, ...then: Action[]) {
    this.action?.end?.(this);
    this.action = action;
    this.queue = then;
    this.idleFor = 0;
  }

  /** Adds an action to do once the current ones are over. */
  then(action: Action) {
    if (this.action) this.queue.push(action);
    else this.play(action);
  }

  /** Whether the dog is free to react to a click. */
  get interruptible(): boolean {
    return !this.action || this.action.interruptible !== false;
  }

  /* --------------------------------------------------------------- per frame ------------------------------------- */

  update(dt: number) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    this.boredFor += dt;
    this.moving = 0;
    this.excitement = approach(this.excitement, 0.3, 0.15, dt);

    if (this.action) {
      if (this.action.update(this, dt)) {
        this.action.end?.(this);
        this.action = this.queue.shift() ?? null;
        this.nextIdle = 1.5 + this.random() * 3.5;
      }
    } else if (this.autoIdle) {
      this.idleFor += dt;
      if (this.boredFor > 70) {
        this.boredFor = 0;
        this.play(sleep(25));
      } else if (this.idleFor > this.nextIdle) {
        this.play(this.pickIdle());
      }
    }

    if (this.bounds.confine) this.keepInside();

    // Jumps: the action starts one with jump(); gravity does the rest.
    if (this.airborne) {
      this.liftVelocity -= GRAVITY * dt;
      this.lift += this.liftVelocity * dt;
      if (this.lift <= 0) {
        this.lift = 0;
        this.airborne = false;
        this.liftVelocity = 0;
      }
    }

    const pose = standingPose();
    // Breathing and the tail never stop.
    const breath = Math.sin(this.time * 2.4);
    pose.bodyY += breath * 0.5;
    pose.neck += breath * 0.8;
    const wagSpeed = 7 + this.excitement * 14;
    pose.tail += Math.sin(this.time * wagSpeed) * (6 + this.excitement * 22) + this.excitement * 12;
    // The head is never quite still: it drifts a little towards the viewer, less so when the dog is going somewhere.
    const attention = this.moving > 0 ? 0.25 : 1;
    pose.headYaw += (9 + Math.sin(this.time * 0.7) * 7) * attention;
    pose.headRoll += Math.sin(this.time * 0.9 + 1) * 2.5 * attention;
    if (this.moving > 0) this.applyGait(pose);
    else if (Math.abs(this.yaw - this.restYaw(this.facing)) > 0.12 && !this.faceViewer) this.stepInPlace(pose);
    this.action?.pose(this, pose);
    if (this.airborne || this.lift > 0) this.applyAirborne(pose);

    this.blink(dt, pose);
    solvePose(pose, this.metrics, this.target);

    const rate = this.action?.rate ?? 11;
    this.smooth(dt, rate);
    // Turning round takes a moment (about a third of a second) and goes through the front view; an action can
    // also hold the dog facing the viewer.
    // The turn is an angle (0 = facing right, 90° = facing the viewer, 180° = facing left) moved at a steady
    // speed with soft ends, so every in-between pose gets its share of frames.
    const wantedYaw = this.faceViewer ? Math.PI / 2 : this.restYaw(this.facing);
    const gap = wantedYaw - this.yaw;
    const speed = (this.moving > 120 ? 6.5 : 3.6) * Math.min(1, 0.35 + Math.abs(gap) * 1.4);
    this.yaw += Math.sign(gap) * Math.min(Math.abs(gap), speed * dt);
    this.facingValue = Math.cos(this.yaw);
    let facing = this.facingValue;
    if (Math.abs(facing) < 0.04) facing = 0.04 * (Math.sign(this.facing) || 1);
    this.state.x = this.x;
    this.state.y = this.y;
    this.state.scale = this.scale;
    this.state.facing = facing;
    this.state.yaw = this.yaw + this.twirl + this.viewYaw;
    this.state.spin = this.yaw + this.twirl;
    this.state.lift = this.lift;
    this.rig.render(this.state);
  }

  /** Set by an action to turn the dog towards the viewer (front view). */
  faceViewer = false;
  /** Turns the view round the dog, in radians (the editor's turntable); the dog itself does not notice. */
  viewYaw = 0;
  /** Extra turning on the spot, in radians: an action spins the dog all the way round with it. */
  twirl = 0;
  /** Off for a dog that should stand still until told what to do (the editor's preview). */
  autoIdle = true;

  /**
   * The angle the dog is seen from when it faces a side. It is not a strict profile: turned a little towards the
   * viewer it shows its chest, both far legs and a bit more of its face.
   */
  private restYaw(facing: number): number {
    return facing > 0 ? QUARTER_TURN : Math.PI - QUARTER_TURN;
  }
  /** How far the dog has turned from facing right, in radians. */
  private yaw = 0;

  /** Little steps while turning on the spot. */
  stepInPlace(pose: Pose) {
    const lift = this.metrics.hipHeight * 0.12 + 1;
    const phase = this.time * 18;
    for (const [leg, offset] of [['hindFar', 0], ['frontNear', 0], ['hindNear', Math.PI], ['frontFar', Math.PI]] as [LegId, number][]) {
      const up = Math.max(0, Math.sin(phase + offset));
      pose.legs[leg] = {foot: {dx: 0, dy: -up * lift, tilt: up * 15}};
    }
    pose.bodyY -= 0.6;
  }

  /** How far the dog reaches in front of and behind the middle of its body (where it stands), in pixels. */
  extent(): {front: number; back: number} {
    const m = this.metrics;
    return {
      front: (m.bodyLength - m.centerX + m.chestDepth * 0.4 + 32 * m.headScale) * this.scale,
      back: (m.centerX + m.chestDepth * 0.5 + 8) * this.scale,
    };
  }

  /** The x range the dog's feet may take so that all of it stays on the stage, for a facing. */
  footRange(facing = this.facing): [number, number] {
    const {front, back} = this.extent();
    const {left, right} = this.bounds;
    const lo = facing > 0 ? left + back : left + front;
    const hi = facing > 0 ? right - front : right - back;
    return lo <= hi ? [lo, hi] : [(left + right) / 2, (left + right) / 2];
  }

  /**
   * Where the dog can stand facing either way. The head reaches further than the tail, so a spot that is inside the
   * stage facing right can be outside it facing left: walking there, the dog would be held back at the edge and
   * never arrive. Every walk picks its goal from this range.
   */
  walkRange(): [number, number] {
    const [loRight, hiRight] = this.footRange(1), [loLeft, hiLeft] = this.footRange(-1);
    const lo = Math.max(loRight, loLeft);
    return [lo, Math.max(lo, Math.min(hiRight, hiLeft))];
  }

  private keepInside() {
    const [lo, hi] = this.footRange(this.facing);
    // Turning round moves the body over the feet; walk the feet back in smoothly rather than jump.
    if (this.x < lo) this.x = Math.min(lo, this.x + this.px(160) * 0.016);
    if (this.x > hi) this.x = Math.max(hi, this.x - this.px(160) * 0.016);
  }

  /** Idle habits the stage adds (eating and drinking from the bowls); a maker may return null to skip. */
  extraIdles: () => [number, () => Action | null][] = () => [];

  private pickIdle(): Action {
    const all = [...this.idleActions, ...this.extraIdles()];
    const total = all.reduce((sum, [weight]) => sum + weight, 0);
    let roll = this.random() * total;
    for (const [weight, make] of all) {
      roll -= weight;
      if (roll <= 0) return make() ?? sit(4);
    }
    return sit(5);
  }

  private blink(dt: number, pose: Pose) {
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinkFor = 0.13;
      this.blinkIn = 1.8 + this.random() * 4;
    }
    if (this.blinkFor > 0) {
      this.blinkFor -= dt;
      pose.eyes = Math.min(pose.eyes, 0.05);
    }
  }

  private smooth(dt: number, rate: number) {
    const s = this.state, t = this.target;
    if (this.snapNext) {
      this.snapNext = false;
      Object.assign(s, structuredClone(t));
      return;
    }
    const gaitRate = this.moving > 0 ? Math.max(rate, 30) : rate;
    const fast = Math.max(rate, 28);
    s.squashX = approach(s.squashX, t.squashX, fast, dt);
    s.squashY = approach(s.squashY, t.squashY, fast, dt);
    s.bodyX = approach(s.bodyX, t.bodyX, gaitRate, dt);
    s.bodyY = approach(s.bodyY, t.bodyY, gaitRate, dt);
    s.bodyRot = approach(s.bodyRot, t.bodyRot, gaitRate, dt);
    s.tail = approach(s.tail, t.tail, Math.max(rate, 22), dt);
    s.neck = approach(s.neck, t.neck, rate, dt);
    s.head = approach(s.head, t.head, rate, dt);
    s.headYaw = approach(s.headYaw, t.headYaw, Math.min(rate, 9), dt);
    s.headRoll = approach(s.headRoll, t.headRoll, Math.min(rate, 10), dt);
    s.jaw = approach(s.jaw, t.jaw, Math.max(rate, 30), dt);
    s.tongue = approach(s.tongue, t.tongue, Math.max(rate, 16), dt);
    s.earNear = approach(s.earNear, t.earNear, Math.max(rate, 14), dt);
    s.earFar = approach(s.earFar, t.earFar, Math.max(rate, 14), dt);
    s.eyes = approach(s.eyes, t.eyes, 45, dt);
    s.happy = approach(s.happy, t.happy, 18, dt);
    for (const leg of LEGS) {
      const from = s.legs[leg], to = t.legs[leg];
      from.upper += angleDiff(from.upper, to.upper) * (1 - Math.exp(-gaitRate * dt));
      from.lower += angleDiff(from.lower, to.lower) * (1 - Math.exp(-gaitRate * dt));
      from.paw += angleDiff(from.paw, to.paw) * (1 - Math.exp(-gaitRate * dt));
    }
  }

  /* --------------------------------------------------------------- movement -------------------------------------- */

  /**
   * Moves towards a point at a speed in units per second, turning to face the way it goes. Returns true once
   * there. On the scene the y is the ground; on the overlay the dog runs across the screen in any direction.
   */
  moveTo(tx: number, ty: number, speed: number, dt: number, faceWay = true): boolean {
    const dx = tx - this.x, dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) {
      this.x = tx;
      this.y = ty;
      return true;
    }
    // Slow down for the last few steps rather than stopping dead.
    const brake = clamp(dist / this.px(18), 0.35, 1);
    const step = Math.min(dist, this.px(speed) * brake * dt);
    this.x += (dx / dist) * step;
    this.y += (dy / dist) * step;
    if (faceWay && Math.abs(dx) > dist * 0.25) this.facing = Math.sign(dx);
    const unitsMoved = step / this.scale;
    this.moving = unitsMoved / dt;
    this.gait = this.moving > 150 ? 'gallop' : this.moving > 75 ? 'trot' : 'walk';
    const stride = this.metrics.hipHeight * (this.gait === 'gallop' ? 2.2 : 1.5) + 10;
    this.gaitPhase += (unitsMoved / stride) * Math.PI * 2;
    return dist - step < 0.5;
  }

  /** Moves the legs as if going at `speed` units a second while staying on the spot (previews). */
  stride(speed: number, dt: number) {
    this.moving = speed;
    this.gait = speed > 150 ? 'gallop' : speed > 75 ? 'trot' : 'walk';
    const stride = this.metrics.hipHeight * (this.gait === 'gallop' ? 2.2 : 1.5) + 10;
    this.gaitPhase += ((speed * dt) / stride) * Math.PI * 2;
  }

  /** Jumps so that the lift tops out at `height` units. */
  jump(height: number) {
    this.liftVelocity = Math.sqrt(2 * GRAVITY * Math.max(4, height));
    this.airborne = true;
  }

  /** Seconds a jump to `height` takes to reach the top. */
  timeToPeak(height: number): number {
    return Math.sqrt(2 * Math.max(4, height) / GRAVITY);
  }

  private applyGait(pose: Pose) {
    const m = this.metrics;
    const phase = this.gaitPhase;
    const k = this.gait === 'walk' ? 0.32 : this.gait === 'trot' ? 0.42 : 0.55;
    const reach = (m.hipHeight * 1.1 + 8) * k;
    const lift = m.hipHeight * (this.gait === 'gallop' ? 0.32 : 0.2) + 2;
    const offsets: Record<LegId, number> = this.gait === 'walk'
      ? {hindFar: 0, frontFar: Math.PI * 0.5, hindNear: Math.PI, frontNear: Math.PI * 1.5}
      : this.gait === 'trot'
        ? {hindFar: 0, frontNear: 0.1, hindNear: Math.PI, frontFar: Math.PI + 0.1}
        : {hindFar: 0, hindNear: 0.45, frontFar: Math.PI, frontNear: Math.PI + 0.45};
    for (const leg of LEGS) {
      const a = phase + offsets[leg];
      const swing = Math.cos(a);
      pose.legs[leg] = {
        foot: {dx: Math.sin(a) * reach, dy: -Math.max(0, swing) * lift, tilt: Math.max(0, swing) * 25},
      };
    }
    if (this.gait === 'gallop') {
      pose.bodyRot += Math.sin(phase) * 7;
      pose.bodyY -= Math.abs(Math.sin(phase)) * 3;
      pose.neck -= 6 + Math.sin(phase) * 5;
      pose.head += 4;
      pose.ears += 0.7;
      pose.tail -= 10;
      pose.tongue = Math.max(pose.tongue, 0.6);
      pose.jaw = Math.max(pose.jaw, 0.25);
      pose.squashX *= 1 + Math.sin(phase) * 0.04;
    } else {
      pose.bodyY -= Math.abs(Math.sin(phase * 2)) * 1.2;
      pose.neck += Math.sin(phase * 2) * 2;
      pose.earNear += Math.sin(phase * 2) * 6;
      pose.earFar += Math.sin(phase * 2 + 0.5) * 6;
    }
  }

  /** In the air the legs tuck or stretch out instead of standing. */
  private applyAirborne(pose: Pose) {
    const rising = this.liftVelocity > 0;
    const tuck = rising ? 1 : 0.4;
    pose.legs.hindFar = pose.legs.hindNear = {angles: {upper: -35 * tuck - 10, lower: 50 * tuck + 10, paw: 30}};
    pose.legs.frontFar = pose.legs.frontNear = {angles: {upper: -40 * tuck, lower: 55 * tuck + 5, paw: 25}};
    pose.squashY *= rising ? 1.06 : 0.98;
    pose.squashX *= rising ? 0.95 : 1.02;
    pose.ears -= rising ? 0.8 : -0.6;
  }

  /** Where the mouth is, in stage pixels. */
  mouth(): Vec {
    return this.rig.mouthPoint();
  }

  /** How far ahead of its feet and how high the mouth is when standing, in pixels. */
  mouthReach(): Vec {
    const m = this.metrics;
    const forward = (m.bodyLength + m.chestDepth * 0.25 + m.neckLength * 0.45 + 30 * m.headScale) * this.scale;
    const height = (m.hipHeight + m.chestDepth * 0.4 + m.neckLength * 0.85 + 4 * m.headScale) * this.scale;
    return [forward - m.centerX * this.scale, height];
  }

  /** Stand-in for a snapshot of the pose, so a new stage does not tween from the old one. */
  snap() {
    this.snapNext = true;
  }
}

/* =================================================================== actions ======================================= */

function timed(name: string, duration: number, pose: (dog: DogActor, p: Pose, t: number, k: number) => void,
               options: Partial<Action> & {onStart?: (dog: DogActor) => void; onTick?: (dog: DogActor, t: number, dt: number) => void} = {}): Action {
  let t = 0;
  let started = false;
  return {
    name,
    interruptible: true,
    ...options,
    update(dog, dt) {
      if (!started) {
        started = true;
        options.onStart?.(dog);
      }
      t += dt;
      options.onTick?.(dog, t, dt);
      return t >= duration;
    },
    pose(dog, p) {
      pose(dog, p, t, clamp(t / duration, 0, 1));
    },
  };
}

/** How far the hips drop when sitting, and the angle the back then makes. */
function sitGeometry(dog: DogActor): {drop: number; angle: number} {
  const m = dog.metrics;
  // The rump comes down to the ground; the back tilts up until the straight front legs reach the ground.
  const drop = Math.max(0, m.hipHeight - m.chestDepth * 0.3);
  const frontReach = (m.frontUpper + m.frontLower) * 0.96 + m.pawHeight;
  const rise = frontReach - (m.hipHeight - drop) + m.shoulder[1];
  const angle = Math.asin(clamp(rise / m.bodyLength, 0.14, 0.7)) / DEG;
  return {drop, angle};
}

export function sitPose(dog: DogActor, p: Pose, amount = 1) {
  const m = dog.metrics;
  const {drop, angle} = sitGeometry(dog);
  p.bodyY += drop * amount;
  p.bodyRot -= angle * amount;
  p.neck += angle * 0.25 * amount - 6 * amount;
  p.head += angle * 0.75 * amount + 4 * amount;
  p.tail -= 28 * amount;
  // Knees forward, hocks flat on the ground, paws under the chest.
  p.legs.hindFar = {foot: {dx: m.chestDepth * 0.55 * amount, dy: 0, bend: amount > 0.5 ? -1 : 1}};
  p.legs.hindNear = {foot: {dx: m.chestDepth * 0.65 * amount, dy: 0, bend: amount > 0.5 ? -1 : 1}};
  p.legs.frontFar = {foot: {dx: -2 * amount, dy: 0}};
  p.legs.frontNear = {foot: {dx: 1 * amount, dy: 0}};
}

function liePose(dog: DogActor, p: Pose, amount = 1) {
  const m = dog.metrics;
  p.bodyY += (m.hipHeight - m.chestDepth * 0.3) * amount;
  p.bodyRot -= 2 * amount;
  p.legs.frontFar = {foot: {dx: m.chestDepth * 0.75 * amount, dy: 0, tilt: 0}};
  p.legs.frontNear = {foot: {dx: m.chestDepth * 0.95 * amount, dy: 0, tilt: 0}};
  p.legs.hindFar = {foot: {dx: m.chestDepth * 0.45 * amount, dy: 0}};
  p.legs.hindNear = {foot: {dx: m.chestDepth * 0.6 * amount, dy: 0}};
  p.tail -= 20 * amount;
}

export function sit(duration: number): Action {
  return timed('sit', duration, (dog, p, t) => {
    sitPose(dog, p, 1);
    p.tail += Math.sin(t * 9) * 8;
    // After a moment it looks up at the viewer, head a little to one side.
    const look = smooth01((t - 0.9) / 0.6) * (1 - smooth01((t - (duration - 0.9)) / 0.6));
    p.headYaw += 42 * look;
    p.headRoll += Math.sin(t * 0.8) * 9 * look;
  });
}

function smooth01(v: number): number {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
}

export function lieDown(duration: number, sleepy: boolean): Action {
  let zzz = 1.5;
  return timed(sleepy ? 'nap' : 'lie', duration, (dog, p, t) => {
    liePose(dog, p, 1);
    const sleeping = sleepy && t > 2.5;
    p.neck += sleeping ? 34 : 14;
    p.head += sleeping ? -14 : -6 + Math.sin(t * 0.7) * 4;
    p.ears += 0.4;
    if (sleeping) {
      p.eyes = 0;
      p.bodyY += Math.sin(t * 1.6) * 0.8;
    } else if (t > duration * 0.6) {
      p.eyes = 0.4;
    }
  }, {
    rate: 6,
    onTick: (dog, t, dt) => {
      dog.excitement = Math.min(dog.excitement, 0.05);
      if (sleepy && t > 2.5) {
        zzz -= dt;
        if (zzz <= 0) {
          zzz = 1.6;
          const [x, y] = dog.mouth();
          dog.effects.emit('zzz', [x, y - dog.px(14)], dog.facing);
        }
      }
    },
  });
}

/**
 * A proper sleep: lies down, rests its head on its front paws, curls the tail round, breathes slowly, dreams
 * (paws twitch, ears flick) and wakes up with a yawn and a stretch.
 */
export function sleep(duration: number): Action {
  let zzz = 2;
  return timed('sleep', duration + 2.4, (dog, p, t) => {
    const settle = clamp(t / 1.2, 0, 1);
    const waking = t > duration ? clamp((t - duration) / 0.6, 0, 1) : 0;
    const asleep = settle * (1 - waking);
    liePose(dog, p, settle);
    const m = dog.metrics;
    // Head down on the paws, tail wrapped forward along the ground.
    p.neck += 46 * asleep;
    p.head += -24 * asleep;
    p.bodyY += (m.chestDepth * 0.08 + Math.sin(t * 1.3) * 0.9) * asleep;
    p.bodyRot -= 2 * asleep;
    p.tail -= 55 * asleep;
    p.ears += 0.7 * asleep;
    p.eyes = asleep > 0.6 ? 0 : 1 - asleep;
    // Dreaming: the odd paw twitch and ear flick.
    const dream = Math.sin(t * 0.9) > 0.85 ? Math.sin(t * 30) : 0;
    p.legs.frontNear = {foot: {dx: m.chestDepth * 0.95 * settle + dream * 2, dy: Math.max(0, dream) * -1.5}};
    p.earNear += (Math.sin(t * 0.6 + 2) > 0.95 ? 25 : 0) * asleep;
    // Waking: a big yawn.
    if (waking > 0) {
      p.jaw = Math.sin(waking * Math.PI);
      p.head -= 20 * Math.sin(waking * Math.PI);
      p.eyes = waking < 0.8 ? 0 : 1;
    }
    if (t > duration + 0.6) {
      // Stretch out the front legs before standing up.
      const k = Math.sin(clamp((t - duration - 0.6) / 1.6, 0, 1) * Math.PI);
      p.bodyRot += 18 * k;
      p.legs.frontFar = {foot: {dx: m.chestDepth * 0.7 * k, dy: 0}};
      p.legs.frontNear = {foot: {dx: m.chestDepth * 0.85 * k, dy: 0}};
      p.tail += 40 * k;
    }
  }, {
    rate: 5,
    onTick: (dog, t, dt) => {
      dog.excitement = t < duration ? Math.min(dog.excitement, 0.02) : dog.excitement;
      if (t > 1.6 && t < duration) {
        zzz -= dt;
        if (zzz <= 0) {
          zzz = 1.7;
          const [x, y] = dog.mouth();
          dog.effects.emit('zzz', [x, y - dog.px(10)], dog.facing);
        }
      }
    },
  });
}

/**
 * Walks to a bowl, lowers its head into it and eats (chomping) or drinks (lapping), then licks its lips.
 * With an empty bowl it sniffs it, sits down beside it and looks at the viewer, hoping for a refill.
 */
export function eatFrom(kind: 'food' | 'water', bowlX: () => number, hasSome: boolean): Action {
  let phase: 'walk' | 'eat' | 'after' = 'walk';
  let t = 0;
  const eatFor = kind === 'food' ? 3.2 : 2.6;
  return {
    name: kind === 'food' ? 'eat' : 'drink',
    interruptible: true,
    rate: 10,
    update(dog, dt) {
      t += dt;
      if (phase === 'walk') {
        const [reach] = dog.mouthReach();
        const x = bowlX();
        const side = x >= dog.x ? 1 : -1;
        const [lo, hi] = dog.footRange(side);
        const stand = clamp(x - side * reach * 0.92, lo, hi);
        if (dog.moveTo(stand, dog.bounds.ground, 60, dt, false)) {
          dog.facing = side;
          phase = 'eat';
          t = 0;
        } else {
          dog.facing = stand >= dog.x ? 1 : -1;
        }
        return t > 8;
      }
      if (phase === 'eat' && t > (hasSome ? eatFor : 1.4)) {
        phase = 'after';
        t = 0;
      }
      return phase === 'after' && t > (hasSome ? 1.1 : 3.4);
    },
    pose(dog, p) {
      if (phase === 'walk') {
        p.ears -= 0.3;
        p.tail += 15;
        return;
      }
      if (phase === 'eat') {
        const m = dog.metrics;
        p.neck += 58;
        p.head += 22;
        p.bodyRot += 5;
        p.legs.frontNear = {foot: {dx: -m.chestDepth * 0.05, dy: 0}};
        if (hasSome) {
          // Food: chomping jaw; water: quick laps of the tongue.
          if (kind === 'food') p.jaw = Math.max(0, Math.sin(dog.time * 14)) * 0.5;
          else {
            p.jaw = 0.25;
            p.tongue = 0.4 + Math.max(0, Math.sin(dog.time * 18)) * 0.6;
          }
          p.head += Math.sin(dog.time * (kind === 'food' ? 14 : 18)) * 2;
          p.tail += 20;
        } else {
          p.head += Math.sin(dog.time * 24) * 2;
        }
        return;
      }
      if (hasSome) {
        p.tongue = 0.3 + Math.max(0, Math.sin(dog.time * 9)) * 0.7;
        p.jaw = 0.3;
        p.happy = 0.8;
      } else {
        // Sits by the empty bowl, ears down, and looks up hopefully.
        sitPose(dog, p, 1);
        p.ears += 0.8;
        p.head -= 10;
        p.tail -= 10;
      }
    },
  };
}

/** Turns to look at the viewer, tilts its head and wags. */
export function lookAtYou(): Action {
  return timed('lookAtYou', 3.2, (_d, p, t) => {
    // Head to one side, then the other: the classic "what did you say?".
    const tilt = smooth01((t - 0.9) / 0.35) * (1 - smooth01((t - 2.4) / 0.3));
    p.headRoll += Math.sin((t - 0.9) * 2.3) * 22 * tilt;
    p.head -= 4 * tilt;
    p.ears -= 0.5;
    p.happy = t > 2.2 ? 0.8 : 0;
    p.tongue = t > 2.2 ? 0.5 : 0;
    p.jaw = t > 2.2 ? 0.3 : 0;
  }, {
    rate: 8,
    onStart: d => {
      d.faceViewer = true;
      d.excitement = 0.8;
    },
    onTick: (d, t) => {
      if (t > 2.9) d.faceViewer = false;
    },
    end: d => {
      d.faceViewer = false;
    },
  });
}

export function wander(dog: DogActor): Action {
  const [lo, hi] = dog.walkRange();
  let tx = lo + dog.random() * (hi - lo);
  if (Math.abs(tx - dog.x) < dog.px(20)) tx = dog.x < (lo + hi) / 2 ? hi : lo;
  return {
    name: 'wander', interruptible: true,
    update: (d, dt) => d.moveTo(tx, d.bounds.ground, 48, dt),
    pose: (_d, p) => {
      p.neck += 4;
    },
  };
}

function sniff(dog: DogActor): Action {
  const [lo, hi] = dog.walkRange();
  const spots = [0, 1].map(() => lo + dog.random() * Math.max(1, hi - lo));
  let index = 0;
  let pause = 0;
  return {
    name: 'sniff', interruptible: true,
    update(d, dt) {
      if (pause > 0) {
        pause -= dt;
        return pause <= 0 && index >= spots.length;
      }
      if (d.moveTo(spots[index], d.bounds.ground, 26, dt)) {
        index++;
        pause = 1.2 + d.random();
      }
      return false;
    },
    pose(d, p) {
      p.neck += 52;
      p.head += 12 + Math.sin(d.time * 26) * 2.5;
      p.bodyRot += 4;
      p.ears += 0.3;
      p.tail += 10;
    },
  };
}

function headTilt(): Action {
  const side = Math.random() < 0.5 ? -1 : 1;
  return timed('tilt', 1.8, (_d, p, t) => {
    const k = Math.sin(clamp(t / 1.8, 0, 1) * Math.PI);
    // It turns its face to the viewer and lays its head on one side.
    p.headYaw += 48 * k;
    p.headRoll += side * 24 * k;
    p.head -= 5 * k;
    p.ears -= 0.7 * k;
    p.earNear += side * 10 * k;
    p.neck -= 5 * k;
  }, {rate: 9});
}

function lookAround(): Action {
  return timed('look', 2.6, (_d, p, t) => {
    p.neck -= 8 + Math.sin(t * 2.4) * 6;
    p.head += Math.sin(t * 2.4 + 1) * 5;
    // Looks towards the viewer, then away over its shoulder.
    p.headYaw += Math.sin(t * 2.4) * 46;
    p.ears -= 0.4 + (t > 1.2 && t < 1.5 ? 0.6 : 0);
    p.earFar += t > 1.9 && t < 2.1 ? 22 : 0;
  }, {
    onTick: (d, t) => {
      if (t > 1.3 && t < 1.35) d.facing = -d.facing;
    },
  });
}

function scratch(): Action {
  return timed('scratch', 2.6, (d, p, t) => {
    sitPose(d, p, 1);
    const active = t > 0.5 && t < 2.2;
    if (active) {
      p.legs.hindNear = {angles: {upper: -95 + Math.sin(t * 32) * 9, lower: 70 + Math.sin(t * 32 + 1) * 10, paw: 30}};
      p.head += 22;
      p.neck += 6;
      p.eyes = 0.25;
      p.happy = 0.6;
      p.earNear += Math.sin(t * 32) * 10;
    }
  }, {rate: 14});
}

function yawn(): Action {
  return timed('yawn', 2.6, (d, p, t) => {
    sitPose(d, p, 1);
    const open = t < 0.5 ? t / 0.5 : t < 1.4 ? 1 : Math.max(0, 1 - (t - 1.4) / 0.35);
    p.jaw = open;
    p.tongue = open * 0.35;
    p.eyes = open > 0.3 ? 0 : 1;
    p.head -= 18 * open;
    p.neck -= 6 * open;
    p.ears += 0.6 * open;
    if (t > 1.9 && t < 2.4) p.head += Math.sin(t * 40) * 9;
    if (t > 1.9 && t < 2.4) p.earNear += Math.sin(t * 40) * 25;
  }, {rate: 9});
}

function stretch(): Action {
  return timed('stretch', 2.4, (d, p, t) => {
    const m = d.metrics;
    const bow = Math.sin(clamp(t / 1.5, 0, 1) * Math.PI);
    const back = t > 1.4 ? Math.sin(clamp((t - 1.4) / 1, 0, 1) * Math.PI) : 0;
    p.bodyRot += 20 * bow - 9 * back;
    p.bodyY += 2 * bow;
    p.bodyX += m.chestDepth * 0.12 * bow - m.chestDepth * 0.1 * back;
    p.legs.frontFar = {foot: {dx: m.chestDepth * 0.65 * bow, dy: 0}};
    p.legs.frontNear = {foot: {dx: m.chestDepth * 0.8 * bow, dy: 0}};
    p.legs.hindNear = {foot: {dx: -m.chestDepth * 0.5 * back, dy: 0}};
    p.neck -= 18 * bow;
    p.head -= 10 * bow;
    p.tail += 22 * bow;
    p.jaw = bow * 0.35;
    p.eyes = bow > 0.6 ? 0.2 : 1;
  }, {rate: 8});
}

function shake(): Action {
  return timed('shake', 1.2, (_d, p, t) => {
    const k = Math.sin(clamp(t / 1.2, 0, 1) * Math.PI);
    const w = Math.sin(t * 42);
    p.bodyRot += w * 4 * k;
    p.bodyX += w * 1.6 * k;
    p.head += Math.sin(t * 42 + 1.2) * 14 * k;
    p.earNear += w * 45 * k;
    p.earFar -= w * 45 * k;
    p.tail += w * 25 * k;
    p.squashX *= 1 + w * 0.03 * k;
    p.eyes = 0.15;
  }, {
    rate: 30,
    onTick: (d, t) => {
      if (t > 0.5 && t < 0.52) {
        const [x, y] = d.rig.bodyPoint([d.metrics.bodyLength * 0.5, -d.metrics.chestDepth * 0.6]);
        d.effects.emit('puff', [x, y], d.facing);
      }
    },
  });
}

function chaseTail(turns: number): Action {
  const duration = turns * 0.62 + 0.25;
  // Away from the viewer first or towards them: either way it comes all the way round.
  const way = Math.random() < 0.5 ? -1 : 1;
  return timed('chaseTail', duration, (d, p, t) => {
    d.stepInPlace(p);
    p.neck -= 10;
    p.head -= 8;
    p.bodyRot += Math.sin(t * 9) * 2;
    p.tail += 30;
    p.ears += 0.6;
    p.happy = 0.7;
    p.jaw = 0.45 + Math.sin(t * 20) * 0.2;
    p.tongue = 0.6;
  }, {
    rate: 18,
    onStart: d => {
      d.excitement = 1;
    },
    onTick: (d, t) => {
      // A real spin: the dog turns through every angle, quick in the middle and soft at both ends.
      d.twirl = way * smooth01(t / duration) * turns * Math.PI * 2;
      if (!d.airborne && t > 0.15 && t < duration - 0.3) d.jump(5);
    },
    end: d => {
      d.twirl = 0;
    },
  });
}

export function bark(times = 2): Action {
  const gap = 0.42;
  return timed('bark', times * gap + 0.3, (_d, p, t) => {
    const local = t % gap;
    const snap = local < 0.14 ? Math.sin(local / 0.14 * Math.PI) : 0;
    p.jaw = snap * 0.85;
    p.head -= 8 * snap;
    p.neck -= 6;
    p.ears -= 0.8;
    p.bodyRot -= 4 * snap;
    p.legs.frontNear = {foot: {dx: 3, dy: 0}};
  }, {
    rate: 22,
    onStart: d => {
      d.excitement = 0.9;
      d.boredFor = 0;
    },
    onTick: (d, t, dt) => {
      const i = Math.floor(t / gap), before = Math.floor((t - dt) / gap);
      if ((t - dt <= 0 || i !== before) && i < times) {
        d.effects.emit('bark', d.mouth(), d.facing);
        if (!d.airborne) d.jump(5);
      }
    },
  });
}

export function happyHop(hops = 3): Action {
  return timed('happyHop', hops * 0.48 + 0.2, (_d, p) => {
    p.happy = 1;
    p.jaw = 0.4;
    p.tongue = 0.8;
    p.ears -= 0.3;
    p.tail += 25;
  }, {
    rate: 18,
    onStart: d => {
      d.excitement = 1;
      d.boredFor = 0;
    },
    onTick: (d, t, dt) => {
      const i = Math.floor(t / 0.48), before = Math.floor((t - dt) / 0.48);
      if ((t - dt <= 0 || i !== before) && i < hops && !d.airborne) d.jump(16 + d.random() * 8);
    },
  });
}

export function playBow(): Action {
  return timed('playBow', 2.2, (d, p, t) => {
    const m = d.metrics;
    const bow = Math.min(1, t / 0.3);
    p.bodyRot += 22 * bow;
    p.bodyX += Math.sin(t * 9) * 4 * bow;
    p.legs.frontFar = {foot: {dx: m.chestDepth * 0.6, dy: 0}};
    p.legs.frontNear = {foot: {dx: m.chestDepth * 0.75, dy: 0}};
    p.neck -= 16;
    p.head -= 12;
    p.tail += 30;
    p.ears -= 0.6;
    p.jaw = 0.3;
    p.tongue = 0.5;
    p.happy = 0.5;
  }, {
    rate: 12,
    onStart: d => {
      d.excitement = 1;
      d.boredFor = 0;
    },
    onTick: (d, t, dt) => {
      if (t >= 1.5 && t - dt < 1.5) d.effects.emit('bark', d.mouth(), d.facing);
    },
  });
}

export function spin(): Action {
  return chaseTail(2);
}

/** A pat on the head: eyes close happily, ears flatten, hearts. */
export function pet(): Action {
  let hearts = 0;
  return timed('pet', 2.2, (_d, p, t) => {
    p.happy = 1;
    p.headYaw += 30;
    p.headRoll += Math.sin(t * 4) * 9;
    p.head -= 14 + Math.sin(t * 6) * 4;
    p.neck -= 4;
    p.ears += 0.9;
    p.tail += 25;
    p.tongue = 0.4;
    p.jaw = 0.2;
    p.bodyRot -= 3;
  }, {
    rate: 9,
    onStart: d => {
      d.excitement = 1;
      d.boredFor = 0;
    },
    onTick: (d, t, dt) => {
      hearts -= dt;
      if (hearts <= 0 && t < 1.8) {
        hearts = 0.45;
        const [x, y] = d.mouth();
        d.effects.emit('heart', [x - d.facing * d.px(14), y - d.px(26)], d.facing);
      }
    },
  });
}

export function givePaw(): Action {
  return timed('givePaw', 2.4, (d, p, t) => {
    sitPose(d, p, 1);
    if (t > 0.5 && t < 2.1) {
      p.legs.frontNear = {angles: {upper: -62 + Math.sin(t * 7) * 8, lower: -10 + Math.sin(t * 7) * 10, paw: 20}};
      p.head -= 6;
      p.headYaw += 34;
      p.happy = 0.6;
      p.ears -= 0.4;
    }
  }, {
    rate: 10,
    onStart: d => {
      d.excitement = 0.8;
      d.boredFor = 0;
    },
  });
}

export function sneeze(): Action {
  return timed('sneeze', 1.4, (_d, p, t) => {
    const windUp = t < 0.55 ? t / 0.55 : 0;
    const blast = t >= 0.55 && t < 0.8 ? 1 : 0;
    p.head -= 16 * windUp - 24 * blast;
    p.neck += 10 * blast;
    p.eyes = windUp > 0.4 || blast ? 0 : 1;
    p.jaw = windUp * 0.25;
    p.ears += 0.6 * blast;
    p.earNear += blast * 20;
    p.squashY *= 1 - blast * 0.05;
  }, {
    rate: 20,
    onStart: d => {
      d.boredFor = 0;
    },
    onTick: (d, t, dt) => {
      if (t >= 0.6 && t - dt < 0.6) d.effects.emit('puff', d.mouth(), d.facing);
    },
  });
}

export function lick(): Action {
  return timed('lick', 1.6, (_d, p, t) => {
    p.jaw = 0.55;
    p.tongue = 0.7 + Math.sin(t * 16) * 0.3;
    p.happy = 0.8;
    p.head -= 6;
    p.neck -= 4;
    p.ears += 0.3;
  }, {
    rate: 16,
    onStart: d => {
      d.excitement = 0.9;
      d.boredFor = 0;
    },
  });
}

export const CLICK_REACTIONS: (() => Action)[] = [
  () => bark(2), () => happyHop(3), () => playBow(), () => spin(), () => givePaw(), () => sneeze(), () => lick(),
];

/** The check-in: hops, barks and a spin, before the confetti arrives. */
export function celebrate(): Action {
  let barked = 0;
  return timed('celebrate', 1.15, (_d, p, t) => {
    p.happy = 1;
    p.jaw = 0.5 + Math.sin(t * 18) * 0.2;
    p.tongue = 0.8;
    p.ears -= 0.4;
    p.tail += 30;
  }, {
    rate: 18,
    interruptible: false,
    onStart: d => {
      d.excitement = 1;
      d.boredFor = 0;
    },
    onTick: (d, t) => {
      if (!d.airborne && t < 0.8) d.jump(t < 0.4 ? 22 : 30);
      if (t > 0.3 && barked === 0) {
        barked = 1;
        d.effects.emit('bark', d.mouth(), d.facing);
      }
    },
  });
}

/* ------------------------------------------------------------------ catching confetti ----------------------------- */

/** One falling piece the dog may try to catch, as the confetti sees it (stage pixels). */
export interface Catchable {
  readonly id: number;
  readonly alive: boolean;
  /** Where the piece will be `t` seconds from now, if no one catches it. */
  predict(t: number): Vec;
}

export interface ConfettiField {
  catchables(): Catchable[];
  /** Removes a caught piece. */
  caught(piece: Catchable): void;
  /** Whether anything is still in the air. */
  active(): boolean;
}

/**
 * Chases falling confetti: picks the piece it can reach soonest given where every piece will be, runs under it
 * and jumps so its mouth meets the piece at the top of the jump.
 */
export function catchConfetti(field: ConfettiField, onCatch: () => void): Action {
  let target: {piece: Catchable; x: number; at: number; height: number} | null = null;
  let clock = 0;
  let lastPlan = -1;
  let snap = 0;
  let quietFor = 0;
  const runSpeed = 210;

  const plan = (dog: DogActor) => {
    const [reach, mouthHeight] = dog.mouthReach();
    const maxJump = dog.metrics.hipHeight * 1.6 + 26;
    const ground = dog.bounds.ground;
    let best: typeof target = null;
    for (const piece of field.catchables()) {
      if (!piece.alive) continue;
      for (let t = 0.1; t < 2.6; t += 0.05) {
        const [px, py] = piece.predict(t);
        const height = (ground - py) / dog.scale - mouthHeight / dog.scale; // units of jump needed
        if (height > maxJump) continue;
        if (height < -mouthHeight / dog.scale * 0.5) break; // already below the mouth: too late for this one
        const facing = px >= dog.x ? 1 : -1;
        const [lo, hi] = dog.footRange(facing);
        const standX = clamp(px - facing * reach, lo, hi);
        if (Math.abs(standX + facing * reach - px) > dog.px(12)) continue;
        const jumpTime = height > 3 ? dog.timeToPeak(height) : 0;
        const travel = Math.abs(standX - dog.x) / dog.px(runSpeed);
        if (travel + jumpTime + 0.08 <= t) {
          if (!best || t < best.at) best = {piece, x: standX, at: t, height: Math.max(0, height)};
          break;
        }
      }
    }
    target = best;
  };

  return {
    name: 'catchConfetti',
    interruptible: false,
    rate: 16,
    update(dog, dt) {
      clock += dt;
      snap = Math.max(0, snap - dt);
      if (target) target.at -= dt;
      // Re-plan a few times a second, or when the piece was caught, gone or missed.
      if (!dog.airborne && (!target || !target.piece.alive || target.at < -0.15 || clock - lastPlan > 0.25)) {
        lastPlan = clock;
        plan(dog);
      }
      if (target && !dog.airborne) {
        const arrived = dog.moveTo(target.x, dog.bounds.ground, runSpeed, dt, false);
        // Face the piece, not the way it runs: the mouth must end up under it.
        const [px] = target.piece.predict(Math.max(0, target.at));
        dog.facing = px >= dog.x ? 1 : -1;
        const jumpTime = target.height > 3 ? dog.timeToPeak(target.height) : 0;
        if (target.height > 3 && target.at <= jumpTime + 0.01 && (arrived || Math.abs(target.x - dog.x) < dog.px(10))) {
          dog.jump(target.height);
        }
      }
      // Anything that comes close to the mouth is caught, whichever piece it was aiming for.
      const [mx, my] = dog.mouth();
      const radius = dog.px(11);
      for (const piece of field.catchables()) {
        if (!piece.alive) continue;
        const [px, py] = piece.predict(0);
        if (Math.hypot(px - mx, py - my) < radius) {
          field.caught(piece);
          snap = 0.18;
          dog.excitement = 1;
          dog.effects.emit('sparkle', [px, py], dog.facing);
          onCatch();
          if (target?.piece === piece) target = null;
        }
      }
      quietFor = field.active() ? 0 : quietFor + dt;
      return clock > 14 || quietFor > 0.6;
    },
    pose(dog, p) {
      p.happy = snap > 0 ? 1 : 0.2;
      p.jaw = snap > 0 ? 0.1 : target ? 0.55 : 0.35;
      p.tongue = 0.3;
      p.ears -= 0.6;
      p.tail += 30;
      // Look up at where the piece is.
      if (target) {
        const [, py] = target.piece.predict(0);
        const [, my] = dog.mouth();
        const up = clamp((my - py) / dog.px(60), -0.3, 1);
        p.neck -= 12 * up;
        p.head -= 22 * up;
      }
    },
    end(dog) {
      dog.excitement = 0.8;
    },
  };
}

/* ------------------------------------------------------------------ fetch ----------------------------------------- */

/** The thrown toy as the dog sees it, in stage pixels. */
export interface FetchToy {
  /** Where the toy lies (or its shadow, while in flight). */
  position(): Vec;
  /** Height above its floor point, in pixels. */
  height(): number;
  /** Whether the toy has stopped (or is slow and low enough to grab). */
  grabbable(): boolean;
  pickUp(): void;
  /** Lets go at the mouth; it falls to the floor at the dog's feet. */
  drop(mouth: Vec, floorY: number): void;
}

export type FetchPhase = 'chase' | 'grab' | 'return' | 'drop' | 'done';

/**
 * Runs after a thrown toy, wherever it went (off the screen too, at the same speed, so a farther throw takes
 * longer), picks it up, brings it home and drops it.
 */
export function fetch(toy: FetchToy, home: () => Vec, onPhase: (phase: FetchPhase) => void): Action {
  let phase: FetchPhase = 'chase';
  let t = 0;
  let wait = 0.25;
  const setPhase = (next: FetchPhase) => {
    phase = next;
    t = 0;
    onPhase(next);
  };
  return {
    name: 'fetch',
    interruptible: false,
    rate: 14,
    update(dog, dt) {
      t += dt;
      switch (phase) {
        case 'chase': {
          // A moment to watch the toy fly, then off.
          if (wait > 0) {
            wait -= dt;
            const [tx] = toy.position();
            dog.facing = tx >= dog.x ? 1 : -1;
            return false;
          }
          const [tx, ty] = toy.position();
          const [reach] = dog.mouthReach();
          const side = tx >= dog.x ? 1 : -1;
          const standX = tx - side * reach * 0.85;
          const close = Math.hypot(standX - dog.x, ty - dog.y) < dog.px(6);
          if (!close) dog.moveTo(standX, ty, 230, dt);
          else dog.facing = side;
          if (close && toy.grabbable()) setPhase('grab');
          return false;
        }
        case 'grab':
          if (t > 0.35 && t - dt <= 0.35) toy.pickUp();
          if (t > 0.6) setPhase('return');
          return false;
        case 'return': {
          const [hx, hy] = home();
          if (dog.moveTo(hx, hy, 210, dt)) setPhase('drop');
          return false;
        }
        case 'drop':
          if (t > 0.3 && t - dt <= 0.3) {
            const [mx, my] = dog.mouth();
            toy.drop([mx, my], dog.y);
          }
          if (t > 0.8) {
            setPhase('done');
            return true;
          }
          return false;
        default:
          return true;
      }
    },
    pose(_dog, p) {
      p.ears -= 0.3;
      p.tail += 20;
      if (phase === 'chase' && wait > 0) {
        p.neck -= 10;
        p.ears -= 0.5;
        p.happy = 0;
      } else if (phase === 'chase') {
        p.jaw = Math.max(p.jaw, 0.35);
        p.tongue = 0.7;
      } else if (phase === 'grab') {
        const down = Math.sin(clamp(t / 0.6, 0, 1) * Math.PI);
        p.neck += 55 * down;
        p.head += 15 * down;
        p.jaw = t < 0.35 ? 0.8 : 0.12;
      } else if (phase === 'return') {
        p.jaw = 0.12;
        p.happy = 0.5;
        p.neck -= 4;
      } else if (phase === 'drop') {
        const down = Math.sin(clamp(t / 0.8, 0, 1) * Math.PI);
        p.neck += 40 * down;
        p.jaw = t > 0.25 ? 0.6 : 0.12;
        p.happy = 1;
      }
    },
  };
}

/** Runs on the spot for a while: the gait without the travelling. */
export function onTheSpot(speed: number, duration: number): Action {
  return timed('onTheSpot', duration, (_d, p) => {
    p.neck += speed > 150 ? 0 : 3;
  }, {
    onTick: (d, _t, dt) => d.stride(speed, dt),
  });
}

/**
 * The animations that can be shown on the spot, by name: the editor's preview plays them on request. None of
 * them moves the dog from where it stands.
 */
export const SHOWCASE: {id: string; make: () => Action}[] = [
  {id: 'sit', make: () => sit(4.5)},
  {id: 'lie', make: () => lieDown(4.5, false)},
  {id: 'sleep', make: () => sleep(7)},
  {id: 'walk', make: () => onTheSpot(46, 4)},
  {id: 'run', make: () => onTheSpot(235, 3.2)},
  {id: 'bark', make: () => bark(3)},
  {id: 'hop', make: () => happyHop(3)},
  {id: 'bow', make: () => playBow()},
  {id: 'spin', make: () => spin()},
  {id: 'paw', make: () => givePaw()},
  {id: 'tilt', make: () => headTilt()},
  {id: 'look', make: () => lookAround()},
  {id: 'shake', make: () => shake()},
  {id: 'scratch', make: () => scratch()},
  {id: 'yawn', make: () => yawn()},
  {id: 'stretch', make: () => stretch()},
  {id: 'sneeze', make: () => sneeze()},
  {id: 'lick', make: () => lick()},
  {id: 'pet', make: () => pet()},
  {id: 'celebrate', make: () => celebrate()},
];
