import {DogSpec} from './companion';
import {MarkingId} from './breeds';
import {DogStyleId} from './styles';
import {clamp, DEG, luminance, mix, PathBuilder, seededRandom, shade, Vec} from './geometry';
import {
  at, Camera, child, circlePath, convexPath, Frame, hullPath, IDENTITY3, M3, mul3, norm3, pitch, roll, rotate, Solid, svg,
  tuftPath, V3, yaw,
} from './solid';
import {StyleLook, styleDefs, styleLook} from './style-look';
import {Gear} from './gear-art';

/** What a dog drawing offers the animation. */
export interface DogView {
  /** The dog; put it in any <svg>. */
  readonly root: SVGGElement;
  readonly metrics: RigMetrics;
  render(state: RigState): void;
  /** Where the mouth is, in stage pixels (after the last render). */
  mouthPoint(): Vec;
  /** Tilt of the head as the dog sees it (0 is level whichever way it faces), in degrees. */
  headAngle(): number;
  /** A point in the body frame, in stage pixels. */
  bodyPoint(p: Vec): Vec;
  /** Half the width of the dog's footprint on the ground as it is seen now, in stage pixels (for its shadow). */
  groundSpan(): number;
}

/**
 * The dog as one model for every angle, still drawn as flat SVG. The body is built from spheres joined into
 * tapered capsules (see solid.ts) on a skeleton; each frame the skeleton is posed, turned to the viewer and
 * projected, and the parts are stacked nearest last. Because a sphere looks like a circle from anywhere, the
 * profile, three-quarter, front and back views are all the same dog with the same proportions, and turning round
 * is simply a change of angle. Eyes, nose, markings, spots and accessories sit on the surface and foreshorten
 * with it.
 *
 * Units: a Labrador's chest is 40 units deep; the ground is y = 0 and up is negative y (SVG coordinates).
 */

export type LegId = 'hindFar' | 'frontFar' | 'hindNear' | 'frontNear';
export const LEGS: LegId[] = ['hindFar', 'frontFar', 'hindNear', 'frontNear'];

export interface LegAngles {
  upper: number;
  lower: number;
  paw: number;
}

/** Everything a frame sets on the skeleton. Angles in degrees on top of the rest pose. */
export interface RigState {
  /** Where the dog stands, in pixels of the stage it is drawn on. */
  x: number;
  y: number;
  /** Pixels per dog unit. */
  scale: number;
  /** 1 faces right, -1 left; values between are the dog turning round by way of facing the viewer. */
  facing: number;
  /**
   * The exact angle the dog is seen from, in radians: 0 faces right, π/2 the viewer, π left, 3π/2 away. Set by
   * whoever knows it (the actor while turning, the editor's turntable); otherwise it follows from `facing`.
   */
  yaw?: number;
  /** How far the dog itself has turned (without the viewer walking round it); the head leads this turn. */
  spin?: number;
  squashX: number;
  squashY: number;
  /** Height above the ground, in units (jumps). */
  lift: number;
  bodyX: number;
  bodyY: number;
  bodyRot: number;
  tail: number;
  neck: number;
  head: number;
  /** Turns the head towards the viewer (positive) or away, in degrees. */
  headYaw: number;
  /** Tilts the head to one side, in degrees. */
  headRoll: number;
  /** 0 closed, 1 wide open. */
  jaw: number;
  /** 0 in, 1 hanging out. */
  tongue: number;
  earFar: number;
  earNear: number;
  /** 0 closed, 1 open. */
  eyes: number;
  /** 0 normal eyes, 1 happy closed arcs. */
  happy: number;
  legs: Record<LegId, LegAngles>;
}

export function neutralState(): RigState {
  const leg = () => ({upper: 0, lower: 0, paw: 0});
  return {
    x: 0, y: 0, scale: 1, facing: 1, squashX: 1, squashY: 1, lift: 0, bodyX: 0, bodyY: 0, bodyRot: 0, tail: 0,
    neck: 0, head: 0, headYaw: 0, headRoll: 0, jaw: 0, tongue: 0, earFar: 0, earNear: 0, eyes: 1, happy: 0,
    legs: {hindFar: leg(), frontFar: leg(), hindNear: leg(), frontNear: leg()},
  };
}

/** Sizes and joint positions the animations and leg IK work with. */
export interface RigMetrics {
  chestDepth: number;
  bodyLength: number;
  /** Height of the hip joint above the ground when standing. */
  hipHeight: number;
  /** Shoulder joint in the body frame (whose origin is the hip joint). */
  shoulder: Vec;
  hindUpper: number;
  hindLower: number;
  frontUpper: number;
  frontLower: number;
  /** Height of the ankle above the ground: the paw sits below it. */
  pawHeight: number;
  /** How far ahead of the near feet the far feet stand at rest, so the four legs show in profile. */
  farOffset: Vec;
  neckLength: number;
  headScale: number;
  /** Mouth (where toys and confetti are caught) in the head frame. */
  mouth: Vec;
  /** The middle of the body, where the dog turns round: the root sits there, the hips are this far behind. */
  centerX: number;
  /** Height of the whole dog from the ground to the top of the head, standing. */
  height: number;
  /** Length from the tail root to the nose. */
  length: number;
  earStyle: string;
}

/** The viewer looks slightly down on the dog, which shows the top of its back and sets the near feet lower. */
const ELEVATION = 9 * DEG;
const NECK_REST = 28;
const MOUTH_INSIDE = '#5b2330';
const TONGUE = '#ec8ea4';
/** Where the eyes sit on the skull, for the left eye (the right one mirrors it). */
const EYE_DIR: V3 = norm3([0.76, -0.3, 0.56]);
/** How many pieces a hanging ear bends in. */
const EAR_SEGMENTS = 4;
const PATCH_WOBBLE = [1, 0.8, 1.15, 0.9, 1.2, 0.85, 1.05, 0.75, 1.1];
const BROW_WOBBLE = [1.5, 0.7, 1.3, 0.6, 1.4, 0.7, 1.2, 0.6, 1.3];
const smoothstep = (lo: number, hi: number, v: number) => {
  const t = clamp((v - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};
const r1 = (v: number) => (Math.round(v * 10) / 10).toString();

let instanceCounter = 0;

/** Something drawn as a unit and stacked by how near the viewer it is. */
interface Layer {
  el: SVGGElement;
  key: number;
  prio: number;
}

interface Spot {
  node: number;
  n: V3;
  angle: number;
  wobble?: number[];
  tone: number;
}

interface Tuft {
  node: number;
  n: V3;
  /** Which way the fur lies, in the part's own space. */
  flow: V3;
  length: number;
}

/** What a style paints on a part on top of its colours. */
interface Finish {
  /** Spheres that get a round highlight. */
  gloss?: number[];
  /** The spheres in a row and the axis they lie along (0: x, 1: y), for facets. */
  chain: number[];
  axis: 0 | 1;
  /** Which way the fur lies. */
  flow: V3;
  far?: boolean;
  /** Lit as part of the body, so the light runs on across the joint without a step. */
  bodyLight?: boolean;
}

interface Dressing {
  finish: Finish;
  far: SVGElement | null;
  gloss: SVGCircleElement[];
  bands: {rect: SVGRectElement; from: number}[];
  facets: SVGPathElement[];
  strokes: {node: number; a: V3; b: V3; tone: number}[];
  strokePaths: SVGPathElement[];
}

/** A coat pattern on one part: round spots or patches, tiny ticks, or stripes round the body. */
class Coat {
  readonly fills: SVGPathElement[] = [];
  readonly stroke: SVGPathElement | null = null;
  spots: Spot[] = [];
  ticks: {node: number; n: V3}[] = [];
  /** Stripes: rings round the part between spheres `a` and `b`, a share `f` of the way along. */
  rings: {a: number; b: number; f: number; lean: number}[] = [];
  /** Which axis of the part the rings go round (0: along x, a torso; 1: along y, a leg). */
  axis: 0 | 1 = 0;
  full = false;

  constructor(parent: SVGGElement, colors: string[], strokeColor: string | null, strokeWidth: number, strokeOpacity: number) {
    for (const color of colors) {
      const path = svg('path', {fill: color});
      parent.appendChild(path);
      this.fills.push(path);
    }
    if (strokeColor) {
      this.stroke = svg('path', {
        fill: 'none', stroke: strokeColor, 'stroke-width': strokeWidth, 'stroke-opacity': strokeOpacity, 'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      });
      parent.appendChild(this.stroke);
    }
  }

  draw(solid: Solid) {
    if (this.fills.length) {
      const d = this.fills.map(() => '');
      for (const spot of this.spots) d[spot.tone] += solid.cap(spot.node, spot.n, spot.angle, spot.wobble ? 9 : 8, spot.wobble);
      this.fills.forEach((path, i) => path.setAttribute('d', d[i]));
    }
    if (!this.stroke) return;
    let d = '';
    for (const tick of this.ticks) {
      const p = solid.surface(tick.node, tick.n);
      if (p[2] > 0.12) d += `M${r1(p[0])} ${r1(p[1])}h.01`;
    }
    for (const ring of this.rings) {
      const ca = solid.centers[ring.a], cb = solid.centers[ring.b], f = ring.f;
      const c: V3 = [ca[0] + (cb[0] - ca[0]) * f, ca[1] + (cb[1] - ca[1]) * f, ca[2] + (cb[2] - ca[2]) * f];
      const r = solid.radii[ring.a] + (solid.radii[ring.b] - solid.radii[ring.a]) * f;
      const from = this.full ? -Math.PI : -2.05, to = this.full ? Math.PI : 2.05, steps = this.full ? 14 : 11;
      let pen = false;
      for (let s = 0; s <= steps; s++) {
        const phi = from + (to - from) * (s / steps);
        const along = ring.lean * (1 - Math.cos(phi)) * 0.35;
        const n: V3 = this.axis === 0 ? norm3([along, -Math.cos(phi), Math.sin(phi)]) : norm3([Math.cos(phi), along, Math.sin(phi)]);
        const p = solid.point(c, r, n);
        if (p[2] > 0.02) {
          d += `${pen ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`;
          pen = true;
        } else {
          pen = false;
        }
      }
    }
    this.stroke.setAttribute('d', d);
  }
}

export class DogRig implements DogView {
  /** The whole dog; put it in any <svg>, it carries its own filters, gradients and clip paths. */
  readonly root: SVGGElement;
  readonly metrics: RigMetrics;
  readonly style: DogStyleId;

  private readonly uid = `dog${++instanceCounter}`;
  private readonly spec: DogSpec;
  private readonly look: StyleLook;
  private readonly base: string;
  private readonly mk: Partial<Record<MarkingId, string>> = {};
  private readonly lineColor: string;
  private readonly defs = svg('defs');
  private readonly halo: SVGGElement | null = null;
  private readonly backLine: SVGGElement | null = null;
  /** The outline of the whole dog as a clip path, for paint that must stay inside it. */
  private readonly whole: SVGClipPathElement | null = null;
  private readonly stack = svg('g');
  private readonly cam = new Camera();
  private readonly layers: Layer[] = [];
  private readonly layerOf = new Map<string, Layer>();
  private order = '';
  private readonly random: () => number;

  // Anatomy, worked out once from the breed's build.
  private readonly nx: number;
  private readonly mb: number;
  private readonly kTorso: number;
  private readonly kNeck: number;
  private readonly kHead: number;
  private readonly spine: {x: number; y: number; r: number}[] = [];
  private readonly skirt: {x: number; y: number; r: number}[] = [];
  private readonly hipZ: number;
  private readonly shoulderZ: number;
  private readonly tailLine: {p: V3; r: number}[];
  private readonly tailRest: number;
  private readonly tailRoot: V3;
  private readonly fluff: number;

  // Parts.
  private torso!: Solid;
  private neck!: Solid;
  private skull!: Solid;
  private jaw!: Solid;
  private tail!: Solid;
  private readonly legs = {} as Record<LegId, Solid>;
  private readonly coats = new Map<Solid, Coat>();
  private readonly tufts = new Map<Solid, Tuft[]>();
  private readonly dressings = new Map<Solid, Dressing>();
  private readonly paint = new Map<string, SVGPathElement>();
  private bellyFur!: SVGPathElement;
  private readonly fades = new Map<string, SVGLinearGradientElement[]>();
  /** Shading in the dog's own space, lined up with the body's, for the parts that join it (legs, neck). */
  private bodyLight: SVGLinearGradientElement | null = null;
  private tailUnder: SVGElement[] = [];
  private tailEndOn = '';
  private readonly bellyTufts: Tuft[] = [];

  // Head details.
  private eyeGroup!: SVGGElement;
  private eyes: {
    ring: SVGPathElement; iris: SVGPathElement; glow: SVGPathElement | null; pupil: SVGPathElement | null; shine: SVGCircleElement;
    glint: SVGCircleElement; happy: SVGPathElement; lid: SVGPathElement | null; brow: SVGPathElement | null;
  }[] = [];
  private muzzlePaint!: SVGGElement;
  private muzzleFront = true;
  private muzzleFade: SVGElement[] = [];
  private lips!: SVGPathElement;
  private nose!: {body: SVGCircleElement; shine: SVGEllipseElement; nostrils: SVGPathElement; whiskers: SVGPathElement | null};
  private mouth!: SVGPathElement;
  private mouthFront!: SVGPathElement;
  private chin!: SVGPathElement;
  private tongue!: SVGPathElement;
  private ears: {path: SVGPathElement; inner: SVGPathElement | null; tip: SVGPathElement | null; far: SVGPathElement; clip: SVGPathElement}[] = [];
  private earOutline: Vec[] = [];
  private earInner: Vec[] = [];
  private earTip: Vec = [0, 0];
  private earErect = false;
  private gear!: Gear;

  // Secondary motion: things that lag behind and settle.
  private lastTime = 0;
  private lastYaw = 0;
  private headLead = 0;
  private tailSlow = 0;
  private tailSwing = 0;
  private tailSwingV = 0;
  private earSwing = [0, 0];
  private earSwingV = [0, 0];
  /**
   * A hanging ear is a chain of short pieces, each bending a little against the one above it: in the flap's own
   * plane (swinging forward and back) and out of it (flying out from the head). Angles in radians, per ear.
   */
  private earBend = [new Float64Array(EAR_SEGMENTS), new Float64Array(EAR_SEGMENTS)];
  private earBendV = [new Float64Array(EAR_SEGMENTS), new Float64Array(EAR_SEGMENTS)];
  private earFlap = [new Float64Array(EAR_SEGMENTS), new Float64Array(EAR_SEGMENTS)];
  private earFlapV = [new Float64Array(EAR_SEGMENTS), new Float64Array(EAR_SEGMENTS)];
  private lastHeadYaw = 0;
  private lastHeadPitch = 0;
  private lastLift = 0;

  // Remembered from the last frame, for mouthPoint() and friends.
  private stageX = 0;
  private stageY = 0;
  private stageSx = 1;
  private stageSy = 1;
  private bodyFrame: Frame = {t: [0, 0, 0], b: IDENTITY3, s: 1};
  private headFrame: Frame = {t: [0, 0, 0], b: IDENTITY3, s: 1};
  private headPitch = 0;

  constructor(spec: DogSpec, style: DogStyleId = 'sticker') {
    this.spec = spec;
    this.style = style;
    this.random = seededRandom(spec.seed + 17);
    const s = spec.shape;
    const CD = s.chestDepth, BL = s.bodyLength, LL = s.legLength;
    const pawHeight = CD * 0.1 * Math.min(1.25, s.legThickness);
    const hipHeight = LL + CD * 0.22;
    const frontHeight = hipHeight + CD * 0.1;
    const headScale = 1.12 * s.headSize;
    this.nx = 23 + 15 * s.muzzleLength;
    this.mb = -13 + 13 * s.muzzleDepth;
    this.metrics = {
      chestDepth: CD,
      bodyLength: BL,
      hipHeight,
      shoulder: [BL, -CD * 0.1],
      hindUpper: (hipHeight - pawHeight) * 0.56,
      hindLower: (hipHeight - pawHeight) * 0.54,
      frontUpper: (frontHeight - pawHeight) * 0.52,
      frontLower: (frontHeight - pawHeight) * 0.54,
      pawHeight,
      farOffset: [CD * 0.14, 0],
      neckLength: s.neckLength,
      headScale,
      mouth: [this.nx - 7, this.mb + 2],
      centerX: BL * 0.45,
      height: hipHeight + CD * 0.42 + s.neckLength * 0.9 + 30 * headScale,
      length: BL + CD * 0.8 + 30 * headScale,
      earStyle: s.ears,
    };
    this.kTorso = s.width ?? 0.84;
    this.kNeck = Math.min(1, this.kTorso + 0.1);
    this.kHead = 0.98 * (s.skullWidth ?? 1.04);
    this.hipZ = CD * 0.27 * this.kTorso;
    this.shoulderZ = CD * 0.26 * this.kTorso;
    const coatBoost = s.coat === 'short' ? 0.35 : s.coat === 'curly' ? 1.15 : s.coat === 'long' ? 1.7 : 1;
    this.fluff = CD * 0.13 * s.fluff * coatBoost;

    // The style decides the paint; a pale style (a pencil sketch) recolours the coat itself.
    this.look = styleLook(style, luminance(spec.colors.base));
    const tint = this.look.tint;
    this.base = tint(spec.colors.base);
    for (const [id, color] of Object.entries(spec.colors.markings) as [MarkingId, string][]) this.mk[id] = tint(color);
    this.lineColor = this.look.line?.color
      ?? (luminance(this.base) < 0.22 ? mix(this.base, '#ffffff', 0.3) : shade(this.base, -0.5));

    // The spine: rump, waist and chest, with spheres in between for a smooth back and belly.
    const rump = {x: -0.045 * CD, top: -0.5 * CD + s.backSlope, bot: 0.25 * CD};
    const waist = {x: 0.42 * BL, top: -0.55 * CD + 0.6 * s.backSlope, bot: CD * (0.42 - 0.26 * s.tuck)};
    const chest = {x: BL - 0.1 * CD, top: -0.62 * CD, bot: 0.43 * CD};
    for (const u of [0, 0.45, 1, 1.38, 1.72, 2]) {
      const [a, b, f] = u <= 1 ? [rump, waist, u] : [waist, chest, u - 1];
      const e = (1 - Math.cos(Math.PI * f)) / 2;
      const top = a.top + (b.top - a.top) * e, bot = a.bot + (b.bot - a.bot) * e;
      this.spine.push({x: a.x + (b.x - a.x) * f, y: (top + bot) / 2, r: (bot - top) / 2});
    }
    if (s.coat === 'long') {
      // Long silky coats hang from the body as a skirt.
      const gap = hipHeight - CD * 0.3;
      for (const node of this.spine.slice(1, 5)) {
        this.skirt.push({x: node.x, y: node.y + node.r * 0.4 + gap * 0.45 * Math.min(1.2, s.fluff), r: node.r * 0.62});
      }
    }
    this.tailRoot = [-0.28 * CD, -0.4 * CD + 0.6 * s.backSlope, 0];
    this.tailLine = tailShape(s.tail, s.tailLength);
    this.tailRest = s.tail === 'otter' ? 22 : s.tail === 'plume' ? 14 : s.tail === 'stub' ? 10 : 0;

    this.root = svg('g', {class: 'dog'});
    const sable = spec.pattern?.type === 'sable' ? tint(spec.pattern.color) : null;
    this.defs.innerHTML = styleDefs(this.uid, this.look) + (sable ? `<linearGradient id="${this.uid}-sable" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${sable}" stop-opacity=".9"/><stop offset=".3" stop-color="${sable}" stop-opacity=".55"/>
      <stop offset=".62" stop-color="${sable}" stop-opacity="0"/></linearGradient>` : '');
    this.root.appendChild(this.defs);
    if (this.look.contact) {
      this.whole = svg('clipPath', {id: `${this.uid}-whole`});
      this.defs.appendChild(this.whole);
    }
    const halo = this.look.halo, line = this.look.line;
    if (halo) {
      this.halo = svg('g', {fill: halo.color, stroke: halo.color, 'stroke-width': halo.width * 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'});
      this.root.appendChild(this.halo);
    }
    if (line) {
      this.backLine = svg('g', {
        fill: 'none', stroke: this.lineColor, 'stroke-width': line.width * 2, 'stroke-opacity': line.opacity, 'stroke-linejoin': 'round',
      });
      this.root.appendChild(this.backLine);
    }
    this.root.appendChild(this.stack);
    if (this.look.filter) this.root.setAttribute('filter', `url(#${this.uid}-${this.look.filter})`);
    this.build();
  }

  /* ------------------------------------------------------------------ building ---------------------------------- */

  private size(id: MarkingId): number {
    return this.spec.markingSizes[id] ?? 1;
  }

  private layer(name: string, prio: number, ...children: (SVGElement | null)[]): Layer {
    const el = svg('g', {'data-part': name});
    for (const node of children) if (node) el.appendChild(node);
    const layer = {el, key: 0, prio};
    this.layers.push(layer);
    this.layerOf.set(name, layer);
    this.stack.appendChild(el);
    return layer;
  }

  private solid(name: string, fill: string): Solid {
    const solid = new Solid(`${this.uid}-${name}`, this.defs, fill);
    solid.faceted = this.look.facets;
    return solid;
  }

  /** A copy of an outline (by its id) painted differently; it follows the part's stretch. */
  private copy(id: string, solid: Solid | null, attrs: Record<string, string | number>): SVGUseElement {
    const use = svg('use', {href: `#${id}`, ...attrs});
    solid?.mirrors.push(use);
    return use;
  }

  /** Adds an outline to the border round the whole dog. */
  private outline(id: string, solid: Solid | null, back = false) {
    this.halo?.appendChild(this.copy(id, solid, {}));
    this.whole?.appendChild(this.copy(id, solid, {}));
    // The outer contour of the whole dog is drawn once behind everything, so it stays closed where the lines of
    // single parts fade out at the joints.
    void back;
    this.backLine?.appendChild(this.copy(id, solid, {}));
  }

  /**
   * What lies under a part in its layer: its shadow on the parts behind it and its contour line. The line is
   * drawn full width behind the part, so only its outer half shows, over whatever the part covers.
   */
  private under(id: string, solid: Solid | null, line = true, joint = false): SVGElement[] {
    const look = this.look, out: SVGElement[] = [];
    // Where a part grows out of the body (a thigh, a shoulder, the root of the tail) its line and shadow fade out,
    // so the joint shows no seam: two gradients along the part, moved every frame (see fadeJoint).
    const fade = joint ? this.jointFade(id) : null;
    this.outline(id, solid);
    if (solid) this.outline(`${id}-fur`, solid);
    if (look.layerShadow) {
      const shadow = svg('g', {transform: 'translate(1.1 1.9)'});
      shadow.appendChild(this.copy(id, solid, {fill: '#1c1206', 'fill-opacity': look.layerShadow}));
      out.push(shadow);
    }
    if (look.contact) {
      // A soft shadow on whatever the part lies over, kept inside the dog so it does not spill on the room.
      const shadow = svg('g', {'clip-path': `url(#${this.uid}-whole)`, fill: 'none', stroke: '#1c1206'});
      shadow.appendChild(this.copy(id, solid, {'stroke-opacity': look.contact * 0.55, 'stroke-width': 7, ...(fade ? {stroke: fade.contact} : {})}));
      shadow.appendChild(this.copy(id, solid, {'stroke-opacity': look.contact, 'stroke-width': 3, ...(fade ? {stroke: fade.contact} : {})}));
      out.push(shadow);
    }
    if (look.line && line) {
      const attrs = {
        fill: 'none', stroke: fade ? fade.line : this.lineColor, 'stroke-width': look.line.width * 2, 'stroke-opacity': look.line.opacity,
        'stroke-linejoin': 'round', 'stroke-linecap': 'round',
      };
      out.push(this.copy(id, solid, attrs));
      if (solid) out.push(this.copy(`${id}-fur`, solid, attrs));
    }
    return out;
  }

  /** The gradients that fade a part's line and shadow towards the joint it grows from. */
  private jointFade(id: string): {line: string; contact: string} {
    const make = (name: string, color: string) => {
      const grad = svg('linearGradient', {id: `${id}-${name}`, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 0, y2: 1});
      grad.innerHTML = `<stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset="1" stop-color="${color}" stop-opacity="1"/>`;
      this.defs.appendChild(grad);
      return grad;
    };
    const grads = [make('fadeL', this.lineColor), make('fadeC', '#1c1206')];
    this.fades.set(id, grads);
    return {line: `url(#${id}-fadeL)`, contact: `url(#${id}-fadeC)`};
  }

  /** Moves a part's fade: hidden around (x, y) out to `inner`, fully drawn from `outer`, along (dx, dy). */
  private fadeJoint(id: string, x: number, y: number, dx: number, dy: number, inner: number, outer: number) {
    const grads = this.fades.get(id);
    if (!grads) return;
    const l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
    for (const grad of grads) {
      grad.setAttribute('x1', r1(x + ux * inner));
      grad.setAttribute('y1', r1(y + uy * inner));
      grad.setAttribute('x2', r1(x + ux * outer));
      grad.setAttribute('y2', r1(y + uy * outer));
    }
  }

  /** A marking's shape on a part, if the dog has that marking. */
  private mark(parent: SVGGElement, name: string, color: string | undefined, attrs: Record<string, string | number> = {}): SVGPathElement | null {
    if (!color) return null;
    const path = svg('path', {fill: color, ...attrs});
    parent.appendChild(path);
    this.paint.set(name, path);
    return path;
  }

  private set(name: string, d: () => string) {
    const path = this.paint.get(name);
    if (path) path.setAttribute('d', d());
  }

  /** The darker back of a sable coat, under the markings. */
  private sable(solid: Solid) {
    if (this.spec.pattern?.type !== 'sable') return;
    solid.el.insertBefore(svg('use', {href: `#${solid.id}`, fill: `url(#${this.uid}-sable)`}), solid.over);
  }

  /** The style's paint on a part: shading, highlights, facets, fur strokes. */
  private dress(solid: Solid, finish: Finish) {
    const look = this.look, uid = this.uid;
    const dressing: Dressing = {finish, far: null, gloss: [], bands: [], facets: [], strokes: [], strokePaths: []};
    for (const band of look.bands) {
      const rect = svg('rect', {x: -300, width: 600, fill: `url(#${uid}-${band.fill})`, opacity: band.opacity});
      solid.over.appendChild(rect);
      dressing.bands.push({rect, from: band.from});
    }
    if (look.facets) {
      for (const [color, opacity] of [['#ffffff', 0.26], ['#ffffff', 0.11], ['#000000', 0.1], ['#000000', 0.22]] as [string, number][]) {
        const path = svg('path', {fill: color, 'fill-opacity': opacity, stroke: color, 'stroke-opacity': opacity * 0.6, 'stroke-width': 0.3});
        solid.over.appendChild(path);
        dressing.facets.push(path);
      }
    }
    if (look.fur) {
      const dark = luminance(this.base) < 0.25;
      for (const [color, opacity] of [[dark ? '#ffffff' : '#2a1608', dark ? 0.16 : 0.2], ['#ffffff', dark ? 0.1 : 0.3]] as [string, number][]) {
        const path = svg('path', {fill: 'none', stroke: color, 'stroke-opacity': opacity, 'stroke-width': 0.7, 'stroke-linecap': 'round'});
        solid.over.appendChild(path);
        dressing.strokePaths.push(path);
      }
    }
    if (look.shade) {
      if (finish.bodyLight && !this.bodyLight) {
        this.bodyLight = svg('linearGradient', {id: `${uid}-shadeT`, gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1: -60, y2: 0});
        this.bodyLight.innerHTML = look.shade;
        this.defs.appendChild(this.bodyLight);
      }
      solid.el.appendChild(svg('use', {href: `#${solid.id}`, fill: `url(#${uid}-${finish.bodyLight ? 'shadeT' : 'shade'})`}));
    }
    if (look.gloss) {
      const clipped = svg('g', {'clip-path': `url(#${solid.clipId})`});
      for (const _ of finish.gloss ?? []) {
        const circle = svg('circle', {fill: `url(#${uid}-gloss)`});
        clipped.appendChild(circle);
        dressing.gloss.push(circle);
      }
      solid.el.appendChild(clipped);
    }
    if (finish.far) {
      dressing.far = svg('use', {href: `#${solid.id}`, fill: '#150c06', opacity: 0});
      solid.el.appendChild(dressing.far);
    }
    this.dressings.set(solid, dressing);
  }

  /** Fur strokes are placed once the part's spheres are known (first frame). */
  private placeStrokes(solid: Solid, dressing: Dressing) {
    const count = this.look.fur, flow = dressing.finish.flow;
    const random = seededRandom(this.spec.seed + solid.id.length * 977 + solid.radii.length);
    solid.radii.forEach((r, node) => {
      if (r < 3.2) return;
      const n = Math.round(count * clamp(r / 12, 0.4, 1.6));
      for (let i = 0; i < n; i++) {
        const z = random() * 2 - 1, phi = random() * Math.PI * 2, q = Math.sqrt(1 - z * z);
        const a: V3 = [q * Math.cos(phi), q * Math.sin(phi), z];
        const reach = 0.16 + random() * 0.14;
        dressing.strokes.push({node, a, b: norm3([a[0] + flow[0] * reach, a[1] + flow[1] * reach, a[2] + flow[2] * reach]), tone: random() < 0.6 ? 0 : 1});
      }
    });
  }

  private updateDress(solid: Solid, farness = 0) {
    const dressing = this.dressings.get(solid);
    if (!dressing) return;
    const height = solid.bottom - solid.top;
    for (const band of dressing.bands) {
      band.rect.setAttribute('y', r1(solid.top + height * band.from));
      band.rect.setAttribute('height', r1(height * (1 - band.from) + 2));
    }
    dressing.far?.setAttribute('opacity', (clamp(farness, 0, 1) * this.look.far).toFixed(2));
    const glossOn = dressing.finish.gloss ?? [];
    dressing.gloss.forEach((circle, i) => {
      const node = glossOn[i], r = solid.radii[node];
      circle.setAttribute('cx', r1(solid.qx[node] - r * 0.3));
      circle.setAttribute('cy', r1(solid.qy[node] - r * 0.38));
      circle.setAttribute('r', r1(r * 0.7));
    });
    if (dressing.strokePaths.length) {
      if (!dressing.strokes.length) this.placeStrokes(solid, dressing);
      const d = ['', ''];
      for (const stroke of dressing.strokes) {
        const a = solid.surface(stroke.node, stroke.a);
        if (a[2] < 0.15) continue;
        const b = solid.surface(stroke.node, stroke.b);
        d[stroke.tone] += `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`;
      }
      dressing.strokePaths.forEach((path, i) => path.setAttribute('d', d[i]));
    }
    if (dressing.facets.length) this.drawFacets(solid, dressing);
  }

  /**
   * Low-poly: the part as a coarse mesh (rings of flat faces along its spheres, closed with a fan at each end),
   * each face that looks at the viewer lit by where it faces.
   */
  private drawFacets(solid: Solid, dressing: Dressing) {
    const {chain, axis} = dressing.finish;
    const sides = 8, d = ['', '', '', ''];
    const dir = (j: number, tilt = 0): V3 => {
      const a = (j / sides) * Math.PI * 2 + 0.39;
      const c = Math.cos(a), s = Math.sin(a);
      return axis === 0 ? norm3([tilt, c, s]) : norm3([c, tilt, s]);
    };
    const face = (n: V3, salt: number, points: [number, number, number][]) => {
      if (solid.facing(chain[0], n) < 0.04) return;
      const tone = solid.light(n) + ((salt * 37) % 7 - 3) * 0.05;
      const bucket = tone > 0.55 ? 0 : tone > 0.2 ? 1 : tone > -0.22 ? -1 : tone > -0.55 ? 2 : 3;
      if (bucket < 0) return;
      d[bucket] += 'M' + points.map(p => `${r1(p[0])} ${r1(p[1])}`).join('L') + 'Z';
    };
    const rings = chain.map(node => Array.from({length: sides}, (_, j) => solid.surface(node, dir(j))));
    for (let s = 0; s + 1 < chain.length; s++) {
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        face(dir(j + 0.5), s * sides + j, [rings[s][j], rings[s][k], rings[s + 1][k], rings[s + 1][j]]);
      }
    }
    // The two ends: a fan to the pole.
    for (const [index, sign] of [[0, -1], [chain.length - 1, 1]] as [number, number][]) {
      const pole = solid.surface(chain[index], axis === 0 ? [sign, 0, 0] : [0, sign, 0]);
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        face(dir(j + 0.5, sign * 0.9), index * 11 + j + 3, [pole, rings[index][j], rings[index][k]]);
      }
    }
    dressing.facets.forEach((path, i) => path.setAttribute('d', d[i]));
  }

  /** The coat pattern on a part: where its spots, ticks or stripes sit, fixed for this dog. */
  private addCoat(solid: Solid, seed: number, radii: number[], count: number, opts: {axis?: 0 | 1; full?: boolean; stripes?: [number, number, number][]} = {}) {
    const pattern = this.spec.pattern;
    if (!pattern || pattern.type === 'sable') return;
    const random = seededRandom(this.spec.seed + seed * 7919 + pattern.type.length * 131);
    const color = this.look.tint(pattern.color);
    const direction = (): V3 => {
      const z = random() * 2 - 1, phi = random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
      return [r * Math.cos(phi), r * Math.sin(phi), z];
    };
    const pickNode = () => Math.floor(random() * radii.length);
    let coat: Coat;
    switch (pattern.type) {
      case 'dots':
      case 'patches':
      case 'merle': {
        const merle = pattern.type === 'merle', patches = pattern.type === 'patches';
        coat = new Coat(solid.over, merle ? [color, mix(color, this.base, 0.45)] : [color], null, 0, 0);
        const n = Math.max(1, Math.round((patches ? count * 0.3 : merle ? count * 0.8 : count) * pattern.density / Math.max(0.6, pattern.size)));
        for (let i = 0; i < n; i++) {
          const node = pickNode();
          const size = (patches ? 7 + random() * 6 : merle ? 3 + random() * 4 : 1.9 + random() * 1.9) * pattern.size;
          coat.spots.push({
            node, n: direction(), angle: Math.min(1.3, size / radii[node]),
            wobble: patches || merle ? Array.from({length: 9}, () => 0.7 + random() * 0.6) : undefined,
            tone: merle && random() < 0.4 ? 1 : 0,
          });
        }
        break;
      }
      case 'ticked': {
        coat = new Coat(solid.over, [], color, 1.5 * pattern.size, 0.85);
        const n = Math.round(count * 5 * pattern.density);
        for (let i = 0; i < n; i++) coat.ticks.push({node: pickNode(), n: direction()});
        break;
      }
      default: {
        const tabby = pattern.type === 'tabby';
        coat = new Coat(solid.over, [], color, (tabby ? 2.6 : 1.2) * pattern.size, tabby ? 0.85 : 0.6);
        coat.axis = opts.axis ?? 0;
        coat.full = !!opts.full;
        const gap = (tabby ? 9 : 4.5) / Math.max(0.3, pattern.density);
        for (const [a, b, length] of opts.stripes ?? []) {
          for (let x = random() * gap; x < length; x += gap * (0.75 + random() * 0.5)) {
            coat.rings.push({a, b, f: x / length, lean: (random() - 0.5) * 1.6});
          }
        }
      }
    }
    this.coats.set(solid, coat);
  }

  /** A fan of fur tufts on a sphere, around a direction. */
  private addTufts(solid: Solid, node: number, around: V3, spread: number, count: number, length: number, flow: V3) {
    if (length < 0.4) return;
    const list = this.tufts.get(solid) ?? [];
    this.tufts.set(solid, list);
    around = norm3(around);
    const helper: V3 = Math.abs(around[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = norm3([around[1] * helper[2] - around[2] * helper[1], around[2] * helper[0] - around[0] * helper[2], around[0] * helper[1] - around[1] * helper[0]]);
    const v: V3 = [around[1] * u[2] - around[2] * u[1], around[2] * u[0] - around[0] * u[2], around[0] * u[1] - around[1] * u[0]];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + this.random() * 0.5, t = spread * (0.35 + 0.65 * this.random());
      const n = norm3([
        around[0] * Math.cos(t) + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * Math.sin(t),
        around[1] * Math.cos(t) + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * Math.sin(t),
        around[2] * Math.cos(t) + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * Math.sin(t),
      ]);
      list.push({node, n, flow: norm3([n[0] + flow[0], n[1] + flow[1], n[2] + flow[2]]), length: length * (0.75 + this.random() * 0.5)});
    }
  }

  private furPath(solid: Solid, tufts: Tuft[], basis: M3, k: number): string {
    let d = '';
    for (const tuft of tufts) {
      const r = solid.radii[tuft.node] * 0.88;
      const from = solid.world(tuft.node, [tuft.n[0] * r, tuft.n[1] * r, tuft.n[2] * r * k]);
      d += tuftPath(solid, from, rotate(basis, tuft.flow), tuft.length + r * 0.12, tuft.length * 0.42);
    }
    return d;
  }

  private drawFur(solid: Solid, basis: M3, k = 1, fuzzNodes = solid.radii.length) {
    if (this.look.fuzz && this.spec.shape.coat !== 'curly') {
      // A bristly edge: short tufts all round every sphere, lying down and back a little as fur does.
      const tufts = this.tufts.get(solid);
      let d = tufts ? this.furPath(solid, tufts, basis, k) : '';
      const count = Math.min(fuzzNodes, solid.radii.length);
      for (let i = 0; i < count; i++) {
        const r = solid.radii[i];
        if (r < 3) continue;
        const cx = solid.qx[i], cy = solid.qy[i];
        const n = Math.max(6, Math.round((Math.PI * 2 * r) / 3.1));
        const length = 1.5 + Math.min(1.6, this.fluff * 0.4), w = 0.95;
        for (let j = 0; j < n; j++) {
          const a = (j / n) * Math.PI * 2 + i * 1.3;
          const ca = Math.cos(a), sa = Math.sin(a);
          const bx = cx + ca * r * 0.96, by = cy + sa * r * 0.96;
          // Tufts buried in the next sphere along never show.
          let buried = false;
          for (const o of [i - 1, i + 1]) {
            if (o >= 0 && o < solid.radii.length && Math.hypot(bx - solid.qx[o], by - solid.qy[o]) < solid.radii[o] - 1.2) buried = true;
          }
          if (buried) continue;
          const len = length * (0.75 + ((i * 5 + j * 7) % 5) * 0.12);
          d += `M${r1(bx - sa * w)} ${r1(by + ca * w)}L${r1(bx + ca * len + 0.2 * len)} ${r1(by + sa * len + 0.45 * len)}L${r1(bx + sa * w)} ${r1(by - ca * w)}Z`;
        }
      }
      solid.fur.setAttribute('d', d);
      return;
    }
    if (this.spec.shape.coat === 'curly') {
      // A curly coat: bumps all round every sphere, so the outline is scalloped from any side.
      const bump = Math.max(2.2, this.fluff * 0.62);
      let d = '';
      for (let i = 0; i < solid.radii.length; i++) {
        const r = solid.radii[i];
        if (r < 3.4) continue;
        const n = Math.max(5, Math.round((Math.PI * 2 * r) / (bump * 1.7)));
        for (let j = 0; j < n; j++) {
          const a = (j / n) * Math.PI * 2 + i * 0.7;
          d += circlePath(solid.qx[i] + Math.cos(a) * r * 0.97, solid.qy[i] + Math.sin(a) * r * 0.97, bump * (0.85 + ((i * 7 + j * 3) % 4) * 0.1));
        }
      }
      solid.fur.setAttribute('d', d);
      return;
    }
    const tufts = this.tufts.get(solid);
    if (tufts) solid.fur.setAttribute('d', this.furPath(solid, tufts, basis, k));
  }

  private build() {
    const s = this.spec.shape, mk = this.mk, base = this.base;
    const CD = s.chestDepth;
    const fl = this.fluff, curly = s.coat === 'curly', furry = s.coat !== 'short';

    // Tail.
    const tailColor = mk.tail ?? base;
    this.tail = this.solid('tail', tailColor);
    if (s.tail === 'pompom' && mk.tailTip) this.tail.fur.setAttribute('fill', mk.tailTip);
    this.sable(this.tail);
    const tailNodes = this.tailLine.length;
    const tailChain = this.tailLine.map((_, i) => i);
    this.addCoat(this.tail, 6, this.tailLine.map(n => n.r), 4, {
      axis: 0, full: true,
      stripes: this.tailLine.slice(1).map((n, i) => [i, i + 1, Math.hypot(n.p[0] - this.tailLine[i].p[0], n.p[1] - this.tailLine[i].p[1])] as [number, number, number]),
    });
    this.mark(this.tail.over, 'tailTip', mk.tailTip);
    this.dress(this.tail, {chain: tailChain, axis: 0, flow: [-1, 0.2, 0]});
    if (s.tail === 'plume') {
      for (let i = 1; i < tailNodes; i++) this.addTufts(this.tail, i, [0, 1, 0], 0.5, 4, Math.max(fl, 2.5) * 1.6, [-0.4, 0.5, 0]);
    } else if (s.tail === 'pompom') {
      this.addTufts(this.tail, tailNodes - 1, [0, -1, 0], 3, 14, curly ? Math.max(fl, 3) : 4, [0, 0, 0]);
    } else if (furry || s.tail === 'saber' || s.tail === 'curl') {
      for (let i = 1; i < tailNodes; i++) this.addTufts(this.tail, i, [-0.6, 0.6, 0], 2.4, curly ? 7 : 5, Math.max(fl, 1.6), [-0.5, 0.3, 0]);
    }
    this.tailUnder = this.under(this.tail.id, this.tail, true, true);
    this.layer('tail', 1, ...this.tailUnder, this.tail.el);

    // Legs.
    for (const id of LEGS) {
      const hind = id.startsWith('hind');
      const leg = this.solid(id, base);
      this.legs[id] = leg;
      const upperR = CD * (hind ? 0.3 : 0.2) * s.legThickness;
      const m = this.metrics;
      this.addCoat(leg, hind ? 7 : 8, [upperR, upperR * 0.5], hind ? 4 : 3, {
        axis: 1, full: true, stripes: [[0, 1, hind ? m.hindUpper : m.frontUpper], [1, 2, hind ? m.hindLower : m.frontLower]],
      });
      this.mark(leg.over, `${id}-socks`, mk.socks);
      this.dress(leg, {chain: [0, 1, 2, 3], axis: 1, flow: [0, 1, 0], far: true, bodyLight: true});
      if (s.coat === 'feathered' || s.coat === 'long' || (s.coat === 'plush' && hind)) {
        // Feathering down the back of the legs ("trousers" on the hind legs).
        this.addTufts(leg, 0, [-0.8, 0.5, 0], 0.7, 5, fl * (hind ? 1 : 0.8), [-0.2, 0.7, 0]);
        this.addTufts(leg, 1, [-1, 0, 0], 0.6, 4, fl * 0.8, [-0.1, 0.8, 0]);
        if (s.coat === 'long') this.addTufts(leg, 2, [0, 0.4, 0], 2.6, 7, fl * 0.7, [0, 1, 0]);
      }
      this.layer(id, 3, ...this.under(leg.id, leg, true, true), leg.el);
    }

    // Torso.
    this.torso = this.solid('torso', base);
    this.sable(this.torso);
    const spineCount = this.spine.length, chestNode = spineCount - 1;
    this.addCoat(this.torso, 1, this.spine.map(n => n.r), 18, {
      stripes: this.spine.slice(1).map((n, i) => [i, i + 1, n.x - this.spine[i].x] as [number, number, number]),
    });
    this.mark(this.torso.over, 'saddle', mk.saddle);
    this.mark(this.torso.over, 'belly', mk.belly);
    this.mark(this.torso.over, 'chest', mk.chest);
    this.dress(this.torso, {chain: this.spine.map((_, i) => i), axis: 0, flow: [-0.8, 0.45, 0], gloss: [chestNode, 0]});
    if (mk.chest) this.torso.fur.setAttribute('fill', mk.chest);
    this.addTufts(this.torso, chestNode, [0.75, 0.6, 0], 0.95, furry ? 12 : 7, fl * 1.25, [-0.2, 0.7, 0]);
    this.bellyFur = svg('path', {id: `${this.torso.id}-belly`, fill: mk.belly ?? base});
    this.torso.el.insertBefore(this.bellyFur, this.torso.shape);
    for (let i = 1; i < spineCount - 1; i++) {
      for (const z of [0, 0.5, -0.5]) {
        if (fl * 0.8 > 0.4 && (furry || z === 0)) {
          this.bellyTufts.push({node: i, n: norm3([0, 1, z]), flow: norm3([-0.5, 1, z * 0.3]), length: fl * (s.coat === 'long' ? 1.1 : 0.8)});
        }
      }
    }
    this.skirt.forEach((_, i) => {
      for (const z of [0, 0.7, -0.7]) this.bellyTufts.push({node: spineCount + i, n: norm3([0, 1, z]), flow: [0, 1, 0], length: fl * 0.9});
    });
    if (furry) this.addTufts(this.torso, 0, [-0.85, 0.35, 0], 1, 7, fl * 0.85, [-0.4, 0.5, 0]);
    const torsoUnder = this.under(this.torso.id, this.torso);
    this.outline(`${this.torso.id}-belly`, this.torso);
    this.layer('torso', 5, ...torsoUnder, this.torso.el);

    // Neck, and what is worn round it. Its outline is drawn behind the whole dog: over the body it would cut
    // the neck off from the chest.
    this.neck = this.solid('neck', base);
    this.sable(this.neck);
    const neckR0 = CD * 0.41 * (s.neckThickness ?? 1), neckR1 = CD * 0.29 * Math.sqrt(s.headSize) * (s.neckThickness ?? 1);
    this.addCoat(this.neck, 2, [neckR0, neckR1], 6, {axis: 1, stripes: [[0, 1, s.neckLength + CD * 0.1]]});
    this.mark(this.neck.over, 'neck-saddle', mk.saddle);
    this.mark(this.neck.over, 'neck-front', mk.chest ?? mk.face);
    this.dress(this.neck, {chain: [0, 1], axis: 1, flow: [0, 1, 0], bodyLight: true});
    const frontFur = mk.chest ?? mk.face;
    if (frontFur) this.neck.fur.setAttribute('fill', frontFur);
    if (furry) this.addTufts(this.neck, 0, [0.6, 0.3, 0], 2.2, curly ? 12 : 11, fl * 1.15, [-0.1, 0.8, 0]);
    this.outline(this.neck.id, this.neck, true);
    this.outline(`${this.neck.id}-fur`, this.neck, true);
    const neckUnder: SVGElement[] = [];
    if (this.look.layerShadow) {
      const shadow = svg('g', {transform: 'translate(1.1 1.9)'});
      shadow.appendChild(this.copy(this.neck.id, this.neck, {fill: '#1c1206', 'fill-opacity': this.look.layerShadow}));
      neckUnder.push(shadow);
    }
    this.layer('neck', 6, ...neckUnder, this.neck.el);
    const span = CD * 0.1 + s.neckLength, collarY = -s.neckLength * 0.42;
    this.gear = new Gear(this.spec, collarY, neckR0 + (neckR1 - neckR0) * ((CD * 0.1 - collarY) / span) + 0.4, this.kNeck);
    this.layer('neckwear', 7, this.gear.neck);

    this.buildHead();
  }

  private buildHead() {
    const s = this.spec.shape, c = this.spec.colors, mk = this.mk;
    const fl = this.fluff, curly = s.coat === 'curly', furry = s.coat !== 'short';
    const headColor = mk.head ?? this.base;
    const jawColor = mk.mask ?? mk.muzzle ?? mk.face ?? mk.chest ?? headColor;
    const earColor = mk.ears ?? this.base;
    const look = this.look;

    // Ears.
    this.buildEarShape();
    for (let i = 0; i < 2; i++) {
      const id = `${this.uid}-ear${i}`;
      const path = svg('path', {id, 'stroke-width': 1.6, 'stroke-linejoin': 'round'});
      const flap = svg('g', {fill: earColor, stroke: earColor});
      flap.appendChild(path);
      const clip = svg('clipPath', {id: `${id}-clip`});
      const clipPath = svg('path');
      clip.appendChild(clipPath);
      this.defs.appendChild(clip);
      const group = svg('g', {'clip-path': `url(#${id}-clip)`});
      const inner = this.earErect ? svg('path', {fill: mix(earColor, '#f0b4ad', luminance(earColor) < 0.25 ? 0.35 : 0.55)}) : null;
      const tip = mk.earTips ? svg('path', {fill: mk.earTips}) : null;
      const far = svg('path', {fill: '#150c06', opacity: 0});
      if (tip) group.appendChild(tip);
      if (inner) group.appendChild(inner);
      if (look.shade) group.appendChild(svg('use', {href: `#${id}`, fill: `url(#${this.uid}-shade)`, stroke: 'none'}));
      group.appendChild(far);
      this.ears.push({path, inner, tip, far, clip: clipPath});
      this.layer(`ear${i}`, 8, ...this.under(id, null), flap, group);
    }

    // Lower jaw with the inside of the mouth behind it and the tongue on it.
    this.jaw = this.solid('jaw', jawColor);
    this.dress(this.jaw, {chain: [0, 1], axis: 0, flow: [-1, 0.2, 0]});
    this.mouth = svg('path', {fill: MOUTH_INSIDE});
    this.mouthFront = svg('path', {fill: MOUTH_INSIDE});
    this.chin = svg('path', {fill: jawColor});
    this.tongue = svg('path', {id: `${this.uid}-tongue`, fill: TONGUE});
    if (s.beard > 0.05) this.addTufts(this.jaw, 2, [0.1, 1, 0], 1.3, 9, 3 + 4 * s.beard, [0, 1, 0]);
    this.outline(`${this.uid}-tongue`, null);
    this.layer('jaw', 9, this.mouth, ...this.under(this.jaw.id, this.jaw), this.jaw.el, this.mouthFront, this.chin, this.tongue);

    // Skull and muzzle: one form, so the face flows into the nose in profile.
    const skull = this.skull = this.solid('skull', headColor);
    this.sable(skull);
    this.addCoat(skull, 3, [16.5], 6);
    this.mark(skull.over, 'eyePatch', mk.eyePatch);
    this.mark(skull.over, 'face', mk.face);
    this.mark(skull.over, 'mask', mk.mask);
    this.mark(skull.over, 'blaze', mk.blaze);
    this.mark(skull.over, 'brows', mk.brows);
    // What is painted on the muzzle. Seen from the front it covers the face behind it; from behind the skull
    // covers it instead, so this group moves to the other end of the paint (see drawHead).
    const muzzle = this.muzzlePaint = svg('g');
    const muzzleColor = mk.mask ?? (mk.muzzle && this.size('muzzle') >= 0.9 ? mk.muzzle : mk.face) ?? headColor;
    this.mark(muzzle, 'muzzle-base', muzzleColor);
    this.mark(muzzle, 'muzzle', mk.mask ? undefined : mk.muzzle);
    this.mark(muzzle, 'bridge', mk.blaze);
    const backOfHead = svg('path', {fill: headColor});
    this.paint.set('back-of-head', backOfHead);
    skull.over.insertBefore(backOfHead, skull.over.firstChild);
    // In front view the muzzle needs its own light and contour to stand out from the face.
    const muzzleShade = this.mark(muzzle, 'muzzle-shade', look.shade ? `url(#${this.uid}-shade)` : undefined);
    this.muzzleFade = [this.paint.get('muzzle-base')!];
    if (muzzleShade) this.muzzleFade.push(muzzleShade);
    this.lips = svg('path', {
      fill: 'none', stroke: look.line?.color ?? shade(muzzleColor, luminance(muzzleColor) < 0.25 ? 0.35 : -0.55), 'stroke-width': 1.1,
      'stroke-opacity': 0.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    });
    muzzle.appendChild(this.lips);
    skull.over.appendChild(muzzle);
    this.dress(skull, {chain: [0], axis: 1, flow: [-1, 0.25, 0], gloss: [0]});
    if (mk.face) skull.fur.setAttribute('fill', mk.face);
    if (furry) {
      for (const z of [0.75, -0.75]) this.addTufts(skull, 0, [-0.25, 0.6, z], 0.5, 4, fl * 0.9, [-0.3, 0.8, 0]);
    }

    // Eyes sit on the skull and are clipped to it.
    const eyes = this.eyeGroup = svg('g', {'clip-path': `url(#${skull.clipId})`});
    const light = luminance(c.eye) > 0.3;
    const rich = look.richEyes;
    const browColor = mk.brows ?? mix(headColor, '#ffffff', luminance(headColor) < 0.3 ? 0.3 : 0.15);
    for (let i = 0; i < 2; i++) {
      const ring = svg('path', {fill: '#17100b'});
      const iris = svg('path', {fill: rich && !light ? mix(c.eye, '#b9772e', 0.45) : c.eye});
      const glow = rich ? svg('path', {fill: `url(#${this.uid}-iris)`}) : null;
      const pupil = light || rich ? svg('path', {fill: '#0d0907'}) : null;
      const shine = svg('circle', {fill: '#fff'});
      const glint = svg('circle', {fill: '#fff', 'fill-opacity': 0.7});
      const happy = svg('path', {fill: 'none', stroke: '#17100b', 'stroke-width': 1.7, 'stroke-linecap': 'round', opacity: 0});
      const lid = rich ? svg('path', {fill: 'none', stroke: '#17100b', 'stroke-width': 1.1, 'stroke-linecap': 'round', 'stroke-opacity': 0.8}) : null;
      const brow = s.brows > 0.05 ? svg('path', {fill: browColor}) : null;
      for (const el of [ring, iris, glow, pupil, shine, glint, lid, happy, brow]) if (el) eyes.appendChild(el);
      this.eyes.push({ring, iris, glow, pupil, shine, glint, happy, lid, brow});
    }
    skull.mirrors.push(eyes, this.gear.eyes, this.gear.phones);
    this.layer('skull', 10, ...this.under(skull.id, skull), skull.el, eyes, this.gear.eyes);

    const body = svg('circle', {id: `${this.uid}-nose`, fill: c.nose});
    const nostrils = svg('path', {fill: 'none', stroke: '#000', 'stroke-opacity': 0.45, 'stroke-width': 1.1, 'stroke-linecap': 'round'});
    const shine = svg('ellipse', {fill: '#fff', 'fill-opacity': 0.8});
    const whiskers = look.whiskers
      ? svg('path', {fill: 'none', stroke: luminance(muzzleColor) < 0.4 ? '#f3ece2' : '#3a2a1e', 'stroke-opacity': 0.55, 'stroke-width': 0.45, 'stroke-linecap': 'round'})
      : null;
    this.nose = {body, shine, nostrils, whiskers};
    this.outline(`${this.uid}-nose`, null);
    this.layer('nose', 11, whiskers, body, nostrils, shine);
    this.layer('hat', 12, this.gear.head);
  }

  /** The ear's flat outline for its style, as points around its root (u forward, v down). */
  private buildEarShape() {
    const s = this.spec.shape;
    const scale: Record<string, number> = {floppy: 1.3, long: 1.15, curly: 1.15, pointy: 0.82, bat: 0.72, folded: 1, rose: 1};
    const k = s.earSize * (scale[s.ears] ?? 1);
    let outline: PathBuilder;
    let inner: PathBuilder | null = null;
    switch (s.ears) {
      case 'pointy':
        outline = new PathBuilder().M(-8, 3).C(-8, -5, -5, -16, 1, -23).C(4, -19, 9, -9, 9, 3).Z();
        inner = new PathBuilder().M(-4, 2).C(-4, -4, -2, -11, 1, -16).C(3, -12, 5, -6, 5, 2).Z();
        this.earTip = [1, -23];
        break;
      case 'bat':
        outline = new PathBuilder().M(-11, 3).C(-15, -9, -11, -25, 0, -26).C(11, -26, 14, -11, 10, 3).Z();
        inner = new PathBuilder().M(-5, 2).C(-8, -7, -5, -19, 0, -20).C(5, -19, 7, -9, 4, 2).Z();
        this.earTip = [0, -26];
        break;
      case 'folded':
        outline = new PathBuilder().M(-7, 3).C(-8, -6, -4, -15, 1, -18).C(6, -20, 11, -15, 14, -8).C(11, -9, 8, -8, 7, -5).C(8, -2, 8, 1, 7, 3).Z();
        inner = new PathBuilder().M(-3, 2).C(-3, -5, -1, -10, 2, -13).C(4, -9, 4, -4, 4, 2).Z();
        this.earTip = [13, -8];
        break;
      case 'rose':
        outline = new PathBuilder().M(3, 1).C(-2, -6, -10, -7, -15, -3).C(-12, -2, -10, 0, -11, 3).C(-6, 1, -2, 3, 3, 4).Z();
        this.earTip = [-14, -3];
        break;
      case 'long':
      case 'curly':
        outline = new PathBuilder().M(-4, -2).C(5, -5, 11, -1, 12, 8).C(13, 20, 11, 32, 5, 35).C(0, 37, -4, 32, -5, 20).C(-6, 9, -7, 1, -4, -2).Z();
        this.earTip = [4, 35];
        break;
      default:
        outline = new PathBuilder().M(-4, -2).C(4, -5, 11, -2, 12, 5).C(13, 13, 11, 21, 6, 24).C(1, 26, -3, 22, -5, 14).C(-6, 7, -7, 1, -4, -2).Z();
        this.earTip = [6, 24];
    }
    this.earErect = !!inner;
    this.earOutline = outline.points(5).map(([x, y]) => [x * k, y * k] as Vec);
    this.earInner = inner ? inner.points(4).map(([x, y]) => [x * k, y * k] as Vec) : [];
    this.earTip = [this.earTip[0] * k, this.earTip[1] * k];
  }

  /* ------------------------------------------------------------------ posing ------------------------------------ */

  /** Applies a frame: poses the skeleton, turns it to the viewer, redraws every part and restacks them. */
  render(state: RigState) {
    const m = this.metrics, s = this.spec.shape, cam = this.cam;
    const CD = s.chestDepth, BL = s.bodyLength;
    const angle = state.yaw ?? Math.acos(clamp(state.facing, -1, 1));
    cam.set(angle, ELEVATION);

    // Time since the last frame, for the things that lag and settle. A long gap (or the first frame) snaps.
    const now = performance.now();
    const dt = this.lastTime && now - this.lastTime < 120 ? Math.max(0.001, (now - this.lastTime) / 1000) : 0;
    this.lastTime = now;
    this.settle(state, state.spin ?? angle, dt);

    // Skeleton.
    const body: Frame = {t: [-m.centerX + state.bodyX, -m.hipHeight + state.bodyY - state.lift, 0], b: pitch(state.bodyRot * DEG), s: 1};
    const neck = child(body, [BL - CD * 0.04, -CD * 0.42, 0], pitch((NECK_REST + state.neck) * DEG));
    // "Towards the viewer" is to the dog's left in one profile and to its right in the other.
    const side = cam.cos >= 0 ? 1 : -1;
    const head = child(neck, [0, -s.neckLength, 0],
      mul3(mul3(pitch((state.head - NECK_REST) * DEG), yaw((state.headYaw || 0) * DEG * side + this.headLead)), roll((state.headRoll || 0) * DEG * side)),
      m.headScale);
    this.bodyFrame = body;
    this.headFrame = head;
    this.headPitch = state.bodyRot + state.neck + state.head;
    const ref = cam.depth(at(body, [BL * 0.5, 0, 0]));
    const key = (name: string, w: V3, bias = 0) => {
      this.layerOf.get(name)!.key = cam.depth(w) - ref + bias;
    };

    this.drawTorso(body);
    this.layerOf.get('torso')!.key = 0;
    this.drawTail(body, state);
    key('tail', at(body, [this.tailRoot[0] - 6, this.tailRoot[1], 0]));
    for (const id of LEGS) this.drawLeg(id, body, state.legs[id]);
    this.drawNeck(neck);
    key('neck', at(neck, [0, -s.neckLength * 0.5, 0]), 9);
    this.layerOf.get('neckwear')!.key = this.layerOf.get('neck')!.key + 0.05;
    key('skull', at(head, [4, -11, 0]), 13);
    const skullKey = this.layerOf.get('skull')!.key;
    this.drawHead(head, state, skullKey);
    this.layerOf.get('jaw')!.key = skullKey - 0.6;
    this.layerOf.get('hat')!.key = skullKey + 0.95;
    this.gear.draw({cam, neck, head, skull: this.skull, time: now / 1000});

    this.restack();
    this.stageX = state.x;
    this.stageY = state.y;
    this.stageSx = state.scale * state.squashX;
    this.stageSy = state.scale * state.squashY;
    this.root.setAttribute('transform', `translate(${state.x.toFixed(2)} ${state.y.toFixed(2)}) scale(${this.stageSx.toFixed(4)} ${this.stageSy.toFixed(4)})`);
  }

  /**
   * Follow-through: the head leads a turn, the tail swings sideways as it wags and trails behind, the ears lag
   * and bounce. All of it comes from how the pose changes between frames, so every animation gets it for free.
   */
  private settle(state: RigState, angle: number, dt: number) {
    const tailNow = state.tail;
    const headPitch = state.bodyRot + state.neck + state.head;
    if (!dt) {
      this.lastYaw = angle;
      this.headLead = 0;
      this.tailSlow = tailNow;
      this.tailSwing = this.tailSwingV = 0;
      this.earSwing = [0, 0];
      this.earSwingV = [0, 0];
      for (const list of [...this.earBend, ...this.earBendV, ...this.earFlap, ...this.earFlapV]) list.fill(0);
      this.lastHeadYaw = (state.headYaw || 0) + state.bodyX * 4;
      this.lastHeadPitch = headPitch;
      this.lastLift = state.lift;
      return;
    }
    let turn = angle - this.lastYaw;
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    this.lastYaw = angle;
    // The head looks where the dog is turning before the body gets there.
    const lead = clamp(turn / dt * 0.12, -0.6, 0.6);
    this.headLead += (lead - this.headLead) * (1 - Math.exp(-9 * dt));

    // The quick part of the tail's motion is the wag: it also goes side to side, a little late.
    this.tailSlow += (tailNow - this.tailSlow) * (1 - Math.exp(-2.2 * dt));
    const wag = clamp((tailNow - this.tailSlow) * DEG * 1.6, -0.9, 0.9);
    this.tailSwingV += ((wag - this.tailSwing) * 240 - this.tailSwingV * 17) * dt;
    this.tailSwing += this.tailSwingV * dt;

    // Ears: springs driven by how fast the head tips and how fast the dog rises or falls.
    const floppy = !this.earErect;
    const stiffness = floppy ? 130 : 420, damping = floppy ? 9 : 22;
    const headSpeed = clamp((headPitch - this.lastHeadPitch) / dt, -400, 400);
    const liftSpeed = clamp((state.lift - this.lastLift) / dt, -300, 300);
    this.lastHeadPitch = headPitch;
    this.lastLift = state.lift;
    const push = (-headSpeed * 0.9 + liftSpeed * (floppy ? 1.4 : 0.3)) * (floppy ? 1 : 0.35);
    for (let i = 0; i < 2; i++) {
      this.earSwingV[i] += ((0 - this.earSwing[i]) * stiffness - this.earSwingV[i] * damping + push * (i ? 52 : 60)) * dt;
      this.earSwing[i] = clamp(this.earSwing[i] + this.earSwingV[i] * dt, -55, 55);
    }
    if (floppy) this.settleEars(state, headSpeed, liftSpeed, turn / dt, dt);
  }

  /**
   * The pieces of a hanging ear: gravity keeps the flap hanging down whichever way the head tips, the tip lags
   * behind every move of the head, and a jump, a shake or a quick turn throws the flap out from the head.
   */
  private settleEars(state: RigState, headSpeed: number, liftSpeed: number, turnSpeed: number, dt: number) {
    const headPitch = (state.bodyRot + state.neck + state.head) * DEG;
    // Side to side: a shake (the body moving under the head), a quick turn of the head, the dog turning round.
    const yawNow = (state.headYaw || 0) + state.bodyX * 4;
    const sideSpeed = clamp((yawNow - this.lastHeadYaw) / dt, -900, 900) * DEG + turnSpeed * 0.6;
    this.lastHeadYaw = yawNow;
    const steps = Math.min(4, Math.ceil(dt / 0.009));
    const h = dt / steps;
    for (let i = 0; i < 2; i++) {
      const bend = this.earBend[i], bendV = this.earBendV[i], flap = this.earFlap[i], flapV = this.earFlapV[i];
      const side = i === 0 ? 1 : -1;
      for (let step = 0; step < steps; step++) {
        let above = 0;
        for (let j = 0; j < EAR_SEGMENTS; j++) {
          // Each piece is softer than the one above it; the tip is the floppiest.
          const k = 260 - j * 55, c = 9 - j * 1.4, weight = 0.18 + j * 0.06;
          // Gravity: the head tipping up or down turns the flap with it; each piece turns part of the way back.
          const gravity = headPitch * weight;
          const drive = (headSpeed * DEG * 0.9 + liftSpeed * 0.012) * (j + 1) * 0.55;
          bendV[j] += ((gravity - bend[j]) * k - bendV[j] * c + drive * 30 - (bend[j] - above * 0.35) * 40) * h;
          bend[j] = clamp(bend[j] + bendV[j] * h, -0.9, 0.9);
          above = bend[j];
          // Out from the head: thrown by a shake or a turn, by falling (ears fly up) and pulled back flat.
          const fling = (-sideSpeed * side * 0.022 + Math.max(0, -liftSpeed) * 0.0025) * (j + 1);
          flapV[j] += ((0 - flap[j]) * (k * 0.8) - flapV[j] * c * 0.9 + fling * 40) * h;
          flap[j] = clamp(flap[j] + flapV[j] * h, -0.2, 0.55);
        }
      }
    }
  }

  private drawTorso(body: Frame) {
    const torso = this.torso, k = this.kTorso, cam = this.cam;
    torso.begin(cam, body.b, k);
    const centers = this.spine.map(n => at(body, [n.x, n.y, 0]));
    const radii = this.spine.map(n => n.r);
    for (const n of this.skirt) {
      centers.push(at(body, [n.x, n.y, 0]));
      radii.push(n.r);
    }
    // The forechest: the breastbone stands out in front of the shoulders, so the chest is not a plain ball and the
    // neck runs into it in one line.
    const CD = this.spec.shape.chestDepth, BL = this.spec.shape.bodyLength;
    centers.push(at(body, [BL + CD * 0.06, -CD * 0.1, 0]));
    radii.push(CD * 0.3);
    torso.setNodes(centers, radii);
    const count = this.spine.length, fore = centers.length - 1;
    const pairs: [number, number][] = this.spine.slice(1).map((_, i) => [i, i + 1] as [number, number]);
    this.skirt.forEach((_, i) => {
      pairs.push([i + 1, count + i]);
      if (i) pairs.push([count + i - 1, count + i]);
    });
    pairs.push([count - 1, fore]);
    // The body's light, for the parts that grow out of it.
    if (this.bodyLight) {
      this.bodyLight.setAttribute('y1', r1(torso.top));
      this.bodyLight.setAttribute('y2', r1(torso.bottom));
    }
    torso.draw(torso.silhouette(pairs));

    // Saddle: everything above a line along the back; belly: everything below a line along the underside. Seen
    // from the front or the back those lines close up on the top and the bottom of the body.
    const endOn = Math.pow(Math.abs(cam.sin), 4), ahead = cam.cos >= 0 ? 1 : -1;
    const band = (name: string, sign: number, cos: number, tight: number) => {
      const path = this.paint.get(name);
      if (!path) return;
      const c = cos + (tight - cos) * endOn;
      // End on only the nearest sphere shows, so its line holds for the whole body.
      const near = cam.sin >= 0 ? count - 1 : 0, nearY = torso.qy[near] + sign * torso.radii[near] * c;
      const y = (i: number) => r1(torso.qy[i] + sign * torso.radii[i] * c + (nearY - torso.qy[i] - sign * torso.radii[i] * c) * endOn);
      let d = `M${r1(torso.qx[0] - ahead * torso.radii[0] * 3)} ${y(0)}`;
      for (let i = 0; i < count; i++) d += `L${r1(torso.qx[i])} ${y(i)}`;
      const last = count - 1, far = sign * 400;
      d += `L${r1(torso.qx[last] + ahead * torso.radii[last] * 3)} ${y(last)}`;
      path.setAttribute('d', `${d}L${r1(torso.qx[last] + ahead * 200)} ${far}L${r1(torso.qx[0] - ahead * 200)} ${far}Z`);
    };
    band('saddle', -1, clamp(1 - 0.84 * this.size('saddle'), -0.9, 0.95), 0.86);
    band('belly', 1, clamp(1 - 0.5 * this.size('belly'), -0.5, 0.95), 0.7);
    this.set('chest', () => torso.cap(count - 1, norm3([0.8, 0.5, 0]), Math.min(1.5, this.size('chest')), 14));

    this.coats.get(torso)?.draw(torso);
    this.drawFur(torso, body.b, k);
    this.bellyFur.setAttribute('d', this.furPath(torso, this.bellyTufts, body.b, k));
    this.updateDress(torso);
  }

  private drawTail(body: Frame, state: RigState) {
    const tail = this.tail, line = this.tailLine;
    const frame = child(body, this.tailRoot, mul3(pitch((this.tailRest + state.tail) * DEG), yaw(this.tailSwing * 0.5)));
    tail.begin(this.cam, frame.b, 1);
    const last = line.length - 1;
    const centers = line.map((n, i) => {
      // The tip trails the root: more sideways swing the further along.
      const t = i / last;
      return at(frame, [n.p[0], n.p[1], n.p[2] + this.tailSwing * t * t * 9]);
    });
    tail.setNodes(centers, line.map(n => n.r));
    const pom = this.spec.shape.tail === 'pompom';
    const pairs: [number, number][] = [];
    for (let i = 0; i < last; i++) if (!(pom && i === last - 1)) pairs.push([i, i + 1]);
    if (pom) pairs.push([last, last]);
    tail.draw(tail.silhouette(pairs));
    this.fadeJoint(tail.id, tail.qx[0], tail.qy[0], tail.qx[1] - tail.qx[0], tail.qy[1] - tail.qy[0], 1, tail.radii[0] * 2.6);
    this.set('tailTip', () => {
      if (pom) return tail.hull(last, last, 0.3);
      // The last part of the tail, as long as the marking's size says.
      const from = clamp(last - Math.max(0.6, last * 0.36 * this.size('tailTip')), 0, last - 0.2);
      const i = Math.floor(from), f = from - i;
      const x = tail.qx[i] + (tail.qx[i + 1] - tail.qx[i]) * f, y = tail.qy[i] + (tail.qy[i + 1] - tail.qy[i]) * f;
      const r = tail.radii[i] + (tail.radii[i + 1] - tail.radii[i]) * f;
      let d = hullPath(x, y, r + 0.3, tail.qx[i + 1], tail.qy[i + 1], tail.radii[i + 1] + 0.3);
      for (let j = i + 1; j < last; j++) d += tail.hull(j, j + 1, 0.3);
      return d;
    });
    this.coats.get(tail)?.draw(tail);
    this.drawFur(tail, frame.b);
    this.updateDress(tail);
    // Pointing straight at the viewer a tail is a ring on the rump; without its contour it is just the rump.
    const endOn = (1 - smoothstep(0.55, 0.9, Math.abs(this.cam.sin))).toFixed(2);
    if (endOn !== this.tailEndOn) {
      this.tailEndOn = endOn;
      for (const el of this.tailUnder) el.setAttribute('opacity', endOn);
    }
  }

  private drawLeg(id: LegId, body: Frame, angles: LegAngles) {
    const m = this.metrics, s = this.spec.shape, cam = this.cam;
    const CD = s.chestDepth, LT = s.legThickness;
    const hind = id.startsWith('hind');
    // "Near" is the dog's left side: the one towards the viewer when it faces right.
    const side = id.endsWith('Near') ? 1 : -1;
    const z = (hind ? this.hipZ : this.shoulderZ) * side;
    const a = hind ? m.hindUpper : m.frontUpper, b = hind ? m.hindLower : m.frontLower;
    const upper = child(body, hind ? [0, 0, z] : [m.shoulder[0], m.shoulder[1], z], pitch(angles.upper * DEG));
    const lower = child(upper, [0, a, 0], pitch(angles.lower * DEG));
    const paw = child(lower, [0, b, 0], pitch(angles.paw * DEG));
    const leg = this.legs[id];
    leg.begin(cam, upper.b, 1);
    const rTop = CD * (hind ? 0.3 : 0.21) * LT, rKnee = CD * (hind ? 0.14 : 0.13) * LT, rAnkle = CD * 0.115 * LT, rToe = CD * 0.105 * LT;
    // The haunch and shoulder sit a little inside the body, so they blend into it.
    const top = at(upper, [0, hind ? -CD * 0.02 : 0, -side * rTop * 0.25]);
    leg.setNodes(
      [top, lower.t, at(paw, [0, m.pawHeight - rAnkle, 0]), at(paw, [CD * 0.16 * Math.max(0.85, LT), m.pawHeight - rToe, 0])],
      [rTop, rKnee, rAnkle, rToe],
    );
    leg.draw(leg.silhouette([[0, 1], [1, 2], [2, 3]]));
    // The thigh or shoulder melts into the body: its line fades out round the joint.
    this.fadeJoint(leg.id, leg.qx[0], leg.qy[0], leg.qx[1] - leg.qx[0], leg.qy[1] - leg.qy[0], rTop * 0.35, rTop * 1.45);

    this.set(`${id}-socks`, () => {
      const size = this.size('socks');
      const f = clamp(1 - (hind ? 0.85 : 0.65) * size, 0, 1);
      const lerp = (i: number, j: number, t: number): [number, number, number] =>
        [leg.qx[i] + (leg.qx[j] - leg.qx[i]) * t, leg.qy[i] + (leg.qy[j] - leg.qy[i]) * t, leg.radii[i] + (leg.radii[j] - leg.radii[i]) * t + 0.3];
      const start = lerp(1, 2, f);
      let d = hullPath(start[0], start[1], start[2], leg.qx[2], leg.qy[2], leg.radii[2] + 0.3) + leg.hull(2, 3, 0.3);
      if (size > 1.15) {
        // High socks carry on up the thigh.
        const up = lerp(0, 1, clamp(1 - (size - 1.15) * 1.6, 0, 1));
        d += hullPath(up[0], up[1], up[2], leg.qx[1], leg.qy[1], leg.radii[1] + 0.3) + hullPath(leg.qx[1], leg.qy[1], leg.radii[1] + 0.3, start[0], start[1], start[2]);
      }
      return d;
    });
    this.coats.get(leg)?.draw(leg);
    // A bristly edge would show the coat's colour round white socks: keep it to the upper leg there.
    this.drawFur(leg, upper.b, 1, this.mk.socks ? 2 : 4);

    // Stacking: a leg is in front of the body when its side faces the viewer. Seen from the front or the back
    // the chest or the rump comes first, and the legs nearer the viewer before the others.
    const sideDepth = z * cam.cos;
    this.layerOf.get(id)!.key = sideDepth + (hind ? -2 : 2) * cam.sin - 3 * Math.abs(cam.sin);
    this.updateDress(leg, -sideDepth / Math.abs(z));
  }

  private drawNeck(neck: Frame) {
    const s = this.spec.shape, CD = s.chestDepth;
    const solid = this.neck;
    solid.begin(this.cam, neck.b, this.kNeck);
    solid.setNodes([at(neck, [0, CD * 0.16, 0]), at(neck, [0, -s.neckLength, 0])], [CD * 0.41 * (s.neckThickness ?? 1), CD * 0.29 * Math.sqrt(s.headSize) * (s.neckThickness ?? 1)]);
    solid.draw(solid.hull(0, 1));
    const band = (name: string, n: V3, angle: number) => this.set(name, () => {
      if (solid.facing(0, n) < -0.75) return '';
      const points = solid.patch(0, n, angle, 10);
      solid.patch(1, n, angle, 10, undefined, points);
      return convexPath(points);
    });
    if (this.size('saddle') >= 1.2) band('neck-saddle', norm3([-1, 0.1, 0]), 1.15);
    else this.set('neck-saddle', () => '');
    band('neck-front', norm3([1, 0.25, 0]), 0.95 * Math.min(1.3, this.mk.chest ? this.size('chest') : 1));
    this.coats.get(solid)?.draw(solid);
    this.drawFur(solid, neck.b, this.kNeck);
    this.updateDress(solid);
  }

  private drawHead(head: Frame, state: RigState, skullKey: number) {
    const s = this.spec.shape, cam = this.cam;
    const nx = this.nx, mb = this.mb, hs = head.s;
    const skull = this.skull;
    skull.begin(cam, head.b, this.kHead);
    // A round skull with a blunt muzzle standing out of it: the step between them is the dog's "stop".
    const baseR = (mb + 18.4) / 2, tipR = baseR * (s.muzzleTaper ?? 0.9);
    const baseY = mb + 2 - baseR, tipY = mb + 2 - tipR;
    const tipX = nx + 0.5 - tipR;
    skull.setNodes(
      [at(head, [4, -11, 0]), at(head, [Math.min(13, tipX - 1), baseY, 0]), at(head, [tipX, tipY, 0])],
      [16.5 * hs, baseR * hs, tipR * hs],
    );
    skull.draw(skull.silhouette([[0, 0], [1, 2]]));
    // How squarely the nose points at the viewer: 1 straight at them, 0 in profile, negative away.
    const toward = cam.depth(rotate(head.b, [1, 0, 0]));

    // Markings on the face.
    this.set('back-of-head', () => skull.hull(0, 0, 0.4));
    this.set('face', () => skull.cap(0, norm3([0.72, 0.69, 0]), 1.26, 16));
    this.set('mask', () => {
      const k = this.size('mask');
      let d = skull.cap(0, norm3([0.93, 0.36, 0]), 0.5 + 0.22 * k, 12);
      for (const side of [1, -1]) d += skull.cap(0, [EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side], 0.42 * k, 12);
      return d;
    });
    this.set('eyePatch', () => skull.cap(0, EYE_DIR, 0.5 * this.size('eyePatch'), 9, PATCH_WOBBLE));
    this.set('blaze', () => {
      const k = this.size('blaze');
      const a = norm3([0.94, -0.34, 0]), b = norm3([0.45, -0.89, 0]);
      if (skull.facing(0, a) < -0.2 && skull.facing(0, b) < -0.2) return '';
      const points = skull.patch(0, a, 0.17 * k, 8);
      skull.patch(0, b, 0.2 * k, 8, undefined, points);
      return convexPath(points);
    });
    this.set('brows', () => {
      let d = '';
      for (const side of [1, -1]) d += skull.cap(0, norm3([0.66, -0.52, 0.54 * side]), 0.16, 8);
      return d;
    });

    // The muzzle's own paint goes over the face when it points our way and under the skull when it points away.
    const front = toward >= -0.05;
    if (front !== this.muzzleFront) {
      this.muzzleFront = front;
      if (front) skull.over.appendChild(this.muzzlePaint);
      else skull.over.insertBefore(this.muzzlePaint, skull.over.firstChild);
    }
    const hull = skull.hull(1, 2);
    const stand = smoothstep(0.3, 0.75, toward);
    for (const el of this.muzzleFade) el.setAttribute('opacity', stand.toFixed(2));
    this.paint.get('muzzle-base')!.setAttribute('opacity', (front ? Math.max(stand, this.mk.mask || this.mk.muzzle || this.mk.face ? 1 : 0) : 1).toFixed(2));
    this.set('muzzle-base', () => skull.hull(1, 2, this.mk.mask ? 1.2 * this.size('mask') : this.mk.face ? 0.6 : 0));
    this.set('muzzle-shade', () => stand > 0.01 ? hull : '');
    this.set('muzzle', () => {
      const size = this.size('muzzle');
      if (size >= 0.9) return skull.hull(1, 2, (size - 1) * 4);
      // A small marking covers only the front of the muzzle.
      const f = clamp(1.1 - size, 0, 0.9);
      return hullPath(skull.qx[1] + (skull.qx[2] - skull.qx[1]) * f, skull.qy[1] + (skull.qy[2] - skull.qy[1]) * f,
        skull.radii[1] + (skull.radii[2] - skull.radii[1]) * f + 0.3, skull.qx[2], skull.qy[2], skull.radii[2] + 0.3);
    });
    this.set('bridge', () => {
      const k = this.size('blaze');
      const points = skull.patch(1, norm3([0.1, -1, 0]), 0.6 * k, 8);
      skull.patch(2, norm3([0.35, -1, 0]), 0.65 * k, 8, undefined, points);
      skull.patch(0, norm3([0.94, -0.34, 0]), 0.17 * k, 6, undefined, points);
      return convexPath(points);
    });
    this.coats.get(skull)?.draw(skull);
    this.drawFur(skull, head.b, this.kHead);
    this.updateDress(skull);

    // Lips: a line along each side of the muzzle, meeting under the nose.
    let lips = '';
    for (const side of [1, -1]) {
      const line: [number, V3][] = [
        [1, norm3([0.1, 0.66, 0.75 * side])], [2, norm3([0.15, 0.74, 0.66 * side])], [2, norm3([0.7, 0.66, 0.28 * side])], [2, norm3([0.9, 0.42, 0])],
      ];
      let pen = false;
      for (const [node, n] of line) {
        const p = skull.surface(node, n);
        if (p[2] > -0.05) {
          lips += `${pen ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`;
          pen = true;
        } else {
          pen = false;
        }
      }
    }
    this.lips.setAttribute('d', lips);

    this.drawEyes(state);
    this.drawJaw(head, state, toward);
    this.drawEars(head, state, skullKey);

    // Nose: a glossy ball on the tip of the muzzle.
    const noseCenter = at(head, [nx - 1.2, tipY - tipR * 0.5, 0]);
    const r = 3.7 * s.noseSize * hs;
    const x = cam.x(noseCenter), y = cam.y(noseCenter);
    const {body, shine, nostrils, whiskers} = this.nose;
    body.setAttribute('cx', x.toFixed(2));
    body.setAttribute('cy', y.toFixed(2));
    body.setAttribute('r', r.toFixed(2));
    shine.setAttribute('cx', (x - r * 0.3).toFixed(2));
    shine.setAttribute('cy', (y - r * 0.42).toFixed(2));
    shine.setAttribute('rx', (r * 0.36).toFixed(2));
    shine.setAttribute('ry', (r * 0.2).toFixed(2));
    // Nostrils show when the nose points at the viewer.
    nostrils.setAttribute('d', toward > 0.45
      ? `M${r1(x - r * 0.42)} ${r1(y + r * 0.2)}h.01M${r1(x + r * 0.42)} ${r1(y + r * 0.2)}h.01` : '');
    this.layerOf.get('nose')!.key = skullKey + (front ? 0.9 : -0.9);
    if (whiskers) {
      let d = '';
      for (const side of [1, -1]) {
        for (const [dy, len] of [[-0.25, 8], [0.05, 9.5], [0.35, 7.5]]) {
          const n = norm3([0.25, dy, side]);
          if (skull.facing(2, n) < -0.25) continue;
          const from = skull.world(2, [n[0] * skull.radii[2], n[1] * skull.radii[2], n[2] * skull.radii[2] * this.kHead]);
          const out = rotate(head.b, norm3([-0.25, dy * 0.6 + 0.12, side]));
          d += `M${r1(cam.x(from))} ${r1(cam.y(from))}l${r1(cam.x(out) * len * hs)} ${r1(cam.y(out) * len * hs)}`;
        }
      }
      whiskers.setAttribute('d', d);
    }
  }

  private drawEyes(state: RigState) {
    const s = this.spec.shape, skull = this.skull;
    const hs = this.headFrame.s;
    const open = clamp(state.eyes, 0.06, 1);
    const size = 3.9 * s.eyeSize / 16.5;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const n: V3 = [EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side];
      const eye = this.eyes[i];
      const facing = skull.facing(0, n);
      const centre = skull.surface(0, n);
      if (facing < 0.04) {
        for (const el of [eye.ring, eye.iris, eye.glow, eye.pupil, eye.happy, eye.lid, eye.brow]) el?.setAttribute('d', '');
        eye.shine.setAttribute('r', '0');
        eye.glint.setAttribute('r', '0');
        continue;
      }
      // Blinking squeezes the eye towards its middle line.
      const lid = (points: number[]) => {
        for (let p = 1; p < points.length; p += 2) points[p] = centre[1] + (points[p] - centre[1]) * open;
        return skull.blob(points);
      };
      const show = state.happy < 0.98;
      const iris = show ? lid(skull.patch(0, n, size * 0.92, 14)) : '';
      eye.ring.setAttribute('d', show ? lid(skull.patch(0, n, size * 1.16, 14)) : '');
      eye.iris.setAttribute('d', iris);
      eye.glow?.setAttribute('d', iris);
      eye.pupil?.setAttribute('d', show ? lid(skull.patch(0, n, size * 0.5, 10)) : '');
      const fade = (1 - state.happy).toFixed(2);
      for (const el of [eye.ring, eye.iris, eye.glow, eye.pupil, eye.shine, eye.glint, eye.lid]) el?.setAttribute('opacity', fade);
      const r = 3.9 * s.eyeSize * hs, squeeze = clamp(facing * 1.25, 0.2, 1);
      const lit = show && open > 0.5 ? 1 : 0;
      eye.shine.setAttribute('cx', (centre[0] - r * 0.3 * squeeze).toFixed(2));
      eye.shine.setAttribute('cy', (centre[1] - r * 0.36).toFixed(2));
      eye.shine.setAttribute('r', (r * 0.33 * squeeze * lit).toFixed(2));
      eye.glint.setAttribute('cx', (centre[0] + r * 0.32 * squeeze).toFixed(2));
      eye.glint.setAttribute('cy', (centre[1] + r * 0.38).toFixed(2));
      eye.glint.setAttribute('r', (r * 0.15 * squeeze * lit).toFixed(2));
      const w = r * 1.05 * squeeze;
      eye.happy.setAttribute('d', `M${r1(centre[0] - w)} ${r1(centre[1] + r * 0.25)}Q${r1(centre[0])} ${r1(centre[1] - r * 1.05)} ${r1(centre[0] + w)} ${r1(centre[1] + r * 0.25)}`);
      eye.happy.setAttribute('opacity', state.happy.toFixed(2));
      // An upper lid line gives the eye its expression in the richer styles.
      eye.lid?.setAttribute('d', show
        ? `M${r1(centre[0] - w * 1.15)} ${r1(centre[1] - r * 0.2 * open)}Q${r1(centre[0])} ${r1(centre[1] - r * 1.5 * open)} ${r1(centre[0] + w * 1.15)} ${r1(centre[1] - r * 0.2 * open)}` : '');
      // A bushy brow: a tufted patch over the eye.
      eye.brow?.setAttribute('d', skull.cap(0, norm3([0.7, -0.56, 0.48 * side]), 0.13 + 0.1 * s.brows, 9, BROW_WOBBLE));
    }
  }

  private drawJaw(head: Frame, state: RigState, toward: number) {
    const s = this.spec.shape, cam = this.cam;
    const nx = this.nx, mb = this.mb, hs = head.s;
    const frame = child(head, [13, mb + 0.6, 0], pitch(state.jaw * 26 * DEG));
    const jaw = this.jaw;
    jaw.begin(cam, frame.b, 0.95);
    const reach = nx - 9.5 - 13;
    const back = at(frame, [0.5, 3.4, 0]), front = at(frame, [reach, 3, 0]);
    const centers = [back, front], radii = [3.8 * hs, 3 * hs];
    const bearded = s.beard > 0.05;
    if (bearded) {
      centers.push(at(frame, [reach - 2, 4.4 + 2.5 * s.beard, 0]));
      radii.push((3 + 1.6 * s.beard) * hs);
    }
    jaw.setNodes(centers, radii);
    jaw.draw(jaw.silhouette(bearded ? [[0, 1], [1, 2]] : [[0, 1]]));
    this.drawFur(jaw, frame.b, 0.9);
    this.updateDress(jaw);

    const screen = (w: V3): [number, number] => [cam.x(w), cam.y(w)];
    const openness = state.jaw;
    const frontOn = smoothstep(0.3, 0.7, toward);
    if (openness > 0.03) {
      // In profile the inside of the mouth fills the gap between the upper lip and the jaw.
      const inner = screen(at(head, [14.5, mb + 1.8, 0])), lip = at(head, [nx - 6.5, mb + 1, 0]);
      const mid = screen([(lip[0] + front[0]) / 2, (lip[1] + front[1]) / 2, (lip[2] + front[2]) / 2]);
      const gap = Math.hypot(lip[0] - front[0], lip[1] - front[1], lip[2] - front[2]);
      this.mouth.setAttribute('d', hullPath(inner[0], inner[1], 2.6 * hs, mid[0], mid[1], gap / 2 + 1.2 * hs));
    } else {
      this.mouth.setAttribute('d', '');
    }
    if (openness > 0.03 && frontOn > 0.01) {
      // Seen from the front we look into the mouth: dark above the rim of the jaw, the chin in front of it.
      const a = screen(at(head, [nx - 9, mb + 1.4, 0])), b = screen(front);
      this.mouthFront.setAttribute('d', hullPath(a[0], a[1], 4.4 * hs, b[0], b[1], 3.4 * hs));
      this.mouthFront.setAttribute('opacity', frontOn.toFixed(2));
      const c = screen(at(frame, [reach, 3.4, 0]));
      this.chin.setAttribute('d', circlePath(c[0], c[1] + 1.2 * hs, 3 * hs));
      this.chin.setAttribute('opacity', frontOn.toFixed(2));
    } else {
      this.mouthFront.setAttribute('d', '');
      this.chin.setAttribute('d', '');
    }
    // Tongue: lies on the jaw and hangs over its front edge.
    if (state.tongue > 0.03) {
      const t = state.tongue;
      const root = screen(at(frame, [reach - 4.5, 0.4, 0])), edge = screen(at(frame, [reach + 1, 0.6, 0]));
      const tip = screen(at(frame, [reach + 2.2 + t, 1.2 + 9 * t, 0]));
      this.tongue.setAttribute('d', hullPath(root[0], root[1], 2.4 * hs, edge[0], edge[1], 2.6 * hs)
        + hullPath(edge[0], edge[1], 2.6 * hs, tip[0], tip[1], 2.4 * hs * (0.6 + 0.4 * t)));
    } else {
      this.tongue.setAttribute('d', '');
    }
  }

  private drawEars(head: Frame, state: RigState, skullKey: number) {
    const s = this.spec.shape, cam = this.cam;
    const hanging = s.ears === 'floppy' || s.ears === 'long' || s.ears === 'curly';
    const hs = head.s;
    const skullCentre = at(head, [4, -11, 0]);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      // Where the ear grows from the skull, and the plane its flap lies in.
      let rootLocal: V3, eu: V3, ev: V3, normal: V3;
      if (hanging) {
        rootLocal = [-4, -20.5, side * 12.4];
        // The flap lies along the side of the head, its front edge turned out a little so it shows from the front.
        const a = 24 * DEG, lean = 20 * DEG;
        eu = [Math.cos(a), 0, side * Math.sin(a)];
        ev = [0, Math.cos(lean), side * Math.sin(lean)];
        normal = [-Math.sin(a), 0, side * Math.cos(a)];
      } else if (s.ears === 'rose') {
        rootLocal = [-1, -23, side * 9.6];
        eu = [0.96, 0, -side * 0.28];
        ev = [0, 1, 0];
        normal = [0.28, 0, side * 0.96];
      } else {
        rootLocal = [0.5, -24.5, side * 7.6];
        const a = 34 * DEG, lean = 14 * DEG;
        eu = [Math.sin(a), 0, -side * Math.cos(a)];
        ev = [0.08, Math.cos(lean), -side * Math.sin(lean)];
        normal = [Math.cos(a), 0, side * Math.sin(a)];
      }
      const basis = mul3(head.b, pitch(((i === 0 ? state.earNear : state.earFar) + (hanging ? 0 : this.earSwing[i])) * DEG));
      const root = at(head, rootLocal);
      const u = rotate(basis, eu), v = rotate(basis, ev), nrm = rotate(basis, normal);
      let place = (pu: number, pv: number): V3 =>
        [root[0] + (u[0] * pu + v[0] * pv) * hs, root[1] + (u[1] * pu + v[1] * pv) * hs, root[2] + (u[2] * pu + v[2] * pv) * hs];
      if (hanging) {
        // The flap bends piece by piece: walk down the chain to find where each part of the outline is.
        const length = Math.max(4, this.earTip[1]), piece = length / EAR_SEGMENTS;
        const bend = this.earBend[i], flap = this.earFlap[i];
        // Joints in the flap's own plane (u forward, v down, w out from the head) and the angles at each piece.
        const jointU = [0], jointV = [0], jointW = [0], angles: number[] = [], flaps: number[] = [];
        let a = 0, f = 0;
        for (let j = 0; j < EAR_SEGMENTS; j++) {
          a += bend[j] + (j ? 0 : this.earSwing[i] * DEG * 0.6);
          f += flap[j];
          angles.push(a);
          flaps.push(f);
          jointU.push(jointU[j] + Math.sin(a) * Math.cos(f) * piece);
          jointV.push(jointV[j] + Math.cos(a) * Math.cos(f) * piece);
          jointW.push(jointW[j] + Math.sin(f) * piece * side * side);
        }
        place = (pu: number, pv: number): V3 => {
          const j = clamp(Math.floor(pv / piece), 0, EAR_SEGMENTS - 1), t = pv - j * piece;
          // The flap's width turns with the piece, blended across the joints so the edge stays smooth.
          const mid = clamp(pv / piece - 0.5, 0, EAR_SEGMENTS - 1), lo = Math.floor(mid), hi = Math.min(EAR_SEGMENTS - 1, lo + 1);
          const across = angles[lo] + (angles[hi] - angles[lo]) * (mid - lo);
          const along = angles[j], out = flaps[j];
          const lu = jointU[j] + Math.sin(along) * Math.cos(out) * t + Math.cos(across) * pu;
          const lv = jointV[j] + Math.cos(along) * Math.cos(out) * t - Math.sin(across) * pu;
          const lw = jointW[j] + Math.sin(out) * t;
          return [root[0] + (u[0] * lu + v[0] * lv + nrm[0] * lw) * hs, root[1] + (u[1] * lu + v[1] * lv + nrm[1] * lw) * hs,
            root[2] + (u[2] * lu + v[2] * lv + nrm[2] * lw) * hs];
        };
      }
      const project = (points: Vec[]) => {
        const out: number[] = [];
        for (const [pu, pv] of points) {
          const w = place(pu, pv);
          out.push(cam.x(w), cam.y(w));
        }
        return out;
      };
      const ear = this.ears[i];
      const flat = project(this.earOutline);
      let d = this.skull.blob(flat);
      if (s.coat === 'curly' || s.ears === 'curly') {
        for (let p = 0; p < flat.length; p += 6) d += circlePath(flat[p], flat[p + 1], 3.6 * hs);
      } else if ((s.coat === 'feathered' || s.coat === 'long') && hanging) {
        // Feathered ears: a fringe along the lower edge.
        const self = {local: (w: V3): [number, number] => [cam.x(w), cam.y(w)]};
        const length = (s.coat === 'long' ? 5 : 3) * Math.max(0.5, s.fluff) * hs;
        for (let p = 0; p < this.earOutline.length; p += 2) {
          const [pu, pv] = this.earOutline[p];
          if (pv <= this.earTip[1] * 0.5) continue;
          const from = place(pu, pv), next = place(pu, pv + 1);
          d += tuftPath(self, from, norm3([next[0] - from[0], next[1] - from[1], next[2] - from[2]]), length, length * 0.4);
        }
      }
      ear.path.setAttribute('d', d);
      ear.clip.setAttribute('d', d);
      if (ear.inner) ear.inner.setAttribute('d', cam.depth(rotate(basis, normal)) > 0.08 ? this.skull.blob(project(this.earInner)) : '');
      if (ear.tip) {
        const [tx, ty] = project([this.earTip]);
        ear.tip.setAttribute('d', circlePath(tx, ty, 11 * this.size('earTips') * hs * s.earSize));
      }
      // Stacking and shade. A hanging ear lies on the side of the head, so it is in front of it unless it is on
      // the far side; an upright one is in front or behind as its root is.
      const sideways = cam.depth(rotate(head.b, [0, 0, side]));
      const ahead = hanging ? sideways * 10 - 4 : cam.depth(root) - cam.depth(skullCentre) + 0.5;
      this.layerOf.get(`ear${i}`)!.key = skullKey + (ahead > 0 ? 0.8 : -0.8) + i * 0.01;
      ear.far.setAttribute('d', d);
      ear.far.setAttribute('opacity', (clamp(-sideways, 0, 1) * this.look.far).toFixed(2));
    }
  }

  /** Puts the layers in order, furthest first; only touches the DOM when the order changes. */
  private restack() {
    const sorted = [...this.layers].sort((a, b) => a.key - b.key || a.prio - b.prio);
    const order = sorted.map(layer => layer.prio + ':' + this.layers.indexOf(layer)).join(',');
    if (order === this.order) return;
    this.order = order;
    for (const layer of sorted) this.stack.appendChild(layer.el);
  }

  /* ------------------------------------------------------------------ queries ------------------------------------ */

  private toStage(w: V3): Vec {
    return [this.stageX + this.cam.x(w) * this.stageSx, this.stageY + this.cam.y(w) * this.stageSy];
  }

  mouthPoint(): Vec {
    return this.toStage(at(this.headFrame, [this.metrics.mouth[0], this.metrics.mouth[1], 0]));
  }

  headAngle(): number {
    return this.headPitch;
  }

  bodyPoint(p: Vec): Vec {
    return this.toStage(at(this.bodyFrame, [p[0], p[1], 0]));
  }

  groundSpan(): number {
    const m = this.metrics;
    return (Math.abs(this.cam.cos) * m.length * 0.42 + Math.abs(this.cam.sin) * m.chestDepth * 0.6) * Math.abs(this.stageSx);
  }
}

/** The tail's centre line and thickness for a style, from its root backwards (x back is negative, y up negative). */
function tailShape(style: string, T: number): {p: V3; r: number}[] {
  const n = (x: number, y: number, r: number, z = 0) => ({p: [x, y, z] as V3, r});
  switch (style) {
    case 'whip':
      return [n(2, 0, 3.1), n(-6, -7 * T, 2.7), n(-12 * T, -18 * T, 2.1), n(-14.5 * T, -31 * T, 1.3)];
    case 'curl':
      return [n(2, -1, 4.2), n(-4, -10 * T, 4.2), n(-3, -22 * T, 4.1, 1), n(5, -29.5 * T, 4, 2.5), n(14, -30 * T, 3.8, 4.5),
        n(20, -25 * T, 3.4, 6), n(19, -19 * T, 2.8, 6.5)];
    case 'stub':
      return [n(2, -1, 4.2), n(-6, -3.5, 3.6)];
    case 'saber':
      return [n(2, 0, 4.4), n(-6, 3, 4.6), n(-11.5 * T, 13 * T, 4.2), n(-14.5 * T, 27 * T, 2.8)];
    case 'pompom':
      return [n(2, 0, 1.9), n(-3, -9, 1.7), n(-6 * T, -22 * T, 1.6), n(-6 * T, -30 * T, 6.6)];
    case 'plume':
      return [n(2, 0, 4.6), n(-9 * T, -1.5, 4.6), n(-21 * T, 0.2, 4.2), n(-33 * T, 4.4, 2.6)];
    default:
      return [n(2, 0, 4.8), n(-9 * T, -1.5, 4.6), n(-21 * T, 0.2, 3.5), n(-33 * T, 4.4, 1.7)];
  }
}
