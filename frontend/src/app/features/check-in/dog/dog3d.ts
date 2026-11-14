import * as THREE from 'three';
import {BonePose, DogRig, DogView, ModelPart, RigMetrics, RigState} from './dog-rig';
import {DogSpec} from './companion';
import {DogStyleId} from './styles';
import {DEG, Vec} from './geometry';
import {findAccessory} from './accessories';

/**
 * The dog as a 3D model, for the 3D styles. It is built from the very same shapes as the 2D illustration: every
 * side-view part's silhouette is inflated into a rounded solid (each slice of the outline becomes an ellipse), and
 * the part's painted coat (colours, markings, pattern) is projected onto it from the side. A hidden 2D rig does
 * the posing, so poses, leg IK, gaits and every animation are shared with the 2D styles; its bone transforms are
 * copied onto the model each frame. Turning round is a real rotation of the model.
 *
 * All 3D dogs share one WebGL renderer and copy its picture into their own canvas, so any number of dogs (editor
 * thumbnails included) use a single WebGL context.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const XHTML_NS = 'http://www.w3.org/1999/xhtml';
const EDGE_COLOR = 0x2a0b05;

let sharedRenderer: THREE.WebGLRenderer | null = null;

function renderer(): THREE.WebGLRenderer {
  if (!sharedRenderer) {
    sharedRenderer = new THREE.WebGLRenderer({alpha: true, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: true});
    sharedRenderer.setClearColor(0x000000, 0);
    sharedRenderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  return sharedRenderer;
}

interface StyleSettings {
  /** Slices along a part and points around each slice. */
  slices: number;
  ring: number;
  flat: boolean;
  material: (map: THREE.Texture | null, color: THREE.Color) => THREE.Material;
  edges: boolean;
  outline: boolean;
  /** Render this many times smaller and scale up with hard pixels. */
  pixel: number;
}

let toonGradient: THREE.DataTexture | null = null;

function styleSettings(style: DogStyleId): StyleSettings {
  switch (style) {
    case 'lowpoly':
      return {
        slices: 7, ring: 6, flat: true, edges: true, outline: false, pixel: 1,
        material: (map, color) => new THREE.MeshStandardMaterial({map, color: map ? 0xffffff : color, flatShading: true, roughness: 0.8, metalness: 0.05}),
      };
    case 'toon':
      if (!toonGradient) {
        toonGradient = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]), 3, 1);
        toonGradient.minFilter = toonGradient.magFilter = THREE.NearestFilter;
        toonGradient.needsUpdate = true;
      }
      return {
        slices: 18, ring: 14, flat: false, edges: false, outline: true, pixel: 1,
        material: (map, color) => new THREE.MeshToonMaterial({map, color: map ? 0xffffff : color, gradientMap: toonGradient}),
      };
    case 'pixel':
      return {
        slices: 10, ring: 8, flat: true, edges: false, outline: false, pixel: 4,
        material: (map, color) => new THREE.MeshLambertMaterial({map, color: map ? 0xffffff : color, flatShading: true}),
      };
    default:
      // Vinyl figure: smooth and glossy.
      return {
        slices: 22, ring: 18, flat: false, edges: false, outline: false, pixel: 1,
        material: (map, color) => new THREE.MeshPhysicalMaterial({map, color: map ? 0xffffff : color, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.25}),
      };
  }
}

/** How round each part is across (depth as a share of its height), and along which axis it is sliced. */
function partShape(name: string, points: Vec[]): {axis: 0 | 1; depth: (t: number, a: number) => number} {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const wide = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
  if (name === 'torso') return {axis: 0, depth: t => 0.72 + 0.08 * Math.sin(t * Math.PI)};
  if (name === 'head') return {axis: 0, depth: (_t, a) => a > 24 ? 0.62 : 0.88};
  if (name === 'jaw') return {axis: 0, depth: () => 0.62};
  if (name === 'neck') return {axis: 1, depth: () => 0.85};
  if (name.endsWith('Upper')) return {axis: 1, depth: () => 0.7};
  if (name.endsWith('Lower')) return {axis: 1, depth: () => 0.95};
  if (name.endsWith('Paw')) return {axis: 0, depth: () => 1.1};
  if (name.startsWith('ear')) return {axis: wide ? 0 : 1, depth: () => 0.16};
  return {axis: wide ? 0 : 1, depth: () => 0.85};
}

/**
 * Inflates a closed outline (2D, y down) into a solid: slices across `axis`, each an ellipse as tall as the
 * outline there and `depth` times as deep. UVs project the outline's box from the side.
 */
function inflate(points: Vec[], axis: 0 | 1, depth: (t: number, a: number) => number, slices: number, ring: number):
  {geometry: THREE.BufferGeometry; depthAt: (a: number) => number} {
  const b = 1 - axis;
  const as = points.map(p => p[axis]);
  const a0 = Math.min(...as), a1 = Math.max(...as);
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const positions: number[] = [], uvs: number[] = [], index: number[] = [];
  const sliceInfo: {a: number; rz: number}[] = [];
  const push = (x: number, y: number, z: number) => {
    positions.push(x, -y, z);
    uvs.push((x - box[0]) / Math.max(1e-6, box[2] - box[0]), 1 - (y - box[1]) / Math.max(1e-6, box[3] - box[1]));
  };
  for (let i = 0; i <= slices; i++) {
    const t = i / slices;
    // Denser slices near the ends round them off.
    const a = a0 + (a1 - a0) * (1 - Math.cos(Math.PI * (0.02 + 0.96 * t))) / 2;
    const hits: number[] = [];
    for (let k = 0; k < points.length; k++) {
      const p = points[k], q = points[(k + 1) % points.length];
      if ((p[axis] - a) * (q[axis] - a) <= 0 && p[axis] !== q[axis]) {
        hits.push(p[b] + (a - p[axis]) / (q[axis] - p[axis]) * (q[b] - p[b]));
      }
    }
    if (!hits.length) {
      const nearest = points.reduce((best, p) => Math.abs(p[axis] - a) < Math.abs(best[axis] - a) ? p : best);
      hits.push(nearest[b]);
    }
    const lo = Math.min(...hits), hi = Math.max(...hits);
    const c = (lo + hi) / 2, rb = Math.max(0.05, (hi - lo) / 2), rz = rb * depth(t, a);
    sliceInfo.push({a, rz});
    for (let k = 0; k < ring; k++) {
      const phi = (k / ring) * Math.PI * 2;
      const bb = c + rb * Math.cos(phi), z = rz * Math.sin(phi);
      if (axis === 0) push(a, bb, z); else push(bb, a, z);
    }
  }
  for (let i = 0; i < slices; i++) {
    for (let k = 0; k < ring; k++) {
      const p = i * ring + k, q = i * ring + (k + 1) % ring, r = (i + 1) * ring + (k + 1) % ring, s = (i + 1) * ring + k;
      // Swapping the axes mirrors the solid, so the winding (and with it the outside) flips with the axis.
      if (axis === 1) index.push(p, q, r, p, r, s); else index.push(p, r, q, p, s, r);
    }
  }
  // Close both ends.
  for (const end of [0, slices]) {
    const centre = positions.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < ring; k++) {
      cx += positions[(end * ring + k) * 3];
      cy += positions[(end * ring + k) * 3 + 1];
      cz += positions[(end * ring + k) * 3 + 2];
    }
    positions.push(cx / ring, cy / ring, cz / ring);
    uvs.push(uvs[end * ring * 2], uvs[end * ring * 2 + 1]);
    for (let k = 0; k < ring; k++) {
      const p = end * ring + k, q = end * ring + (k + 1) % ring;
      if ((end === 0) === (axis === 1)) index.push(centre, q, p); else index.push(centre, p, q);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const depthAt = (a: number) => {
    let best = sliceInfo[0];
    for (const s of sliceInfo) if (Math.abs(s.a - a) < Math.abs(best.a - a)) best = s;
    return best.rz;
  };
  return {geometry, depthAt};
}

/** Paints a part's coat into a texture: its SVG drawn over the base colour (async; the model shows the base colour until then). */
function paintTexture(part: ModelPart, base: string, onReady: () => void): THREE.CanvasTexture {
  const xs = part.points.map(p => p[0]), ys = part.points.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x0), h = Math.max(1, Math.max(...ys) - y0);
  const k = 256 / Math.max(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(8, Math.round(w * k));
  canvas.height = Math.max(8, Math.round(h * k));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const svg = `<svg xmlns="${SVG_NS}" viewBox="${x0} ${y0} ${w} ${h}" width="${canvas.width}" height="${canvas.height}" preserveAspectRatio="none">`
    + `<defs>${part.defs}</defs>${part.paint}</svg>`;
  const image = new Image();
  const url = URL.createObjectURL(new Blob([svg], {type: 'image/svg+xml'}));
  image.onload = () => {
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    texture.needsUpdate = true;
    onReady();
  };
  image.onerror = () => URL.revokeObjectURL(url);
  image.src = url;
  return texture;
}

/** Pushes a copy of the geometry out along its normals, drawn black from the inside: an ink outline. */
function outlineMesh(geometry: THREE.BufferGeometry, width: number): THREE.Mesh {
  const g = geometry.clone();
  const pos = g.getAttribute('position'), normal = g.getAttribute('normal');
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, pos.getX(i) + normal.getX(i) * width, pos.getY(i) + normal.getY(i) * width, pos.getZ(i) + normal.getZ(i) * width);
  }
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({color: 0x161616, side: THREE.BackSide}));
}

export class Dog3D implements DogView {
  readonly root: SVGGElement;
  readonly metrics: RigMetrics;
  private readonly rig: DogRig;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(0, 1, 0, -1, -2000, 2000);
  private readonly model = new THREE.Group();
  private readonly groups = new Map<string, THREE.Group>();
  private readonly object: SVGForeignObjectElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly small: HTMLCanvasElement | null;
  private readonly settings: StyleSettings;
  private eyes: THREE.Object3D[] = [];
  private mouth: THREE.Object3D | null = null;
  private last: RigState | null = null;
  private disposed = false;
  private yaw = 0;
  private sign = 1;

  constructor(spec: DogSpec, readonly style: DogStyleId) {
    this.rig = new DogRig(spec, 'sticker');
    this.metrics = this.rig.metrics;
    this.settings = styleSettings(style);
    this.root = document.createElementNS(SVG_NS, 'g') as SVGGElement;
    this.root.classList.add('dog', 'dog-3d');
    this.object = document.createElementNS(SVG_NS, 'foreignObject') as SVGForeignObjectElement;
    this.canvas = document.createElementNS(XHTML_NS, 'canvas') as HTMLCanvasElement;
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    if (this.settings.pixel > 1) this.canvas.style.imageRendering = 'pixelated';
    this.object.appendChild(this.canvas);
    this.root.appendChild(this.object);
    this.small = this.settings.pixel > 1 ? document.createElement('canvas') : null;

    this.scene.add(new THREE.HemisphereLight(0xfff6e8, 0x6b5a4a, style === 'toon' ? 1.6 : 1.25));
    const sun = new THREE.DirectionalLight(0xffffff, style === 'toon' ? 1.6 : 1.9);
    sun.position.set(-0.6, 1, 1.1);
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0xbfd8ff, 0.6);
    rim.position.set(0.8, 0.4, -1);
    this.scene.add(rim);
    this.camera.position.set(0, 0, 1000);
    this.scene.add(this.model);
    this.build(spec);
  }

  private build(spec: DogSpec) {
    // Bones, as in the 2D rig: positions are set every frame from its poses.
    const poses = this.rig.bonePoses();
    for (const pose of poses) {
      const group = new THREE.Group();
      group.name = pose.name;
      this.groups.set(pose.name, group);
      (pose.parent ? this.groups.get(pose.parent)! : this.model).add(group);
    }
    const s = this.settings;
    const refresh = () => this.redraw();
    const depthOf = new Map<string, (a: number) => number>();
    for (const part of this.rig.modelParts()) {
      const {axis, depth} = partShape(part.name, part.points);
      const {geometry, depthAt} = inflate(part.points, axis, depth, s.slices, s.ring);
      depthOf.set(part.name, depthAt);
      const texture = paintTexture(part, spec.colors.base, refresh);
      const mesh = new THREE.Mesh(geometry, s.material(texture, new THREE.Color(spec.colors.base)));
      const group = this.groups.get(part.bone)!;
      group.add(mesh);
      if (s.outline) group.add(outlineMesh(geometry, part.name.startsWith('ear') ? 0.5 : 0.9));
      if (s.edges) {
        group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 28),
          new THREE.LineBasicMaterial({color: EDGE_COLOR, transparent: true, opacity: 0.45})));
      }
    }
    this.buildFace(spec, depthOf.get('head') ?? (() => 12));
    this.buildGear(spec);
  }

  private material(color: string | number): THREE.Material {
    return this.settings.material(null, new THREE.Color(color));
  }

  private add(bone: string, mesh: THREE.Object3D, x: number, y: number, z: number) {
    mesh.position.set(x, -y, z);
    this.groups.get(bone)?.add(mesh);
    if (this.settings.outline && mesh instanceof THREE.Mesh && mesh.geometry.getAttribute('normal')) {
      const ink = outlineMesh(mesh.geometry, 0.5);
      ink.position.copy(mesh.position);
      ink.rotation.copy(mesh.rotation);
      ink.scale.copy(mesh.scale);
      this.groups.get(bone)?.add(ink);
    }
  }

  private buildFace(spec: DogSpec, headDepth: (a: number) => number) {
    const g = this.rig.headGeometry();
    const seg = this.settings.flat ? 6 : 16;
    // Eyes on both sides of the head, set into its surface.
    const eyeZ = headDepth(g.eye[0]) * 0.86;
    for (const side of [1, -1]) {
      const eye = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(3.3 * spec.shape.eyeSize, seg, Math.max(4, seg - 4)), new THREE.MeshStandardMaterial({color: spec.colors.eye, roughness: 0.2}));
      ball.scale.set(1, 1.1, 0.55);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.9, 6, 4), new THREE.MeshBasicMaterial({color: 0xffffff}));
      shine.position.set(1, 1.2, 1.8);
      eye.add(ball, shine);
      this.add('head', eye, g.eye[0], g.eye[1], side * eyeZ);
      this.eyes.push(eye);
    }
    // Nose at the tip of the muzzle.
    const nose = new THREE.Mesh(new THREE.SphereGeometry(3.6 * spec.shape.noseSize, seg, Math.max(4, seg - 4)), new THREE.MeshStandardMaterial({color: spec.colors.nose, roughness: 0.25}));
    nose.scale.set(0.9, 0.75, 1.1);
    this.add('head', nose, g.noseX - 0.5, -11, 0);
    // Inside of the mouth, seen when the jaw opens.
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(Math.max(4, g.noseX - 22), 3.6, headDepth(g.noseX - 10) * 1.1), new THREE.MeshBasicMaterial({color: 0x5b2330}));
    this.add('head', mouth, (g.noseX + 12) / 2, g.mouthBottom + 1.2, 0);
    this.mouth = mouth;
    // Tongue, hanging from the tongue bone.
    const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(2.6, 7, 4, seg), this.material('#ec8ea4'));
    tongue.scale.set(1, 1, 0.45);
    this.add('tongue', tongue, 0, 5, 0);

    // Neckwear.
    const half = g.neckHalf;
    if (spec.collar && spec.neckwear !== 'none') {
      if (spec.neckwear === 'collar' || spec.neckwear === 'bowtie') {
        const collar = new THREE.Mesh(new THREE.TorusGeometry(half * 0.92, 1.8, 6, seg + 6), this.material(spec.collar));
        collar.rotation.x = Math.PI / 2;
        collar.scale.set(1, 0.8, 1);
        this.add('neck', collar, 0, g.collarY, 0);
        if (spec.tag && spec.neckwear === 'collar') {
          const tag = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.8, seg), new THREE.MeshStandardMaterial({color: 0xf5c84b, metalness: 0.6, roughness: 0.3}));
          tag.rotation.z = Math.PI / 2;
          this.add('neck', tag, half * 0.95, g.collarY + 5, 0);
        }
        if (spec.neckwear === 'bowtie') {
          for (const side of [1, -1]) {
            const wing = new THREE.Mesh(new THREE.ConeGeometry(3.5, 6, 4), this.material(spec.collar));
            wing.rotation.z = side * Math.PI / 2;
            this.add('neck', wing, half + 1, g.collarY + 2 + side * 3, 0);
          }
        }
      } else {
        const bandana = new THREE.Mesh(new THREE.ConeGeometry(half * 1.05, 14, 3, 1), this.material(spec.collar));
        bandana.rotation.z = Math.PI;
        bandana.scale.set(1, 1, 0.5);
        this.add('neck', bandana, half * 0.55, g.collarY + 6, 0);
      }
    }
  }

  /** Rewards worn on the head, eyes and neck, as small 3D props. */
  private buildGear(spec: DogSpec) {
    const g = this.rig.headGeometry();
    const crown: Vec = [3, -30];
    const seg = this.settings.flat ? 6 : 18;
    const mat = (c: string | number, metal = false) => metal
      ? new THREE.MeshStandardMaterial({color: c, metalness: 0.7, roughness: 0.3, flatShading: this.settings.flat})
      : this.material(c);
    const hat = (object: THREE.Object3D, tilt = -0.25) => {
      object.rotation.z = tilt;
      this.add('head', object, crown[0], crown[1] + 2, 0);
    };
    const head = findAccessory(spec.gear.head)?.id;
    const group = () => new THREE.Group();
    switch (head) {
      case 'partyHat': {
        const h = group();
        const cone = new THREE.Mesh(new THREE.ConeGeometry(7, 20, seg), mat('#8b5cf6'));
        cone.position.y = 10;
        const pom = new THREE.Mesh(new THREE.SphereGeometry(2.6, seg, 8), mat('#ff5d8f'));
        pom.position.y = 21;
        const band = new THREE.Mesh(new THREE.TorusGeometry(5.4, 1, 6, seg), mat('#ffd166'));
        band.rotation.x = Math.PI / 2;
        band.position.y = 6;
        h.add(cone, pom, band);
        hat(h);
        break;
      }
      case 'beanie': {
        const h = group();
        const dome = new THREE.Mesh(new THREE.SphereGeometry(11, seg, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#ef4444'));
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(10.5, 2, 8, seg), mat('#f4f1ea'));
        cuff.rotation.x = Math.PI / 2;
        const pom = new THREE.Mesh(new THREE.SphereGeometry(3.2, seg, 8), mat('#f4f1ea'));
        pom.position.y = 11.5;
        h.add(dome, cuff, pom);
        hat(h, -0.2);
        break;
      }
      case 'cowboyHat': {
        const h = group();
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 1.2, seg), mat('#a0642c'));
        const top = new THREE.Mesh(new THREE.CylinderGeometry(7, 8, 11, seg), mat('#b8763a'));
        top.position.y = 6;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(8.1, 8.1, 2, seg), mat('#3b2416'));
        band.position.y = 1.6;
        h.add(brim, top, band);
        hat(h, -0.15);
        break;
      }
      case 'wizardHat': {
        const h = group();
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 1, seg), mat('#4c1d95'));
        const cone = new THREE.Mesh(new THREE.ConeGeometry(8, 27, seg), mat('#6d28d9'));
        cone.position.set(1, 14, 0);
        cone.rotation.z = -0.15;
        const starMesh = new THREE.Mesh(new THREE.OctahedronGeometry(2.4), mat('#fde047', true));
        starMesh.position.set(1.5, 10, 7);
        h.add(brim, cone, starMesh);
        hat(h, -0.2);
        break;
      }
      case 'crown': {
        const h = group();
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 5, seg, 1, true), mat('#fbbf24', true));
        (ring.material as THREE.Material).side = THREE.DoubleSide;
        ring.position.y = 2.5;
        h.add(ring);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const spike = new THREE.Mesh(new THREE.ConeGeometry(1.8, 6, 4), mat('#fbbf24', true));
          spike.position.set(Math.cos(a) * 8.5, 7.5, Math.sin(a) * 8.5);
          const jewel = new THREE.Mesh(new THREE.SphereGeometry(1.2, 6, 4), mat(['#ef4444', '#3b82f6', '#22c55e'][i % 3]));
          jewel.position.set(Math.cos(a) * 9.2, 2.5, Math.sin(a) * 9.2);
          h.add(spike, jewel);
        }
        hat(h, -0.15);
        break;
      }
      case 'propellerCap': {
        const h = group();
        const dome = new THREE.Mesh(new THREE.SphereGeometry(10, seg, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#3b82f6'));
        const peak = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.8, seg, 1, false, -0.9, 1.8), mat('#1e40af'));
        peak.position.set(6, 0, 0);
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 4, 6), mat('#2a1a12'));
        stick.position.y = 11.5;
        const blades = new THREE.Mesh(new THREE.BoxGeometry(16, 0.6, 2.4), mat('#ef4444'));
        blades.position.y = 13.5;
        blades.name = 'propeller';
        h.add(dome, peak, stick, blades);
        hat(h, -0.2);
        break;
      }
      case 'headphones': {
        const band = new THREE.Mesh(new THREE.TorusGeometry(13, 1.4, 6, seg, Math.PI), mat('#1f2937'));
        band.rotation.y = Math.PI / 2;
        this.add('head', band, g.earPivot[0] + 2, g.earPivot[1] + 6, 0);
        for (const side of [1, -1]) {
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 3, seg), mat('#8b5cf6'));
          cup.rotation.x = Math.PI / 2;
          this.add('head', cup, g.earPivot[0] + 2, g.earPivot[1] + 6, side * 13);
        }
        break;
      }
    }
    const eyes = findAccessory(spec.gear.eyes)?.id;
    if (eyes) {
      const depth = 12;
      for (const side of [1, -1]) {
        const lens = eyes === 'sunglasses'
          ? new THREE.Mesh(new THREE.BoxGeometry(9, 6, 1), new THREE.MeshStandardMaterial({color: 0x111827, roughness: 0.15, metalness: 0.4}))
          : new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.7, 6, seg), mat('#b45309', true));
        lens.rotation.y = Math.PI / 2 * 0.15 * side;
        this.add('head', lens, g.eye[0] + 1, g.eye[1], side * depth);
      }
    }
    const neck = findAccessory(spec.gear.neck)?.id;
    if (neck === 'goldChain' || neck === 'scarf') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(g.neckHalf * 0.98, neck === 'scarf' ? 3 : 0.9, 6, seg + 6),
        neck === 'scarf' ? mat('#ef4444') : mat('#f59e0b', true));
      ring.rotation.x = Math.PI / 2;
      this.add('neck', ring, 0, g.collarY + 2, 0);
      const hanging = neck === 'scarf'
        ? new THREE.Mesh(new THREE.BoxGeometry(5, 14, 2), mat('#ef4444'))
        : new THREE.Mesh(new THREE.OctahedronGeometry(3.4), mat('#fbbf24', true));
      this.add('neck', hanging, g.neckHalf * 0.6, g.collarY + (neck === 'scarf' ? 9 : 8), 0);
    } else if (neck === 'starBandana') {
      const bandana = new THREE.Mesh(new THREE.ConeGeometry(g.neckHalf * 1.05, 14, 3), mat('#2563eb'));
      bandana.rotation.z = Math.PI;
      bandana.scale.set(1, 1, 0.5);
      this.add('neck', bandana, g.neckHalf * 0.55, g.collarY + 6, 0);
    }
  }

  /* ------------------------------------------------------------------ per frame ----------------------------------- */

  render(state: RigState) {
    if (this.disposed) return;
    this.last = state;
    // Pose the hidden 2D rig in profile, then copy its bones onto the model.
    const profile: RigState = {...state, x: 0, y: 0, scale: 1, facing: 1, lift: state.lift};
    this.rig.render(profile);
    for (const pose of this.rig.bonePoses()) this.applyBone(pose);
    // Eyes blink and close happily.
    const open = Math.max(0.08, state.eyes) * (1 - state.happy * 0.85);
    for (const eye of this.eyes) eye.scale.set(1, open, 1);
    if (this.mouth) this.mouth.visible = state.jaw > 0.06;
    const propeller = this.model.getObjectByName('propeller');
    if (propeller) propeller.rotation.y = performance.now() / 90;

    // Turning round is a real turn of the model: from the profile (facing 1) to facing the viewer (0) and on.
    this.sign = Math.sign(state.facing) || 1;
    this.yaw = Math.acos(Math.max(-1, Math.min(1, state.facing)));
    this.model.rotation.set(0, -this.yaw, 0);
    this.model.scale.setScalar(state.scale);
    this.model.position.set(state.x, -state.y, 0);
    this.model.updateMatrixWorld(true);
    this.draw(state);
  }

  private applyBone(pose: BonePose) {
    const group = this.groups.get(pose.name);
    if (!group) return;
    let z = 0;
    if (pose.name.endsWith('NearUpper')) z = this.metrics.chestDepth * 0.24;
    if (pose.name.endsWith('FarUpper')) z = -this.metrics.chestDepth * 0.24;
    if (pose.name === 'earNear') z = 11;
    if (pose.name === 'earFar') z = -11;
    if (pose.name === 'root') {
      // The root carries the jump (lift) and squash; the stage position is on the model.
      group.position.set(0, -pose.y, 0);
      group.scale.set(Math.abs(pose.sx), pose.sy, 1);
      group.rotation.set(0, 0, 0);
      return;
    }
    group.position.set(pose.x, -pose.y, z);
    group.rotation.set(0, 0, -pose.rot * DEG);
    group.scale.set(pose.sx, pose.sy, pose.name === 'head' ? pose.sx : 1);
  }

  /** Renders the model into this dog's canvas, sized to the area around the dog on the stage. */
  private draw(state: RigState) {
    const m = this.metrics;
    const span = (m.length * 0.62 + 30) * state.scale;
    const height = (m.height + 34 + state.lift) * state.scale;
    const x0 = state.x - span, y0 = state.y - height, w = span * 2, h = height + 10 * state.scale;
    this.object.setAttribute('x', x0.toFixed(1));
    this.object.setAttribute('y', y0.toFixed(1));
    this.object.setAttribute('width', w.toFixed(1));
    this.object.setAttribute('height', h.toFixed(1));
    this.camera.left = x0;
    this.camera.right = x0 + w;
    this.camera.top = -y0;
    this.camera.bottom = -(y0 + h);
    this.camera.updateProjectionMatrix();

    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const pixel = this.settings.pixel;
    const cw = Math.max(2, Math.round(w * ratio)), ch = Math.max(2, Math.round(h * ratio));
    const gl = renderer();
    const rw = pixel > 1 ? Math.max(2, Math.round(w / pixel)) : cw, rh = pixel > 1 ? Math.max(2, Math.round(h / pixel)) : ch;
    gl.setPixelRatio(1);
    gl.setSize(rw, rh, false);
    gl.render(this.scene, this.camera);
    if (this.canvas.width !== (pixel > 1 ? rw : cw) || this.canvas.height !== (pixel > 1 ? rh : ch)) {
      this.canvas.width = pixel > 1 ? rw : cw;
      this.canvas.height = pixel > 1 ? rh : ch;
    }
    const ctx = this.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(gl.domElement, 0, 0, this.canvas.width, this.canvas.height);
    if (pixel > 1) this.pixelate(ctx, this.canvas.width, this.canvas.height);
  }

  /** Pixel art: few colours and a one-pixel dark outline. */
  private pixelate(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const image = ctx.getImageData(0, 0, w, h);
    const d = image.data;
    const levels = 6, step = 255 / (levels - 1);
    const alpha = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const a = d[i * 4 + 3];
      alpha[i] = a > 110 ? 1 : 0;
      if (!alpha[i]) {
        d[i * 4 + 3] = 0;
        continue;
      }
      d[i * 4 + 3] = 255;
      for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.round(Math.round(d[i * 4 + c] / step) * step);
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (alpha[i]) continue;
        const near = (x > 0 && alpha[i - 1]) || (x < w - 1 && alpha[i + 1]) || (y > 0 && alpha[i - w]) || (y < h - 1 && alpha[i + w]);
        if (near) {
          d[i * 4] = 34;
          d[i * 4 + 1] = 24;
          d[i * 4 + 2] = 20;
          d[i * 4 + 3] = 255;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  /** Redraws the last frame (once a texture has loaded). */
  private redraw() {
    if (this.last && !this.disposed) this.render(this.last);
  }

  private toStage(bone: string, p: Vec): Vec {
    const group = this.groups.get(bone);
    if (!group) return [0, 0];
    const v = new THREE.Vector3(p[0], -p[1], 0).applyMatrix4(group.matrixWorld);
    return [v.x, -v.y];
  }

  mouthPoint(): Vec {
    return this.toStage('head', this.metrics.mouth);
  }

  headAngle(): number {
    const a = this.toStage('head', [0, 0]), b = this.toStage('head', [10, 0]);
    const dx = (b[0] - a[0]) * (Math.cos(this.yaw) < 0 ? -1 : 1);
    return Math.atan2(b[1] - a[1], Math.abs(dx) < 1e-3 ? 1e-3 : dx) / DEG;
  }

  bodyPoint(p: Vec): Vec {
    return this.toStage('body', p);
  }

  dispose() {
    this.disposed = true;
    this.scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(material) ? material : material ? [material] : []).forEach(m => {
        (m as THREE.MeshStandardMaterial).map?.dispose();
        m.dispose();
      });
    });
    this.root.remove();
  }
}
