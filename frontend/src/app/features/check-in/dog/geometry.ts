/** Small vector, path, matrix and colour helpers for drawing and moving the dog. */

export type Vec = [number, number];

type Segment = {kind: 'L'; to: Vec} | {kind: 'C'; c1: Vec; c2: Vec; to: Vec};

/**
 * Builds an SVG path while remembering its segments, so the outline can also be sampled (fur tufts and curls
 * follow the outline of the part they grow on).
 */
export class PathBuilder {
  private parts: string[] = [];
  private segments: {from: Vec; seg: Segment}[] = [];
  private start: Vec = [0, 0];
  private cursor: Vec = [0, 0];

  M(x: number, y: number): this {
    this.parts.push(`M${f(x)} ${f(y)}`);
    this.start = this.cursor = [x, y];
    return this;
  }

  L(x: number, y: number): this {
    this.parts.push(`L${f(x)} ${f(y)}`);
    this.segments.push({from: this.cursor, seg: {kind: 'L', to: [x, y]}});
    this.cursor = [x, y];
    return this;
  }

  C(x1: number, y1: number, x2: number, y2: number, x: number, y: number): this {
    this.parts.push(`C${f(x1)} ${f(y1)} ${f(x2)} ${f(y2)} ${f(x)} ${f(y)}`);
    this.segments.push({from: this.cursor, seg: {kind: 'C', c1: [x1, y1], c2: [x2, y2], to: [x, y]}});
    this.cursor = [x, y];
    return this;
  }

  Z(): this {
    if (this.cursor[0] !== this.start[0] || this.cursor[1] !== this.start[1]) {
      this.segments.push({from: this.cursor, seg: {kind: 'L', to: this.start}});
    }
    this.parts.push('Z');
    this.cursor = this.start;
    return this;
  }

  toString(): string {
    const d = this.parts.join('');
    PathBuilder.capture?.set(d, this);
    return d;
  }

  /** While set, every path turned into a string is remembered by its string (the 3D model reads the outlines). */
  static capture: Map<string, PathBuilder> | null = null;

  /** The whole outline as points, `perSegment` per segment. */
  points(perSegment: number): Vec[] {
    return this.sample(this.segments.map((_, i) => i), perSegment).map(s => s.p);
  }

  /** Points along the outline with the outward direction there, `count` per segment of the given ones. */
  sample(segmentIndexes: number[], perSegment: number): {p: Vec; n: Vec}[] {
    const out: {p: Vec; n: Vec}[] = [];
    for (const index of segmentIndexes) {
      const item = this.segments[index];
      if (!item) continue;
      for (let i = 0; i < perSegment; i++) {
        const t = (i + 0.5) / perSegment;
        const p = pointAt(item.from, item.seg, t);
        const d = tangentAt(item.from, item.seg, t);
        const len = Math.hypot(d[0], d[1]) || 1;
        // Outlines are drawn clockwise on screen (y down), so the outward normal is the tangent turned left.
        out.push({p, n: [d[1] / len, -d[0] / len]});
      }
    }
    return out;
  }

  get segmentCount(): number {
    return this.segments.length;
  }
}

function pointAt(from: Vec, seg: Segment, t: number): Vec {
  if (seg.kind === 'L') return [lerp(from[0], seg.to[0], t), lerp(from[1], seg.to[1], t)];
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [
    a * from[0] + b * seg.c1[0] + c * seg.c2[0] + d * seg.to[0],
    a * from[1] + b * seg.c1[1] + c * seg.c2[1] + d * seg.to[1],
  ];
}

function tangentAt(from: Vec, seg: Segment, t: number): Vec {
  if (seg.kind === 'L') return [seg.to[0] - from[0], seg.to[1] - from[1]];
  const u = 1 - t;
  return [
    3 * u * u * (seg.c1[0] - from[0]) + 6 * u * t * (seg.c2[0] - seg.c1[0]) + 3 * t * t * (seg.to[0] - seg.c2[0]),
    3 * u * u * (seg.c1[1] - from[1]) + 6 * u * t * (seg.c2[1] - seg.c1[1]) + 3 * t * t * (seg.to[1] - seg.c2[1]),
  ];
}

export function f(n: number): string {
  return (Math.round(n * 100) / 100).toString();
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const DEG = Math.PI / 180;

/** Moves `value` towards `target` at a rate that does not depend on the frame rate. */
export function approach(value: number, target: number, rate: number, dt: number): number {
  return value + (target - value) * (1 - Math.exp(-rate * dt));
}

/** The shortest signed difference between two angles in degrees. */
export function angleDiff(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}

/** 2D affine matrix [a, b, c, d, e, f] as in SVG. */
export type Mat = [number, number, number, number, number, number];

export const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];

export function multiply(m: Mat, n: Mat): Mat {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

/** translate(x, y) rotate(deg) scale(sx, sy), the transform every bone uses. */
export function boneMatrix(x: number, y: number, deg: number, sx: number, sy: number): Mat {
  const r = deg * DEG, cos = Math.cos(r), sin = Math.sin(r);
  return [cos * sx, sin * sx, -sin * sy, cos * sy, x, y];
}

export function apply(m: Mat, p: Vec): Vec {
  return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
}

/** The rotation a matrix applies, in degrees. */
export function matAngle(m: Mat): number {
  return Math.atan2(m[1], m[0]) / DEG;
}

/** Seeded random numbers, so the same dog always gets the same spots. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* ---------- colour ---------- */

function parseHex(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  if (Number.isNaN(n) || h.length !== 6) return [128, 128, 128];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  return '#' + [r, g, b].map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
}

/** Mixes two colours; t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const x = parseHex(a), y = parseHex(b);
  return toHex([lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)]);
}

/** Darker (amount < 0) or lighter (amount > 0) version of a colour, keeping its hue warm like the reference art. */
export function shade(hex: string, amount: number): string {
  if (amount < 0) return mix(hex, '#3a1f10', -amount);
  return mix(hex, '#fff8ea', amount);
}

export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
}
