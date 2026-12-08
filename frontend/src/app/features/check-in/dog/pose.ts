import {DEG, Vec} from './geometry';
import {LegAngles, LegId, LEGS, RigMetrics, RigState} from './dog-rig';

/** A foot placed relative to where it stands at rest, in dog units (negative dy lifts it). */
export interface FootTarget {
  dx: number;
  dy: number;
  /** Tilts the paw, e.g. toes pointing down while it swings. */
  tilt?: number;
  /** -1 bends the joint forwards (a sitting dog's knee); the default bends it backwards. */
  bend?: number;
}

/** A leg is either placed by its foot (inverse kinematics) or bent joint by joint. */
export type LegPose = {foot: FootTarget} | {angles: LegAngles};

/** What an animation asks of the dog for one frame. Angles in degrees, offsets in dog units. */
export interface Pose {
  lift: number;
  squashX: number;
  squashY: number;
  bodyX: number;
  bodyY: number;
  /** Positive tips the nose down. */
  bodyRot: number;
  /** Positive raises the tail. */
  tail: number;
  /** Positive bends the neck forward and down. */
  neck: number;
  /** Positive tips the nose down. */
  head: number;
  /** Turns the head towards the viewer (positive) or away, in degrees. */
  headYaw: number;
  /** Tilts the head to one side, in degrees. */
  headRoll: number;
  jaw: number;
  tongue: number;
  /** Positive lowers the ears (droop or flatten), negative perks them up. */
  ears: number;
  /** Extra ear movement for flapping and twitches, near and far ear. */
  earNear: number;
  earFar: number;
  eyes: number;
  happy: number;
  legs: Record<LegId, LegPose>;
}

export function standingPose(): Pose {
  const foot = (): LegPose => ({foot: {dx: 0, dy: 0}});
  return {
    lift: 0, squashX: 1, squashY: 1, bodyX: 0, bodyY: 0, bodyRot: 0, tail: 0, neck: 0, head: 0, headYaw: 0, headRoll: 0,
    jaw: 0, tongue: 0,
    ears: 0, earNear: 0, earFar: 0, eyes: 1, happy: 0,
    legs: {hindFar: foot(), frontFar: foot(), hindNear: foot(), frontNear: foot()},
  };
}

/** Where each foot stands at rest, in the root frame (ground at y = 0). */
export function restFoot(metrics: RigMetrics, leg: LegId): Vec {
  const far = leg.endsWith('Far') ? metrics.farOffset[0] : 0;
  return leg.startsWith('hind')
    ? [-metrics.chestDepth * 0.04 + far - metrics.centerX, 0]
    : [metrics.bodyLength + metrics.chestDepth * 0.02 + far - metrics.centerX, 0];
}

/** Turns a pose into joint angles; positions, scale and facing are left to the caller. */
export function solvePose(pose: Pose, metrics: RigMetrics, out: RigState): RigState {
  out.lift = pose.lift;
  out.squashX = pose.squashX;
  out.squashY = pose.squashY;
  out.bodyX = pose.bodyX;
  out.bodyY = pose.bodyY;
  out.bodyRot = pose.bodyRot;
  out.tail = pose.tail;
  out.neck = pose.neck;
  out.head = pose.head;
  out.headYaw = pose.headYaw;
  out.headRoll = pose.headRoll;
  out.jaw = pose.jaw;
  out.tongue = pose.tongue;
  const earSign = metrics.earStyle === 'pointy' || metrics.earStyle === 'bat' || metrics.earStyle === 'folded' ? -1 : 1;
  // Erect ears flatten backwards when lowered; floppy ones swing.
  out.earNear = pose.ears * 22 * earSign + pose.earNear;
  out.earFar = pose.ears * 22 * earSign + pose.earFar;
  out.eyes = pose.eyes;
  out.happy = pose.happy;

  const rot = pose.bodyRot * DEG;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const hip: Vec = [pose.bodyX - metrics.centerX, -metrics.hipHeight + pose.bodyY];
  const toRoot = ([x, y]: Vec): Vec => [hip[0] + x * cos - y * sin, hip[1] + x * sin + y * cos];

  for (const leg of LEGS) {
    const legPose = pose.legs[leg];
    const target = out.legs[leg];
    if ('angles' in legPose) {
      target.upper = legPose.angles.upper;
      target.lower = legPose.angles.lower;
      target.paw = legPose.angles.paw;
      continue;
    }
    const hind = leg.startsWith('hind');
    // Left and right legs share their joints in the side view (they differ in depth); only the feet of the far
    // side stand a little ahead at rest.
    const pivot = toRoot(hind ? [0, 0] : [metrics.shoulder[0], metrics.shoulder[1]]);
    const rest = restFoot(metrics, leg);
    const ankle: Vec = [rest[0] + legPose.foot.dx, legPose.foot.dy - metrics.pawHeight];
    const a = hind ? metrics.hindUpper : metrics.frontUpper;
    const b = hind ? metrics.hindLower : metrics.frontLower;
    const [upperAngle, lowerAngle] = twoBoneIk(pivot, ankle, a, b, legPose.foot.bend ?? 1);
    target.upper = upperAngle - 90 - pose.bodyRot;
    target.lower = lowerAngle - upperAngle;
    target.paw = -(lowerAngle - 90) + (legPose.foot.tilt ?? 0);
  }
  return out;
}

/**
 * Directions (degrees, y down) of the two leg segments reaching from the hip or shoulder to the ankle. The joint
 * always bends backwards, as a dog's hock and elbow do.
 */
function twoBoneIk(pivot: Vec, target: Vec, a: number, b: number, bend: number): [number, number] {
  const dx = target[0] - pivot[0], dy = target[1] - pivot[1];
  const d = Math.min(a + b - 0.001, Math.max(Math.abs(a - b) + 0.001, Math.hypot(dx, dy)));
  const base = Math.atan2(dy, dx);
  const cosAlpha = (a * a + d * d - b * b) / (2 * a * d);
  const alpha = Math.acos(Math.max(-1, Math.min(1, cosAlpha)));
  const upper = base + alpha * bend;
  const joint: Vec = [pivot[0] + Math.cos(upper) * a, pivot[1] + Math.sin(upper) * a];
  const lower = Math.atan2(target[1] - joint[1], target[0] - joint[0]);
  return [upper / DEG, lower / DEG];
}
