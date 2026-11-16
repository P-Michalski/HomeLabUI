/**
 * The geometry behind the dog's drawing: a body made of spheres joined into tapered capsules, placed in 3D and
 * projected flat for one frame. A sphere always projects to a circle (or, for a body squashed sideways, to an
 * ellipse), and two joined spheres to the outline around two circles, so the silhouette is right from any angle
 * and is still just a handful of SVG arcs. Everything painted on the body (eyes, markings, spots) is a patch on a
 * sphere, projected the same way, so it foreshortens and goes out of sight as the body turns.
 *
 * Axes: x forward (towards the head), y down, z towards the dog's left side.
 */

export type V3 = [number, number, number];
/** 3×3 rotation, row by row. */
export type M3 = number[];

export const IDENTITY3: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** Rotation in the side-view plane: positive tips the nose down (clockwise on screen). */
export function pitch(a: number): M3 {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

/** Rotation about the vertical axis: positive turns forward towards the left side (+z). */
export function yaw(a: number): M3 {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, 0, -s, 0, 1, 0, s, 0, c];
}

/** Rotation about the forward axis: a head tilt. */
export function roll(a: number): M3 {
  const c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

export function mul3(a: M3, b: M3): M3 {
  const out = new Array<number>(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
  }
  return out;
}

export function rotate(m: M3, v: V3): V3 {
  return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
}

export function norm3(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** A bone: where its origin is, which way it is turned, and its scale. */
export interface Frame {
  t: V3;
  b: M3;
  s: number;
}

export function child(parent: Frame, offset: V3, rot: M3, scale = 1): Frame {
  return {t: at(parent, offset), b: mul3(parent.b, rot), s: parent.s * scale};
}

/** A point of a bone's own space, in the dog's space. */
export function at(frame: Frame, p: V3): V3 {
  const r = rotate(frame.b, p);
  return [frame.t[0] + r[0] * frame.s, frame.t[1] + r[1] * frame.s, frame.t[2] + r[2] * frame.s];
}

/** The viewer: turned round the dog by `yaw`, looking slightly down on it. */
export class Camera {
  /** Rows of the projection to the screen, and the row giving depth (greater is nearer the viewer). */
  m = [1, 0, 0, 0, 1, 0];
  d: V3 = [0, 0, 1];
  cos = 1;
  sin = 0;

  set(yawAngle: number, elevation: number) {
    const c = Math.cos(yawAngle), s = Math.sin(yawAngle), ce = Math.cos(elevation), se = Math.sin(elevation);
    this.cos = c;
    this.sin = s;
    this.m = [c, 0, -s, s * se, ce, c * se];
    this.d = [s * ce, -se, c * ce];
  }

  x(w: V3): number {
    return this.m[0] * w[0] + this.m[1] * w[1] + this.m[2] * w[2];
  }

  y(w: V3): number {
    return this.m[3] * w[0] + this.m[4] * w[1] + this.m[5] * w[2];
  }

  depth(w: V3): number {
    return this.d[0] * w[0] + this.d[1] * w[1] + this.d[2] * w[2];
  }
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** A full circle, drawn the same way round as every hull so overlapping shapes fill as one. */
export function circlePath(x: number, y: number, r: number): string {
  return `M${r2(x + r)} ${r2(y)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(x - r)} ${r2(y)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(x + r)} ${r2(y)}Z`;
}

/** The outline around two circles: a tapered capsule. */
export function hullPath(ax: number, ay: number, ar: number, bx: number, by: number, br: number): string {
  const dx = bx - ax, dy = by - ay, dist = Math.hypot(dx, dy);
  if (dist <= Math.abs(ar - br) + 1e-4) return ar >= br ? circlePath(ax, ay, ar) : circlePath(bx, by, br);
  const base = Math.atan2(dy, dx), beta = Math.acos((ar - br) / dist);
  const c1 = Math.cos(base + beta), s1 = Math.sin(base + beta), c2 = Math.cos(base - beta), s2 = Math.sin(base - beta);
  const rr = r2(ar), rb = r2(br);
  return `M${r2(ax + ar * c1)} ${r2(ay + ar * s1)}L${r2(bx + br * c1)} ${r2(by + br * s1)}`
    + `A${rb} ${rb} 0 ${beta > Math.PI / 2 ? 1 : 0} 0 ${r2(bx + br * c2)} ${r2(by + br * s2)}`
    + `L${r2(ax + ar * c2)} ${r2(ay + ar * s2)}`
    + `A${rr} ${rr} 0 ${beta < Math.PI / 2 ? 1 : 0} 0 ${r2(ax + ar * c1)} ${r2(ay + ar * s1)}Z`;
}

const FACET = Math.PI / 4;

/** A circle cut into flat sides (faceted styles). */
export function circlePoly(x: number, y: number, r: number, turn = 0): string {
  let d = '';
  for (let i = 0; i < 8; i++) {
    const a = turn - i * FACET;
    d += `${i ? 'L' : 'M'}${r2(x + r * 1.04 * Math.cos(a))} ${r2(y + r * 1.04 * Math.sin(a))}`;
  }
  return d + 'Z';
}

/** The outline around two circles with flat sides instead of arcs. */
export function hullPoly(ax: number, ay: number, ar: number, bx: number, by: number, br: number): string {
  const dx = bx - ax, dy = by - ay, dist = Math.hypot(dx, dy);
  const base = Math.atan2(dy, dx);
  if (dist <= Math.abs(ar - br) + 1e-4) return ar >= br ? circlePoly(ax, ay, ar, base) : circlePoly(bx, by, br, base);
  const beta = Math.acos((ar - br) / dist);
  let d = `M${r2(ax + ar * Math.cos(base + beta))} ${r2(ay + ar * Math.sin(base + beta))}`;
  const arc = (x: number, y: number, r: number, from: number, span: number) => {
    const steps = Math.max(1, Math.round(span / FACET));
    // Corners sit a little outside the circle so the flat sides do not cut into the body.
    const grow = 1 / Math.cos(span / steps / 2);
    d += `L${r2(x + r * Math.cos(from))} ${r2(y + r * Math.sin(from))}`;
    for (let i = 0; i < steps; i++) {
      const a = from - (i + 0.5) * span / steps;
      d += `L${r2(x + r * grow * Math.cos(a))} ${r2(y + r * grow * Math.sin(a))}`;
    }
    d += `L${r2(x + r * Math.cos(from - span))} ${r2(y + r * Math.sin(from - span))}`;
  };
  arc(bx, by, br, base + beta, 2 * beta);
  arc(ax, ay, ar, base - beta, 2 * Math.PI - 2 * beta);
  return d + 'Z';
}

/** A closed polygon through points (flat x,y list), the same way round as the hulls. */
export function polyPath(points: number[]): string {
  const n = points.length / 2;
  if (n < 3) return '';
  let area = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += points[i * 2] * points[j * 2 + 1] - points[j * 2] * points[i * 2 + 1];
  }
  let d = '';
  for (let i = 0; i < n; i++) {
    const k = area > 0 ? n - 1 - i : i;
    d += `${i ? 'L' : 'M'}${r2(points[k * 2])} ${r2(points[k * 2 + 1])}`;
  }
  return d + 'Z';
}

/** A closed smooth curve through the middles of a polygon's sides (flat x,y list), always the same way round. */
export function smoothPath(points: number[]): string {
  const n = points.length / 2;
  if (n < 3) return '';
  let area = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += points[i * 2] * points[j * 2 + 1] - points[j * 2] * points[i * 2 + 1];
  }
  // Positive area (y down) is clockwise on screen; hulls go the other way round, so flip to match.
  const order = area > 0 ? (i: number) => n - 1 - i : (i: number) => i;
  const px = (i: number) => points[order(((i % n) + n) % n) * 2], py = (i: number) => points[order(((i % n) + n) % n) * 2 + 1];
  let d = `M${r2((px(0) + px(1)) / 2)} ${r2((py(0) + py(1)) / 2)}`;
  for (let i = 1; i <= n; i++) {
    d += `Q${r2(px(i))} ${r2(py(i))} ${r2((px(i) + px(i + 1)) / 2)} ${r2((py(i) + py(i + 1)) / 2)}`;
  }
  return d + 'Z';
}

/** Convex outline of a set of points (flat x,y list), as a polygon path the same way round as the hulls. */
export function convexPath(points: number[]): string {
  const n = points.length / 2;
  if (n < 3) return '';
  const idx = Array.from({length: n}, (_, i) => i).sort((a, b) => points[a * 2] - points[b * 2] || points[a * 2 + 1] - points[b * 2 + 1]);
  const cross = (o: number, a: number, b: number) =>
    (points[a * 2] - points[o * 2]) * (points[b * 2 + 1] - points[o * 2 + 1]) - (points[a * 2 + 1] - points[o * 2 + 1]) * (points[b * 2] - points[o * 2]);
  const hull: number[] = [];
  for (const i of idx) {
    while (hull.length >= 2 && cross(hull[hull.length - 2], hull[hull.length - 1], i) >= 0) hull.pop();
    hull.push(i);
  }
  const lower = hull.length + 1;
  for (let k = n - 2; k >= 0; k--) {
    const i = idx[k];
    while (hull.length >= lower && cross(hull[hull.length - 2], hull[hull.length - 1], i) >= 0) hull.pop();
    hull.push(i);
  }
  hull.pop();
  if (hull.length < 3) return '';
  let d = '';
  hull.forEach((i, k) => {
    d += `${k ? 'L' : 'M'}${r2(points[i * 2])} ${r2(points[i * 2 + 1])}`;
  });
  return d + 'Z';
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const key in attrs) node.setAttribute(key, String(attrs[key]));
  return node;
}

/**
 * One part of the body: spheres joined into a silhouette, with paint on top clipped to it. A part may be squashed
 * sideways (a chest is deeper than it is wide); it is then drawn in a stretched space where its spheres are
 * circles again, and the stretch is put on its SVG group.
 */
export class Solid {
  readonly el: SVGGElement;
  /** Behind the body: fur that sticks out past the silhouette. */
  readonly fur: SVGPathElement;
  readonly shape: SVGPathElement;
  /** Paint on the body, clipped to its silhouette. */
  readonly over: SVGGElement;
  readonly clipId: string;

  /** Sphere centres (dog space), their radii, and where they land in this part's drawing space. */
  centers: V3[] = [];
  radii: number[] = [];
  qx: number[] = [];
  qy: number[] = [];
  top = 0;
  bottom = 0;

  /** Flat sides instead of arcs (low-poly). */
  faceted = false;
  /** Other elements drawn in this part's space (copies of its outline elsewhere): they get its stretch too. */
  readonly mirrors: SVGElement[] = [];
  readonly id: string;

  private basis: M3 = IDENTITY3;
  private k = 1;
  private li = [1, 0, 0, 1];
  private cam!: Camera;
  private stretched = false;

  constructor(id: string, defs: SVGDefsElement, fill: string) {
    this.id = id;
    this.clipId = `${id}-clip`;
    // The colour sits on the group, so a <use> of the outline elsewhere can paint it differently.
    this.el = svg('g', {fill});
    this.fur = svg('path', {id: `${id}-fur`});
    this.shape = svg('path', {id});
    this.over = svg('g', {'clip-path': `url(#${this.clipId})`});
    this.el.append(this.fur, this.shape, this.over);
    const clip = svg('clipPath', {id: this.clipId});
    clip.appendChild(svg('use', {href: `#${id}`}));
    defs.appendChild(clip);
  }

  /** Starts a frame: which way the part is turned and how much it is squashed along its own z axis. */
  begin(cam: Camera, basis: M3, k = 1) {
    this.cam = cam;
    this.basis = basis;
    this.k = k;
    if (k === 1) {
      if (this.stretched) {
        this.el.removeAttribute('transform');
        for (const mirror of this.mirrors) mirror.removeAttribute('transform');
      }
      this.stretched = false;
      this.li = [1, 0, 0, 1];
      return;
    }
    // The unit sphere, squashed and projected, is the ellipse {L u}: L is the square root of (M A)(M A)ᵀ.
    const m = cam.m, b = basis;
    const a0 = [m[0] * b[0] + m[1] * b[3] + m[2] * b[6], m[0] * b[1] + m[1] * b[4] + m[2] * b[7], (m[0] * b[2] + m[1] * b[5] + m[2] * b[8]) * k];
    const a1 = [m[3] * b[0] + m[4] * b[3] + m[5] * b[6], m[3] * b[1] + m[4] * b[4] + m[5] * b[7], (m[3] * b[2] + m[4] * b[5] + m[5] * b[8]) * k];
    const g00 = a0[0] * a0[0] + a0[1] * a0[1] + a0[2] * a0[2];
    const g01 = a0[0] * a1[0] + a0[1] * a1[1] + a0[2] * a1[2];
    const g11 = a1[0] * a1[0] + a1[1] * a1[1] + a1[2] * a1[2];
    const s = Math.sqrt(Math.max(1e-9, g00 * g11 - g01 * g01)), t = Math.sqrt(g00 + g11 + 2 * s);
    const l00 = (g00 + s) / t, l01 = g01 / t, l11 = (g11 + s) / t;
    const det = l00 * l11 - l01 * l01;
    this.li = [l11 / det, -l01 / det, -l01 / det, l00 / det];
    const transform = `matrix(${l00.toFixed(4)} ${l01.toFixed(4)} ${l01.toFixed(4)} ${l11.toFixed(4)} 0 0)`;
    this.el.setAttribute('transform', transform);
    for (const mirror of this.mirrors) mirror.setAttribute('transform', transform);
    this.stretched = true;
  }

  /** Sets the outline. */
  draw(d: string) {
    this.shape.setAttribute('d', d);
  }

  /** A point of the dog's space in this part's drawing space. */
  local(w: V3): [number, number] {
    const x = this.cam.x(w), y = this.cam.y(w);
    return [this.li[0] * x + this.li[1] * y, this.li[2] * x + this.li[3] * y];
  }

  setNodes(centers: V3[], radii: number[]) {
    this.centers = centers;
    this.radii = radii;
    let top = Infinity, bottom = -Infinity;
    for (let i = 0; i < centers.length; i++) {
      const [x, y] = this.local(centers[i]);
      this.qx[i] = x;
      this.qy[i] = y;
      top = Math.min(top, y - radii[i]);
      bottom = Math.max(bottom, y + radii[i]);
    }
    this.top = top;
    this.bottom = bottom;
  }

  /**
   * A point on sphere `i` in direction `n` (a unit vector in the part's own space), in drawing space, and how
   * squarely the surface there faces the viewer (negative: it is on the far side).
   */
  surface(i: number, n: V3, lift = 0): [number, number, number] {
    return this.point(this.centers[i], this.radii[i] + lift, n);
  }

  /** The same for a sphere anywhere (between two of the part's spheres, say). */
  point(c: V3, r: number, n: V3): [number, number, number] {
    const k = this.k;
    const o = rotate(this.basis, [n[0] * r, n[1] * r, n[2] * r * k]);
    const q = this.local([c[0] + o[0], c[1] + o[1], c[2] + o[2]]);
    const normal = rotate(this.basis, [n[0], n[1], n[2] / k]);
    return [q[0], q[1], this.cam.depth(normal)];
  }

  /** A point of the part's own space (relative to sphere `i`), in the dog's space. */
  world(i: number, offset: V3): V3 {
    const c = this.centers[i], o = rotate(this.basis, offset);
    return [c[0] + o[0], c[1] + o[1], c[2] + o[2]];
  }

  /** The silhouette of the spheres joined pair by pair. */
  silhouette(pairs: [number, number][]): string {
    let d = '';
    for (const [a, b] of pairs) d += this.hull(a, b);
    return d;
  }

  /** The outline around spheres `a` and `b`, grown by `grow`. */
  hull(a: number, b: number, grow = 0): string {
    const ra = this.radii[a] + grow, rb = this.radii[b] + grow;
    if (this.faceted) {
      return a === b ? circlePoly(this.qx[a], this.qy[a], ra) : hullPoly(this.qx[a], this.qy[a], ra, this.qx[b], this.qy[b], rb);
    }
    return a === b ? circlePath(this.qx[a], this.qy[a], ra) : hullPath(this.qx[a], this.qy[a], ra, this.qx[b], this.qy[b], rb);
  }

  /** A closed shape through points: smooth, or with corners in faceted styles. */
  blob(points: number[]): string {
    return this.faceted ? polyPath(points) : smoothPath(points);
  }

  /** A round patch as a shape, or nothing when all of it is round the far side. */
  cap(i: number, n: V3, angle: number, steps = 10, wobble?: number[], lift = 0): string {
    const points = this.patch(i, n, angle, steps, wobble, undefined, lift);
    return points.length >= 6 ? this.blob(points) : '';
  }

  /**
   * The outline of a round patch on sphere `i`, centred on direction `n` and `angle` wide, as points. Only the
   * part of the patch on the viewer's side is outlined: where the patch runs round to the far side, the outline
   * follows the sphere's edge instead. `wobble` makes the patch's own edge uneven.
   */
  patch(i: number, n: V3, angle: number, steps: number, wobble?: number[], out: number[] = [], lift = 0): number[] {
    // Two directions square to n.
    const helper: V3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = norm3([n[1] * helper[2] - n[2] * helper[1], n[2] * helper[0] - n[0] * helper[2], n[0] * helper[1] - n[1] * helper[0]]);
    const v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const cx = this.qx[i], cy = this.qy[i], r = this.radii[i] + lift;
    const points: [number, number, number][] = [];
    let seen = 0;
    for (let s = 0; s < steps; s++) {
      const phi = (s / steps) * Math.PI * 2;
      const a = wobble ? angle * wobble[s % wobble.length] : angle;
      const ca = Math.cos(a), sa = Math.sin(a), cp = Math.cos(phi) * sa, sp = Math.sin(phi) * sa;
      const p = this.surface(i, [n[0] * ca + u[0] * cp + v[0] * sp, n[1] * ca + u[1] * cp + v[1] * sp, n[2] * ca + u[2] * cp + v[2] * sp], lift);
      points.push(p);
      if (p[2] >= 0) seen++;
    }
    if (seen === steps) {
      for (const p of points) out.push(p[0], p[1]);
      return out;
    }
    const centre = this.surface(i, n, lift);
    if (!seen) {
      // All of the patch's edge is on the far side: either the patch is too, or it covers everything we see.
      if (centre[2] > 0) {
        for (let k = 0; k < 12; k++) out.push(cx + Math.cos(k * Math.PI / 6) * r, cy + Math.sin(k * Math.PI / 6) * r);
      }
      return out;
    }
    // The patch crosses the sphere's edge. Between the point where its outline goes out of sight and the point
    // where it comes back, follow the edge of the sphere, on the side the patch is on.
    const towards = Math.atan2(centre[1] - cy, centre[0] - cx);
    const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
    let start = 0;
    while (!(points[start][2] >= 0 && points[(start + steps - 1) % steps][2] < 0)) start++;
    for (let k = 0; k < steps; k++) {
      const p = points[(start + k) % steps];
      if (p[2] >= 0) {
        out.push(p[0], p[1]);
        continue;
      }
      // First hidden point of a run: bridge to the next visible one along the edge.
      const before = points[(start + k + steps - 1) % steps];
      if (before[2] < 0) continue;
      let j = k;
      while (points[(start + j) % steps][2] < 0) j++;
      const after = points[(start + j) % steps];
      const from = Math.atan2(before[1] - cy, before[0] - cx), to = Math.atan2(after[1] - cy, after[0] - cx);
      const first = wrap(towards - from), second = wrap(to - towards);
      for (const t of [0, 0.5, 1]) out.push(cx + Math.cos(from + first * t) * r, cy + Math.sin(from + first * t) * r);
      for (const t of [0.5, 1]) out.push(cx + Math.cos(towards + second * t) * r, cy + Math.sin(towards + second * t) * r);
    }
    return out;
  }

  /** How much light falls on the surface facing `n` (a direction in the part's space): -1 to 1, lit from the upper left. */
  light(n: V3): number {
    const w = norm3(rotate(this.basis, [n[0], n[1], n[2] / this.k]));
    return -0.4 * this.cam.x(w) - 0.72 * this.cam.y(w) + 0.5 * this.cam.depth(w);
  }

  /** Whether direction `n` on sphere `i` faces the viewer. */
  facing(i: number, n: V3): number {
    return this.cam.depth(rotate(this.basis, [n[0], n[1], n[2] / this.k]));
  }
}

/**
 * A tuft of fur from a point of the body out along a direction (both in the dog's space), as a small pointed
 * shape in a part's drawing space. Drawn behind the body, so only what sticks out past the silhouette shows.
 */
export function tuftPath(part: {local(w: V3): [number, number]}, from: V3, dir: V3, length: number, width: number): string {
  const [bx, by] = part.local(from);
  const [tx, ty] = part.local([from[0] + dir[0] * length, from[1] + dir[1] * length, from[2] + dir[2] * length]);
  const dx = tx - bx, dy = ty - by, l = Math.hypot(dx, dy);
  if (l < length * 0.25) return '';
  // Sideways across the tuft, turned so the shape goes round the same way as the hulls.
  const nx = -dy / l * width, ny = dx / l * width;
  return `M${r2(bx + nx)} ${r2(by + ny)}Q${r2(bx + dx * 0.5 + nx * 0.7)} ${r2(by + dy * 0.5 + ny * 0.7)} ${r2(tx)} ${r2(ty)}`
    + `Q${r2(bx + dx * 0.5 - nx * 0.4)} ${r2(by + dy * 0.5 - ny * 0.4)} ${r2(bx - nx)} ${r2(by - ny)}Z`;
}
