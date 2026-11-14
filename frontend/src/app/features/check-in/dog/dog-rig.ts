import {DogSpec} from './companion';
import {MarkingId} from './breeds';
import {
  apply, boneMatrix, clamp, DEG, f, IDENTITY, luminance, Mat, matAngle, mix, multiply, PathBuilder, seededRandom, shade,
  Vec
} from './geometry';

/**
 * The dog as a layered vector illustration on a skeleton. Every part (torso, neck, head, jaw, tongue, ears, three
 * segments per leg, tail) is drawn once, in its own frame around its pivot, in the flat sticker style of the
 * reference art: solid coat colours, soft shading bands, darker fold lines and a white outline around the whole dog.
 * Animation only changes the bones' transforms, so any breed and any look moves the same way.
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
  /** 1 faces right, -1 left; values between are the dog turning round. */
  facing: number;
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
    neck: 0, head: 0, jaw: 0, tongue: 0, earFar: 0, earNear: 0, eyes: 1, happy: 0,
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
  /** The far legs stand a little further back and higher, for depth. */
  farOffset: Vec;
  neckLength: number;
  headScale: number;
  /** Mouth (where toys and confetti are caught) in the head frame. */
  mouth: Vec;
  /** Height of the whole dog from the ground to the top of the head, standing. */
  height: number;
  /** Length from the tail root to the nose. */
  length: number;
  earStyle: string;
}

const SHADOW = 'rgba(70,35,10,0.17)';
const HIGHLIGHT = 'rgba(255,250,236,0.24)';
const FAR_SHADE = 'rgba(30,16,8,0.24)';
const NECK_REST = 28;
const MOUTH_INSIDE = '#5b2330';
const TONGUE = '#ec8ea4';
const TONGUE_DARK = '#c9607e';

const SVG_NS = 'http://www.w3.org/2000/svg';
let instanceCounter = 0;

interface Bone {
  el: SVGGElement;
  parent: Bone | null;
  /** Pivot in the parent's frame. */
  px: number;
  py: number;
  restRot: number;
  rot: number;
  tx: number;
  ty: number;
  sx: number;
  sy: number;
  world: Mat;
}

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

export class DogRig {
  /** The whole dog; put it in any <svg>, it carries its own filters and clip paths. */
  readonly root: SVGGElement;
  readonly metrics: RigMetrics;
  private readonly uid = `dog${++instanceCounter}`;
  private readonly defs: SVGDefsElement;
  private readonly bones = new Map<string, Bone>();
  private readonly order: Bone[] = [];
  private mouthInside!: SVGPathElement;
  private eyeOpen!: SVGGElement;
  private eyeHappy!: SVGPathElement;
  private jawPivot: Vec = [0, 0];
  private jawFront: Vec = [0, 0];
  private lipFront: Vec = [0, 0];
  private lipCorner: Vec = [0, 0];
  private readonly lineColor: string;
  private readonly spec: DogSpec;

  constructor(spec: DogSpec) {
    this.spec = spec;
    const s = spec.shape;
    const CD = s.chestDepth;
    const BL = s.bodyLength;
    const LL = s.legLength;
    const pawHeight = CD * 0.1 * Math.min(1.25, s.legThickness);
    const hipHeight = LL + CD * 0.22;
    const frontHeight = hipHeight + CD * 0.1;
    const headScale = 1.02 * s.headSize;
    const nx = 26 + 18 * s.muzzleLength;
    const mb = -13 + 13 * s.muzzleDepth;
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
      farOffset: [CD * 0.08, -CD * 0.05],
      neckLength: s.neckLength,
      headScale,
      mouth: [nx - 7, mb + 2],
      height: hipHeight + CD * 0.42 + s.neckLength * 0.9 + 30 * headScale,
      length: BL + CD * 0.8 + 30 * headScale,
      earStyle: s.ears,
    };
    this.lineColor = luminance(spec.colors.base) < 0.22
      ? mix(spec.colors.base, '#ffffff', 0.22)
      : shade(spec.colors.base, -0.42);

    this.root = el('g', {class: 'dog'});
    this.defs = el('defs');
    this.root.appendChild(this.defs);
    this.defs.innerHTML = `
      <filter id="${this.uid}-outline" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
        <feMorphology in="SourceAlpha" operator="dilate" radius="2.4" result="grown"/>
        <feFlood flood-color="#ffffff"/>
        <feComposite in2="grown" operator="in" result="outline"/>
        <feMerge><feMergeNode in="outline"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>`;
    this.build(nx, mb);
  }

  /* ------------------------------------------------------------------ building ---------------------------------- */

  private bone(name: string, parent: Bone | null, pivot: Vec, restRot = 0, container?: SVGGElement): Bone {
    const g = el('g', {'data-bone': name});
    (container ?? parent?.el ?? this.root).appendChild(g);
    const bone: Bone = {
      el: g, parent, px: pivot[0], py: pivot[1], restRot, rot: 0, tx: 0, ty: 0, sx: 1, sy: 1, world: IDENTITY,
    };
    this.bones.set(name, bone);
    this.order.push(bone);
    return bone;
  }

  /** A part: its base shape, then markings, shading and lines clipped to that shape. */
  private part(parent: SVGGElement, name: string, d: string, fill: string, extras: (clip: string) => string = () => '',
               far = false): SVGGElement {
    const id = `${this.uid}-${name}`;
    const clip = el('clipPath', {id: `${id}-clip`});
    clip.appendChild(el('path', {d}));
    this.defs.appendChild(clip);
    const g = el('g', {'data-part': name});
    g.innerHTML = `<path d="${d}" fill="${fill}"/>`
      + `<g clip-path="url(#${id}-clip)">${extras(`url(#${id}-clip)`)}${far ? `<path d="${d}" fill="${FAR_SHADE}"/>` : ''}</g>`;
    parent.appendChild(g);
    return g;
  }

  private marking(id: MarkingId): string | undefined {
    return this.spec.colors.markings[id];
  }

  private spots(seedOffset: number, box: [number, number, number, number], count: number, scale = 1): string {
    const color = this.marking('spots');
    if (!color) return '';
    const size = (this.spec.colors.spotSize ?? 1) * scale;
    const random = seededRandom(this.spec.seed + seedOffset * 7919);
    const [x0, y0, x1, y1] = box;
    const n = Math.max(1, Math.round(count / Math.max(1, size * 0.8)));
    let out = '';
    for (let i = 0; i < n; i++) {
      const cx = x0 + random() * (x1 - x0);
      const cy = y0 + random() * (y1 - y0);
      const r = (1.6 + random() * 1.8) * size;
      out += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(r * (1 + random() * 0.5))}" ry="${f(r)}" `
        + `transform="rotate(${f(random() * 180)} ${f(cx)} ${f(cy)})" fill="${color}"/>`;
    }
    return out;
  }

  /** Fur that sticks out along part of an outline: pointed tufts, or round curls for a poodle. */
  private fur(path: PathBuilder, segments: number[], perSegment: number, length: number, fill: string): string {
    const s = this.spec.shape;
    if (length <= 0.3) return '';
    const samples = path.sample(segments, perSegment);
    if (s.coat === 'curly') {
      return samples.map(({p, n}) => `<circle cx="${f(p[0] + n[0] * length * 0.25)}" cy="${f(p[1] + n[1] * length * 0.25)}" `
        + `r="${f(length * 0.62)}" fill="${fill}"/>`).join('');
    }
    let d = '';
    samples.forEach(({p, n}, i) => {
      const t: Vec = [-n[1], n[0]];
      const w = length * 0.42;
      const len = length * (0.75 + ((i * 37) % 10) / 22);
      const a: Vec = [p[0] - t[0] * w, p[1] - t[1] * w];
      const b: Vec = [p[0] + t[0] * w, p[1] + t[1] * w];
      // Tufts lean towards the end of the outline, the way fur lies.
      const tip: Vec = [p[0] + n[0] * len + t[0] * len * 0.55, p[1] + n[1] * len + t[1] * len * 0.55];
      d += `M${f(a[0])} ${f(a[1])}Q${f(p[0] + n[0] * len * 0.5)} ${f(p[1] + n[1] * len * 0.5)} ${f(tip[0])} ${f(tip[1])}`
        + `Q${f(b[0] + n[0] * len * 0.15)} ${f(b[1] + n[1] * len * 0.15)} ${f(b[0])} ${f(b[1])}Z`;
    });
    return `<path d="${d}" fill="${fill}"/>`;
  }

  private fluffLength(factor: number): number {
    const s = this.spec.shape;
    const coatBoost = s.coat === 'short' ? 0.35 : s.coat === 'curly' ? 1.15 : 1;
    return s.chestDepth * 0.13 * s.fluff * coatBoost * factor;
  }

  private build(nx: number, mb: number) {
    const s = this.spec.shape;
    const m = this.metrics;
    const CD = s.chestDepth, BL = s.bodyLength;

    const root = this.bone('root', null, [0, 0]);
    root.el.setAttribute('filter', `url(#${this.uid}-outline)`);
    const body = this.bone('body', root, [0, -m.hipHeight]);

    const xr = -CD * 0.42;
    const tail = this.bone('tail', body, [xr + CD * 0.14, -CD * 0.4 + s.backSlope * 0.6], tailRest(s.tail));
    this.drawTail(tail.el);

    this.leg(body, 'hindFar', true);
    this.leg(body, 'frontFar', true);
    this.drawTorso(body.el);

    const neck = this.bone('neck', body, [BL - CD * 0.04, -CD * 0.42], NECK_REST);
    this.drawNeck(neck.el);
    const head = this.bone('head', neck, [0, -s.neckLength], -NECK_REST);
    head.sx = head.sy = m.headScale;
    this.drawHead(head, nx, mb);

    this.leg(body, 'hindNear', false);
    this.leg(body, 'frontNear', false);
  }

  private drawTorso(parent: SVGGElement) {
    const s = this.spec.shape;
    const CD = s.chestDepth, BL = s.bodyLength;
    const xr = -CD * 0.42, xf = BL + CD * 0.36;
    const topR = -CD * 0.5 + s.backSlope, withers = -CD * 0.62;
    const tuckY = CD * (0.42 - 0.26 * s.tuck);
    const p = new PathBuilder()
      .M(xr + CD * 0.15, topR)
      .C(BL * 0.3, topR - CD * 0.07, BL * 0.62, withers + CD * 0.02, BL - CD * 0.05, withers)
      .C(BL + CD * 0.2, withers - CD * 0.02, xf, -CD * 0.32, xf, -CD * 0.02)
      .C(xf, CD * 0.25, BL + CD * 0.16, CD * 0.43, BL - CD * 0.1, CD * 0.43)
      .C(BL * 0.72, CD * 0.43, BL * 0.45, tuckY, BL * 0.26, tuckY)
      .C(BL * 0.1, tuckY, CD * 0.06, CD * 0.26, -CD * 0.1, CD * 0.25)
      .C(-CD * 0.34, CD * 0.23, xr, CD * 0.02, xr, -CD * 0.2)
      .C(xr, -CD * 0.4, xr + CD * 0.05, topR, xr + CD * 0.15, topR)
      .Z();
    const chest = this.marking('chest');
    const belly = this.marking('belly');
    const saddle = this.marking('saddle');
    const base = this.spec.colors.base;
    const fluffLen = this.fluffLength(1);

    const furBehind = fluffLen > 0
      ? this.fur(p, [2], 6, fluffLen * 1.2, chest ?? base) + this.fur(p, [3, 4], 4, fluffLen * 0.8, belly ?? base)
        + (s.coat !== 'short' ? this.fur(p, [5, 6], 3, fluffLen * 0.7, base) : '')
        + (s.coat === 'curly' ? this.fur(p, [0, 1], 6, fluffLen * 0.8, base) : '')
      : '';
    if (furBehind) parent.insertAdjacentHTML('beforeend', `<g>${furBehind}</g>`);

    this.part(parent, 'torso', p.toString(), base, () => {
      let out = '';
      if (saddle) {
        out += `<path d="M${f(xr - 6)} ${f(-CD * 0.12)}C${f(BL * 0.3)} ${f(-CD * 0.02)} ${f(BL * 0.72)} ${f(-CD * 0.08)} `
          + `${f(BL + CD * 0.02)} ${f(-CD * 0.32)}L${f(BL + CD * 0.1)} ${f(-CD)}L${f(xr - 6)} ${f(-CD)}Z" fill="${saddle}"/>`;
      }
      out += this.spots(1, [xr, -CD * 0.7, xf, CD * 0.45], 16, 1.2);
      if (belly) {
        out += `<ellipse cx="${f(BL * 0.5)}" cy="${f(CD * 0.52)}" rx="${f(BL * 0.55)}" ry="${f(CD * 0.27)}" fill="${belly}"/>`;
      }
      if (chest) {
        out += `<ellipse cx="${f(BL + CD * 0.24)}" cy="${f(CD * 0.1)}" rx="${f(CD * 0.3)}" ry="${f(CD * 0.44)}" `
          + `transform="rotate(-12 ${f(BL + CD * 0.24)} ${f(CD * 0.1)})" fill="${chest}"/>`;
      }
      // Shading: under the belly and behind the ribs; light along the back.
      out += `<path d="M${f(xr)} ${f(CD * 0.12)}C${f(BL * 0.2)} ${f(CD * 0.3)} ${f(BL * 0.7)} ${f(CD * 0.26)} ${f(xf)} ${f(CD * 0.2)}`
        + `L${f(xf)} ${f(CD)}L${f(xr)} ${f(CD)}Z" fill="${SHADOW}"/>`;
      out += `<path d="M${f(xr + CD * 0.1)} ${f(topR + CD * 0.1)}C${f(BL * 0.3)} ${f(topR + CD * 0.02)} ${f(BL * 0.6)} `
        + `${f(withers + CD * 0.1)} ${f(BL - CD * 0.05)} ${f(withers + CD * 0.08)}L${f(BL)} ${f(-CD)}L${f(xr)} ${f(-CD)}Z" fill="${HIGHLIGHT}"/>`;
      out += `<path d="M${f(BL * 0.5)} ${f(-CD * 0.05)}C${f(BL * 0.62)} ${f(CD * 0.12)} ${f(BL * 0.64)} ${f(CD * 0.24)} ${f(BL * 0.6)} ${f(CD * 0.34)}" `
        + `fill="none" stroke="${this.lineColor}" stroke-opacity=".35" stroke-width="1.3" stroke-linecap="round"/>`;
      return out;
    });
  }

  private drawNeck(parent: SVGGElement) {
    const s = this.spec.shape;
    const CD = s.chestDepth, NL = s.neckLength;
    const wb = CD * 0.68, wt = CD * 0.5 * Math.sqrt(s.headSize);
    const p = new PathBuilder()
      .M(-wb * 0.5, CD * 0.34)
      .C(-wb * 0.52, -NL * 0.3, -wt * 0.62, -NL * 0.8, -wt * 0.5, -NL - 2)
      .C(-wt * 0.2, -NL - 7, wt * 0.4, -NL - 7, wt * 0.55, -NL - 2)
      .C(wt * 0.62, -NL * 0.5, wb * 0.62, 0, wb * 0.56, CD * 0.36)
      .Z();
    const chest = this.marking('chest') ?? this.marking('face');
    const saddle = this.marking('saddle');
    const fluffLen = this.fluffLength(1.1);
    if (fluffLen > 0 && s.coat !== 'short') {
      parent.insertAdjacentHTML('beforeend', `<g>${this.fur(p, [2], 5, fluffLen * 1.1, chest ?? this.spec.colors.base)}`
        + `${s.coat === 'curly' ? this.fur(p, [0], 4, fluffLen, this.spec.colors.base) : ''}</g>`);
    }
    this.part(parent, 'neck', p.toString(), this.spec.colors.base, () => {
      let out = '';
      if (saddle) {
        out += `<path d="M${f(-wb * 0.12)} ${f(CD * 0.5)}C${f(-wt * 0.25)} ${f(-NL * 0.3)} ${f(-wt * 0.15)} ${f(-NL * 0.8)} `
          + `${f(-wt * 0.05)} ${f(-NL - 8)}L${f(-wb)} ${f(-NL - 8)}L${f(-wb)} ${f(CD * 0.5)}Z" fill="${saddle}"/>`;
      }
      out += this.spots(2, [-wb * 0.6, -NL - 6, wb * 0.6, CD * 0.3], 5);
      if (chest) {
        out += `<path d="M${f(wb * 0.02)} ${f(CD * 0.5)}C${f(wb * 0.08)} ${f(-NL * 0.35)} ${f(wt * 0.12)} ${f(-NL * 0.85)} `
          + `${f(wt * 0.22)} ${f(-NL - 8)}L${f(wb)} ${f(-NL - 8)}L${f(wb)} ${f(CD * 0.5)}Z" fill="${chest}"/>`;
      }
      // Skin folds on the neck, like the lines in the reference drawing.
      for (const k of [0.25, 0.55]) {
        const y = -NL * k;
        out += `<path d="M${f(-wb * 0.28)} ${f(y + 3)}C${f(-wb * 0.12)} ${f(y - 1)} ${f(wb * 0.06)} ${f(y - 1.5)} ${f(wb * 0.2)} ${f(y + 1)}" `
          + `fill="none" stroke="${this.lineColor}" stroke-opacity=".4" stroke-width="1.3" stroke-linecap="round"/>`;
      }
      out += `<path d="M${f(-wb)} ${f(-NL * 0.1)}C${f(-wb * 0.4)} ${f(-NL * 0.2)} ${f(-wt * 0.3)} ${f(-NL)} ${f(-wt * 0.4)} ${f(-NL - 8)}`
        + `L${f(-wb)} ${f(-NL - 8)}Z" fill="${HIGHLIGHT}"/>`;
      return out;
    });

    if (this.spec.collar) {
      const y = -NL * 0.38;
      const hw = (wb + (wt - wb) * 0.6) * 0.5 + 1.2;
      const collar = this.spec.collar;
      parent.insertAdjacentHTML('beforeend', `
        <path d="M${f(-hw)} ${f(y - 3.6)}L${f(hw)} ${f(y - 1.6)}L${f(hw)} ${f(y + 2.8)}L${f(-hw)} ${f(y + 1)}Z" fill="${collar}"/>
        <path d="M${f(-hw)} ${f(y - 2.2)}L${f(hw)} ${f(y - 0.2)}" stroke="#ffffff" stroke-opacity=".45" stroke-width="0.9"/>
        <circle cx="${f(hw * 0.55)}" cy="${f(y + 4.6)}" r="1.1" fill="none" stroke="#c9a227" stroke-width="0.9"/>
        <circle cx="${f(hw * 0.55)}" cy="${f(y + 7.4)}" r="2.8" fill="#f5c84b"/>
        <path d="M${f(hw * 0.55 - 1.2)} ${f(y + 6.6)}a1.4 1.4 0 0 1 1.6 -0.9" stroke="#fff6cf" stroke-width=".8" fill="none"/>`);
    }
  }

  private drawHead(head: Bone, nx: number, mb: number) {
    const s = this.spec.shape;
    const colors = this.spec.colors;
    const base = colors.base;
    const earColor = this.marking('ears') ?? base;
    const muzzle = this.marking('muzzle');
    const face = this.marking('face');
    const mask = this.marking('mask');
    const jawColor = mask ?? muzzle ?? face ?? this.marking('chest') ?? base;

    // Far ear first: it sits behind the skull.
    const earPivot: Vec = s.ears === 'floppy' || s.ears === 'long' || s.ears === 'curly' ? [-4, -24] : [1, -26];
    const earFar = this.bone('earFar', head, [earPivot[0] + 6, earPivot[1] - 1], earRest(s.ears));
    this.drawEar(earFar.el, 'earFar', earColor, true);

    // Inside of the mouth: redrawn every frame from the jaw's angle (see render).
    this.mouthInside = el('path', {fill: MOUTH_INSIDE});
    head.el.appendChild(this.mouthInside);
    this.jawPivot = [13, mb - 1];
    this.jawFront = [nx - 7, mb + 1];
    this.lipFront = [nx - 5, mb];
    this.lipCorner = [15, mb];

    const jaw = this.bone('jaw', head, this.jawPivot);
    const jawPath = new PathBuilder()
      .M(12, mb - 1).L(nx - 6, mb - 0.5)
      .C(nx - 4, mb + 1, nx - 4.5, mb + 4.5, nx - 8, mb + 5.5)
      .C(nx - 13, mb + 7, 20, mb + 7.5, 14, mb + 6.5)
      .C(10, mb + 5.5, 9, mb + 2, 12, mb - 1)
      .Z();
    const jawGroup = el('g', {transform: `translate(${f(-this.jawPivot[0])} ${f(-this.jawPivot[1])})`});
    jaw.el.appendChild(jawGroup);
    this.part(jawGroup, 'jaw', jawPath.toString(), jawColor, () =>
      `<path d="M10 ${f(mb + 3)}L${f(nx)} ${f(mb + 3)}L${f(nx)} ${f(mb + 9)}L10 ${f(mb + 9)}Z" fill="${SHADOW}"/>`);

    const root: Vec = [nx - 10, mb + 0.5];
    const tongue = this.bone('tongue', jaw, [root[0] - this.jawPivot[0], root[1] - this.jawPivot[1]]);
    tongue.el.innerHTML = `
      <path d="M-6 -1C-2 -1.6 3 -1 4.2 1C5.6 6 4.6 11 1.2 12.2C-2 13.2 -3.6 9 -3.2 5C-3 2 -5 0.2 -6 -1Z" fill="${TONGUE}"/>
      <path d="M0.4 1.5C0.8 5 0.6 8 0 10" fill="none" stroke="${TONGUE_DARK}" stroke-width="1" stroke-linecap="round"/>`;

    // Skull and muzzle in one outline.
    const skull = new PathBuilder()
      .M(-8, 4)
      .C(-14, -4, -12, -26, 2, -30)
      .C(12, -32, 19, -26, 21, -19)
      .C(22, -16, 23, -15, 26, -15)
      .C(nx - 8, -15, nx - 3, -14.5, nx - 1, -13.5)
      .C(nx + 1.5, -12.5, nx + 2, -9, nx + 1, -6.5)
      .C(nx, mb - 3, nx - 1.5, mb, nx - 5, mb)
      .C(nx - 10, mb + 0.5, 20, mb + 0.5, 16, mb + 1)
      .C(12, mb + 5, 8, 9, 2, 9)
      .C(-3, 9, -6, 7, -8, 4)
      .Z();
    const fluffLen = this.fluffLength(0.8);
    if (fluffLen > 0 && s.coat !== 'short') {
      const cheek = face ?? base;
      head.el.insertAdjacentHTML('beforeend', `<g>${this.fur(skull, [8, 9], 3, fluffLen, cheek)}`
        + `${s.coat === 'curly' ? this.fur(skull, [0, 1], 4, fluffLen * 1.2, base) : ''}</g>`);
    }
    const eye: Vec = [14 + 2 * (s.muzzleLength - 1), -15];
    this.part(head.el, 'head', skull.toString(), base, () => {
      let out = this.spots(3, [-12, -30, nx, 8], 5, 0.8);
      if (face) {
        out += `<path d="M-16 -1C-4 1 6 -8 ${f(eye[0] - 2)} ${f(eye[1] + 4.5)}C${f(eye[0] + 3)} ${f(eye[1] + 5)} 19 -19 23 -18`
          + `L${f(nx + 5)} -18L${f(nx + 5)} 14L-16 14Z" fill="${face}"/>`;
      }
      if (muzzle) {
        out += `<path d="M20 -15.5C24 -17.5 ${f(nx)} -17 ${f(nx + 4)} -12L${f(nx + 4)} ${f(mb + 4)}L13 ${f(mb + 4)}`
          + `C13 ${f(mb - 5)} 15 -12 20 -15.5Z" fill="${muzzle}"/>`;
      }
      if (mask) {
        out += `<path d="M19 -15.5C24 -17.5 ${f(nx)} -17 ${f(nx + 4)} -12L${f(nx + 4)} ${f(mb + 4)}L11 ${f(mb + 4)}`
          + `C10 ${f(mb - 5)} 13 -12 19 -15.5Z" fill="${mask}"/>`
          + `<ellipse cx="${f(eye[0])}" cy="${f(eye[1] + 0.5)}" rx="7" ry="6" fill="${mask}"/>`;
      }
      const blaze = this.marking('blaze');
      if (blaze) {
        out += `<path d="M19 -15C17 -22 11 -29 2 -33L9 -34C15 -30 21 -24 24 -16C27 -15 ${f(nx - 2)} -15 ${f(nx - 2)} -14`
          + `L${f(nx - 4)} -13C${f(nx - 9)} -13.4 25 -13.6 19 -15Z" fill="${blaze}"/>`;
      }
      const brows = this.marking('brows');
      if (brows) {
        out += `<ellipse cx="${f(eye[0] - 1)}" cy="${f(eye[1] - 5.5)}" rx="2.8" ry="1.9" fill="${brows}"/>`;
      }
      // Shade under the cheek and on the back of the skull, light on the forehead and the bridge of the nose.
      out += `<path d="M-14 -2C-6 4 6 6 16 ${f(mb + 1)}L16 14L-14 14Z" fill="${SHADOW}"/>`;
      out += `<path d="M-2 -28C8 -31 16 -27 19 -20C12 -24 4 -25 -2 -24Z" fill="${HIGHLIGHT}"/>`;
      out += `<path d="M24 -14.5C${f(nx - 8)} -14.6 ${f(nx - 5)} -14.2 ${f(nx - 3)} -13.4" fill="none" stroke="${HIGHLIGHT}" stroke-width="2" stroke-linecap="round"/>`;
      // Fold lines: over the eye, down the cheek, at the corner of the mouth.
      out += `<path d="M${f(eye[0] - 5)} ${f(eye[1] - 3.5)}C${f(eye[0] - 2)} ${f(eye[1] - 6)} ${f(eye[0] + 2)} ${f(eye[1] - 6)} ${f(eye[0] + 4.5)} ${f(eye[1] - 4)}" `
        + `fill="none" stroke="${this.lineColor}" stroke-opacity=".5" stroke-width="1.1" stroke-linecap="round"/>`;
      out += `<path d="M4 -10C6 -5 6.5 0 5 4" fill="none" stroke="${this.lineColor}" stroke-opacity=".38" stroke-width="1.2" stroke-linecap="round"/>`;
      out += `<path d="M17 ${f(mb + 1)}C14 ${f(mb + 2.6)} 12.5 ${f(mb + 1.6)} 12 ${f(mb - 0.6)}" fill="none" stroke="${this.lineColor}" stroke-opacity=".6" stroke-width="1.1" stroke-linecap="round"/>`;
      return out;
    });

    // Nose, glossy like in the reference.
    head.el.insertAdjacentHTML('beforeend', `
      <path d="M${f(nx - 6)} -14.4C${f(nx - 3)} -15.8 ${f(nx + 1.6)} -14.8 ${f(nx + 2.1)} -11.6C${f(nx + 2.5)} -9 ${f(nx)} -7.9 ${f(nx - 2)} -8.4`
      + `C${f(nx - 4.6)} -9 ${f(nx - 6.6)} -11 ${f(nx - 6)} -14.4Z" fill="${colors.nose}"/>
      <ellipse cx="${f(nx + 0.6)}" cy="-9.6" rx="1.1" ry=".8" fill="#000" fill-opacity=".45"/>
      <path d="M${f(nx - 3.6)} -13.4Q${f(nx - 1)} -14.4 ${f(nx + 0.6)} -12.6" stroke="#fff" stroke-opacity=".85" stroke-width="1.1" fill="none" stroke-linecap="round"/>`);

    // Eye: open, and the happy closed arc, cross-faded.
    const eyeGroup = el('g', {transform: `translate(${f(eye[0])} ${f(eye[1])})`});
    this.eyeOpen = el('g');
    const lightEye = luminance(colors.eye) > 0.3;
    this.eyeOpen.innerHTML = `
      <ellipse rx="3.3" ry="3.6" fill="${lightEye ? colors.eye : colors.eye}"/>
      ${lightEye ? '<circle r="1.7" fill="#14100e"/>' : ''}
      <ellipse rx="3.3" ry="3.6" fill="none" stroke="#1a120c" stroke-width=".9"/>
      <circle cx="1.1" cy="-1.3" r="1.15" fill="#fff"/>
      <circle cx="-1.2" cy="1.4" r=".5" fill="#fff" fill-opacity=".7"/>`;
    this.eyeHappy = el('path', {
      d: 'M-3.6 0.8Q0 -3.6 3.6 0.8', fill: 'none', stroke: '#1a120c', 'stroke-width': '1.6', 'stroke-linecap': 'round',
      opacity: '0',
    });
    eyeGroup.append(this.eyeOpen, this.eyeHappy);
    head.el.appendChild(eyeGroup);

    const earNear = this.bone('earNear', head, earPivot, earRest(s.ears));
    this.drawEar(earNear.el, 'earNear', earColor, false);
  }

  private drawEar(parent: SVGGElement, name: string, color: string, far: boolean) {
    const s = this.spec.shape;
    // Drawn sizes per style, so every style looks right at an ear size of 1.
    const styleScale: Record<string, number> = {floppy: 1.3, long: 1.15, curly: 1.15, pointy: 0.82, bat: 0.72, folded: 1};
    const k = s.earSize * (styleScale[s.ears] ?? 1);
    const inner = mix(color, '#f0b4ad', luminance(color) < 0.25 ? 0.35 : 0.55);
    let shape: PathBuilder;
    let extras = '';
    switch (s.ears) {
      case 'pointy':
        shape = new PathBuilder().M(-8, 3).C(-8, -6, -5, -19, 1, -29).C(4, -24, 9, -10, 9, 3).Z();
        extras = `<path d="M-4 2C-4 -5 -2 -14 1 -21C3 -15 5 -7 5 2Z" fill="${inner}"/>`;
        break;
      case 'bat':
        shape = new PathBuilder().M(-11, 3).C(-16, -10, -11, -28, 0, -29).C(11, -29, 15, -12, 10, 3).Z();
        extras = `<path d="M-5 2C-8 -8 -5 -22 0 -23C5 -22 7 -10 4 2Z" fill="${inner}"/>`;
        break;
      case 'folded':
        shape = new PathBuilder().M(-7, 3).C(-8, -6, -4, -15, 1, -18).C(6, -20, 11, -15, 14, -8)
          .C(11, -9, 8, -8, 7, -5).C(8, -2, 8, 1, 7, 3).Z();
        extras = `<path d="M1 -18C6 -20 11 -15 14 -8C11 -9 8 -8 7 -5C6 -9 4 -13 1 -18Z" fill="${SHADOW}"/>`
          + `<path d="M-3 2C-3 -5 -1 -10 2 -13C4 -9 4 -4 4 2Z" fill="${inner}"/>`;
        break;
      case 'long':
        shape = new PathBuilder().M(-4, -2).C(5, -5, 11, -1, 12, 8).C(13, 20, 11, 32, 5, 35)
          .C(0, 37, -4, 32, -5, 20).C(-6, 9, -7, 1, -4, -2).Z();
        extras = `<path d="M4 2C7 10 8 20 6 30" fill="none" stroke="${this.lineColor}" stroke-opacity=".45" stroke-width="1.2" stroke-linecap="round"/>`
          + `<path d="M-6 -4C-2 10 2 24 4 40L-10 40Z" fill="${SHADOW}"/>`;
        break;
      case 'curly':
        shape = new PathBuilder().M(-5, -2).C(6, -6, 13, 0, 13, 10).C(14, 22, 11, 32, 4, 34)
          .C(-2, 35, -6, 30, -6, 20).C(-7, 9, -8, 1, -5, -2).Z();
        break;
      default:
        shape = new PathBuilder().M(-4, -2).C(4, -5, 11, -2, 12, 5).C(13, 13, 11, 21, 6, 24)
          .C(1, 26, -3, 22, -5, 14).C(-6, 7, -7, 1, -4, -2).Z();
        extras = `<path d="M4 1C7 7 7.5 14 5.5 20" fill="none" stroke="${this.lineColor}" stroke-opacity=".45" stroke-width="1.2" stroke-linecap="round"/>`
          + `<path d="M-6 -4C-2 6 1 16 2 30L-10 30Z" fill="${SHADOW}"/>`;
    }
    const g = el('g', {transform: `scale(${f(k)})`});
    parent.appendChild(g);
    if (s.coat === 'curly' || s.ears === 'curly') {
      g.insertAdjacentHTML('beforeend', this.fur(shape, [0, 1, 2, 3, 4], 3, 4.2, color));
    } else if (s.coat === 'feathered' && (s.ears === 'floppy' || s.ears === 'long')) {
      g.insertAdjacentHTML('beforeend', this.fur(shape, [1, 2], 3, 2.6 * s.fluff, color));
    }
    this.part(g, name, shape.toString(), color, () => extras + this.spots(name === 'earFar' ? 4 : 5, [-8, -28, 14, 36], 3, 0.9), far);
  }

  private drawTail(parent: SVGGElement) {
    const s = this.spec.shape;
    const T = s.tailLength;
    const base = this.spec.colors.base;
    let p: PathBuilder;
    let tip: Vec;
    let fluffSegments: number[] = [];
    switch (s.tail) {
      case 'whip':
        p = new PathBuilder().M(2.5, -3).C(-6, -6, -13 * T, -16 * T, -15 * T, -30 * T)
          .C(-15.5 * T, -33 * T, -12.5 * T, -33 * T, -12 * T, -30 * T).C(-10 * T, -18 * T, -3, -6, 2.5, 3).Z();
        tip = [-14 * T, -31 * T];
        break;
      case 'curl':
        p = new PathBuilder().M(2, -3).C(-4, -14 * T, -2, -28 * T, 10, -31 * T).C(18, -33 * T, 24, -26 * T, 21, -20 * T)
          .C(18, -15 * T, 12, -20 * T, 9, -21 * T).C(4, -21 * T, 5, -12, 5, 0).Z();
        tip = [19, -24 * T];
        fluffSegments = [0, 1];
        break;
      case 'stub':
        p = new PathBuilder().M(3, -4).C(-2, -8, -8, -7, -9, -3).C(-10, 1, -5, 3, 3, 3).Z();
        tip = [-8, -3];
        fluffSegments = [0, 1];
        break;
      case 'saber':
        p = new PathBuilder().M(3, -4).C(-6, 0, -11 * T, 10 * T, -15 * T, 24 * T).C(-17 * T, 30 * T, -11 * T, 33 * T, -8 * T, 29 * T)
          .C(-3 * T, 19 * T, 2, 8, 4, 3).Z();
        tip = [-13 * T, 30 * T];
        fluffSegments = [0, 1];
        break;
      case 'pompom':
        p = new PathBuilder().M(2, -2).C(-3, -8, -6 * T, -16 * T, -7 * T, -26 * T).L(-4.5 * T, -26 * T)
          .C(-3.5 * T, -16 * T, -0.5, -8, 3, 2).Z();
        tip = [-6 * T, -30 * T];
        break;
      default:
        // Otter tail (Labrador); a plume is the same tail with long feathering underneath.
        p = new PathBuilder().M(3, -4.5).C(-8, -6, -22 * T, -4, -34 * T, 2).C(-37 * T, 4, -36 * T, 7, -33 * T, 6.5)
          .C(-22 * T, 3, -10 * T, 5, 3, 4.5).Z();
        tip = [-35 * T, 4];
        fluffSegments = s.tail === 'plume' ? [2] : [];
    }
    const tipColor = this.marking('tailTip');
    const fluffLen = this.fluffLength(s.tail === 'plume' ? 1.5 : 1.1);
    if (fluffSegments.length && fluffLen > 0) {
      parent.insertAdjacentHTML('beforeend', this.fur(p, fluffSegments, s.tail === 'plume' ? 7 : 4, fluffLen, base));
    }
    if (s.tail === 'pompom') {
      parent.insertAdjacentHTML('beforeend', this.fur(new PathBuilder().M(tip[0] - 6, tip[1]).C(tip[0] - 6, tip[1] - 8, tip[0] + 6, tip[1] - 8, tip[0] + 6, tip[1])
        .C(tip[0] + 6, tip[1] + 8, tip[0] - 6, tip[1] + 8, tip[0] - 6, tip[1]).Z(), [0, 1], 5, 4, tipColor ?? base)
        + `<circle cx="${f(tip[0])}" cy="${f(tip[1])}" r="6.5" fill="${tipColor ?? base}"/>`);
    }
    this.part(parent, 'tail', p.toString(), base, () =>
      (tipColor ? `<circle cx="${f(tip[0])}" cy="${f(tip[1])}" r="${f(9 * T)}" fill="${tipColor}"/>` : '')
      + this.spots(6, [-36 * T, -34 * T, 22, 30 * T], 3, 0.7)
      + `<path d="M4 2C-10 4 -24 6 -40 8L-40 20L4 20Z" fill="${SHADOW}"/>`);
  }

  private leg(body: Bone, id: LegId, far: boolean) {
    const m = this.metrics;
    const s = this.spec.shape;
    const CD = s.chestDepth, LT = s.legThickness;
    const hind = id.startsWith('hind');
    const offset: Vec = far ? m.farOffset : [0, 0];
    const pivot: Vec = hind ? [offset[0], offset[1]] : [m.shoulder[0] + offset[0], m.shoulder[1] + offset[1]];
    const a = hind ? m.hindUpper : m.frontUpper;
    const b = hind ? m.hindLower : m.frontLower;
    const upper = this.bone(`${id}Upper`, body, pivot);
    const lower = this.bone(`${id}Lower`, upper, [0, a]);
    const paw = this.bone(`${id}Paw`, lower, [0, b]);
    const base = this.spec.colors.base;
    const socks = this.marking('socks');
    const chest = this.marking('chest');
    const hw = CD * (hind ? 0.12 : 0.105) * LT;
    const fluffLen = this.fluffLength(0.9);

    // Upper segment: a big haunch for the hind leg, a shoulder for the front one.
    let up: PathBuilder;
    if (hind) {
      const wt = CD * 0.36 * LT;
      up = new PathBuilder()
        .M(-wt * 0.9, -CD * 0.12)
        .C(-wt * 1.18, a * 0.35, -hw * 1.7, a * 0.8, -hw, a)
        .C(-hw, a + hw * 1.15, hw, a + hw * 1.15, hw, a)
        .C(hw * 1.4, a * 0.6, wt * 0.95, a * 0.2, wt * 0.72, -CD * 0.12)
        .C(wt * 0.3, -CD * 0.32, -wt * 0.5, -CD * 0.32, -wt * 0.9, -CD * 0.12)
        .Z();
    } else {
      const wt = CD * 0.21 * LT;
      up = new PathBuilder()
        .M(-wt, -CD * 0.06)
        .C(-wt * 1.1, a * 0.4, -hw * 1.2, a * 0.8, -hw, a)
        .C(-hw, a + hw * 1.15, hw, a + hw * 1.15, hw, a)
        .C(hw * 1.15, a * 0.6, wt * 1.05, a * 0.25, wt, -CD * 0.06)
        .C(wt * 0.5, -CD * 0.24, -wt * 0.5, -CD * 0.24, -wt, -CD * 0.06)
        .Z();
    }
    if (fluffLen > 0 && s.coat !== 'short') {
      // Feathering on the back of the legs ("trousers" on the hind legs).
      upper.el.insertAdjacentHTML('beforeend', this.fur(up, hind ? [0] : [0], hind ? 4 : 3, fluffLen * (hind ? 0.9 : 0.8), base));
    }
    this.part(upper.el, `${id}Upper`, up.toString(), base, () =>
      (!hind && chest ? `<ellipse cx="${f(hw * 1.4)}" cy="${f(-CD * 0.1)}" rx="${f(hw * 1.1)}" ry="${f(CD * 0.2)}" fill="${chest}"/>` : '')
      + this.spots(hind ? 7 : 8, [-CD * 0.4, -CD * 0.3, CD * 0.4, a], 3, 0.9)
      + `<path d="M${f(-CD)} ${f(a * 0.2)}C${f(-hw)} ${f(a * 0.4)} ${f(-hw * 0.3)} ${f(a * 0.9)} 0 ${f(a + hw * 2)}L${f(-CD)} ${f(a + hw * 2)}Z" fill="${SHADOW}"/>`
      + (hind ? `<path d="M${f(CD * 0.08)} ${f(-CD * 0.05)}C${f(CD * 0.2)} ${f(a * 0.25)} ${f(CD * 0.14)} ${f(a * 0.55)} ${f(hw * 0.6)} ${f(a * 0.8)}" fill="none" stroke="${this.lineColor}" stroke-opacity=".38" stroke-width="1.3" stroke-linecap="round"/>` : ''),
      far);

    const lw = hw * 0.86;
    const low = new PathBuilder()
      .M(-hw, 0)
      .C(-hw, b * 0.4, -lw, b * 0.8, -lw, b)
      .C(-lw, b + lw * 1.1, lw, b + lw * 1.1, lw, b)
      .C(lw, b * 0.8, hw, b * 0.4, hw, 0)
      .C(hw, -hw * 1.1, -hw, -hw * 1.1, -hw, 0)
      .Z();
    if (fluffLen > 0 && s.coat === 'feathered' && !hind) {
      lower.el.insertAdjacentHTML('beforeend', this.fur(low, [0], 3, fluffLen * 0.8, base));
    }
    if (s.coat === 'curly') {
      lower.el.insertAdjacentHTML('beforeend', this.fur(low, [1, 2], 3, fluffLen * 0.9, base));
    }
    this.part(lower.el, `${id}Lower`, low.toString(), base, () =>
      (socks ? `<rect x="${f(-CD)}" y="${f(b * (hind ? 0.15 : 0.35))}" width="${f(CD * 2)}" height="${f(b + CD)}" fill="${socks}"/>` : '')
      + this.spots(hind ? 9 : 10, [-hw, 0, hw, b], 2, 0.6)
      + `<path d="M${f(-CD)} 0L${f(-hw * 0.3)} 0C${f(-hw * 0.5)} ${f(b * 0.5)} ${f(-lw * 0.4)} ${f(b)} ${f(-lw * 0.2)} ${f(b + lw * 2)}L${f(-CD)} ${f(b + lw * 2)}Z" fill="${SHADOW}"/>`,
      far);

    // Paw: the ankle is its pivot; the pad rests on the ground below it.
    const ph = m.pawHeight;
    const pw = CD * 0.3 * Math.max(0.85, LT);
    const pawPath = new PathBuilder()
      .M(-lw * 1.05, -ph * 0.4)
      .C(-lw * 1.3, ph * 0.5, -lw * 0.9, ph, -lw * 0.2, ph)
      .L(pw * 0.62, ph)
      .C(pw * 0.95, ph, pw, ph * 0.3, pw * 0.75, -ph * 0.05)
      .C(pw * 0.5, -ph * 0.45, lw * 0.6, -ph * 0.6, lw * 0.4, -ph * 0.9)
      .C(0, -ph * 1.2, -lw * 0.8, -ph * 1.1, -lw * 1.05, -ph * 0.4)
      .Z();
    this.part(paw.el, `${id}Paw`, pawPath.toString(), socks ?? base, () =>
      `<path d="M${f(pw * 0.3)} ${f(ph * 0.1)}L${f(pw * 0.36)} ${f(ph * 0.8)}M${f(pw * 0.56)} ${f(ph * 0.1)}L${f(pw * 0.62)} ${f(ph * 0.8)}" `
      + `stroke="${this.lineColor}" stroke-opacity=".45" stroke-width="1" stroke-linecap="round"/>`
      + `<path d="M${f(-pw)} ${f(ph * 0.55)}L${f(pw * 1.2)} ${f(ph * 0.55)}L${f(pw * 1.2)} ${f(ph * 2)}L${f(-pw)} ${f(ph * 2)}Z" fill="${SHADOW}"/>`,
      far);
  }

  /* ------------------------------------------------------------------ posing ------------------------------------ */

  /** Applies a frame: sets every transform and works out where each bone ended up. */
  render(state: RigState) {
    const set = (name: string, rot: number, tx = 0, ty = 0, sx?: number, sy?: number) => {
      const bone = this.bones.get(name)!;
      bone.rot = rot;
      bone.tx = tx;
      bone.ty = ty;
      if (sx !== undefined) bone.sx = sx;
      if (sy !== undefined) bone.sy = sy;
    };
    const root = this.bones.get('root')!;
    root.px = state.x;
    root.py = state.y;
    root.ty = -state.lift * state.scale;
    root.sx = state.scale * state.facing * state.squashX;
    root.sy = state.scale * state.squashY;
    set('body', state.bodyRot, state.bodyX, state.bodyY);
    set('tail', state.tail);
    set('neck', state.neck);
    set('head', state.head);
    set('jaw', state.jaw * 26);
    const tongue = this.bones.get('tongue')!;
    tongue.sy = Math.max(0.001, state.tongue);
    tongue.sx = 0.75 + state.tongue * 0.25;
    set('earFar', state.earFar);
    set('earNear', state.earNear);
    for (const leg of Object.keys(state.legs) as LegId[]) {
      const angles = state.legs[leg];
      set(`${leg}Upper`, angles.upper);
      set(`${leg}Lower`, angles.lower);
      set(`${leg}Paw`, angles.paw);
    }

    for (const bone of this.order) {
      const local = boneMatrix(bone.px + bone.tx, bone.py + bone.ty, bone.restRot + bone.rot, bone.sx, bone.sy);
      bone.world = bone.parent ? multiply(bone.parent.world, local) : local;
      bone.el.setAttribute('transform',
        `translate(${f(bone.px + bone.tx)} ${f(bone.py + bone.ty)}) rotate(${f(bone.restRot + bone.rot)}) scale(${bone.sx.toFixed(4)} ${bone.sy.toFixed(4)})`);
    }

    // The mouth opening follows the jaw.
    const angle = state.jaw * 26 * DEG;
    const [jx, jy] = this.jawPivot;
    const rotate = ([x, y]: Vec): Vec => [jx + (x - jx) * Math.cos(angle) - (y - jy) * Math.sin(angle),
      jy + (x - jx) * Math.sin(angle) + (y - jy) * Math.cos(angle)];
    const front = rotate(this.jawFront);
    const corner = this.lipCorner;
    this.mouthInside.setAttribute('d', state.jaw < 0.02 ? '' :
      `M${f(corner[0])} ${f(corner[1] - 0.5)}L${f(this.lipFront[0])} ${f(this.lipFront[1] - 0.5)}`
      + `Q${f(this.lipFront[0] + 1)} ${f((this.lipFront[1] + front[1]) / 2)} ${f(front[0] + 1)} ${f(front[1])}L${f(jx - 1)} ${f(jy + 2)}Z`);

    this.eyeOpen.setAttribute('transform', `scale(1 ${clamp(state.eyes, 0.06, 1).toFixed(3)})`);
    this.eyeOpen.setAttribute('opacity', (1 - state.happy).toFixed(3));
    this.eyeHappy.setAttribute('opacity', state.happy.toFixed(3));
  }

  /** Where the mouth is, in stage pixels (after the last render). */
  mouthPoint(): Vec {
    return apply(this.bones.get('head')!.world, this.metrics.mouth);
  }

  /**
   * The tilt of the head on the stage, in degrees, as seen by the dog: 0 is level whichever way it faces, so a
   * mirrored drawing turned by this angle lines up with the head.
   */
  headAngle(): number {
    const m = this.bones.get('head')!.world;
    const sign = Math.sign(m[0] * m[3] - m[1] * m[2]) || 1;
    return sign < 0 ? matAngle([-m[0], -m[1], m[2], m[3], m[4], m[5]]) : matAngle(m);
  }

  /** A point in the body frame, in stage pixels. */
  bodyPoint(p: Vec): Vec {
    return apply(this.bones.get('body')!.world, p);
  }
}

function tailRest(style: string): number {
  switch (style) {
    case 'otter': return 22;
    case 'plume': return 14;
    case 'stub': return 10;
    default: return 0;
  }
}

function earRest(style: string): number {
  switch (style) {
    case 'pointy': return -10;
    case 'bat': return -6;
    case 'folded': return -6;
    default: return 8;
  }
}
