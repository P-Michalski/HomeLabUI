import {DogSpec} from './companion';
import {findAccessory} from './accessories';
import {DEG, shade} from './geometry';
import {at, Camera, circlePath, Frame, norm3, rotate, Solid, svg, V3} from './solid';

/** What the gear needs to know about the dog this frame. */
export interface GearFrame {
  cam: Camera;
  neck: Frame;
  head: Frame;
  skull: Solid;
  time: number;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const EYE: V3 = norm3([0.721, -0.242, 0.649]);
const STAR = Array.from({length: 10}, (_, i) => {
  const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.42 : 1;
  return [Math.cos(a) * r, Math.sin(a) * r];
});

/**
 * Everything the dog wears: collar, bandana or bow tie with its tag, and the accessories for the neck, the eyes
 * and the head. Like the dog, each piece is placed in 3D and projected, so a collar is a ring round the neck from
 * any side, glasses sit on the face, and a bow tie foreshortens as the dog turns.
 */
export class Gear {
  /** Goes just over the neck. */
  readonly neck = svg('g');
  /** Goes on the skull, in its drawing space. */
  readonly eyes = svg('g');
  /** Goes over the head; `phones` inside it is in the skull's drawing space. */
  readonly head = svg('g');
  readonly phones = svg('g');
  private readonly hat = svg('g');
  private readonly draws: ((f: GearFrame) => void)[] = [];

  /**
   * @param collarY where the collar sits along the neck (its frame's y) and `radius` the neck's radius there
   * @param k how much the neck is squashed sideways
   */
  constructor(spec: DogSpec, private readonly collarY: number, private readonly radius: number, private readonly k: number) {
    this.head.append(this.hat, this.phones);
    if (spec.collar && spec.neckwear !== 'none') {
      if (spec.neckwear === 'bandana') this.bandana(spec.collar, false);
      else if (spec.neckwear === 'bowtie') this.bowtie(spec.collar);
      else this.collar(spec.collar, spec.tag);
    }
    switch (spec.gear.neck) {
      case 'starBandana': this.bandana('#2563eb', true); break;
      case 'scarf': this.scarf(); break;
      case 'goldChain': this.chain(); break;
    }
    if (spec.gear.eyes === 'sunglasses') this.glasses('#111827', '#111827', 1, 0.34, true);
    if (spec.gear.eyes === 'roundGlasses') this.glasses('#b45309', '#bfdbfe', 0.38, 0.3, false);
    if (spec.gear.head === 'headphones') this.headphones();
    else {
      const art = findAccessory(spec.gear.head)?.hat;
      if (art) this.hat.innerHTML = art;
      else this.hat.remove();
    }
  }

  draw(f: GearFrame) {
    for (const draw of this.draws) draw(f);
    if (this.hat.parentNode) {
      // A hat stands on the top of the head, leaning back a little, and tips with it.
      const crown = at(f.head, [1.5, -26.6, 0]);
      const up = rotate(f.head.b, norm3([-0.2, -1, 0]));
      const angle = Math.atan2(f.cam.x(up), -f.cam.y(up)) / DEG;
      this.hat.setAttribute('transform',
        `translate(${r1(f.cam.x(crown))} ${r1(f.cam.y(crown))}) rotate(${r1(angle)}) scale(${(f.head.s * 1.04).toFixed(3)})`);
    }
  }

  /** A point of a ring round the neck, on screen, and how squarely the neck there faces the viewer. */
  private ring(f: GearFrame, phi: number, grow = 0, dy = 0): [number, number, number] {
    const c = Math.cos(phi), s = Math.sin(phi), r = this.radius + grow;
    const w = at(f.neck, [r * c, this.collarY + dy, r * this.k * s]);
    return [f.cam.x(w), f.cam.y(w), f.cam.depth(rotate(f.neck.b, [c, 0, s / this.k]))];
  }

  /** The part of a ring that is on the viewer's side, as a line. */
  private band(f: GearFrame, grow: number, dy: (phi: number) => number = () => 0): string {
    let d = '', pen = false;
    for (let i = 0; i <= 30; i++) {
      const phi = -Math.PI + (i / 30) * Math.PI * 2;
      const p = this.ring(f, phi, grow, dy(phi));
      if (p[2] > -0.06) {
        d += `${pen ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`;
        pen = true;
      } else {
        pen = false;
      }
    }
    return d;
  }

  private collar(color: string, tag: boolean) {
    const edge = svg('path', {fill: 'none', stroke: shade(color, -0.4), 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'});
    const strap = svg('path', {fill: 'none', stroke: color, 'stroke-width': 3.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'});
    const shine = svg('path', {fill: 'none', stroke: '#fff', 'stroke-opacity': 0.28, 'stroke-width': 1, 'stroke-linecap': 'round'});
    this.neck.append(edge, strap, shine);
    const disc = svg('circle', {r: 2.9, fill: '#f4c542', stroke: '#8a6412', 'stroke-width': 0.7});
    const glint = svg('circle', {r: 0.9, fill: '#fff', 'fill-opacity': 0.75});
    if (tag) this.neck.append(disc, glint);
    this.draws.push(f => {
      const d = this.band(f, 0.5);
      edge.setAttribute('d', d);
      strap.setAttribute('d', d);
      shine.setAttribute('d', this.band(f, 0.5, () => -1.1));
      if (!tag) return;
      const front = this.ring(f, 0, 0.8, 4.4);
      const show = front[2] > -0.3 ? 1 : 0;
      disc.setAttribute('cx', r1(front[0]) + '');
      disc.setAttribute('cy', r1(front[1]) + '');
      disc.setAttribute('opacity', show + '');
      glint.setAttribute('cx', r1(front[0] - 0.9) + '');
      glint.setAttribute('cy', r1(front[1] - 0.9) + '');
      glint.setAttribute('opacity', show + '');
    });
  }

  private bandana(color: string, stars: boolean) {
    const cloth = svg('path', {fill: color, stroke: shade(color, -0.45), 'stroke-width': 0.8, 'stroke-linejoin': 'round'});
    const fold = svg('path', {fill: 'none', stroke: shade(color, -0.3), 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'});
    const star = svg('path', {fill: '#fde047'});
    this.neck.append(cloth, fold);
    if (stars) this.neck.appendChild(star);
    const spread = 1.95, steps = 14;
    this.draws.push(f => {
      const top: string[] = [], bottom: string[] = [];
      for (let i = 0; i <= steps; i++) {
        const phi = -spread + (i / steps) * spread * 2;
        const t = 1 - Math.abs(phi) / spread;
        const a = this.ring(f, phi, 0.6, -1.6);
        if (a[2] < -0.12) continue;
        const b = this.ring(f, phi, 0.9 + 2.4 * t, 1 + 14.5 * Math.pow(t, 1.15));
        top.push(`${r1(a[0])} ${r1(a[1])}`);
        bottom.unshift(`${r1(b[0])} ${r1(b[1])}`);
      }
      cloth.setAttribute('d', top.length > 1 ? `M${top.join('L')}L${bottom.join('L')}Z` : '');
      fold.setAttribute('d', top.length > 1 ? `M${top.join('L')}` : '');
      if (!stars) return;
      const front = this.ring(f, 0, 2.6, 6.4);
      if (front[2] < 0.3) {
        star.setAttribute('d', '');
        return;
      }
      const w = 3 * front[2];
      star.setAttribute('d', 'M' + STAR.map(([x, y]) => `${r1(front[0] + x * w)} ${r1(front[1] + y * 3)}`).join('L') + 'Z');
    });
  }

  private bowtie(color: string) {
    const wings = svg('path', {fill: color, stroke: shade(color, -0.45), 'stroke-width': 0.8, 'stroke-linejoin': 'round'});
    const knot = svg('circle', {r: 2.1, fill: shade(color, -0.25), stroke: shade(color, -0.5), 'stroke-width': 0.7});
    const strap = svg('path', {fill: 'none', stroke: shade(color, -0.2), 'stroke-width': 2.4, 'stroke-linecap': 'round'});
    this.neck.append(strap, wings, knot);
    this.draws.push(f => {
      strap.setAttribute('d', this.band(f, 0.4));
      const facing = this.ring(f, 0)[2];
      if (facing < -0.3) {
        wings.setAttribute('d', '');
        knot.setAttribute('opacity', '0');
        return;
      }
      const r = this.radius + 1.4, y = this.collarY + 0.6;
      const p = (dy: number, z: number) => {
        const w = at(f.neck, [r - Math.abs(z) * 0.12, y + dy, z * this.k]);
        return `${r1(f.cam.x(w))} ${r1(f.cam.y(w))}`;
      };
      wings.setAttribute('d', `M${p(0, 0)}L${p(-4.6, 8.4)}L${p(4.6, 8.4)}ZM${p(0, 0)}L${p(-4.6, -8.4)}L${p(4.6, -8.4)}Z`);
      const c = at(f.neck, [r + 0.4, y, 0]);
      knot.setAttribute('cx', r1(f.cam.x(c)) + '');
      knot.setAttribute('cy', r1(f.cam.y(c)) + '');
      knot.setAttribute('opacity', '1');
    });
  }

  private scarf() {
    const red = '#ef4444';
    const make = (stroke: string, width: number, dash?: string) => {
      const path = svg('path', {fill: 'none', stroke, 'stroke-width': width, 'stroke-linejoin': 'round'});
      if (dash) path.setAttribute('stroke-dasharray', dash);
      else path.setAttribute('stroke-linecap', 'round');
      this.neck.appendChild(path);
      return path;
    };
    const tailEdge = make('#991b1b', 6.8), tail = make(red, 5.6), tailStripes = make('#fff', 5.6, '1.8 4.2');
    const edge = make('#991b1b', 7.6), wrap = make(red, 6.4), stripes = make('#fff', 6.4, '1.8 4.6');
    this.draws.push(f => {
      const d = this.band(f, 1.2);
      edge.setAttribute('d', d);
      wrap.setAttribute('d', d);
      stripes.setAttribute('d', d);
      // The loose end hangs on the dog's left and sways a little.
      const phi = 0.95, sway = Math.sin(f.time * 1.7) * 0.9;
      const top = this.ring(f, phi, 1.6, 1);
      let hang = '';
      if (top[2] > 0.02) {
        const c = Math.cos(phi), s = Math.sin(phi), r = this.radius + 2.6;
        const mid = at(f.neck, [r * c + sway * 0.4, this.collarY + 9, r * this.k * s]);
        const end = at(f.neck, [r * c + sway, this.collarY + 17, (r + 0.6) * this.k * s]);
        hang = `M${r1(top[0])} ${r1(top[1])}L${r1(f.cam.x(mid))} ${r1(f.cam.y(mid))}L${r1(f.cam.x(end))} ${r1(f.cam.y(end))}`;
      }
      tailEdge.setAttribute('d', hang);
      tail.setAttribute('d', hang);
      tailStripes.setAttribute('d', hang);
    });
  }

  private chain() {
    const links = svg('path', {fill: 'none', stroke: '#b45309', 'stroke-width': 2.6, 'stroke-linecap': 'round'});
    const gold = svg('path', {fill: 'none', stroke: '#fbbf24', 'stroke-width': 1.7, 'stroke-dasharray': '1.9 1.1'});
    const pendant = svg('path', {fill: '#fbbf24', stroke: '#92400e', 'stroke-width': 0.7, 'stroke-linejoin': 'round'});
    this.neck.append(links, gold, pendant);
    const sag = (phi: number) => 2 + 5 * Math.pow((Math.cos(phi) + 1) / 2, 2);
    this.draws.push(f => {
      const d = this.band(f, 0.9, sag);
      links.setAttribute('d', d);
      gold.setAttribute('d', d);
      const p = this.ring(f, 0, 1.4, sag(0) + 3.4);
      if (p[2] < -0.2) {
        pendant.setAttribute('d', '');
        return;
      }
      const w = 3.3 * Math.max(0.35, p[2] + 0.2), h = 3.6;
      pendant.setAttribute('d', `M${r1(p[0])} ${r1(p[1] - h)}L${r1(p[0] + w)} ${r1(p[1])}L${r1(p[0])} ${r1(p[1] + h)}L${r1(p[0] - w)} ${r1(p[1])}Z`);
    });
  }

  private glasses(frame: string, lens: string, lensOpacity: number, size: number, dark: boolean) {
    const arms = svg('path', {fill: 'none', stroke: frame, 'stroke-width': 1.2, 'stroke-linecap': 'round'});
    const glass = svg('path', {fill: lens, 'fill-opacity': lensOpacity, stroke: dark ? '#2a1a12' : frame, 'stroke-width': dark ? 0.8 : 1.3});
    const shine = svg('path', {fill: 'none', stroke: '#fff', 'stroke-opacity': dark ? 0.65 : 0.8, 'stroke-width': 0.9, 'stroke-linecap': 'round'});
    this.eyes.append(arms, glass, shine);
    this.draws.push(({skull}) => {
      let lenses = '', lines = '', shines = '';
      const bridge: [number, number, number][] = [];
      for (const side of [1, -1]) {
        const n: V3 = [EYE[0], EYE[1], EYE[2] * side];
        if (skull.facing(0, n) > -0.1) {
          lenses += skull.cap(0, n, size, 12, undefined, 1.7);
          const a = skull.surface(0, norm3([n[0] - 0.06, n[1] - 0.16, n[2] - 0.1 * side]), 1.9);
          const b = skull.surface(0, norm3([n[0] + 0.04, n[1] - 0.2, n[2] - 0.2 * side]), 1.9);
          if (a[2] > 0.15) shines += `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`;
        }
        bridge.push(skull.surface(0, norm3([0.9, -0.3, 0.3 * side]), 1.9));
        // The arm runs back to the ear.
        const from = skull.surface(0, norm3([0.42, -0.25, 0.87 * side]), 1.7), to = skull.surface(0, norm3([-0.35, -0.3, 0.89 * side]), 1.2);
        if (from[2] > -0.05 && to[2] > -0.25) lines += `M${r1(from[0])} ${r1(from[1])}L${r1(to[0])} ${r1(to[1])}`;
      }
      if (bridge[0][2] > -0.05 && bridge[1][2] > -0.05) {
        const top = skull.surface(0, norm3([0.95, -0.31, 0]), 2.4);
        lines += `M${r1(bridge[0][0])} ${r1(bridge[0][1])}Q${r1(top[0])} ${r1(top[1])} ${r1(bridge[1][0])} ${r1(bridge[1][1])}`;
      }
      glass.setAttribute('d', lenses);
      arms.setAttribute('d', lines);
      shine.setAttribute('d', shines);
    });
  }

  private headphones() {
    const band = svg('path', {fill: 'none', stroke: '#1f2937', 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'});
    const cups = svg('path', {fill: '#111827', stroke: '#2a1a12', 'stroke-width': 0.8});
    const pads = svg('path', {fill: '#8b5cf6'});
    this.phones.append(band, cups, pads);
    this.draws.push(({skull}) => {
      let d = '', pen = false;
      for (let i = 0; i <= 18; i++) {
        const a = -1.72 + (i / 18) * 3.44;
        const p = skull.surface(0, norm3([-0.12, -Math.cos(a), Math.sin(a)]), 2.2);
        if (p[2] > -0.35) {
          d += `${pen ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`;
          pen = true;
        } else {
          pen = false;
        }
      }
      band.setAttribute('d', d);
      let outer = '', inner = '';
      for (const side of [1, -1]) {
        const n = norm3([-0.1, 0.14, side]);
        if (skull.facing(0, n) < 0.02) {
          // Seen edge-on or from the other side, the cup is a bump on the outline.
          const p = skull.surface(0, n, 1.5);
          if (skull.facing(0, n) > -0.5) outer += circlePath(p[0], p[1], 3.2);
          continue;
        }
        outer += skull.blob(skull.patch(0, n, 0.46, 12, undefined, undefined, 2.6));
        inner += skull.blob(skull.patch(0, n, 0.27, 10, undefined, undefined, 3));
      }
      cups.setAttribute('d', outer);
      pads.setAttribute('d', inner);
    });
  }
}
