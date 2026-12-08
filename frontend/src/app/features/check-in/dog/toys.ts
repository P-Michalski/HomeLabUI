import {Label} from './breeds';
import {
  amberGem, BRONZE, dogHead, GOLD, goldenBone, goldFrisbee, Mat3, medal, Mesh, polyBall, polyStar, renderMesh, rotation,
  SILVER, trophy
} from './mesh3d';

export type ToyId = 'vial' | 'tennis' | 'ball' | 'frisbee' | 'bone' | 'duck' | 'rope' | 'stick' | 'carrot' | 'ring' | 'chicken'
  | 'elephant' | 'hedgehog' | 'donut' | 'sock' | 'octopus'
  | 'goldenBone' | 'polyBall' | 'polyStar' | 'amberGem' | 'medal' | 'goldFrisbee' | 'bronzeTrophy' | 'silverTrophy'
  | 'goldTrophy' | 'dogBust';

/** How a toy flies, bounces and slides once thrown. */
export interface ToyPhysics {
  /** Share of the falling speed kept on a bounce. */
  bounce: number;
  /** How quickly it slows down on the floor (per second). */
  friction: number;
  /** How long it stays in the air for the same throw; a frisbee glides. */
  hang: number;
  /** How fast it spins in flight, in turns per second at full speed. */
  spin: number;
}

export interface Toy {
  id: ToyId;
  label: Label;
  /** SVG drawing centred on 0,0, about 24 units across. */
  svg: string;
  /** Where the dog holds it, from its centre (the bone is held in the middle, a rope at one end). */
  grip: [number, number];
  physics: ToyPhysics;
  /** A reward toy: a 3D mesh that tumbles in flight. Locked until its achievement is reached. */
  mesh?: Mesh;
  /** Pixels per mesh unit at toy scale 1. */
  meshScale?: number;
  /** How it rests on the floor and shows in pickers. */
  restRot?: Mat3;
  /** How the dog holds it in its mouth. */
  holdRot?: Mat3;
}

const OUTLINE = 'stroke="#00000022" stroke-width="0.6"';

export const TOYS: Toy[] = [
  {
    // The HomeLab UI lab vial: a test tube with a cork, measuring marks and bubbly cyan liquid.
    id: 'vial', label: {en: 'Lab vial', pl: 'Fiolka'}, grip: [0, 0],
    physics: {bounce: 0.38, friction: 2, hang: 1, spin: 1.8},
    svg: `<g transform="rotate(38)">
      <path d="M-5.4 -9.5H5.4V8.5A5.4 5.4 0 0 1 -5.4 8.5Z" fill="#e8f9fc" fill-opacity=".9" stroke="#1d6f80" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M-4.4 -0.5H4.4V8.5A4.4 4.4 0 0 1 -4.4 8.5Z" fill="#4ccbdc"/>
      <path d="M-4.4 -0.5Q0 1.4 4.4 -0.5" fill="none" stroke="#a7ecf5" stroke-width="1"/>
      <circle cx="-1.6" cy="6.4" r="1.1" fill="#bff3fa"/><circle cx="1.5" cy="3.4" r=".75" fill="#bff3fa"/><circle cx="-.4" cy="9.6" r=".6" fill="#bff3fa"/>
      <path d="M1.6 -7V-5.4M1.6 -3.6V-2.2M3 -5.4H1.6M3 -2.2H1.6" stroke="#1d6f80" stroke-width=".8" stroke-linecap="round"/>
      <rect x="-6.6" y="-13.2" width="13.2" height="4.4" rx="1.6" fill="#b5835a" stroke="#7a5233" stroke-width=".8"/>
      <path d="M-4 -11.6H3" stroke="#d9a878" stroke-width=".9" stroke-linecap="round"/>
      <path d="M-3.6 -7.6V5.6" stroke="#ffffff" stroke-opacity=".75" stroke-width="1.1" stroke-linecap="round"/>
    </g>`,
  },
  {
    id: 'tennis', label: {en: 'Tennis ball', pl: 'Piłka tenisowa'}, grip: [0, 0],
    physics: {bounce: 0.62, friction: 1.6, hang: 1, spin: 2.5},
    svg: `<circle r="10" fill="#d9e84b" ${OUTLINE}/>
      <path d="M-9.4 -3.4C-4 -2 -2 4 -4.6 9" fill="none" stroke="#fffdf0" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M9.4 3.4C4 2 2 -4 4.6 -9" fill="none" stroke="#fffdf0" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M-6 -6.5A9 9 0 0 1 2 -9" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M-8 3A10 10 0 0 0 6 8" fill="none" stroke="#7d8f1d" stroke-opacity=".25" stroke-width="3" stroke-linecap="round"/>`,
  },
  {
    id: 'ball', label: {en: 'Rubber ball', pl: 'Gumowa piłka'}, grip: [0, 0],
    physics: {bounce: 0.72, friction: 1.3, hang: 1, spin: 2},
    svg: `<circle r="10.5" fill="#e5484d" ${OUTLINE}/>
      <path d="M-10.3 -2C-4 1 4 1 10.3 -2L10.3 2.5C4 5.5 -4 5.5 -10.3 2.5Z" fill="#ffd166"/>
      <path d="M-6 -7A9 9 0 0 1 3 -9.5" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M-8 6A10.5 10.5 0 0 0 7 8" fill="none" stroke="#7a1418" stroke-opacity=".25" stroke-width="3" stroke-linecap="round"/>`,
  },
  {
    id: 'frisbee', label: {en: 'Frisbee', pl: 'Frisbee'}, grip: [-7, 0],
    physics: {bounce: 0.15, friction: 2.4, hang: 1.9, spin: 3.5},
    svg: `<ellipse rx="14" ry="5" fill="#3a86ff" ${OUTLINE}/>
      <ellipse rx="10.5" ry="3" cy="-0.8" fill="#6aa5ff"/>
      <ellipse rx="6" ry="1.6" cy="-1.2" fill="#9cc3ff"/>
      <path d="M-13 1.5C-6 5 6 5 13 1.5" fill="none" stroke="#1d4fa8" stroke-width="1.4"/>`,
  },
  {
    id: 'bone', label: {en: 'Chew bone', pl: 'Kość'}, grip: [0, 0],
    physics: {bounce: 0.3, friction: 3, hang: 1, spin: 1.6},
    svg: `<path d="M-8 -2.6L8 -2.6C8.5 -7 14 -8 15 -4C15.6 -2 14.2 -0.6 13.6 0C14.2 0.6 15.6 2 15 4C14 8 8.5 7 8 2.6L-8 2.6
      C-8.5 7 -14 8 -15 4C-15.6 2 -14.2 0.6 -13.6 0C-14.2 -0.6 -15.6 -2 -15 -4C-14 -8 -8.5 -7 -8 -2.6Z" fill="#f4ead2" ${OUTLINE}/>
      <path d="M-8 1.4L8 1.4" stroke="#c9b48a" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="-12.5" cy="-3.6" r="1.2" fill="#fff"/><circle cx="11.5" cy="-3.8" r="1.1" fill="#fff"/>`,
  },
  {
    id: 'duck', label: {en: 'Rubber duck', pl: 'Gumowa kaczka'}, grip: [2, -2],
    physics: {bounce: 0.45, friction: 2.2, hang: 1.05, spin: 1.4},
    svg: `<path d="M-11 2C-12 -3 -8 -5 -3 -4C-5 -12 6 -14 8 -7C9 -4 8 -2 6 -1C11 0 12 4 9 8C5 11 -8 11 -11 2Z" fill="#ffd23f" ${OUTLINE}/>
      <path d="M8 -7.5C11 -8 14 -7 14.5 -5.5C12 -4.6 10 -4.6 8 -5Z" fill="#ff8c1a"/>
      <circle cx="3.6" cy="-8" r="1.3" fill="#2a1d14"/><circle cx="4" cy="-8.4" r=".45" fill="#fff"/>
      <path d="M-6 1C-2 4 2 4 4 1" fill="none" stroke="#e0a800" stroke-width="1.5" stroke-linecap="round"/>`,
  },
  {
    id: 'rope', label: {en: 'Rope toy', pl: 'Sznur'}, grip: [-9, 0],
    physics: {bounce: 0.1, friction: 3.6, hang: 1, spin: 1.2},
    svg: `<path d="M-10 -2.6C-4 -4.2 4 -4.2 10 -2.6L10 2.6C4 4.2 -4 4.2 -10 2.6Z" fill="#4cc9f0" ${OUTLINE}/>
      <path d="M-7 -3.4L-4 3.4M-2 -3.6L1 3.6M3 -3.6L6 3.4" stroke="#f72585" stroke-width="1.8"/>
      <circle cx="-12" cy="0" r="4.6" fill="#f72585"/><circle cx="12" cy="0" r="4.6" fill="#f72585"/>
      <path d="M-15 -2L-18 -4M-15 2L-18 4M15 -2L18 -4M15 2L18 4" stroke="#4cc9f0" stroke-width="1.6" stroke-linecap="round"/>`,
  },
  {
    id: 'stick', label: {en: 'Stick', pl: 'Patyk'}, grip: [0, 0],
    physics: {bounce: 0.2, friction: 3.2, hang: 1, spin: 1.8},
    svg: `<path d="M-17 -0.6C-8 -3 6 -2.4 17 -3.4L17.4 0.4C6 1.6 -8 2.4 -17 2.6Z" fill="#9b6a3c" ${OUTLINE}/>
      <path d="M2 -2.4L8 -8" stroke="#9b6a3c" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M-12 0.6L-4 0M4 -0.6L12 -1.2" stroke="#6e4524" stroke-width="0.9" stroke-linecap="round"/>
      <ellipse cx="9" cy="-9.4" rx="3" ry="1.6" fill="#7bbf4c" transform="rotate(-30 9 -9.4)"/>`,
  },
  {
    id: 'carrot', label: {en: 'Plush carrot', pl: 'Pluszowa marchewka'}, grip: [-4, 0],
    physics: {bounce: 0.25, friction: 3, hang: 1.05, spin: 1.4},
    svg: `<path d="M-10 -5C-2 -6 8 -3 15 0C8 3 -2 6 -10 5C-13 3 -13 -3 -10 -5Z" fill="#ff8a2b" ${OUTLINE}/>
      <path d="M-4 -4.2L-2.6 -1M2 -3L3 0M6 -1.6L7 1" stroke="#d9601a" stroke-width="1.1" stroke-linecap="round"/>
      <path d="M-10 -1C-15 -6 -17 -4 -18 -8M-10 0C-16 0 -17 2 -19 0M-10 1C-15 5 -16 7 -18 8" fill="none" stroke="#47b04b" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  {
    id: 'ring', label: {en: 'Chew ring', pl: 'Gryzak ring'}, grip: [-9, 0],
    physics: {bounce: 0.55, friction: 1.8, hang: 1.1, spin: 2.2},
    svg: `<circle r="11" fill="#8b5cf6" ${OUTLINE}/><circle r="5" fill="var(--hl-toy-hole, #00000000)"/>
      <circle r="5" fill="none" stroke="#5b2fc9" stroke-width="1.4"/>
      <path d="M-7 -6.5A9 9 0 0 1 2 -9.6" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.8" stroke-linecap="round"/>`,
  },
  {
    id: 'chicken', label: {en: 'Squeaky chicken', pl: 'Piszczący kurczak'}, grip: [-6, 0],
    physics: {bounce: 0.35, friction: 2.6, hang: 1.05, spin: 1.6},
    svg: `<path d="M-14 1C-14 -4 -9 -6 -4 -5C-2 -10 4 -12 8 -9C11 -7 11 -3 9 -1C12 0 13 4 10 6C4 9 -10 9 -14 1Z" fill="#fff4dc" ${OUTLINE}/>
      <path d="M8 -9C9 -12 7 -13 6 -11C6 -13 3 -13 4 -10Z" fill="#ef4444"/>
      <path d="M10 -5L14 -4L10 -3Z" fill="#f59e0b"/>
      <circle cx="6.4" cy="-6" r="1.1" fill="#2a1d14"/>
      <path d="M-14 1L-18 -2L-17 3Z" fill="#fff4dc"/>
      <path d="M-6 9L-6 12M-2 9L-2 12" stroke="#f59e0b" stroke-width="1.4" stroke-linecap="round"/>`,
  },
  {
    id: 'elephant', label: {en: 'Terry elephant', pl: 'Frotowy słonik'}, grip: [8, -2],
    physics: {bounce: 0.2, friction: 3.2, hang: 1.05, spin: 1.3},
    svg: terryElephant(),
  },
  {
    id: 'hedgehog', label: {en: 'Squeaky hedgehog', pl: 'Piszczący jeżyk'}, grip: [0, 0],
    physics: {bounce: 0.4, friction: 2.4, hang: 1, spin: 1.8},
    svg: `<path d="M-13 4C-14 -6 -5 -12 3 -11C9 -10 13 -5 13 1C13 6 8 8 0 8C-7 8 -12 7 -13 4Z" fill="#8a5a3c"/>
      ${Array.from({length: 11}, (_, i) => {
        const a = Math.PI * (1.05 + i * 0.085);
        const x = Math.cos(a) * 12, y = Math.sin(a) * 10 - 1;
        return `<path d="M${(x * 0.8).toFixed(1)} ${(y * 0.8).toFixed(1)}L${(x * 1.18).toFixed(1)} ${(y * 1.18).toFixed(1)}L${(x * 0.92 + 2).toFixed(1)} ${(y * 0.92).toFixed(1)}Z" fill="#6b4329"/>`;
      }).join('')}
      <path d="M4 -3C9 -4 15 -2 16 2C14 6 8 7 3 5Z" fill="#f2d3ac"/>
      <circle cx="15.8" cy="1.6" r="1.6" fill="#2a1d14"/><circle cx="8" cy="-0.6" r="1.1" fill="#2a1d14"/>
      <circle cx="8.4" cy="-1" r=".35" fill="#fff"/>
      <path d="M-8 8L-8 10.5M-2 8L-2 10.5M4 8L4 10.5" stroke="#f2d3ac" stroke-width="2" stroke-linecap="round"/>`,
  },
  {
    id: 'donut', label: {en: 'Plush donut', pl: 'Pluszowy pączek'}, grip: [-9, 0],
    physics: {bounce: 0.35, friction: 2.2, hang: 1.05, spin: 2},
    svg: `<circle r="11" fill="#e9b872"/><path d="M-10.4 -2C-11 -9 -3 -11.6 2 -11C9 -10 12 -4 10.6 1C8 0 7 3 4 2C1 1 -2 4 -5 2C-7 1 -9 1 -10.4 -2Z" fill="#ff7eb6"/>
      <circle r="4" fill="var(--hl-toy-hole, #00000000)"/><circle r="4" fill="none" stroke="#c98a45" stroke-width="1.2"/>
      <path d="M-6 -7L-4.4 -6.2M2 -8.6L3.8 -8M6 -4L7.2 -2.6M-8 -3L-7 -1.4M-1 -6L0.6 -5.6" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>
      <path d="M4 -9L5 -7.4M-3 -9.6L-2 -8" stroke="#6ee7b7" stroke-width="1.3" stroke-linecap="round"/>`,
  },
  {
    id: 'sock', label: {en: 'Old sock', pl: 'Stara skarpetka'}, grip: [-8, -4],
    physics: {bounce: 0.05, friction: 4, hang: 1.1, spin: 1},
    svg: `<path d="M-12 -10L-2 -10L-1 2C2 3 9 2 12 5C14 8 12 11 8 11L-7 11C-12 11 -13 7 -12 2Z" fill="#f4f1ea"/>
      <path d="M-12 -10L-2 -10L-2 -6L-12 -6Z" fill="#ef4444"/><path d="M-12 -4L-2 -4L-2 -2L-12 -2Z" fill="#3b82f6"/>
      <path d="M6 4C10 4 13 6 12 9C11 11 8 11 6 11Z" fill="#9ca3af"/>
      <circle cx="-3" cy="6" r="1.6" fill="#d6d1c7"/>`,
  },
  {
    id: 'octopus', label: {en: 'Plush octopus', pl: 'Pluszowa ośmiornica'}, grip: [0, -6],
    physics: {bounce: 0.15, friction: 3.4, hang: 1.15, spin: 1.2},
    svg: `${[-9, -5, -1, 3, 7].map((x, i) => `<path d="M${x} 0C${x - 1} 6 ${x + 3 - i % 2 * 5} 9 ${x + 1} 13" stroke="#a855f7" stroke-width="3.4" fill="none" stroke-linecap="round"/>`).join('')}
      <path d="M-11 2C-12 -8 -5 -13 1 -13C8 -13 13 -8 11 2C6 4 -6 4 -11 2Z" fill="#c084fc"/>
      <circle cx="-3" cy="-5" r="1.5" fill="#2a1d14"/><circle cx="4" cy="-5" r="1.5" fill="#2a1d14"/>
      <path d="M-1.5 -1.2Q0.5 0.6 2.5 -1.2" stroke="#2a1d14" stroke-width="1" fill="none" stroke-linecap="round"/>
      <circle cx="-6" cy="-2" r="1.6" fill="#f472b6" fill-opacity=".6"/><circle cx="7" cy="-2" r="1.6" fill="#f472b6" fill-opacity=".6"/>`,
  },
  ...rewardToys(),
];

/** A blue terry-cloth elephant: every edge covered in little protruding terry loops. */
function terryElephant(): string {
  const loops: string[] = [];
  const ring = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const a = from + (to - from) * (i / (n - 1));
      const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
      loops.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.25" fill="#7fb0ff" stroke="#3567d6" stroke-width=".7"/>`);
    }
  };
  ring(-3, 2, 11, 7.5, Math.PI * 0.95, Math.PI * 2.05, 16);
  ring(7, -4, 7, 6.5, -Math.PI * 0.9, Math.PI * 0.35, 9);
  ring(4, -4, 5, 6, Math.PI * 0.55, Math.PI * 1.45, 7);
  return `<path d="M-14 2C-14 -5 -8 -6 -2 -6C3 -6 6 -3 7 0C9 4 9 9 6 9L-11 9C-14 9 -15 6 -14 2Z" fill="#5b8def"/>
    <path d="M-12 8L-12 12M-6 8L-6 12M1 8L1 12M5 8L5 12" stroke="#4a78d8" stroke-width="3" stroke-linecap="round"/>
    <circle cx="7" cy="-4" r="7" fill="#5b8def"/>
    <path d="M12 -2C15 0 15 6 18 7C19 7.6 18.6 9 17 8.6C13 7.6 12 3 11 1Z" fill="#5b8def"/>
    <path d="M4 -9C0 -10 -2 -5 0 -1C2 2 6 1 6 -3Z" fill="#7aa3f2"/>
    <path d="M-14 1C-17 1 -18 3 -17 4" stroke="#4a78d8" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <circle cx="9" cy="-6" r="1.2" fill="#1e2a4a"/><circle cx="9.4" cy="-6.4" r=".4" fill="#fff"/>
    ${loops.join('')}
    <path d="M17.5 6.5C18.5 6 19.4 6.8 19 7.8" stroke="#3567d6" stroke-width=".8" fill="none"/>`;
}

/** The low-poly reward toys, drawn by the 3D renderer. */
function rewardToys(): Toy[] {
  const upright = rotation(-0.22, 0.55, 0);
  const lying = rotation(-0.9, 0.4, 0);
  const sideways = rotation(-0.2, -0.5, Math.PI / 2);
  const make = (id: ToyId, en: string, pl: string, mesh: Mesh, meshScale: number, physics: ToyPhysics,
                restRot = upright, holdRot = sideways, grip: [number, number] = [0, 0]): Toy => ({
    id, label: {en, pl}, grip, physics, mesh, meshScale, restRot, holdRot, svg: renderMesh(mesh, restRot, meshScale),
  });
  const metal: ToyPhysics = {bounce: 0.3, friction: 2.6, hang: 1, spin: 1.2};
  return [
    make('goldenBone', 'Golden bone', 'Złota kość', goldenBone(), 0.95, {...metal, bounce: 0.35}, rotation(-0.6, 0.3, 0.1), rotation(-0.3, 0.2, 0)),
    make('polyBall', 'Low-poly ball', 'Kula low-poly', polyBall(), 0.95, {...metal, bounce: 0.65, friction: 1.4}),
    make('polyStar', 'Gold star', 'Złota gwiazda', polyStar(), 0.9, {...metal, hang: 1.3}, rotation(-0.25, 0.45, 0)),
    make('amberGem', 'Amber gem', 'Bursztyn', amberGem(), 1, metal),
    make('medal', 'Gold medal', 'Złoty medal', medal(), 0.85, metal, rotation(-0.15, 0.4, 0), rotation(-0.2, 0.3, 0), [0, -12]),
    make('goldFrisbee', 'Golden frisbee', 'Złote frisbee', goldFrisbee(), 0.95, {bounce: 0.12, friction: 2.2, hang: 2, spin: 3.5}, rotation(-0.35, 0, 0), rotation(-1.2, 0, 0.3), [-9, 0]),
    make('bronzeTrophy', 'Bronze cup', 'Brązowy puchar', trophy(BRONZE, 'none'), 0.85, metal, upright, sideways, [0, -6]),
    make('silverTrophy', 'Silver cup', 'Srebrny puchar', trophy(SILVER, 'star'), 0.8, metal, upright, sideways, [0, -6]),
    make('goldTrophy', 'Champion\'s cup', 'Puchar mistrza', trophy(GOLD, 'dog'), 0.8, metal, upright, sideways, [0, -6]),
    make('dogBust', 'Golden dog bust', 'Złote popiersie psa', dogHead(GOLD), 1, metal, rotation(-0.15, -0.5, 0), rotation(-0.2, -0.4, Math.PI / 2), [0, 6]),
  ];
}

export function findToy(id: string | undefined): Toy {
  return TOYS.find(toy => toy.id === id) ?? TOYS[0];
}

/** Toys anyone can choose; the rest are rewards. */
export function isRewardToy(toy: Toy): boolean {
  return !!toy.mesh;
}

