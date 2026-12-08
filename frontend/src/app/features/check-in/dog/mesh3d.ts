import {mix} from './geometry';

/**
 * A tiny 3D renderer for the low-poly reward toys: faceted meshes rotated in 3D, flat-shaded per face and drawn as
 * SVG polygons with dark edges, in the style of the HomeLab UI logo. Model space: x right, y down, z towards the
 * viewer.
 */

export type V3 = [number, number, number];
export type Mat3 = [number, number, number, number, number, number, number, number, number];

export interface Face {
  idx: number[];
  color: string;
  /** A point inside the solid the face belongs to, to tell its outside from its inside. */
  ref: V3;
}

export interface Mesh {
  verts: V3[];
  faces: Face[];
}

const EDGE = '#2a0b05';
const LIGHT: V3 = normalize([-0.45, -0.75, 0.55]);

function sub(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: V3, b: V3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

function centroid(points: V3[]): V3 {
  const c: V3 = [0, 0, 0];
  for (const p of points) {
    c[0] += p[0];
    c[1] += p[1];
    c[2] += p[2];
  }
  return [c[0] / points.length, c[1] / points.length, c[2] / points.length];
}

/* ------------------------------------------------------------------ rotation ------------------------------------- */

export function rotation(rx: number, ry: number, rz: number): Mat3 {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  // Rz * Ry * Rx
  return [
    cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx,
    sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx,
    -sy, cy * sx, cy * cx,
  ];
}

export function multiply3(a: Mat3, b: Mat3): Mat3 {
  const out = new Array(9).fill(0) as Mat3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
  }
  return out;
}

/** Rotation by `angle` around an axis, for tumbling in flight. */
export function axisRotation(axis: V3, angle: number): Mat3 {
  const [x, y, z] = normalize(axis);
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [
    t * x * x + c, t * x * y - s * z, t * x * z + s * y,
    t * x * y + s * z, t * y * y + c, t * y * z - s * x,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c,
  ];
}

/** Keeps a matrix that has been multiplied many times a proper rotation. */
export function orthonormalize(m: Mat3): Mat3 {
  const x = normalize([m[0], m[3], m[6]]);
  const y0: V3 = [m[1], m[4], m[7]];
  const z = normalize(cross(x, y0));
  const y = cross(z, x);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

/** Moves a rotation part of the way towards another (for settling on the floor). */
export function blend(a: Mat3, b: Mat3, t: number): Mat3 {
  return orthonormalize(a.map((v, i) => v + (b[i] - v) * t) as Mat3);
}

function applyMat(m: Mat3, v: V3): V3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

/* ------------------------------------------------------------------ rendering ------------------------------------ */

/** Draws a mesh as SVG polygons around 0,0, the far faces first. */
export function renderMesh(mesh: Mesh, rot: Mat3, scale = 1, edge = EDGE): string {
  const verts = mesh.verts.map(v => applyMat(rot, v));
  const items: {depth: number; svg: string}[] = [];
  for (const face of mesh.faces) {
    const points = face.idx.map(i => verts[i]);
    if (points.length < 3) continue;
    let n = normalize(cross(sub(points[1], points[0]), sub(points[2], points[0])));
    if (Number.isNaN(n[0]) || (n[0] === 0 && n[1] === 0 && n[2] === 0)) continue;
    const c = centroid(points);
    const ref = applyMat(rot, face.ref);
    if (dot(n, sub(c, ref)) < 0) n = [-n[0], -n[1], -n[2]];
    if (n[2] <= 0.01) continue;
    const light = dot(n, LIGHT);
    const intensity = 0.42 + 0.7 * Math.max(0, light);
    const color = intensity < 1 ? mix(face.color, '#1a0505', (1 - intensity) * 0.85) : mix(face.color, '#fff4c8', (intensity - 1) * 1.6);
    const pts = points.map(p => {
      const persp = 1 + p[2] * 0.004;
      return `${(p[0] * scale * persp).toFixed(2)},${(p[1] * scale * persp).toFixed(2)}`;
    }).join(' ');
    items.push({depth: c[2], svg: `<polygon points="${pts}" fill="${color}"/>`});
  }
  items.sort((a, b) => a.depth - b.depth);
  return `<g stroke="${edge}" stroke-width="${(0.55 * scale).toFixed(2)}" stroke-linejoin="round">${items.map(i => i.svg).join('')}</g>`;
}

/* ------------------------------------------------------------------ building ------------------------------------- */

export function merge(...meshes: Mesh[]): Mesh {
  const verts: V3[] = [];
  const faces: Face[] = [];
  for (const mesh of meshes) {
    const offset = verts.length;
    verts.push(...mesh.verts);
    faces.push(...mesh.faces.map(face => ({...face, idx: face.idx.map(i => i + offset)})));
  }
  return {verts, faces};
}

export function transform(mesh: Mesh, fn: (v: V3) => V3): Mesh {
  return {verts: mesh.verts.map(fn), faces: mesh.faces.map(face => ({...face, ref: fn(face.ref)}))};
}

export const move = (mesh: Mesh, d: V3) => transform(mesh, v => [v[0] + d[0], v[1] + d[1], v[2] + d[2]]);
export const turn = (mesh: Mesh, rx: number, ry: number, rz: number) => {
  const m = rotation(rx, ry, rz);
  return transform(mesh, v => applyMat(m, v));
};
export const stretch = (mesh: Mesh, sx: number, sy: number, sz: number) =>
  transform(mesh, v => [v[0] * sx, v[1] * sy, v[2] * sz]);

/**
 * A solid of revolution around the y axis from a profile of [radius, y] points, top to bottom: cups, discs, gems.
 * `color` picks a colour per band and segment, for the faceted two-tone look.
 */
export function lathe(profile: [number, number][], segments: number, color: (band: number, segment: number) => string,
                      caps = true, phase = 0): Mesh {
  const verts: V3[] = [];
  const faces: Face[] = [];
  profile.forEach(([r, y]) => {
    for (let k = 0; k < segments; k++) {
      const a = (k / segments) * Math.PI * 2 + phase;
      verts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
  });
  const middle = (Math.min(...profile.map(p => p[1])) + Math.max(...profile.map(p => p[1]))) / 2;
  // A flat band (a disc's face) has the solid on its far side, not in its own plane.
  const ref = (band: number): V3 => profile[band][1] === profile[band + 1][1]
    ? [0, middle, 0]
    : [0, (profile[band][1] + profile[band + 1][1]) / 2, 0];
  for (let i = 0; i < profile.length - 1; i++) {
    for (let k = 0; k < segments; k++) {
      const a = i * segments + k, b = i * segments + (k + 1) % segments;
      const c = (i + 1) * segments + (k + 1) % segments, d = (i + 1) * segments + k;
      const idx = [a, b, c, d].filter((v, j, all) => all.findIndex(w => same(verts[w], verts[v])) === j);
      faces.push({idx, color: color(i, k), ref: ref(i)});
    }
  }
  if (caps) {
    const top = profile[0], bottom = profile[profile.length - 1];
    if (top[0] > 0.01) {
      faces.push({idx: Array.from({length: segments}, (_, k) => k), color: color(-1, 0), ref: [0, top[1] + 1, 0]});
    }
    if (bottom[0] > 0.01) {
      const start = (profile.length - 1) * segments;
      faces.push({idx: Array.from({length: segments}, (_, k) => start + k), color: color(profile.length, 0), ref: [0, bottom[1] - 1, 0]});
    }
  }
  return {verts, faces};
}

function same(a: V3, b: V3): boolean {
  return Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(a[2] - b[2]) < 1e-6;
}

export function box(w: number, h: number, d: number, color: string | ((side: number) => string)): Mesh {
  const x = w / 2, y = h / 2, z = d / 2;
  const verts: V3[] = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
  const sides = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]];
  const pick = typeof color === 'string' ? () => color : color;
  return {verts, faces: sides.map((idx, i) => ({idx, color: pick(i), ref: [0, 0, 0] as V3}))};
}

/** A low-poly sphere (icosahedron, optionally split once). */
export function icosphere(r: number, color: (face: number) => string, split = false): Mesh {
  const t = (1 + Math.sqrt(5)) / 2;
  let verts: V3[] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v => normalize(v as V3));
  let tris = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6],
    [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  if (split) {
    const cache = new Map<string, number>();
    const mid = (a: number, b: number) => {
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (!cache.has(key)) {
        verts.push(normalize([(verts[a][0] + verts[b][0]) / 2, (verts[a][1] + verts[b][1]) / 2, (verts[a][2] + verts[b][2]) / 2]));
        cache.set(key, verts.length - 1);
      }
      return cache.get(key)!;
    };
    tris = tris.flatMap(([a, b, c]) => {
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]];
    });
  }
  verts = verts.map(v => [v[0] * r, v[1] * r, v[2] * r]);
  return {verts, faces: tris.map((idx, i) => ({idx, color: color(i), ref: [0, 0, 0] as V3}))};
}

/** A flat outline pushed out into a slab (stars, badges). */
export function extrude(outline: [number, number][], depth: number, front: string, side: string): Mesh {
  const n = outline.length, z = depth / 2;
  const verts: V3[] = [...outline.map(([x, y]) => [x, y, z] as V3), ...outline.map(([x, y]) => [x, y, -z] as V3)];
  const faces: Face[] = [
    {idx: outline.map((_, i) => i), color: front, ref: [0, 0, 0]},
    {idx: outline.map((_, i) => n + i), color: front, ref: [0, 0, 0]},
  ];
  for (let i = 0; i < n; i++) {
    faces.push({idx: [i, (i + 1) % n, n + (i + 1) % n, n + i], color: side, ref: [0, 0, 0]});
  }
  return {verts, faces};
}

/** A star made of a raised point per arm, so each arm has a light and a dark facet. */
export function star(points: number, outer: number, inner: number, depth: number, light: string, dark: string): Mesh {
  const verts: V3[] = [[0, 0, depth], [0, 0, -depth]];
  const rim: number[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    verts.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
    rim.push(verts.length - 1);
  }
  const faces: Face[] = [];
  rim.forEach((v, i) => {
    const next = rim[(i + 1) % rim.length];
    faces.push({idx: [0, v, next], color: i % 2 === 0 ? light : dark, ref: [0, 0, 0]});
    faces.push({idx: [1, v, next], color: i % 2 === 0 ? dark : light, ref: [0, 0, 0]});
  });
  return {verts, faces};
}

/* ------------------------------------------------------------------ the reward meshes ----------------------------- */

export interface MetalPalette {
  light: string;
  mid: string;
  dark: string;
  deep: string;
}

export const GOLD: MetalPalette = {light: '#ffd23a', mid: '#f59e0b', dark: '#d9661a', deep: '#a8360f'};
export const SILVER: MetalPalette = {light: '#f3f4f6', mid: '#c9ced6', dark: '#9aa3ae', deep: '#6b7280'};
export const BRONZE: MetalPalette = {light: '#f0a35c', mid: '#c46a2b', dark: '#9a4a1c', deep: '#6e3010'};

const pick = <T>(items: T[], i: number): T => items[((i % items.length) + items.length) % items.length];
const facet = (p: MetalPalette) => (band: number, k: number) => pick([p.light, p.mid, p.dark, p.mid], band + k);

/** A box narrowing towards +x (a muzzle). */
function frustum(length: number, h0: number, d0: number, h1: number, d1: number, color: (side: number) => string): Mesh {
  const verts: V3[] = [[0, -h0 / 2, -d0 / 2], [0, h0 / 2, -d0 / 2], [0, h0 / 2, d0 / 2], [0, -h0 / 2, d0 / 2],
    [length, -h1 / 2, -d1 / 2], [length, h1 / 2, -d1 / 2], [length, h1 / 2, d1 / 2], [length, -h1 / 2, d1 / 2]];
  const sides = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5], [0, 1, 5, 4], [3, 2, 6, 7]];
  const ref: V3 = [length / 2, 0, 0];
  return {verts, faces: sides.map((idx, i) => ({idx, color: color(i), ref}))};
}

/** A low-poly dog head like the one in the HomeLab UI logo, looking right. */
export function dogHead(p: MetalPalette = GOLD): Mesh {
  const tones = [p.light, p.mid, p.dark, p.mid, p.light, p.deep];
  const skull = stretch(icosphere(7.5, i => pick(tones, i * 5)), 1.05, 0.95, 0.92);
  const muzzle = move(frustum(9, 7, 7.5, 4.6, 5.2, side => [p.mid, p.light, p.light, p.dark, p.mid, p.mid][side]), [3, 1.6, 0]);
  const nose = move(frustum(2.2, 3.2, 4, 2.4, 3, () => '#3a1208'), [11.6, 0.2, 0]);
  const jaw = move(frustum(7, 2.4, 5.6, 1.6, 4, () => p.dark), [3.5, 5.6, 0]);
  const brow = move(frustum(7, 1.6, 9, 1, 6.5, side => side === 2 ? p.light : p.mid), [0, -6, 0]);
  const ear = (side: number): Mesh => {
    const ref: V3 = [-2, 5, side * 5];
    return move({
      verts: [[3, -2, side * 0.8], [-5, -2, side * 1.6], [-1, 13, side * 3.6], [0.5, 3, side * 3.2]],
      faces: [
        {idx: [0, 1, 2], color: side > 0 ? p.dark : p.mid, ref},
        {idx: [0, 2, 3], color: p.light, ref},
        {idx: [1, 2, 3], color: p.deep, ref},
      ],
    }, [-2, -4, side * 5.5]);
  };
  const neck = move(lathe([[4.5, 0], [6, 6], [8, 11]], 6, facet(p)), [-2, 5, 0]);
  return merge(neck, skull, brow, jaw, muzzle, nose, ear(1), ear(-1));
}

export function trophy(p: MetalPalette, topper: 'none' | 'star' | 'dog'): Mesh {
  const cup = lathe([[9.5, -13], [8.6, -8], [6, -3], [2.2, 0.5], [1.7, 4], [3.2, 6], [7, 7], [7, 10.5]], 8,
    (band, k) => band === -1 ? p.deep : facet(p)(band, k), true, Math.PI / 8);
  const handle = (side: number) => merge(
    move(box(2, 1.8, 1.8, p.mid), [side * 10.6, -11, 0]),
    move(box(1.8, 6, 1.8, p.dark), [side * 11.6, -8, 0]),
    move(box(3, 1.8, 1.8, p.mid), [side * 9.8, -5, 0]),
  );
  const plate = move(box(5, 2, 0.6, p.light), [0, 8.8, 7.1]);
  const parts = [cup, handle(1), handle(-1), plate];
  if (topper === 'star') parts.push(move(star(5, 4.5, 2, 1.6, p.light, p.dark), [0, -18.5, 0]));
  if (topper === 'dog') parts.push(move(stretch(dogHead(p), 0.5, 0.5, 0.5), [-0.5, -18.5, 0]));
  return move(merge(...parts), [0, topper === 'none' ? 0 : 3, 0]);
}

export function goldenBone(): Mesh {
  const p = GOLD;
  const shaft = turn(lathe([[2.6, -8], [3, 0], [2.6, 8]], 6, facet(p), false), 0, 0, Math.PI / 2);
  const knob = (x: number, y: number) => move(icosphere(3.9, i => [p.light, p.mid, p.dark][i % 3]), [x, y, 0]);
  return merge(shaft, knob(-9.5, -2.6), knob(-9.5, 2.6), knob(9.5, -2.6), knob(9.5, 2.6));
}

export function polyBall(): Mesh {
  const colors = ['#ffd23a', '#f59e0b', '#ea580c', '#fbbf24', '#d9661a'];
  return icosphere(10.5, i => colors[(i * 7) % colors.length], true);
}

export function polyStar(): Mesh {
  return star(5, 13, 5.6, 4, GOLD.light, GOLD.dark);
}

export function amberGem(): Mesh {
  const colors = ['#ffcf4a', '#f59e0b', '#ea7a0c', '#fbbf24'];
  return lathe([[5.5, -7], [10, -2.5], [0, 10]], 8, (band, k) => band === -1 ? '#ffe28a' : pick(colors, band * 2 + k));
}

export function medal(): Mesh {
  const disc = turn(lathe([[0, -1.6], [9, -1.6], [10, 0], [9, 1.6], [0, 1.6]], 10,
    (band, k) => pick([GOLD.light, GOLD.mid, GOLD.dark, GOLD.mid], band + k), false), Math.PI / 2, 0, 0);
  const face = move(star(5, 5.5, 2.4, 1.2, GOLD.light, GOLD.dark), [0, 0, 1.8]);
  const ribbon = (side: number) => move(turn(box(4, 10, 0.8, side > 0 ? '#2563eb' : '#dc2626'), 0, 0, side * 0.35), [side * 2.5, -13, 0]);
  return merge(ribbon(1), ribbon(-1), disc, face);
}

export function goldFrisbee(): Mesh {
  return lathe([[0, -2.6], [9, -2.2], [13, 0], [12.4, 1.6], [0, 1.2]], 12,
    (band, k) => band === -1 ? GOLD.light : pick([GOLD.light, GOLD.mid, GOLD.dark], band + k), false);
}
