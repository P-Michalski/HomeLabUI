import {DogSpec} from './companion';
import {MarkingId} from './breeds';
import {FrontAnchors, findAccessory, SideAnchors} from './accessories';
import {DogStyleId, STYLE_FILTERS} from './styles';

/** What a dog drawing offers the animation, whichever style draws it (2D illustration or 3D model). */
export interface DogView {
  /** The dog; put it in any <svg>. */
  readonly root: SVGGElement;
  readonly metrics: RigMetrics;
  render(state: RigState): void;
  /** Where the mouth is, in stage pixels (after the last render). */
  mouthPoint(): Vec;
  /** Tilt of the head on the stage as the dog sees it, in degrees. */
  headAngle(): number;
  /** A point in the body frame, in stage pixels. */
  bodyPoint(p: Vec): Vec;
}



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
  /** The middle of the body, where the dog turns round: the root sits there, the hips are this far behind. */
  centerX: number;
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

export class DogRig implements DogView {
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

  /** How the drawing looks. */
  readonly style: DogStyleId;
  private shadowFill = SHADOW;
  private outlines: Map<string, PathBuilder> = new Map();

  constructor(spec: DogSpec, style: DogStyleId = 'sticker') {
    this.spec = spec;
    this.style = style;
    if (style === 'sketch') this.shadowFill = 'url(#__uid__-hatch)';
    // Cartoon: one hard shadow tone instead of a soft one.
    if (style === 'toon') this.shadowFill = 'rgba(40,16,48,0.34)';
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
      centerX: BL * 0.45,
      height: hipHeight + CD * 0.42 + s.neckLength * 0.9 + 30 * headScale,
      length: BL + CD * 0.8 + 30 * headScale,
      earStyle: s.ears,
    };
    this.lineColor = luminance(spec.colors.base) < 0.22
      ? mix(spec.colors.base, '#ffffff', 0.22)
      : shade(spec.colors.base, -0.42);

    this.shadowFill = this.shadowFill.replace('__uid__', this.uid);
    this.root = el('g', {class: 'dog'});
    this.defs = el('defs');
    this.root.appendChild(this.defs);
    this.defs.innerHTML = `
      <filter id="${this.uid}-outline" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
        <feMorphology in="SourceAlpha" operator="dilate" radius="2.4" result="grown"/>
        <feFlood flood-color="#ffffff"/>
        <feComposite in2="grown" operator="in" result="outline"/>
        <feMerge><feMergeNode in="outline"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <filter id="${this.uid}-detailed" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
        <feMorphology in="SourceAlpha" operator="dilate" radius="0.9" result="line"/>
        <feFlood flood-color="${shade(spec.colors.base, -0.6)}" flood-opacity=".85"/><feComposite in2="line" operator="in" result="ink"/>
        <feMorphology in="SourceAlpha" operator="dilate" radius="2.4" result="grown"/>
        <feFlood flood-color="#ffffff" flood-opacity=".9"/><feComposite in2="grown" operator="in" result="outline"/>
        <feGaussianBlur in="SourceAlpha" stdDeviation="2.5" result="blur"/><feOffset dy="2" result="drop"/>
        <feFlood flood-color="#000" flood-opacity=".18"/><feComposite in2="drop" operator="in" result="shadow"/>
        <feMerge><feMergeNode in="shadow"/><feMergeNode in="outline"/><feMergeNode in="ink"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      ${STYLE_FILTERS.replace(/id="ci-style-/g, `id="${this.uid}-style-`)}
      <pattern id="${this.uid}-hatch" patternUnits="userSpaceOnUse" width="3.2" height="3.2" patternTransform="rotate(35)">
        <rect width="3.2" height="3.2" fill="rgba(60,50,40,0.05)"/><path d="M0 0V3.2" stroke="#3a3a3a" stroke-opacity=".38" stroke-width=".9"/>
      </pattern>
      <linearGradient id="${this.uid}-vshade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fffbe8" stop-opacity=".28"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/>
        <stop offset="1" stop-color="#2a1408" stop-opacity=".28"/>
      </linearGradient>
      <radialGradient id="${this.uid}-round" cx=".42" cy=".36" r=".72">
        <stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#1a0a04" stop-opacity=".38"/>
      </radialGradient>
      <radialGradient id="${this.uid}-shine" cx=".38" cy=".22" r=".35">
        <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </radialGradient>
      <filter id="${this.uid}-clay" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
        <feGaussianBlur in="SourceAlpha" stdDeviation="2.2" result="bump"/>
        <feSpecularLighting in="bump" surfaceScale="3.5" specularConstant=".75" specularExponent="16" lighting-color="#ffffff" result="spec">
          <feDistantLight azimuth="235" elevation="48"/>
        </feSpecularLighting>
        <feComposite in="spec" in2="SourceAlpha" operator="in" result="shine"/>
        <feComposite in="SourceGraphic" in2="shine" operator="arithmetic" k2="1" k3=".5" result="lit"/>
        <feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="soft"/><feOffset in="soft" dx="1.5" dy="3" result="drop"/>
        <feFlood flood-color="#000" flood-opacity=".22"/><feComposite in2="drop" operator="in" result="shadow"/>
        <feMerge><feMergeNode in="shadow"/><feMergeNode in="lit"/></feMerge>
      </filter>
      <filter id="${this.uid}-ink" x="-15%" y="-15%" width="130%" height="130%">
        <feMorphology in="SourceAlpha" operator="dilate" radius="1.6" result="grown"/>
        <feFlood flood-color="#141018"/><feComposite in2="grown" operator="in" result="ink"/>
        <feMerge><feMergeNode in="ink"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <filter id="${this.uid}-facets" x="-15%" y="-15%" width="130%" height="130%">
        <feMorphology in="SourceAlpha" operator="dilate" radius="1.2" result="grown"/>
        <feFlood flood-color="#2a0b05" flood-opacity=".85"/><feComposite in2="grown" operator="in" result="edge"/>
        <feMerge><feMergeNode in="edge"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <radialGradient id="${this.uid}-gloss" cx=".35" cy=".25" r=".6">
        <stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${this.uid}-sable" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${spec.pattern?.color ?? '#000'}" stop-opacity=".92"/>
        <stop offset="${f(0.35 * (spec.pattern?.size ?? 1))}" stop-color="${spec.pattern?.color ?? '#000'}" stop-opacity=".55"/>
        <stop offset="${f(Math.min(0.95, 0.7 * (spec.pattern?.size ?? 1)))}" stop-color="${spec.pattern?.color ?? '#000'}" stop-opacity="0"/>
      </linearGradient>`;
    PathBuilder.capture = this.outlines;
    this.build(nx, mb);
    this.noseX = nx;
    this.mouthBottom = mb;
    this.front = el('g', {class: 'dog-front', filter: `url(#${this.uid}-outline)`, display: 'none'});
    this.root.appendChild(this.front);
    this.buildFront();
    PathBuilder.capture = null;
    const filters: Partial<Record<DogStyleId, string>> = {
      detailed: 'detailed', sketch: 'style-sketch', watercolor: 'style-watercolor', clay: 'clay', toon: 'ink',
      lowpoly: 'facets', pixel: 'style-pixel',
    };
    const filter = `${this.uid}-${filters[style] ?? 'outline'}`;
    this.bones.get('root')!.el.setAttribute('filter', `url(#${filter})`);
    this.front.setAttribute('filter', `url(#${filter})`);
  }

  private noseX = 0;
  private mouthBottom = 0;

  /** The dog seen from the front, shown halfway through turning round. */
  private front!: SVGGElement;
  private frontHead!: SVGGElement;
  private frontEyes: SVGGElement[] = [];
  private frontHappy: SVGPathElement[] = [];
  private frontTongue!: SVGGElement;
  private frontMouth!: SVGEllipseElement;
  private frontFace!: SVGGElement;
  private frontRear!: SVGGElement;
  private farEye!: SVGGElement;

  private buildFront() {
    const s = this.spec.shape;
    const m = this.metrics;
    const c = this.spec.colors;
    const CD = s.chestDepth, LL = s.legLength, LT = s.legThickness;
    const base = c.base;
    const socks = this.marking('socks');
    const chest = this.marking('chest');
    const headColor = this.marking('head') ?? base;
    const g = this.front;

    // Hind legs peek out behind the chest; front legs stand in front of it.
    const leg = (x: number, top: number, hw: number, far: boolean) => {
      const d = new PathBuilder().M(x - hw, top).C(x - hw, top * 0.5, x - hw * 0.9, -m.pawHeight, x - hw * 0.9, -m.pawHeight * 0.6)
        .L(x + hw * 0.9, -m.pawHeight * 0.6).C(x + hw * 0.9, -m.pawHeight, x + hw, top * 0.5, x + hw, top).Z();
      const sockTop = -LL * 0.55 * this.size('socks');
      this.part(g, `f-leg${x.toFixed(0)}`, d.toString(), base, () =>
        (socks ? `<rect x="${f(x - hw * 2)}" y="${f(sockTop)}" width="${f(hw * 4)}" height="${f(-sockTop + 4)}" fill="${socks}"/>` : '')
        + `<rect x="${f(x + hw * 0.25)}" y="${f(top)}" width="${f(hw)}" height="${f(-top)}" fill="${this.shadowFill}"/>`, far);
      g.insertAdjacentHTML('beforeend', `<ellipse cx="${f(x)}" cy="${f(-m.pawHeight * 0.45)}" rx="${f(hw * 1.35)}" ry="${f(m.pawHeight * 0.75)}" fill="${socks ?? base}"/>`
        + (far ? `<ellipse cx="${f(x)}" cy="${f(-m.pawHeight * 0.45)}" rx="${f(hw * 1.35)}" ry="${f(m.pawHeight * 0.75)}" fill="${FAR_SHADE}"/>` : '')
        + `<path d="M${f(x - hw * 0.35)} ${f(-m.pawHeight * 0.8)}L${f(x - hw * 0.35)} 0M${f(x + hw * 0.35)} ${f(-m.pawHeight * 0.8)}L${f(x + hw * 0.35)} 0" stroke="${this.lineColor}" stroke-opacity=".45" stroke-width=".9"/>`);
    };
    const hindHw = CD * 0.13 * LT, frontHw = CD * 0.105 * LT;
    const cy = -(LL + CD * 0.42);
    // The body behind the chest, seen end-on: haunches a little wider than the chest, in shade.
    const rear = `M${f(-CD * 0.5)} ${f(cy - CD * 0.05)}C${f(-CD * 0.52)} ${f(cy - CD * 0.55)} ${f(CD * 0.52)} ${f(cy - CD * 0.55)} ${f(CD * 0.5)} ${f(cy - CD * 0.05)}`
      + `C${f(CD * 0.5)} ${f(cy + CD * 0.45)} ${f(-CD * 0.5)} ${f(cy + CD * 0.45)} ${f(-CD * 0.5)} ${f(cy - CD * 0.05)}Z`;
    this.frontRear = this.part(g, 'f-rear', rear, base, () => this.spots(23, [-CD * 0.6, cy - CD * 0.6, CD * 0.6, cy + CD * 0.5], 7), true);
    leg(-CD * 0.33, cy + CD * 0.25, hindHw, true);
    leg(CD * 0.33, cy + CD * 0.25, hindHw, true);

    // Chest.
    const chestPath = new PathBuilder().M(-CD * 0.4, cy).C(-CD * 0.42, cy - CD * 0.55, CD * 0.42, cy - CD * 0.55, CD * 0.4, cy)
      .C(CD * 0.38, cy + CD * 0.5, -CD * 0.38, cy + CD * 0.5, -CD * 0.4, cy).Z();
    if (s.coat !== 'short' && this.fluffLength(1) > 0) g.insertAdjacentHTML('beforeend', this.fur(chestPath, [1], 7, this.fluffLength(1.1), chest ?? base));
    this.part(g, 'f-chest', chestPath.toString(), base, () =>
      this.spots(21, [-CD * 0.5, cy - CD * 0.5, CD * 0.5, cy + CD * 0.5], 7)
      + (chest ? `<ellipse cx="0" cy="${f(cy + CD * 0.05)}" rx="${f(CD * 0.26 * this.size('chest'))}" ry="${f(CD * 0.4 * this.size('chest'))}" fill="${chest}"/>` : '')
      + `<path d="M${f(-CD)} ${f(cy + CD * 0.2)}L${f(CD)} ${f(cy + CD * 0.2)}L${f(CD)} ${f(cy + CD)}L${f(-CD)} ${f(cy + CD)}Z" fill="${this.shadowFill}"/>`);
    leg(-CD * 0.22, cy + CD * 0.1, frontHw, false);
    leg(CD * 0.22, cy + CD * 0.1, frontHw, false);

    // Neck and head.
    const hs = m.headScale;
    const headY = -(m.hipHeight + CD * 0.42 + s.neckLength * 0.7 + 8 * hs);
    const neckTop = headY + 8 * hs, neckBottom = cy - CD * 0.3;
    const nb = CD * 0.32, nt = CD * 0.24;
    const neck = `M${f(-nb)} ${f(neckBottom)}L${f(-nt)} ${f(neckTop)}L${f(nt)} ${f(neckTop)}L${f(nb)} ${f(neckBottom)}Z`;
    this.part(g, 'f-neck', neck, base, () =>
      (chest ? `<path d="M${f(-nb * 0.6)} ${f(neckBottom + 2)}L${f(-nt * 0.5)} ${f(neckTop)}L${f(nt * 0.5)} ${f(neckTop)}L${f(nb * 0.6)} ${f(neckBottom + 2)}Z" fill="${chest}"/>` : ''));
    const collarY = neckBottom + (neckTop - neckBottom) * 0.45;
    const collarHalf = nb - (nb - nt) * 0.45 + 1;
    const color = this.spec.collar;
    if (color && this.spec.neckwear === 'collar') {
      g.insertAdjacentHTML('beforeend', `<rect x="${f(-collarHalf)}" y="${f(collarY - 2.4)}" width="${f(collarHalf * 2)}" height="4.6" rx="1.5" fill="${color}"/>`
        + (this.spec.tag ? `<circle cx="0" cy="${f(collarY + 5)}" r="2.8" fill="#f5c84b"/>` : ''));
    } else if (color && this.spec.neckwear === 'bandana') {
      g.insertAdjacentHTML('beforeend', `<path d="M${f(-collarHalf - 1)} ${f(collarY - 2)}L${f(collarHalf + 1)} ${f(collarY - 2)}L0 ${f(collarY + 14)}Z" fill="${color}"/>`);
    } else if (color && this.spec.neckwear === 'bowtie') {
      g.insertAdjacentHTML('beforeend', `<g transform="translate(0 ${f(collarY + 2)})"><path d="M0 0L-7 -4.5L-7 4.5ZM0 0L7 -4.5L7 4.5Z" fill="${color}"/><circle r="2" fill="${shade(color, -0.3)}"/></g>`);
    }
    const neckGear = findAccessory(this.spec.gear.neck);
    if (neckGear) g.insertAdjacentHTML('beforeend', neckGear.front(this.frontAnchors(collarY, collarHalf)));

    this.frontHead = el('g', {transform: `translate(0 ${f(headY)}) scale(${f(hs)})`});
    g.appendChild(this.frontHead);
    this.drawFrontHead(this.frontHead, headColor, collarY, collarHalf);
  }

  private frontAnchors(chestY = 0, chestHalf = 10): FrontAnchors {
    return {eyeX: 7, eyeY: -4, top: 15, halfWidth: 14, chestY, chestHalf};
  }

  private drawFrontHead(h: SVGGElement, headColor: string, collarY: number, collarHalf: number) {
    const s = this.spec.shape;
    const c = this.spec.colors;
    const earColor = this.marking('ears') ?? c.base;
    const earTips = this.marking('earTips');
    const k = s.earSize;
    const ear = (side: number) => {
      let d: string;
      let tip: Vec;
      switch (s.ears) {
        case 'pointy': d = 'M-5 0C-6 -8 -4 -18 2 -26C6 -18 7 -8 6 0Z'; tip = [2, -24]; break;
        case 'bat': d = 'M-7 0C-11 -10 -8 -24 1 -25C9 -24 11 -10 7 0Z'; tip = [1, -23]; break;
        case 'folded': d = 'M-5 0C-6 -8 -3 -14 2 -16C6 -16 9 -12 10 -7C7 -8 5 -7 5 -4L5 0Z'; tip = [9, -8]; break;
        case 'rose': d = 'M-3 0C-1 -6 5 -8 10 -6C8 -3 7 0 6 3Z'; tip = [9, -6]; break;
        case 'long': case 'curly': d = 'M-3 -2C3 -4 8 0 8 10C8 22 6 32 1 33C-4 33 -6 24 -5 12C-5 4 -6 0 -3 -2Z'; tip = [1, 31]; break;
        default: d = 'M-3 -2C3 -4 9 0 9 8C9 15 6 21 2 22C-2 22 -5 16 -5 9C-5 3 -6 0 -3 -2Z'; tip = [2, 20];
      }
      const erect = ['pointy', 'bat', 'folded'].includes(s.ears);
      const x = side * (erect ? 9 : 13), y = erect ? -10 : -11;
      const g = el('g', {transform: `translate(${x} ${y}) scale(${f(side * k)} ${f(k)}) rotate(${erect ? 12 : 8})`});
      h.appendChild(g);
      if (s.coat === 'curly' || s.ears === 'curly') g.insertAdjacentHTML('beforeend', `<path d="${d}" fill="${earColor}" stroke="${earColor}" stroke-width="5" stroke-linejoin="round"/>`);
      this.part(g, `f-ear${side}`, d, earColor, () =>
        (erect ? `<path d="${d}" fill="${mix(earColor, '#f0b4ad', 0.5)}" transform="translate(1 0) scale(0.6)"/>` : `<path d="${d}" fill="${this.shadowFill}" transform="translate(${side > 0 ? 3 : -3} 0)"/>`)
        + (earTips ? `<circle cx="${tip[0]}" cy="${tip[1]}" r="${f(10 * this.size('earTips'))}" fill="${earTips}"/>` : ''));
    };
    // Floppy ears hang beside the head, erect ones stand behind its top.
    const erectEars = ['pointy', 'bat', 'folded'].includes(s.ears);
    if (erectEars) {
      ear(-1);
      ear(1);
    }
    const muzzleW = 8.5 + s.muzzleDepth * 1.5, muzzleY = 6 - (1 - s.muzzleLength) * 1.2;
    const skull = 'M-14 -2C-15 -12 -8 -17 0 -17C8 -17 15 -12 14 -2C14 6 9 13 0 14C-9 13 -14 6 -14 -2Z';
    const face = this.marking('face'), muzzle = this.marking('muzzle'), mask = this.marking('mask'), blaze = this.marking('blaze');
    const brows = this.marking('brows'), eyePatch = this.marking('eyePatch');
    this.part(h, 'f-head', skull, headColor, () => {
      let out = this.spots(22, [-15, -17, 15, 14], 5, 0.8);
      if (eyePatch) out += `<path d="${blob(7, -4, 6.5 * this.size('eyePatch'), seededRandom(this.spec.seed + 5), 8, 0.3)}" fill="${eyePatch}"/>`;
      if (face) out += `<path d="M-16 -3C-10 0 -6 -1 -3 -6L3 -6C6 -1 10 0 16 -3L16 16L-16 16Z" fill="${face}"/>`;
      if (blaze) out += `<path d="M-2.4 2L-1.6 -17L1.6 -17L2.4 2Z" fill="${blaze}" transform="scale(${f(this.size('blaze'))} 1)"/>`;
      if (mask) out += `<ellipse cx="-7" cy="-4" rx="${f(5.5 * this.size('mask'))}" ry="${f(5 * this.size('mask'))}" fill="${mask}"/><ellipse cx="7" cy="-4" rx="${f(5.5 * this.size('mask'))}" ry="${f(5 * this.size('mask'))}" fill="${mask}"/>`;
      if (brows) out += `<ellipse cx="-6.5" cy="-9.5" rx="2.4" ry="1.6" fill="${brows}"/><ellipse cx="6.5" cy="-9.5" rx="2.4" ry="1.6" fill="${brows}"/>`;
      out += `<path d="M-15 4C-9 12 9 12 15 4L15 16L-15 16Z" fill="${this.shadowFill}"/><path d="M-9 -15C-4 -17 4 -17 9 -15C4 -13.5 -4 -13.5 -9 -15Z" fill="${HIGHLIGHT}"/>`;
      return out;
    });
    if (!erectEars) {
      ear(-1);
      ear(1);
    }
    // Everything on the face turns with the head in a three-quarter view.
    const faceGroup = el('g');
    h.appendChild(faceGroup);
    this.frontFace = faceGroup;
    // Muzzle seen head-on, nose on top of it, mouth below.
    this.frontMouth = el('ellipse', {cx: 0, cy: f(muzzleY + 6), rx: 4, ry: 0, fill: MOUTH_INSIDE});
    faceGroup.appendChild(this.frontMouth);
    this.frontTongue = el('g', {transform: `translate(0 ${f(muzzleY + 5)})`});
    this.frontTongue.innerHTML = `<path d="M-3 0L3 0C3.5 4 2.5 8 0 8.5C-2.5 8 -3.5 4 -3 0Z" fill="${TONGUE}"/><path d="M0 1L0 6" stroke="${TONGUE_DARK}" stroke-width=".8"/>`;
    faceGroup.appendChild(this.frontTongue);
    const muzzleColor = mask ?? muzzle ?? face ?? headColor;
    this.part(faceGroup, 'f-muzzle', `M${-muzzleW} ${muzzleY}C${-muzzleW} ${muzzleY - 7} ${muzzleW} ${muzzleY - 7} ${muzzleW} ${muzzleY}C${muzzleW} ${muzzleY + 6} ${-muzzleW} ${muzzleY + 6} ${-muzzleW} ${muzzleY}Z`,
      muzzleColor, () => `<path d="M-12 ${f(muzzleY + 2)}L12 ${f(muzzleY + 2)}L12 ${f(muzzleY + 9)}L-12 ${f(muzzleY + 9)}Z" fill="${this.shadowFill}"/>`);
    if (s.beard > 0.05) {
      const L = 8 * s.beard;
      const beardColor = face ?? muzzle ?? headColor;
      const beard = new PathBuilder().M(-muzzleW + 1, muzzleY + 2).C(-muzzleW, muzzleY + 4 + L, muzzleW, muzzleY + 4 + L, muzzleW - 1, muzzleY + 2).Z();
      faceGroup.insertAdjacentHTML('beforeend', this.furFixed(beard, [0], 6, 2.4 * s.beard, beardColor) + `<path d="${beard}" fill="${beardColor}"/>`);
    }
    const ns = s.noseSize;
    faceGroup.insertAdjacentHTML('beforeend', `<g transform="translate(0 ${f(muzzleY - 2.5)}) scale(${f(ns)})">
      <path d="M-4.2 -1.6C-4.2 -3.4 4.2 -3.4 4.2 -1.6C4.2 1 1.6 2.6 0 2.6C-1.6 2.6 -4.2 1 -4.2 -1.6Z" fill="${c.nose}"/>
      <ellipse cx="-1.6" cy="0" rx=".9" ry=".6" fill="#000" fill-opacity=".5"/><ellipse cx="1.6" cy="0" rx=".9" ry=".6" fill="#000" fill-opacity=".5"/>
      <path d="M-2 -2.2Q0 -3 2 -2.2" stroke="#fff" stroke-opacity=".8" stroke-width=".9" fill="none" stroke-linecap="round"/></g>
      <path d="M0 ${f(muzzleY + 0.2)}L0 ${f(muzzleY + 2.4)}M-3.4 ${f(muzzleY + 3.4)}Q-1.6 ${f(muzzleY + 4.4)} 0 ${f(muzzleY + 2.4)}Q1.6 ${f(muzzleY + 4.4)} 3.4 ${f(muzzleY + 3.4)}"
        stroke="${this.lineColor}" stroke-opacity=".8" stroke-width="1" fill="none" stroke-linecap="round"/>`);
    // Eyes.
    const lightEye = luminance(c.eye) > 0.3;
    for (const side of [-1, 1]) {
      const g = el('g', {transform: `translate(${side * 7} -4) scale(${f(s.eyeSize)})`});
      const open = el('g');
      open.innerHTML = `<ellipse rx="3" ry="3.4" fill="${c.eye}"/>${lightEye ? '<circle r="1.6" fill="#14100e"/>' : ''}
        <ellipse rx="3" ry="3.4" fill="none" stroke="#1a120c" stroke-width=".9"/><circle cx="1" cy="-1.2" r="1.05" fill="#fff"/>`;
      const happy = el('path', {d: 'M-3.2 0.8Q0 -3.2 3.2 0.8', fill: 'none', stroke: '#1a120c', 'stroke-width': '1.5', 'stroke-linecap': 'round', opacity: '0'});
      g.append(open, happy);
      faceGroup.appendChild(g);
      this.frontEyes.push(open);
      this.frontHappy.push(happy);
    }
    if (s.brows > 0.05) {
      const browColor = this.marking('brows') ?? mix(headColor, '#ffffff', luminance(headColor) < 0.3 ? 0.3 : 0.15);
      for (const side of [-1, 1]) {
        const brow = new PathBuilder().M(side * 3, -8).C(side * 5, -11 - 2 * s.brows, side * 10, -11 - 2 * s.brows, side * 12, -8).C(side * 8, -9, side * 5, -8.6, side * 3, -8).Z();
        faceGroup.insertAdjacentHTML('beforeend', `<path d="${brow}" fill="${browColor}"/>`);
      }
    }
    const anchors = this.frontAnchors(collarY, collarHalf);
    const eyeGear = findAccessory(this.spec.gear.eyes);
    if (eyeGear) faceGroup.insertAdjacentHTML('beforeend', eyeGear.front(anchors));
    const headGear = findAccessory(this.spec.gear.head);
    if (headGear) h.insertAdjacentHTML('beforeend', headGear.front(anchors));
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
      + `<g clip-path="url(#${id}-clip)">${extras(`url(#${id}-clip)`)}${this.styleExtras(d)}${far ? `<path d="${d}" fill="${FAR_SHADE}"/>` : ''}</g>`;
    parent.appendChild(g);
    return g;
  }

  /** What a style adds on top of every part, clipped to it. */
  private styleExtras(d: string): string {
    switch (this.style) {
      case 'detailed':
        // Soft light from above, a glossy spot, and fur texture along the edges.
        return `<path d="${d}" fill="url(#${this.uid}-vshade)"/><path d="${d}" fill="url(#${this.uid}-gloss)"/>`
          + `<path d="${d}" fill="none" stroke="${this.lineColor}" stroke-opacity=".38" stroke-width="2.4" stroke-dasharray="0.6 1.7" stroke-linecap="round"/>`
          + `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="5" stroke-dasharray="0.4 3.1" stroke-linecap="round"/>`;
      case 'sketch':
        return `<path d="${d}" fill="none" stroke="#2b2b2b" stroke-opacity=".25" stroke-width="1.4" stroke-dasharray="3 2 6 1.5"/>`;
      case 'watercolor':
        return `<path d="${d}" fill="none" stroke="${this.lineColor}" stroke-opacity=".18" stroke-width="4"/>`;
      case 'clay':
        // Every part darkens towards its edges and catches a soft highlight: it reads as a rounded solid.
        return `<path d="${d}" fill="url(#${this.uid}-round)"/><path d="${d}" fill="url(#${this.uid}-shine)"/>`;
      case 'lowpoly':
        return this.facets(d);
      case 'toon':
        return `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-dasharray="8 40" stroke-linecap="round"/>`;
      default:
        return '';
    }
  }

  /**
   * Low-poly: the part is split into triangles, each lit as a flat facet turned a little its own way, with a
   * thin dark edge, like the faceted HomeLab UI logo. Built once per part.
   */
  private facets(d: string): string {
    const outline = this.outlines.get(d);
    if (!outline) return '';
    const pts = outline.points(3);
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    const cell = Math.max(5, Math.min(w, h) / 2.2);
    const cols = Math.max(1, Math.round(w / cell)), rows = Math.max(1, Math.round(h / cell));
    const random = seededRandom(this.spec.seed + Math.round(x0 * 13 + y0 * 7 + w));
    const grid: Vec[][] = [];
    for (let j = 0; j <= rows; j++) {
      grid.push([]);
      for (let i = 0; i <= cols; i++) {
        const edge = i === 0 || j === 0 || i === cols || j === rows;
        const jitter = edge ? 0 : 0.32;
        grid[j].push([x0 + (i + (random() - 0.5) * jitter) * (w / cols), y0 + (j + (random() - 0.5) * jitter) * (h / rows)]);
      }
    }
    let out = '';
    const tri = (a: Vec, b: Vec, c: Vec) => {
      // A facet facing up-left is lit, one facing down-right is in shade.
      const cy = (a[1] + b[1] + c[1]) / 3, cx = (a[0] + b[0] + c[0]) / 3;
      const slope = ((y0 + h / 2 - cy) / h) * 0.9 + ((x0 + w / 2 - cx) / w) * 0.4 + (random() - 0.5) * 0.7;
      const fill = slope > 0 ? `rgba(255,246,214,${(slope * 0.3).toFixed(3)})` : `rgba(40,10,4,${(-slope * 0.32).toFixed(3)})`;
      out += `<path d="M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}L${f(c[0])} ${f(c[1])}Z" fill="${fill}" stroke="#2a0b05" stroke-opacity=".22" stroke-width=".55" stroke-linejoin="round"/>`;
    };
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], e = grid[j + 1][i];
        if ((i + j) % 2) {
          tri(a, b, c);
          tri(a, c, e);
        } else {
          tri(a, b, e);
          tri(b, c, e);
        }
      }
    }
    return out;
  }

  private marking(id: MarkingId): string | undefined {
    return this.spec.colors.markings[id];
  }

  /** Size of a marking as chosen (1 is the coat's own). */
  private size(id: MarkingId): number {
    return this.spec.markingSizes[id] ?? 1;
  }

  /**
   * The coat pattern on one part, clipped to it by the caller. `box` is the part's extent in its own frame (its
   * top is the dog's back), `count` the dots a Dalmatian would have there.
   */
  private spots(seedOffset: number, box: [number, number, number, number], count: number, scale = 1): string {
    const pattern = this.spec.pattern;
    if (!pattern) return '';
    const random = seededRandom(this.spec.seed + seedOffset * 7919 + pattern.type.length * 131);
    const [x0, y0, x1, y1] = box;
    const w = x1 - x0, h = y1 - y0;
    const {color, density} = pattern;
    const size = pattern.size * scale;
    const point = () => [x0 + random() * w, y0 + random() * h] as const;
    let out = '';
    switch (pattern.type) {
      case 'dots': {
        const n = Math.max(1, Math.round(count * density / Math.max(0.6, size)));
        for (let i = 0; i < n; i++) {
          const [cx, cy] = point();
          const r = (1.6 + random() * 1.8) * size;
          out += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(r * (1 + random() * 0.5))}" ry="${f(r)}" `
            + `transform="rotate(${f(random() * 180)} ${f(cx)} ${f(cy)})" fill="${color}"/>`;
        }
        break;
      }
      case 'patches':
      case 'merle': {
        const merle = pattern.type === 'merle';
        const n = Math.max(1, Math.round((merle ? count * 0.7 : count * 0.22) * density / Math.max(0.6, size)));
        for (let i = 0; i < n; i++) {
          const [cx, cy] = point();
          const r = (merle ? 2.5 + random() * 4 : 7 + random() * 7) * size;
          const tone = merle && random() < 0.4 ? mix(color, this.spec.colors.base, 0.45) : color;
          out += `<path d="${blob(cx, cy, r, random, merle ? 9 : 7, merle ? 0.45 : 0.25)}" fill="${tone}"/>`;
        }
        break;
      }
      case 'ticked': {
        const n = Math.round(w * h / 22 * density);
        for (let i = 0; i < n; i++) {
          const [cx, cy] = point();
          out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f((0.45 + random() * 0.55) * size)}" fill="${color}" fill-opacity=".85"/>`;
        }
        break;
      }
      case 'brindle':
      case 'tabby': {
        const tabby = pattern.type === 'tabby';
        const gap = (tabby ? 9 : 3.6) / density;
        for (let x = x0 - h * 0.3; x < x1 + gap; x += gap * (0.7 + random() * 0.6)) {
          const lean = (random() - 0.5) * h * 0.3 + h * 0.15;
          const wobble = (tabby ? 3 : 1.6) * size;
          out += `<path d="M${f(x)} ${f(y0)}C${f(x + wobble)} ${f(y0 + h * 0.3)} ${f(x + lean - wobble)} ${f(y0 + h * 0.65)} ${f(x + lean)} ${f(y1)}" `
            + `fill="none" stroke="${color}" stroke-opacity="${tabby ? 0.85 : 0.55}" stroke-width="${f((tabby ? 2.6 : 1.1) * size * (0.7 + random() * 0.6))}" stroke-linecap="round"/>`;
        }
        break;
      }
      case 'sable':
        out += `<rect x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(h)}" fill="url(#${this.uid}-sable)"/>`;
        break;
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
    samples.forEach(({p, n: normal}, i) => {
      // Long silky hair hangs down whichever way the outline faces.
      const n: Vec = s.coat === 'long' ? normalizeVec([normal[0] * 0.45, normal[1] * 0.45 + 0.8]) : normal;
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
    const coatBoost = s.coat === 'short' ? 0.35 : s.coat === 'curly' ? 1.15 : s.coat === 'long' ? 1.7 : 1;
    return s.chestDepth * 0.13 * s.fluff * coatBoost * factor;
  }

  private build(nx: number, mb: number) {
    const s = this.spec.shape;
    const m = this.metrics;
    const CD = s.chestDepth, BL = s.bodyLength;

    const root = this.bone('root', null, [0, 0]);
    root.el.setAttribute('filter', `url(#${this.uid}-outline)`);
    const body = this.bone('body', root, [-m.centerX, -m.hipHeight]);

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
      out += this.spots(1, [xr, -CD * 0.7, xf, CD * 0.45], 16, 1.2);
      if (saddle) {
        const low = -CD * 0.62 + CD * 0.5 * this.size('saddle');
        out += `<path d="M${f(xr - 6)} ${f(low - CD * 0.02)}C${f(BL * 0.3)} ${f(low + CD * 0.08)} ${f(BL * 0.72)} ${f(low + CD * 0.02)} `
          + `${f(BL + CD * 0.02)} ${f(low - CD * 0.22)}L${f(BL + CD * 0.1)} ${f(-CD)}L${f(xr - 6)} ${f(-CD)}Z" fill="${saddle}"/>`;
      }
      if (belly) {
        out += `<ellipse cx="${f(BL * 0.5)}" cy="${f(CD * 0.52)}" rx="${f(BL * 0.55)}" ry="${f(CD * 0.27 * this.size('belly'))}" fill="${belly}"/>`;
      }
      if (chest) {
        const k = this.size('chest');
        out += `<ellipse cx="${f(BL + CD * 0.24)}" cy="${f(CD * 0.1)}" rx="${f(CD * 0.3 * k)}" ry="${f(CD * 0.44 * k)}" `
          + `transform="rotate(-12 ${f(BL + CD * 0.24)} ${f(CD * 0.1)})" fill="${chest}"/>`;
      }
      // Shading: under the belly and behind the ribs; light along the back.
      out += `<path d="M${f(xr)} ${f(CD * 0.12)}C${f(BL * 0.2)} ${f(CD * 0.3)} ${f(BL * 0.7)} ${f(CD * 0.26)} ${f(xf)} ${f(CD * 0.2)}`
        + `L${f(xf)} ${f(CD)}L${f(xr)} ${f(CD)}Z" fill="${this.shadowFill}"/>`;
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

    const y = -NL * 0.38;
    const hw = (wb + (wt - wb) * 0.6) * 0.5 + 1.2;
    this.neckAnchors = {neckHalf: hw, collarY: y};
    const color = this.spec.collar;
    const tag = this.spec.tag
      ? `<circle cx="${f(hw * 0.55)}" cy="${f(y + 4.6)}" r="1.1" fill="none" stroke="#c9a227" stroke-width="0.9"/>
         <circle cx="${f(hw * 0.55)}" cy="${f(y + 7.4)}" r="2.8" fill="#f5c84b"/>
         <path d="M${f(hw * 0.55 - 1.2)} ${f(y + 6.6)}a1.4 1.4 0 0 1 1.6 -0.9" stroke="#fff6cf" stroke-width=".8" fill="none"/>`
      : '';
    if (color && this.spec.neckwear === 'collar') {
      parent.insertAdjacentHTML('beforeend', `
        <path d="M${f(-hw)} ${f(y - 3.6)}L${f(hw)} ${f(y - 1.6)}L${f(hw)} ${f(y + 2.8)}L${f(-hw)} ${f(y + 1)}Z" fill="${color}"/>
        <path d="M${f(-hw)} ${f(y - 2.2)}L${f(hw)} ${f(y - 0.2)}" stroke="#ffffff" stroke-opacity=".45" stroke-width="0.9"/>${tag}`);
    } else if (color && this.spec.neckwear === 'bandana') {
      const dark = shade(color, -0.3);
      parent.insertAdjacentHTML('beforeend', `
        <path d="M${f(-hw)} ${f(y - 3)}L${f(hw + 1)} ${f(y - 1)}L${f(hw * 0.7)} ${f(y + 13)}Z" fill="${color}"/>
        <path d="M${f(-hw)} ${f(y - 3)}L${f(hw + 1)} ${f(y - 1)}L${f(hw + 1)} ${f(y + 1)}L${f(-hw)} ${f(y - 1)}Z" fill="${dark}"/>
        <circle cx="${f(hw * 0.4)}" cy="${f(y + 3)}" r=".9" fill="#fff" fill-opacity=".8"/>
        <circle cx="${f(hw * 0.75)}" cy="${f(y + 6.5)}" r=".9" fill="#fff" fill-opacity=".8"/>
        <circle cx="${f(hw * 0.05)}" cy="${f(y + 1)}" r=".9" fill="#fff" fill-opacity=".8"/>`);
    } else if (color && this.spec.neckwear === 'bowtie') {
      const dark = shade(color, -0.3);
      parent.insertAdjacentHTML('beforeend', `
        <path d="M${f(-hw)} ${f(y - 2.4)}L${f(hw)} ${f(y - 0.6)}L${f(hw)} ${f(y + 1.2)}L${f(-hw)} ${f(y - 0.6)}Z" fill="${dark}"/>
        <g transform="translate(${f(hw * 0.75)} ${f(y + 1)}) rotate(90)">
          <path d="M0 0L-6 -4L-6 4ZM0 0L6 -4L6 4Z" fill="${color}" stroke="${dark}" stroke-width=".8" stroke-linejoin="round"/>
          <circle r="1.8" fill="${dark}"/></g>`);
    }
    const neckGear = findAccessory(this.spec.gear.neck);
    if (neckGear) parent.insertAdjacentHTML('beforeend', neckGear.side(this.sideAnchors()));
  }

  private neckAnchors = {neckHalf: 10, collarY: -6};
  /** How far the dog has turned towards the viewer, as the sideways spread of its legs (0 in profile). */
  private depth = 0;
  private headAnchors: {eye: Vec; crown: Vec; ear: Vec} = {eye: [14, -15], crown: [3, -30], ear: [-4, -24]};

  private sideAnchors(): SideAnchors {
    return {...this.headAnchors, ...this.neckAnchors};
  }

  private drawHead(head: Bone, nx: number, mb: number) {
    const s = this.spec.shape;
    const colors = this.spec.colors;
    const base = colors.base;
    const earColor = this.marking('ears') ?? base;
    const muzzle = this.marking('muzzle');
    const face = this.marking('face');
    const mask = this.marking('mask');
    const headColor = this.marking('head') ?? base;
    const jawColor = mask ?? muzzle ?? face ?? this.marking('chest') ?? headColor;
    const eye: Vec = [14 + 2 * (s.muzzleLength - 1), -15];

    // Far ear first: it sits behind the skull.
    const earPivot: Vec = s.ears === 'floppy' || s.ears === 'long' || s.ears === 'curly' ? [-4, -24]
      : s.ears === 'rose' ? [-2, -24] : [1, -26];
    this.headAnchors = {eye, crown: [3, -30], ear: earPivot};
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
      `<path d="M10 ${f(mb + 3)}L${f(nx)} ${f(mb + 3)}L${f(nx)} ${f(mb + 9)}L10 ${f(mb + 9)}Z" fill="${this.shadowFill}"/>`);
    if (s.beard > 0.05) {
      // Beard under the chin, moving with the jaw.
      const L = 9 * s.beard;
      const beardColor = face ?? muzzle ?? headColor;
      const beard = new PathBuilder().M(nx - 3, mb + 1).C(nx - 1, mb + 3 + L * 0.4, nx - 4, mb + 4 + L, nx - 9, mb + 4 + L)
        .C(nx - 14, mb + 4 + L * 0.9, 16, mb + 3 + L * 0.5, 13, mb + 3).L(nx - 3, mb + 1).Z();
      jawGroup.insertAdjacentHTML('beforeend', this.furFixed(beard, [1, 2], 4, 2.6 * s.beard, beardColor)
        + `<path d="${beard}" fill="${beardColor}"/>`
        + `<path d="M${f(nx - 6)} ${f(mb + 4)}L${f(nx - 7)} ${f(mb + 2 + L)}M${f(nx - 11)} ${f(mb + 4)}L${f(nx - 12)} ${f(mb + 2 + L * 0.9)}" `
        + `stroke="${this.lineColor}" stroke-opacity=".35" stroke-width=".9" stroke-linecap="round"/>`);
    }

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
    this.part(head.el, 'head', skull.toString(), headColor, () => {
      let out = this.spots(3, [-12, -30, nx, 8], 5, 0.8);
      const eyePatch = this.marking('eyePatch');
      if (eyePatch) {
        const k = this.size('eyePatch');
        out += `<path d="${blob(eye[0] - 1, eye[1] - 0.5, 7.5 * k, seededRandom(this.spec.seed + 99), 8, 0.3)}" fill="${eyePatch}"/>`;
      }
      if (face) {
        out += `<path d="M-16 -1C-4 1 6 -8 ${f(eye[0] - 2)} ${f(eye[1] + 4.5)}C${f(eye[0] + 3)} ${f(eye[1] + 5)} 19 -19 23 -18`
          + `L${f(nx + 5)} -18L${f(nx + 5)} 14L-16 14Z" fill="${face}"/>`;
      }
      const around = (x: number, y: number, k: number) => `transform="translate(${f(x)} ${f(y)}) scale(${f(k)}) translate(${f(-x)} ${f(-y)})"`;
      if (muzzle) {
        out += `<path d="M20 -15.5C24 -17.5 ${f(nx)} -17 ${f(nx + 4)} -12L${f(nx + 4)} ${f(mb + 4)}L13 ${f(mb + 4)}`
          + `C13 ${f(mb - 5)} 15 -12 20 -15.5Z" fill="${muzzle}" ${around(nx + 4, mb + 4, this.size('muzzle'))}/>`;
      }
      if (mask) {
        const k = this.size('mask');
        out += `<path d="M19 -15.5C24 -17.5 ${f(nx)} -17 ${f(nx + 4)} -12L${f(nx + 4)} ${f(mb + 4)}L11 ${f(mb + 4)}`
          + `C10 ${f(mb - 5)} 13 -12 19 -15.5Z" fill="${mask}" ${around(nx + 4, mb + 4, k)}/>`
          + `<ellipse cx="${f(eye[0])}" cy="${f(eye[1] + 0.5)}" rx="${f(7 * k)}" ry="${f(6 * k)}" fill="${mask}"/>`;
      }
      const blaze = this.marking('blaze');
      if (blaze) {
        out += `<path d="M19 -15C17 -22 11 -29 2 -33L9 -34C15 -30 21 -24 24 -16C27 -15 ${f(nx - 2)} -15 ${f(nx - 2)} -14`
          + `L${f(nx - 4)} -13C${f(nx - 9)} -13.4 25 -13.6 19 -15Z" fill="${blaze}" ${around(20, -16, this.size('blaze'))}/>`;
      }
      const brows = this.marking('brows');
      if (brows) {
        out += `<ellipse cx="${f(eye[0] - 1)}" cy="${f(eye[1] - 5.5)}" rx="2.8" ry="1.9" fill="${brows}"/>`;
      }
      // Shade under the cheek and on the back of the skull, light on the forehead and the bridge of the nose.
      out += `<path d="M-14 -2C-6 4 6 6 16 ${f(mb + 1)}L16 14L-14 14Z" fill="${this.shadowFill}"/>`;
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
    head.el.insertAdjacentHTML('beforeend', `<g transform="translate(${f(nx - 2)} -11) scale(${f(s.noseSize)}) translate(${f(2 - nx)} 11)">
      <path d="M${f(nx - 6)} -14.4C${f(nx - 3)} -15.8 ${f(nx + 1.6)} -14.8 ${f(nx + 2.1)} -11.6C${f(nx + 2.5)} -9 ${f(nx)} -7.9 ${f(nx - 2)} -8.4`
      + `C${f(nx - 4.6)} -9 ${f(nx - 6.6)} -11 ${f(nx - 6)} -14.4Z" fill="${colors.nose}"/>
      <ellipse cx="${f(nx + 0.6)}" cy="-9.6" rx="1.1" ry=".8" fill="#000" fill-opacity=".45"/>
      <path d="M${f(nx - 3.6)} -13.4Q${f(nx - 1)} -14.4 ${f(nx + 0.6)} -12.6" stroke="#fff" stroke-opacity=".85" stroke-width="1.1" fill="none" stroke-linecap="round"/></g>`);

    // Eye: open, and the happy closed arc, cross-faded.
    const eyeGroup = el('g', {transform: `translate(${f(eye[0])} ${f(eye[1])}) scale(${f(s.eyeSize)})`});
    this.eyeOpen = el('g');
    const lightEye = luminance(colors.eye) > 0.3;
    this.eyeOpen.innerHTML = this.style === 'detailed' ? `
      <ellipse rx="3.4" ry="3.7" fill="#1a120c"/>
      <ellipse rx="2.6" ry="2.9" fill="${lightEye ? colors.eye : mix(colors.eye, '#c98a3a', 0.35)}"/>
      <circle r="1.5" fill="#0d0907"/>
      <path d="M-2.6 -1.2A2.8 3 0 0 1 2.6 -1.2" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width=".8"/>
      <circle cx="1.2" cy="-1.4" r="1.2" fill="#fff"/><circle cx="-1.1" cy="1.3" r=".55" fill="#fff" fill-opacity=".8"/>
      <path d="M-3.6 -3.4Q0 -5.4 3.8 -3" fill="none" stroke="#1a120c" stroke-width=".9" stroke-linecap="round"/>` : `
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
    // The other eye, peeking over the bridge of the nose as the head turns towards the viewer.
    this.farEye = el('g', {opacity: '0', transform: `translate(${f(eye[0] + 5)} ${f(eye[1] - 0.8)}) scale(${f(s.eyeSize * 0.62)} ${f(s.eyeSize)})`});
    this.farEye.innerHTML = `<ellipse rx="3" ry="3.4" fill="${colors.eye}"/><circle cx=".9" cy="-1.2" r="1" fill="#fff"/>`;
    head.el.insertBefore(this.farEye, head.el.firstChild);
    head.el.appendChild(eyeGroup);

    if (s.brows > 0.05) {
      // Bushy eyebrows over the eye.
      const browColor = this.marking('brows') ?? mix(headColor, '#ffffff', luminance(headColor) < 0.3 ? 0.3 : 0.15);
      const k = s.brows;
      const brow = new PathBuilder().M(eye[0] - 5, eye[1] - 3.5).C(eye[0] - 3, eye[1] - 6.5 - 2 * k, eye[0] + 3, eye[1] - 7 - 2 * k, eye[0] + 6 + 3 * k, eye[1] - 4.5)
        .C(eye[0] + 2, eye[1] - 5, eye[0] - 2, eye[1] - 4.2, eye[0] - 5, eye[1] - 3.5).Z();
      head.el.insertAdjacentHTML('beforeend', this.furFixed(brow, [0], 4, 2.2 * k, browColor) + `<path d="${brow}" fill="${browColor}"/>`);
    }
    const eyeGear = findAccessory(this.spec.gear.eyes);
    if (eyeGear) head.el.insertAdjacentHTML('beforeend', eyeGear.side(this.sideAnchors()));

    const earNear = this.bone('earNear', head, earPivot, earRest(s.ears));
    this.drawEar(earNear.el, 'earNear', earColor, false);
    const headGear = findAccessory(this.spec.gear.head);
    if (headGear) head.el.insertAdjacentHTML('beforeend', headGear.side(this.sideAnchors()));
  }

  /** Tufts that stick straight out (beard, brows), whatever the coat. */
  private furFixed(path: PathBuilder, segments: number[], perSegment: number, length: number, fill: string): string {
    const samples = path.sample(segments, perSegment);
    let d = '';
    samples.forEach(({p, n}, i) => {
      const t: Vec = [-n[1], n[0]];
      const w = length * 0.45, len = length * (0.8 + (i % 3) * 0.15);
      const tip: Vec = [p[0] + n[0] * len + t[0] * len * 0.4, p[1] + n[1] * len + t[1] * len * 0.4];
      d += `M${f(p[0] - t[0] * w)} ${f(p[1] - t[1] * w)}L${f(tip[0])} ${f(tip[1])}L${f(p[0] + t[0] * w)} ${f(p[1] + t[1] * w)}Z`;
    });
    return `<path d="${d}" fill="${fill}"/>`;
  }

  private drawEar(parent: SVGGElement, name: string, color: string, far: boolean) {
    const s = this.spec.shape;
    // Drawn sizes per style, so every style looks right at an ear size of 1.
    const styleScale: Record<string, number> = {floppy: 1.3, long: 1.15, curly: 1.15, pointy: 0.82, bat: 0.72, folded: 1, rose: 1};
    let tip: Vec = [6, 24];
    const k = s.earSize * (styleScale[s.ears] ?? 1);
    const inner = mix(color, '#f0b4ad', luminance(color) < 0.25 ? 0.35 : 0.55);
    let shape: PathBuilder;
    let extras = '';
    switch (s.ears) {
      case 'pointy':
        shape = new PathBuilder().M(-8, 3).C(-8, -6, -5, -19, 1, -29).C(4, -24, 9, -10, 9, 3).Z();
        extras = `<path d="M-4 2C-4 -5 -2 -14 1 -21C3 -15 5 -7 5 2Z" fill="${inner}"/>`;
        tip = [1, -29];
        break;
      case 'rose':
        // Small ear folded back along the skull (Greyhound, Pug).
        shape = new PathBuilder().M(3, 1).C(-2, -6, -10, -7, -15, -3).C(-12, -2, -10, 0, -11, 3).C(-6, 1, -2, 3, 3, 4).Z();
        extras = `<path d="M-1 0C-5 -3 -9 -3 -12 -2" fill="none" stroke="${this.lineColor}" stroke-opacity=".5" stroke-width="1.1" stroke-linecap="round"/>`
          + `<path d="M-16 0L4 0L4 8L-16 8Z" fill="${this.shadowFill}"/>`;
        tip = [-14, -3];
        break;
      case 'bat':
        shape = new PathBuilder().M(-11, 3).C(-16, -10, -11, -28, 0, -29).C(11, -29, 15, -12, 10, 3).Z();
        extras = `<path d="M-5 2C-8 -8 -5 -22 0 -23C5 -22 7 -10 4 2Z" fill="${inner}"/>`;
        tip = [0, -29];
        break;
      case 'folded':
        shape = new PathBuilder().M(-7, 3).C(-8, -6, -4, -15, 1, -18).C(6, -20, 11, -15, 14, -8)
          .C(11, -9, 8, -8, 7, -5).C(8, -2, 8, 1, 7, 3).Z();
        extras = `<path d="M1 -18C6 -20 11 -15 14 -8C11 -9 8 -8 7 -5C6 -9 4 -13 1 -18Z" fill="${this.shadowFill}"/>`
          + `<path d="M-3 2C-3 -5 -1 -10 2 -13C4 -9 4 -4 4 2Z" fill="${inner}"/>`;
        tip = [13, -8];
        break;
      case 'long':
        shape = new PathBuilder().M(-4, -2).C(5, -5, 11, -1, 12, 8).C(13, 20, 11, 32, 5, 35)
          .C(0, 37, -4, 32, -5, 20).C(-6, 9, -7, 1, -4, -2).Z();
        extras = `<path d="M4 2C7 10 8 20 6 30" fill="none" stroke="${this.lineColor}" stroke-opacity=".45" stroke-width="1.2" stroke-linecap="round"/>`
          + `<path d="M-6 -4C-2 10 2 24 4 40L-10 40Z" fill="${this.shadowFill}"/>`;
        tip = [4, 35];
        break;
      case 'curly':
        shape = new PathBuilder().M(-5, -2).C(6, -6, 13, 0, 13, 10).C(14, 22, 11, 32, 4, 34)
          .C(-2, 35, -6, 30, -6, 20).C(-7, 9, -8, 1, -5, -2).Z();
        tip = [4, 33];
        break;
      default:
        shape = new PathBuilder().M(-4, -2).C(4, -5, 11, -2, 12, 5).C(13, 13, 11, 21, 6, 24)
          .C(1, 26, -3, 22, -5, 14).C(-6, 7, -7, 1, -4, -2).Z();
        extras = `<path d="M4 1C7 7 7.5 14 5.5 20" fill="none" stroke="${this.lineColor}" stroke-opacity=".45" stroke-width="1.2" stroke-linecap="round"/>`
          + `<path d="M-6 -4C-2 6 1 16 2 30L-10 30Z" fill="${this.shadowFill}"/>`;
    }
    const g = el('g', {transform: `scale(${f(k)})`});
    parent.appendChild(g);
    if (s.coat === 'curly' || s.ears === 'curly') {
      g.insertAdjacentHTML('beforeend', this.fur(shape, [0, 1, 2, 3, 4], 3, 4.2, color));
    } else if ((s.coat === 'feathered' || s.coat === 'long') && (s.ears === 'floppy' || s.ears === 'long')) {
      g.insertAdjacentHTML('beforeend', this.fur(shape, [1, 2], 3, (s.coat === 'long' ? 4 : 2.6) * Math.max(0.4, s.fluff), color));
    }
    const earTips = this.marking('earTips');
    this.part(g, name, shape.toString(), color, () => this.spots(name === 'earFar' ? 4 : 5, [-8, -28, 14, 36], 3, 0.9)
      + (earTips ? `<circle cx="${f(tip[0])}" cy="${f(tip[1])}" r="${f(11 * this.size('earTips'))}" fill="${earTips}"/>` : '')
      + extras, far);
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
    const tailColor = this.marking('tail') ?? base;
    const tipSize = this.size('tailTip');
    const fluffLen = this.fluffLength(s.tail === 'plume' ? 1.5 : 1.1);
    if (fluffSegments.length && fluffLen > 0) {
      parent.insertAdjacentHTML('beforeend', this.fur(p, fluffSegments, s.tail === 'plume' ? 7 : 4, fluffLen, tailColor));
    }
    if (s.tail === 'pompom') {
      parent.insertAdjacentHTML('beforeend', this.fur(new PathBuilder().M(tip[0] - 6, tip[1]).C(tip[0] - 6, tip[1] - 8, tip[0] + 6, tip[1] - 8, tip[0] + 6, tip[1])
        .C(tip[0] + 6, tip[1] + 8, tip[0] - 6, tip[1] + 8, tip[0] - 6, tip[1]).Z(), [0, 1], 5, 4, tipColor ?? tailColor)
        + `<circle cx="${f(tip[0])}" cy="${f(tip[1])}" r="6.5" fill="${tipColor ?? tailColor}"/>`);
    }
    this.part(parent, 'tail', p.toString(), tailColor, () =>
      this.spots(6, [-36 * T, -34 * T, 22, 30 * T], 3, 0.7)
      + (tipColor ? `<circle cx="${f(tip[0])}" cy="${f(tip[1])}" r="${f(9 * T * tipSize)}" fill="${tipColor}"/>` : '')
      + `<path d="M4 2C-10 4 -24 6 -40 8L-40 20L4 20Z" fill="${this.shadowFill}"/>`);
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
    const highSocks = socks && this.size('socks') > 1.15
      ? `<rect x="${f(-CD)}" y="${f(a * (1 - (this.size('socks') - 1.15) * 1.6))}" width="${f(CD * 2)}" height="${f(a + CD)}" fill="${socks}"/>` : '';
    this.part(upper.el, `${id}Upper`, up.toString(), base, () => highSocks +
      (!hind && chest ? `<ellipse cx="${f(hw * 1.4)}" cy="${f(-CD * 0.1)}" rx="${f(hw * 1.1)}" ry="${f(CD * 0.2)}" fill="${chest}"/>` : '')
      + this.spots(hind ? 7 : 8, [-CD * 0.4, -CD * 0.3, CD * 0.4, a], 3, 0.9)
      + `<path d="M${f(-CD)} ${f(a * 0.2)}C${f(-hw)} ${f(a * 0.4)} ${f(-hw * 0.3)} ${f(a * 0.9)} 0 ${f(a + hw * 2)}L${f(-CD)} ${f(a + hw * 2)}Z" fill="${this.shadowFill}"/>`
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
    if (fluffLen > 0 && ((s.coat === 'feathered' && !hind) || s.coat === 'long')) {
      lower.el.insertAdjacentHTML('beforeend', this.fur(low, s.coat === 'long' ? [0, 2] : [0], 3, fluffLen * 0.8, base));
    }
    if (s.coat === 'curly') {
      lower.el.insertAdjacentHTML('beforeend', this.fur(low, [1, 2], 3, fluffLen * 0.9, base));
    }
    this.part(lower.el, `${id}Lower`, low.toString(), base, () =>
      (socks ? `<rect x="${f(-CD)}" y="${f(b * (1 - (hind ? 0.85 : 0.65) * this.size('socks')))}" width="${f(CD * 2)}" height="${f(b * 2 + CD)}" fill="${socks}"/>` : '')
      + this.spots(hind ? 9 : 10, [-hw, 0, hw, b], 2, 0.6)
      + `<path d="M${f(-CD)} 0L${f(-hw * 0.3)} 0C${f(-hw * 0.5)} ${f(b * 0.5)} ${f(-lw * 0.4)} ${f(b)} ${f(-lw * 0.2)} ${f(b + lw * 2)}L${f(-CD)} ${f(b + lw * 2)}Z" fill="${this.shadowFill}"/>`,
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
      + `<path d="M${f(-pw)} ${f(ph * 0.55)}L${f(pw * 1.2)} ${f(ph * 0.55)}L${f(pw * 1.2)} ${f(ph * 2)}L${f(-pw)} ${f(ph * 2)}Z" fill="${this.shadowFill}"/>`,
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
    // Turning round is a continuous yaw: from the profile through three-quarter views to facing the viewer and on
    // to the other profile. `facing` is the cosine of the angle away from the profile. The side drawing shortens
    // with it, its near and far legs spread apart with their depth and the other eye appears; past about 60° the
    // front drawing takes over, its face turned towards where the dog is heading.
    const turn = Math.abs(state.facing);
    const sign = Math.sign(state.facing) || 1;
    const side = Math.sqrt(Math.max(0, 1 - turn * turn));
    const width = Math.max(turn, 0.34);
    const sideAmount = turn > 0.34 ? 1 : 0;
    const frontAmount = clamp((0.5 - turn) / 0.09, 0, 1);
    root.sx = state.scale * sign * width * state.squashX;
    root.sy = state.scale * state.squashY;
    root.el.setAttribute('opacity', String(sideAmount));
    root.el.style.display = sideAmount ? '' : 'none';
    this.depth = side / width;
    this.farEye.setAttribute('opacity', clamp((side - 0.25) * 2.2, 0, 1).toFixed(3));
    const head = this.bones.get('head')!;
    head.sx = this.metrics.headScale * (1 + (1 / width - 1) * 0.5);
    if (frontAmount > 0.001) {
      const frontWidth = state.scale * state.squashX * (0.62 + 0.38 * side);
      this.front.setAttribute('display', 'inline');
      this.front.setAttribute('opacity', frontAmount.toFixed(3));
      this.front.setAttribute('transform', `translate(${f(state.x)} ${f(state.y - state.lift * state.scale + state.bodyY * state.scale * 0.5)}) scale(${(frontWidth * sign).toFixed(4)} ${(state.scale * state.squashY).toFixed(4)})`);
      const headScale = this.metrics.headScale;
      const headY = -(this.metrics.hipHeight + this.spec.shape.chestDepth * 0.42 + this.spec.shape.neckLength * 0.7 + 8 * headScale);
      // Three-quarter front: head and face turned towards the way it is heading, the body behind showing on the
      // other side.
      this.frontHead.setAttribute('transform', `translate(${f(turn * 6)} ${f(headY + state.head * 0.08)}) rotate(${f(state.head * 0.25)}) scale(${f(headScale)})`);
      this.frontFace.setAttribute('transform', `translate(${f(turn * 6)} ${f(turn * 0.5)}) scale(${f(1 - turn * 0.25)} 1)`);
      this.frontRear.setAttribute('transform', `translate(${f(-turn * this.spec.shape.chestDepth * 0.9)} 0) scale(${f(1 + turn * 0.6)} 1)`);
      const eyes = clamp(state.eyes, 0.06, 1).toFixed(3);
      this.frontEyes.forEach(e => {
        e.setAttribute('transform', `scale(1 ${eyes})`);
        e.setAttribute('opacity', (1 - state.happy).toFixed(3));
      });
      this.frontHappy.forEach(e => e.setAttribute('opacity', state.happy.toFixed(3)));
      this.frontMouth.setAttribute('ry', f(state.jaw * 4.5));
      this.frontTongue.setAttribute('transform', `${this.frontTongue.getAttribute('transform')!.split(' scale')[0]} scale(1 ${Math.max(0.001, state.tongue).toFixed(3)})`);
    } else {
      this.front.setAttribute('display', 'none');
    }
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
      // Near legs come towards the viewer as the dog turns (they slide back on screen), far legs go the other way.
      const near = leg.endsWith('Near') ? 1 : -1;
      const spread = this.spec.shape.chestDepth * 0.24 * this.depth;
      set(`${leg}Upper`, angles.upper, -near * spread, near * spread * 0.12);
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

function normalizeVec([x, y]: Vec): Vec {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
}

/** A wobbly round patch, for pied patches and merle. */
function blob(cx: number, cy: number, r: number, random: () => number, points: number, wobble: number): string {
  const pts: Vec[] = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const rr = r * (1 - wobble / 2 + random() * wobble);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.85]);
  }
  let d = '';
  for (let i = 0; i < points; i++) {
    const p0 = pts[i], p1 = pts[(i + 1) % points];
    const mid: Vec = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
    d += i === 0 ? `M${f(mid[0])} ${f(mid[1])}` : '';
    const next = pts[(i + 1) % points], after = pts[(i + 2) % points];
    const m2: Vec = [(next[0] + after[0]) / 2, (next[1] + after[1]) / 2];
    d += `Q${f(next[0])} ${f(next[1])} ${f(m2[0])} ${f(m2[1])}`;
  }
  return d + 'Z';
}
