import {Label} from './breeds';
import {Vec} from './geometry';

export type GearSlot = 'head' | 'eyes' | 'neck';
export type AccessoryId = 'partyHat' | 'beanie' | 'cowboyHat' | 'wizardHat' | 'crown' | 'propellerCap' | 'headphones'
  | 'sunglasses' | 'roundGlasses' | 'starBandana' | 'scarf' | 'goldChain';

/** Where things sit on the side-view head (head units) and neck (neck units). */
export interface SideAnchors {
  eye: Vec;
  /** Top of the skull. */
  crown: Vec;
  /** Where the ears join the head. */
  ear: Vec;
  /** Neck: half widths at the collar and the collar's height (negative is up). */
  neckHalf: number;
  collarY: number;
}

/**
 * Front view: head centred on 0,0 with eyes at ±eyeX, the top of the head at -top; the neck/chest line at chestY.
 */
export interface FrontAnchors {
  eyeX: number;
  eyeY: number;
  top: number;
  halfWidth: number;
  chestY: number;
  chestHalf: number;
}

export interface Accessory {
  id: AccessoryId;
  slot: GearSlot;
  label: Label;
  side(a: SideAnchors): string;
  front(a: FrontAnchors): string;
}

const OUT = 'stroke="#2a1a12" stroke-width="0.8" stroke-linejoin="round"';

function at([x, y]: Vec, rotate: number, body: string): string {
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rotate})">${body}</g>`;
}

const partyHat = (stripes = true) => `<path d="M-7 0L0 -20L7 0Z" fill="#8b5cf6" ${OUT}/>
  ${stripes ? '<path d="M-4.6 -6.5L4.6 -6.5L3.4 -10L-3.4 -10ZM-2.3 -13.3L2.3 -13.3L1.2 -16.4L-1.2 -16.4Z" fill="#ffd166"/>' : ''}
  <circle cy="-20.5" r="2.6" fill="#ff5d8f" ${OUT}/><path d="M-7.5 0Q0 2.4 7.5 0" fill="none" stroke="#ff5d8f" stroke-width="1.8"/>`;
const beanie = `<path d="M-10 0C-10 -12 10 -12 10 0Z" fill="#ef4444" ${OUT}/>
  <path d="M-11 -1L11 -1L11 3L-11 3Z" fill="#f4f1ea" ${OUT}/>
  <path d="M-6 -6L-5 -1M0 -8L0 -1M6 -6L5 -1" stroke="#b91c1c" stroke-width="1"/>
  <circle cy="-11" r="3.2" fill="#f4f1ea" ${OUT}/>`;
const cowboy = `<path d="M-15 1C-12 4 12 4 15 1C12 -1 -12 -1 -15 1Z" fill="#a0642c" ${OUT}/>
  <path d="M-8 0C-9 -6 -7 -11 -3 -10L0 -8L3 -10C7 -11 9 -6 8 0Z" fill="#b8763a" ${OUT}/>
  <path d="M-8 -2.4L8 -2.4L8 -0.6L-8 -0.6Z" fill="#3b2416"/>`;
const wizard = `<path d="M-13 1C-9 3 9 3 13 1C9 -1 -9 -1 -13 1Z" fill="#4c1d95" ${OUT}/>
  <path d="M-7 0L1 -26L4 -24L7 0Z" fill="#6d28d9" ${OUT}/>
  <path d="M-1 -10l1 -2.2l1 2.2l2.3 .2l-1.8 1.4l.6 2.3l-2.1 -1.3l-2.1 1.3l.6 -2.3l-1.8 -1.4z" fill="#fde047"/>
  <circle cx="3" cy="-17" r="1" fill="#fde047"/><circle cx="-3" cy="-4" r=".8" fill="#fde047"/>`;
const crown = `<path d="M-9 0L-10 -11L-5 -6L0 -13L5 -6L10 -11L9 0Z" fill="#fbbf24" ${OUT}/>
  <path d="M-9 -2L9 -2" stroke="#d97706" stroke-width="1.4"/>
  <circle cy="-6" r="1.8" fill="#ef4444"/><circle cx="-5.5" cy="-3.5" r="1.3" fill="#3b82f6"/><circle cx="5.5" cy="-3.5" r="1.3" fill="#22c55e"/>
  <circle cx="-10" cy="-11.5" r="1.2" fill="#fde68a"/><circle cy="-13.5" r="1.2" fill="#fde68a"/><circle cx="10" cy="-11.5" r="1.2" fill="#fde68a"/>`;
const propeller = `<path d="M-10 0C-10 -11 10 -11 10 0Z" fill="#3b82f6" ${OUT}/>
  <path d="M-10 0C-10 -11 0 -11 0 -8.2L0 0Z" fill="#ef4444"/><path d="M0 -8.2C3 -9 7 -7 8 -4L0 0Z" fill="#fde047"/>
  <path d="M-11 0L13 0L14 2L-11 2Z" fill="#1e40af" ${OUT}/>
  <path d="M0 -8.5L0 -12" stroke="#2a1a12" stroke-width="1.2"/>
  <path d="M-8 -13C-4 -14.5 -1 -13 0 -12.5C1 -13 4 -14.5 8 -13C4 -11 1 -12 0 -12.2C-1 -12 -4 -11 -8 -13Z" fill="#ef4444" ${OUT}/>`;

export const ACCESSORIES: Accessory[] = [
  {
    id: 'partyHat', slot: 'head', label: {en: 'Party hat', pl: 'Czapeczka imprezowa'},
    side: a => at([a.crown[0] + 1, a.crown[1] + 3], -14, partyHat()),
    front: a => at([0, -a.top + 2], 0, partyHat()),
  },
  {
    id: 'beanie', slot: 'head', label: {en: 'Beanie', pl: 'Czapka zimowa'},
    side: a => at([a.crown[0], a.crown[1] + 6], -12, beanie),
    front: a => at([0, -a.top + 5], 0, beanie),
  },
  {
    id: 'cowboyHat', slot: 'head', label: {en: 'Cowboy hat', pl: 'Kapelusz kowbojski'},
    side: a => at([a.crown[0] + 1, a.crown[1] + 3], -10, cowboy),
    front: a => at([0, -a.top + 3], 0, cowboy),
  },
  {
    id: 'wizardHat', slot: 'head', label: {en: 'Wizard hat', pl: 'Kapelusz czarodzieja'},
    side: a => at([a.crown[0], a.crown[1] + 3], -12, wizard),
    front: a => at([0, -a.top + 3], 0, wizard),
  },
  {
    id: 'crown', slot: 'head', label: {en: 'Crown', pl: 'Korona'},
    side: a => at([a.crown[0] + 1, a.crown[1] + 3], -10, crown),
    front: a => at([0, -a.top + 3], 0, crown),
  },
  {
    id: 'propellerCap', slot: 'head', label: {en: 'Propeller cap', pl: 'Czapka z wiatraczkiem'},
    side: a => at([a.crown[0], a.crown[1] + 5], -12, propeller),
    front: a => at([0, -a.top + 5], 0, propeller),
  },
  {
    id: 'headphones', slot: 'head', label: {en: 'Headphones', pl: 'Słuchawki'},
    side: a => `<path d="M${a.ear[0] - 1} ${a.ear[1] + 4}C${a.ear[0] - 2} ${a.crown[1] - 6} ${a.crown[0] + 12} ${a.crown[1] - 6} ${a.crown[0] + 12} ${a.crown[1] + 4}"
        fill="none" stroke="#1f2937" stroke-width="2.6" stroke-linecap="round"/>`
      + at([a.ear[0] - 1, a.ear[1] + 7], 0, `<rect x="-4.5" y="-5.5" width="9" height="11" rx="4" fill="#111827" ${OUT}/>
        <rect x="-2.5" y="-3.5" width="5" height="7" rx="2.4" fill="#8b5cf6"/>`),
    front: a => `<path d="M${-a.halfWidth} 0C${-a.halfWidth} ${-a.top - 6} ${a.halfWidth} ${-a.top - 6} ${a.halfWidth} 0" fill="none" stroke="#1f2937" stroke-width="2.6"/>`
      + [-1, 1].map(side => `<rect x="${side * a.halfWidth - 4}" y="-5" width="8" height="11" rx="3.5" fill="#111827" ${OUT}/>`).join(''),
  },
  {
    id: 'sunglasses', slot: 'eyes', label: {en: 'Sunglasses', pl: 'Okulary przeciwsłoneczne'},
    side: a => `<path d="M${a.eye[0] - 3} ${a.eye[1] - 2.4}L${a.ear[0] + 4} ${a.ear[1] + 6}" stroke="#111827" stroke-width="1.4"/>`
      + at(a.eye, 0, `<path d="M-4.5 -3.4L5 -3.4L4.4 1.4C4 3.6 -3 4 -4 1.6Z" fill="#111827" ${OUT}/>
        <path d="M-3 -2L0 -2" stroke="#fff" stroke-opacity=".7" stroke-width="1" stroke-linecap="round"/>`),
    front: a => `<path d="M${-a.eyeX - 5} ${a.eyeY - 3}L${a.eyeX + 5} ${a.eyeY - 3}" stroke="#111827" stroke-width="1.6"/>`
      + [-1, 1].map(side => at([side * a.eyeX, a.eyeY], 0, `<path d="M-4.6 -3.4L4.6 -3.4L4 1.4C3.6 3.4 -3.6 3.4 -4 1.4Z" fill="#111827" ${OUT}/>`)).join(''),
  },
  {
    id: 'roundGlasses', slot: 'eyes', label: {en: 'Round glasses', pl: 'Okrągłe okulary'},
    side: a => `<path d="M${a.eye[0] - 4.4} ${a.eye[1] - 1}L${a.ear[0] + 4} ${a.ear[1] + 6}" stroke="#b45309" stroke-width="1.1"/>`
      + at(a.eye, 0, `<circle r="4.6" fill="#bfdbfe" fill-opacity=".35" stroke="#b45309" stroke-width="1.3"/>`),
    front: a => `<path d="M${-a.eyeX + 4} ${a.eyeY}Q0 ${a.eyeY - 2.5} ${a.eyeX - 4} ${a.eyeY}" fill="none" stroke="#b45309" stroke-width="1.2"/>`
      + [-1, 1].map(side => at([side * a.eyeX, a.eyeY], 0, `<circle r="4.4" fill="#bfdbfe" fill-opacity=".35" stroke="#b45309" stroke-width="1.3"/>`)).join(''),
  },
  {
    id: 'starBandana', slot: 'neck', label: {en: 'Star bandana', pl: 'Bandana w gwiazdki'},
    side: a => `<path d="M${-a.neckHalf} ${a.collarY - 3}L${a.neckHalf + 1} ${a.collarY - 1}L${a.neckHalf * 0.75} ${a.collarY + 13}Z" fill="#2563eb" ${OUT}/>
      <path d="M${a.neckHalf * 0.3} ${a.collarY + 3}l.9 -2l.9 2l2.1 .2l-1.6 1.3l.5 2.1l-1.9 -1.2l-1.9 1.2l.5 -2.1l-1.6 -1.3z" fill="#fde047"/>`,
    front: a => `<path d="M${-a.chestHalf} ${a.chestY - 2}L${a.chestHalf} ${a.chestY - 2}L0 ${a.chestY + 15}Z" fill="#2563eb" ${OUT}/>
      <path d="M0 ${a.chestY + 3}l1.2 -2.6l1.2 2.6l2.8 .3l-2.1 1.8l.6 2.8l-2.5 -1.6l-2.5 1.6l.6 -2.8l-2.1 -1.8z" fill="#fde047"/>`,
  },
  {
    id: 'scarf', slot: 'neck', label: {en: 'Striped scarf', pl: 'Szalik w paski'},
    side: a => `<path d="M${-a.neckHalf - 1} ${a.collarY - 4}L${a.neckHalf + 1} ${a.collarY - 2}L${a.neckHalf + 1} ${a.collarY + 4}L${-a.neckHalf - 1} ${a.collarY + 2}Z" fill="#ef4444" ${OUT}/>
      <path d="M${-a.neckHalf * 0.3} ${a.collarY - 3}L${-a.neckHalf * 0.3} ${a.collarY + 3}M${a.neckHalf * 0.4} ${a.collarY - 2.4}L${a.neckHalf * 0.4} ${a.collarY + 3.6}" stroke="#fff" stroke-width="1.6"/>
      <path d="M${-a.neckHalf * 0.6} ${a.collarY + 2}L${-a.neckHalf * 0.9} ${a.collarY + 16}L${-a.neckHalf * 0.2} ${a.collarY + 16}L${-a.neckHalf * 0.1} ${a.collarY + 3}Z" fill="#ef4444" ${OUT}/>
      <path d="M${-a.neckHalf * 0.85} ${a.collarY + 10}L${-a.neckHalf * 0.2} ${a.collarY + 10}" stroke="#fff" stroke-width="1.6"/>`,
    front: a => `<rect x="${-a.chestHalf - 1}" y="${a.chestY - 5}" width="${a.chestHalf * 2 + 2}" height="6" rx="2" fill="#ef4444" ${OUT}/>
      <path d="M${a.chestHalf * 0.2} ${a.chestY}L${a.chestHalf * 0.1} ${a.chestY + 15}L${a.chestHalf * 0.7} ${a.chestY + 15}L${a.chestHalf * 0.7} ${a.chestY}Z" fill="#ef4444" ${OUT}/>
      <path d="M${a.chestHalf * 0.12} ${a.chestY + 9}L${a.chestHalf * 0.7} ${a.chestY + 9}" stroke="#fff" stroke-width="1.6"/>`,
  },
  {
    id: 'goldChain', slot: 'neck', label: {en: 'Gold chain', pl: 'Złoty łańcuch'},
    side: a => `<path d="M${-a.neckHalf} ${a.collarY - 1}Q${a.neckHalf * 0.2} ${a.collarY + 7} ${a.neckHalf + 1} ${a.collarY + 2}" fill="none"
        stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="1.6 0.9"/>
      <path d="M${a.neckHalf * 0.55} ${a.collarY + 6}l3.4 3.4l-3.4 3.4l-3.4 -3.4z" fill="#fbbf24" ${OUT}/>`,
    front: a => `<path d="M${-a.chestHalf} ${a.chestY - 3}Q0 ${a.chestY + 9} ${a.chestHalf} ${a.chestY - 3}" fill="none" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="1.6 0.9"/>
      <path d="M0 ${a.chestY + 3}l4 4l-4 4l-4 -4z" fill="#fbbf24" ${OUT}/>`,
  },
];

export function findAccessory(id: string | undefined): Accessory | undefined {
  return ACCESSORIES.find(item => item.id === id);
}
