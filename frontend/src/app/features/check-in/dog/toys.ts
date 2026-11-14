import {Label} from './breeds';

export type ToyId = 'tennis' | 'ball' | 'frisbee' | 'bone' | 'duck' | 'rope' | 'stick' | 'carrot' | 'ring' | 'chicken';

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
}

const OUTLINE = 'stroke="#00000022" stroke-width="0.6"';

export const TOYS: Toy[] = [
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
];

export function findToy(id: string | undefined): Toy {
  return TOYS.find(toy => toy.id === id) ?? TOYS[0];
}
