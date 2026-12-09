/**
 * Pictures a person can pick for their account instead of their initials: the dog breeds of the check-in widget
 * and a few other animals and things. They are drawn here as SVG, so they stay sharp at any size and need no
 * files. The account keeps only the ID, as "preset:<id>" in its avatar address.
 */

export const AVATAR_PRESET_PREFIX = 'preset:';

export type AvatarGroup = 'dogs' | 'animals' | 'other';

export interface AvatarPreset {
  id: string;
  group: AvatarGroup;
  /** English name; the picker shows it as a tooltip and to screen readers. */
  name: string;
  /** The inside of a 64 × 64 SVG. */
  svg: string;
}

// Dogs

type Ears = 'pointy' | 'big' | 'bat' | 'floppy' | 'long' | 'folded' | 'curly';
type Marking = 'blaze' | 'mask' | 'patch' | 'spots' | 'tan' | 'husky' | 'cap' | 'pugmask' | 'sable';

interface DogFace {
  bg: string;
  fur: string;
  ears: Ears;
  earFur?: string;
  muzzle: string;
  /** Wider (1.1) or narrower (0.9) than an average head. */
  width?: number;
  /** A longer (1.1) or shorter head. */
  length?: number;
  markings?: Marking[];
  /** Second colour of the markings. */
  mark?: string;
  /** Third colour, such as the tan points of a Rottweiler. */
  tan?: string;
  topknot?: string;
  tongue?: boolean;
  eye?: string;
}

const NOSE = '#2b2522';
const INNER_EAR = '#f2b8b5';

function ears(face: DogFace, back: boolean): string {
  const fur = face.earFur ?? face.fur;
  const w = face.width ?? 1;
  const dx = (x: number) => (32 + (x - 32) * w).toFixed(1);
  switch (face.ears) {
    case 'pointy':
    case 'big':
    case 'bat': {
      if (!back) return '';
      const big = face.ears === 'big' ? 1.25 : face.ears === 'bat' ? 1.1 : 1;
      const tipY = 26 - 19 * big;
      const ear = (side: 1 | -1) => {
        const base1 = dx(32 + side * 5), base2 = dx(32 + side * 17), tip = dx(32 + side * (face.ears === 'bat' ? 17 : 15) * Math.min(big, 1.15));
        const in1 = dx(32 + side * 8), in2 = dx(32 + side * 15), inTip = dx(32 + side * (face.ears === 'bat' ? 16 : 14) * Math.min(big, 1.1));
        const round = face.ears === 'bat'
          ? `M${base1} 26 Q${tip} ${tipY - 6} ${base2} 26 Z`
          : `M${base1} 25 L${tip} ${tipY} L${base2} 28 Z`;
        const inner = face.ears === 'bat'
          ? `M${in1} 25 Q${inTip} ${tipY} ${in2} 26 Z`
          : `M${in1} 24 L${inTip} ${tipY + 6} L${in2} 27 Z`;
        return `<path d="${round}" fill="${fur}" stroke="${fur}" stroke-width="3" stroke-linejoin="round"/>`
          + `<path d="${inner}" fill="${INNER_EAR}" stroke="${INNER_EAR}" stroke-width="1.5" stroke-linejoin="round"/>`;
      };
      return ear(-1) + ear(1);
    }
    case 'floppy':
    case 'long': {
      if (back) return '';
      const long = face.ears === 'long';
      const ear = (side: 1 | -1) => {
        const cx = dx(32 + side * (long ? 16.5 : 16));
        const cy = long ? 38 : 34;
        return `<ellipse cx="${cx}" cy="${cy}" rx="${long ? 6.5 : 6}" ry="${long ? 14 : 11}" fill="${fur}" transform="rotate(${side * (long ? 12 : 22)} ${cx} ${cy})"/>`;
      };
      return ear(-1) + ear(1);
    }
    case 'curly': {
      if (back) return '';
      const ear = (side: 1 | -1) => {
        const x = 32 + side * 17;
        return [[0, 26, 5.5], [side * 1.5, 33, 6], [0, 40, 6], [side * 1, 46, 5]]
          .map(([ox, y, r]) => `<circle cx="${dx(x + ox)}" cy="${y}" r="${r}" fill="${fur}"/>`).join('');
      };
      return ear(-1) + ear(1);
    }
    case 'folded': {
      if (back) return '';
      const ear = (side: 1 | -1) =>
        `<path d="M${dx(32 + side * 6)} 20 Q${dx(32 + side * 18)} 12 ${dx(32 + side * 20)} 22 Q${dx(32 + side * 16)} 24 ${dx(32 + side * 13)} 29 Z" fill="${fur}" stroke="${fur}" stroke-width="2" stroke-linejoin="round"/>`;
      return ear(-1) + ear(1);
    }
  }
}

/** clipId must be unique per breed: every avatar on the page shares one document, and so one set of IDs. */
function dogSvg(face: DogFace, clipId: string): string {
  const w = face.width ?? 1;
  const l = face.length ?? 1;
  const rx = 16 * w, ry = 15.5 * l;
  const cy = 35;
  const mark = face.mark ?? '#ffffff';
  const markings = face.markings ?? [];
  const clip = `<clipPath id="${clipId}"><ellipse cx="32" cy="${cy}" rx="${rx}" ry="${ry}"/></clipPath>`;
  const parts: string[] = [];
  parts.push(`<circle cx="32" cy="32" r="32" fill="${face.bg}"/>`);
  parts.push(ears(face, true));
  parts.push(`<ellipse cx="32" cy="${cy}" rx="${rx}" ry="${ry}" fill="${face.fur}"/>`);
  // Markings, kept inside the head.
  const inside: string[] = [];
  for (const marking of markings) {
    switch (marking) {
      case 'blaze':
        inside.push(`<path d="M30 ${cy - ry} Q32 ${cy - ry - 1} 34 ${cy - ry} L35.5 ${cy + 2} Q32 ${cy + 4} 28.5 ${cy + 2} Z" fill="${mark}"/>`);
        break;
      case 'mask':
        inside.push(`<ellipse cx="32" cy="${cy - 3}" rx="${rx}" ry="6" fill="${mark}" opacity=".9"/>`);
        break;
      case 'patch':
        inside.push(`<ellipse cx="${32 + 7.5 * w}" cy="${cy - 3}" rx="6" ry="6.5" fill="${mark}" transform="rotate(-15 ${32 + 7.5 * w} ${cy - 3})"/>`);
        break;
      case 'spots':
        for (const [x, y, r] of [[22, 25, 2], [40, 23, 2.4], [45, 33, 1.7], [19, 37, 1.8], [35, 20, 1.4], [27, 47, 1.3], [41, 46, 1.6]]) {
          inside.push(`<circle cx="${32 + (x - 32) * w}" cy="${y}" r="${r}" fill="${mark}"/>`);
        }
        break;
      case 'tan':
        // Tan points: brows and cheeks.
        inside.push(`<circle cx="${32 - 6.5 * w}" cy="${cy - 7}" r="2.2" fill="${face.tan}"/><circle cx="${32 + 6.5 * w}" cy="${cy - 7}" r="2.2" fill="${face.tan}"/>`);
        inside.push(`<ellipse cx="32" cy="${cy + 9}" rx="${11 * w}" ry="7" fill="${face.tan}"/>`);
        break;
      case 'husky':
        // White face with a dark cap and a dark stripe down the forehead.
        inside.push(`<path d="M${32 - rx} ${cy - 1} Q${32 - rx * 0.6} ${cy - 8} 30 ${cy - 6} L32 ${cy - 1} L34 ${cy - 6} Q${32 + rx * 0.6} ${cy - 8} ${32 + rx} ${cy - 1} L${32 + rx} ${cy + ry} L${32 - rx} ${cy + ry} Z" fill="${mark}"/>`);
        inside.push(`<circle cx="${32 - 6.5 * w}" cy="${cy - 7.5}" r="2" fill="${mark}"/><circle cx="${32 + 6.5 * w}" cy="${cy - 7.5}" r="2" fill="${mark}"/>`);
        break;
      case 'cap':
        // A darker top of the head (saddle colour), as on a German Shepherd.
        inside.push(`<path d="M${32 - rx} ${cy - 4} Q32 ${cy - 12} ${32 + rx} ${cy - 4} L${32 + rx} ${cy - ry - 2} L${32 - rx} ${cy - ry - 2} Z" fill="${mark}"/>`);
        break;
      case 'pugmask':
        inside.push(`<ellipse cx="32" cy="${cy + 7}" rx="${10 * w}" ry="8" fill="${mark}"/>`);
        break;
      case 'sable':
        inside.push(`<ellipse cx="32" cy="${cy + 10}" rx="${rx}" ry="9" fill="${mark}"/>`);
        inside.push(`<ellipse cx="${32 - 6.5 * w}" cy="${cy - 7.5}" rx="2.4" ry="1.6" fill="${mark}"/><ellipse cx="${32 + 6.5 * w}" cy="${cy - 7.5}" rx="2.4" ry="1.6" fill="${mark}"/>`);
        break;
    }
  }
  if (inside.length) parts.push(`<g clip-path="url(#${clipId})">${inside.join('')}</g>`);
  if (face.topknot) {
    parts.push([[24, 21, 6], [32, 18, 7], [40, 21, 6], [28, 15, 5], [36, 15, 5]]
      .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${face.topknot}"/>`).join(''));
  }
  parts.push(ears(face, false));
  // Muzzle, nose, mouth.
  const my = cy + 8;
  parts.push(`<ellipse cx="32" cy="${my}" rx="${8.5 * Math.max(w, 0.95)}" ry="6.5" fill="${face.muzzle}"/>`);
  if (face.tongue) parts.push(`<path d="M29.5 ${my + 3.5} Q32 ${my + 10} 34.5 ${my + 3.5} Z" fill="#ef6f7f"/>`);
  parts.push(`<path d="M28.6 ${my + 2.2} Q30.5 ${my + 5} 32 ${my + 2.6} Q33.5 ${my + 5} 35.4 ${my + 2.2}" fill="none" stroke="${NOSE}" stroke-width="1.3" stroke-linecap="round"/>`);
  parts.push(`<line x1="32" y1="${my - 1}" x2="32" y2="${my + 2.6}" stroke="${NOSE}" stroke-width="1.3" stroke-linecap="round"/>`);
  parts.push(`<ellipse cx="32" cy="${my - 2.5}" rx="3.6" ry="2.6" fill="${NOSE}"/><ellipse cx="31" cy="${my - 3.3}" rx="1.1" ry=".6" fill="#ffffff" opacity=".55"/>`);
  // Eyes.
  const eye = face.eye ?? '#2b2522';
  for (const side of [-1, 1]) {
    const x = 32 + side * 6.5 * w;
    parts.push(`<circle cx="${x}" cy="${cy - 3}" r="2.7" fill="${eye}"/><circle cx="${x + 0.9}" cy="${cy - 4}" r=".9" fill="#ffffff"/>`);
  }
  // Cheeks.
  parts.push(`<ellipse cx="${32 - 10.5 * w}" cy="${cy + 4}" rx="2.4" ry="1.4" fill="#ff8a8a" opacity=".35"/><ellipse cx="${32 + 10.5 * w}" cy="${cy + 4}" rx="2.4" ry="1.4" fill="#ff8a8a" opacity=".35"/>`);
  // The background stays; the dog is drawn a little larger, to fill the circle.
  const [background, ...dog] = parts;
  return `<defs>${clip}</defs>${background}<g transform="translate(32 36) scale(1.14) translate(-32 -36)">${dog.join('')}</g>`;
}

/** The breeds of the check-in dog, in its order. */
const DOGS: {id: string; name: string; face: DogFace}[] = [
  {id: 'labrador', name: 'Labrador', face: {bg: '#ffe8b0', fur: '#e9c27a', ears: 'floppy', earFur: '#d8ad62', muzzle: '#f4d9a2', tongue: true}},
  {id: 'golden', name: 'Golden Retriever', face: {bg: '#ffd9a8', fur: '#dc9a4c', ears: 'floppy', earFur: '#c7823a', muzzle: '#efc58e', tongue: true}},
  {id: 'beagle', name: 'Beagle', face: {bg: '#d9ecff', fur: '#c98a4b', ears: 'long', earFur: '#8a5528', muzzle: '#ffffff', markings: ['blaze']}},
  {id: 'corgi', name: 'Corgi', face: {bg: '#ffe0cc', fur: '#e3954b', ears: 'big', muzzle: '#ffffff', markings: ['blaze'], width: 1.05, tongue: true}},
  {id: 'husky', name: 'Siberian Husky', face: {bg: '#d6ecf7', fur: '#5b6670', ears: 'pointy', muzzle: '#ffffff', markings: ['husky'], mark: '#ffffff', eye: '#3f8fd1'}},
  {id: 'shepherd', name: 'German Shepherd', face: {bg: '#e9e1d4', fur: '#c4884a', ears: 'big', earFur: '#3a2c22', muzzle: '#3a2c22', markings: ['cap'], mark: '#3a2c22', length: 1.05}},
  {id: 'dachshund', name: 'Dachshund', face: {bg: '#ffe4d6', fur: '#9a4f2a', ears: 'long', earFur: '#7c3d1f', muzzle: '#b8693e', length: 1.05, width: 0.92}},
  {id: 'shiba', name: 'Shiba Inu', face: {bg: '#ffe9d1', fur: '#dd8a3e', ears: 'pointy', muzzle: '#fff4e6', markings: ['husky'], mark: '#fff4e6', tongue: true}},
  {id: 'frenchie', name: 'French Bulldog', face: {bg: '#e5e0f5', fur: '#d9cbb8', ears: 'bat', muzzle: '#e8dccb', width: 1.12, length: 0.95, markings: ['pugmask'], mark: '#4a4039'}},
  {id: 'collie', name: 'Border Collie', face: {bg: '#dff3e4', fur: '#2d2a28', ears: 'folded', muzzle: '#ffffff', markings: ['blaze'], length: 1.04}},
  {id: 'poodle', name: 'Poodle', face: {bg: '#fde2ec', fur: '#f3ece2', ears: 'curly', muzzle: '#f8f3ec', topknot: '#f3ece2', width: 0.92}},
  {id: 'dalmatian', name: 'Dalmatian', face: {bg: '#e2ecf8', fur: '#ffffff', ears: 'floppy', earFur: '#2d2a28', muzzle: '#f6f6f6', markings: ['spots'], mark: '#2d2a28', tongue: true}},
  {id: 'pug', name: 'Pug', face: {bg: '#fff1c7', fur: '#e6cfa3', ears: 'folded', earFur: '#3a322c', muzzle: '#3a322c', markings: ['pugmask'], mark: '#3a322c', width: 1.12, length: 0.95, tongue: true}},
  {id: 'shihtzu', name: 'Shih Tzu', face: {bg: '#f3e6ff', fur: '#f1e2cf', ears: 'curly', earFur: '#b98b5c', muzzle: '#ffffff', topknot: '#b98b5c', markings: ['blaze']}},
  {id: 'chihuahua', name: 'Chihuahua', face: {bg: '#ffe6e6', fur: '#e3b07a', ears: 'big', muzzle: '#f3d3ad', width: 0.95}},
  {id: 'rottweiler', name: 'Rottweiler', face: {bg: '#ece3d8', fur: '#26221f', ears: 'folded', muzzle: '#a0592b', markings: ['tan'], tan: '#a0592b', width: 1.06}},
  {id: 'doberman', name: 'Dobermann', face: {bg: '#e6e2ee', fur: '#26221f', ears: 'pointy', muzzle: '#b0652f', markings: ['tan'], tan: '#b0652f', width: 0.92, length: 1.08}},
  {id: 'bernard', name: 'St. Bernard', face: {bg: '#ffe7cf', fur: '#ffffff', ears: 'floppy', earFur: '#b45a28', muzzle: '#ffffff', markings: ['mask'], mark: '#b45a28', width: 1.08}},
  {id: 'samoyed', name: 'Samoyed', face: {bg: '#dcefff', fur: '#ffffff', ears: 'pointy', muzzle: '#ffffff', width: 1.05, tongue: true}},
  {id: 'akita', name: 'Akita', face: {bg: '#ffeedd', fur: '#d0863d', ears: 'pointy', muzzle: '#fff5ea', markings: ['husky'], mark: '#fff5ea', width: 1.05}},
  {id: 'cocker', name: 'Cocker Spaniel', face: {bg: '#ffe1d0', fur: '#c27a3c', ears: 'curly', muzzle: '#d99a5c'}},
  {id: 'bernese', name: 'Bernese Mountain Dog', face: {bg: '#e8f0dc', fur: '#26221f', ears: 'floppy', muzzle: '#ffffff', markings: ['tan', 'blaze'], tan: '#b5652d', mark: '#ffffff', width: 1.05}},
  {id: 'greyhound', name: 'Greyhound', face: {bg: '#e3e8ee', fur: '#a8adb4', ears: 'folded', muzzle: '#c3c7cc', width: 0.86, length: 1.1}},
  {id: 'jackrussell', name: 'Jack Russell Terrier', face: {bg: '#e0f2ec', fur: '#ffffff', ears: 'folded', earFur: '#b8742f', muzzle: '#ffffff', markings: ['patch'], mark: '#b8742f'}},
];

// Other animals and things

const OTHERS: AvatarPreset[] = [
  {
    id: 'cat', group: 'animals', name: 'Cat',
    svg: `<circle cx="32" cy="32" r="32" fill="#ffe3c2"/>
      <path d="M15 30 L17 10 L29 21 Z M49 30 L47 10 L35 21 Z" fill="#8a8f98" stroke="#8a8f98" stroke-width="3" stroke-linejoin="round"/>
      <path d="M18 26 L19 15 L26 21 Z M46 26 L45 15 L38 21 Z" fill="#f2b8b5"/>
      <ellipse cx="32" cy="36" rx="18" ry="15.5" fill="#8a8f98"/>
      <path d="M28 21 L29 27 M32 20 L32 27 M36 21 L35 27" stroke="#6b7079" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="32" cy="42" rx="8" ry="5.5" fill="#d7dade"/>
      <ellipse cx="25" cy="34" rx="2.6" ry="3.4" fill="#7cc36a"/><ellipse cx="39" cy="34" rx="2.6" ry="3.4" fill="#7cc36a"/>
      <ellipse cx="25" cy="34" rx="1" ry="2.6" fill="#1f2421"/><ellipse cx="39" cy="34" rx="1" ry="2.6" fill="#1f2421"/>
      <path d="M30.3 39.5 L33.7 39.5 L32 41.5 Z" fill="#f08c9a" stroke="#f08c9a" stroke-linejoin="round"/>
      <path d="M29 43.5 Q30.5 45.5 32 43.6 Q33.5 45.5 35 43.5" fill="none" stroke="#3a3a3a" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M22 41 L12 39 M22 43.5 L12 45 M42 41 L52 39 M42 43.5 L52 45" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity=".8"/>`,
  },
  {
    id: 'fox', group: 'animals', name: 'Fox',
    svg: `<circle cx="32" cy="32" r="32" fill="#dff1e1"/>
      <path d="M13 30 L15 8 L29 20 Z M51 30 L49 8 L35 20 Z" fill="#e8742c" stroke="#e8742c" stroke-width="3" stroke-linejoin="round"/>
      <path d="M17 25 L18 14 L25 20 Z M47 25 L46 14 L39 20 Z" fill="#3a2c22"/>
      <path d="M12 30 Q14 18 32 18 Q50 18 52 30 Q50 44 32 54 Q14 44 12 30 Z" fill="#e8742c"/>
      <path d="M12 30 Q22 34 26 40 Q29 48 32 54 Q35 48 38 40 Q42 34 52 30 Q50 44 32 54 Q14 44 12 30 Z" fill="#ffffff"/>
      <circle cx="24" cy="31" r="2.6" fill="#2b2522"/><circle cx="40" cy="31" r="2.6" fill="#2b2522"/>
      <circle cx="24.9" cy="30" r=".9" fill="#fff"/><circle cx="40.9" cy="30" r=".9" fill="#fff"/>
      <ellipse cx="32" cy="50" rx="3.4" ry="2.4" fill="#2b2522"/>`,
  },
  {
    id: 'panda', group: 'animals', name: 'Panda',
    svg: `<circle cx="32" cy="32" r="32" fill="#d8f0d0"/>
      <circle cx="16" cy="19" r="7" fill="#2b2826"/><circle cx="48" cy="19" r="7" fill="#2b2826"/>
      <ellipse cx="32" cy="35" rx="19" ry="17" fill="#ffffff"/>
      <ellipse cx="24" cy="33" rx="5" ry="6.5" fill="#2b2826" transform="rotate(30 24 33)"/>
      <ellipse cx="40" cy="33" rx="5" ry="6.5" fill="#2b2826" transform="rotate(-30 40 33)"/>
      <circle cx="24.5" cy="32.5" r="2" fill="#ffffff"/><circle cx="39.5" cy="32.5" r="2" fill="#ffffff"/>
      <circle cx="24.8" cy="32.6" r="1.1" fill="#2b2826"/><circle cx="39.2" cy="32.6" r="1.1" fill="#2b2826"/>
      <ellipse cx="32" cy="41" rx="3.2" ry="2.2" fill="#2b2826"/>
      <path d="M29 45 Q30.5 47 32 45 Q33.5 47 35 45" fill="none" stroke="#2b2826" stroke-width="1.2" stroke-linecap="round"/>
      <ellipse cx="20" cy="42" rx="2.4" ry="1.4" fill="#ff8a8a" opacity=".4"/><ellipse cx="44" cy="42" rx="2.4" ry="1.4" fill="#ff8a8a" opacity=".4"/>`,
  },
  {
    id: 'bear', group: 'animals', name: 'Bear',
    svg: `<circle cx="32" cy="32" r="32" fill="#e3ecf9"/>
      <circle cx="16" cy="19" r="7" fill="#8b5a3c"/><circle cx="48" cy="19" r="7" fill="#8b5a3c"/>
      <circle cx="16" cy="19" r="3.5" fill="#c98f6b"/><circle cx="48" cy="19" r="3.5" fill="#c98f6b"/>
      <ellipse cx="32" cy="35" rx="18.5" ry="17" fill="#8b5a3c"/>
      <ellipse cx="32" cy="43" rx="9" ry="7" fill="#d8ab86"/>
      <circle cx="25" cy="32" r="2.6" fill="#2b2522"/><circle cx="39" cy="32" r="2.6" fill="#2b2522"/>
      <circle cx="25.9" cy="31" r=".9" fill="#fff"/><circle cx="39.9" cy="31" r=".9" fill="#fff"/>
      <ellipse cx="32" cy="40" rx="3.6" ry="2.6" fill="#2b2522"/>
      <path d="M29 45 Q30.5 47 32 45 Q33.5 47 35 45" fill="none" stroke="#2b2522" stroke-width="1.2" stroke-linecap="round"/>`,
  },
  {
    id: 'bunny', group: 'animals', name: 'Rabbit',
    svg: `<circle cx="32" cy="32" r="32" fill="#fde2ec"/>
      <ellipse cx="24" cy="15" rx="5" ry="13" fill="#f1ede8" transform="rotate(-10 24 15)"/>
      <ellipse cx="40" cy="15" rx="5" ry="13" fill="#f1ede8" transform="rotate(10 40 15)"/>
      <ellipse cx="24" cy="16" rx="2.4" ry="9" fill="#f6b6c6" transform="rotate(-10 24 16)"/>
      <ellipse cx="40" cy="16" rx="2.4" ry="9" fill="#f6b6c6" transform="rotate(10 40 16)"/>
      <ellipse cx="32" cy="38" rx="17" ry="15" fill="#f1ede8"/>
      <circle cx="25.5" cy="36" r="2.5" fill="#2b2522"/><circle cx="38.5" cy="36" r="2.5" fill="#2b2522"/>
      <circle cx="26.3" cy="35" r=".8" fill="#fff"/><circle cx="39.3" cy="35" r=".8" fill="#fff"/>
      <path d="M30.4 41.5 L33.6 41.5 L32 43.3 Z" fill="#f08c9a" stroke="#f08c9a" stroke-linejoin="round"/>
      <path d="M29 45.5 Q30.5 47.5 32 45.6 Q33.5 47.5 35 45.5" fill="none" stroke="#3a3a3a" stroke-width="1.2" stroke-linecap="round"/>
      <rect x="30.4" y="46.5" width="3.2" height="3" rx=".6" fill="#ffffff" stroke="#d9d4cf" stroke-width=".6"/>
      <ellipse cx="20" cy="43" rx="2.4" ry="1.4" fill="#ff8a8a" opacity=".4"/><ellipse cx="44" cy="43" rx="2.4" ry="1.4" fill="#ff8a8a" opacity=".4"/>`,
  },
  {
    id: 'owl', group: 'animals', name: 'Owl',
    svg: `<circle cx="32" cy="32" r="32" fill="#e5e3fa"/>
      <path d="M14 22 L18 10 L25 18 Z M50 22 L46 10 L39 18 Z" fill="#8c6a4f"/>
      <ellipse cx="32" cy="36" rx="19" ry="18" fill="#8c6a4f"/>
      <ellipse cx="32" cy="44" rx="11" ry="9" fill="#d9c2a4"/>
      <circle cx="24" cy="31" r="7" fill="#ffffff"/><circle cx="40" cy="31" r="7" fill="#ffffff"/>
      <circle cx="24" cy="31" r="4" fill="#f2b53a"/><circle cx="40" cy="31" r="4" fill="#f2b53a"/>
      <circle cx="24" cy="31" r="2.2" fill="#2b2522"/><circle cx="40" cy="31" r="2.2" fill="#2b2522"/>
      <circle cx="24.9" cy="30.1" r=".8" fill="#fff"/><circle cx="40.9" cy="30.1" r=".8" fill="#fff"/>
      <path d="M29.5 36 L34.5 36 L32 41 Z" fill="#f2b53a" stroke="#f2b53a" stroke-linejoin="round"/>
      <path d="M27 45 l2 2 l2 -2 M33 45 l2 2 l2 -2 M30 49 l2 2 l2 -2" fill="none" stroke="#b39373" stroke-width="1.2" stroke-linecap="round"/>`,
  },
  {
    id: 'penguin', group: 'animals', name: 'Penguin',
    svg: `<circle cx="32" cy="32" r="32" fill="#d4ecfb"/>
      <ellipse cx="32" cy="35" rx="19" ry="18" fill="#2f3640"/>
      <path d="M32 26 Q22 18 18 30 Q16 44 32 52 Q48 44 46 30 Q42 18 32 26 Z" fill="#ffffff"/>
      <circle cx="25.5" cy="32" r="2.6" fill="#2b2522"/><circle cx="38.5" cy="32" r="2.6" fill="#2b2522"/>
      <circle cx="26.4" cy="31" r=".9" fill="#fff"/><circle cx="39.4" cy="31" r=".9" fill="#fff"/>
      <path d="M27.5 37.5 Q32 35.5 36.5 37.5 L32 42 Z" fill="#f59f2a" stroke="#f59f2a" stroke-linejoin="round"/>
      <ellipse cx="21" cy="40" rx="2.4" ry="1.4" fill="#ff8a8a" opacity=".45"/><ellipse cx="43" cy="40" rx="2.4" ry="1.4" fill="#ff8a8a" opacity=".45"/>`,
  },
  {
    id: 'frog', group: 'animals', name: 'Frog',
    svg: `<circle cx="32" cy="32" r="32" fill="#fff3c4"/>
      <circle cx="21" cy="22" r="8" fill="#6cc26a"/><circle cx="43" cy="22" r="8" fill="#6cc26a"/>
      <ellipse cx="32" cy="38" rx="20" ry="15" fill="#6cc26a"/>
      <circle cx="21" cy="22" r="5" fill="#ffffff"/><circle cx="43" cy="22" r="5" fill="#ffffff"/>
      <circle cx="22" cy="22.5" r="2.8" fill="#2b2522"/><circle cx="42" cy="22.5" r="2.8" fill="#2b2522"/>
      <circle cx="22.9" cy="21.5" r=".9" fill="#fff"/><circle cx="42.9" cy="21.5" r=".9" fill="#fff"/>
      <path d="M21 41 Q32 50 43 41" fill="none" stroke="#2f6b2e" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="18" cy="38" rx="3" ry="1.8" fill="#ff8a8a" opacity=".45"/><ellipse cx="46" cy="38" rx="3" ry="1.8" fill="#ff8a8a" opacity=".45"/>`,
  },
  {
    id: 'robot', group: 'other', name: 'Robot',
    svg: `<circle cx="32" cy="32" r="32" fill="#dceafe"/>
      <line x1="32" y1="9" x2="32" y2="17" stroke="#7a8aa0" stroke-width="2.2"/><circle cx="32" cy="9" r="3" fill="#f2545b"/>
      <rect x="11" y="28" width="5" height="11" rx="2" fill="#7a8aa0"/><rect x="48" y="28" width="5" height="11" rx="2" fill="#7a8aa0"/>
      <rect x="15" y="17" width="34" height="32" rx="9" fill="#b7c4d6"/>
      <rect x="19" y="23" width="26" height="15" rx="5" fill="#273445"/>
      <circle cx="26" cy="30.5" r="3.2" fill="#5ee0ff"/><circle cx="38" cy="30.5" r="3.2" fill="#5ee0ff"/>
      <rect x="24" y="41.5" width="16" height="3.4" rx="1.7" fill="#7a8aa0"/>
      <path d="M28 41.5 v3.4 M32 41.5 v3.4 M36 41.5 v3.4" stroke="#b7c4d6" stroke-width="1"/>`,
  },
  {
    id: 'server', group: 'other', name: 'Server',
    svg: `<circle cx="32" cy="32" r="32" fill="#e2f5ec"/>
      <rect x="16" y="13" width="32" height="11" rx="3" fill="#3b4656"/>
      <rect x="16" y="26.5" width="32" height="11" rx="3" fill="#3b4656"/>
      <rect x="16" y="40" width="32" height="11" rx="3" fill="#3b4656"/>
      <circle cx="21.5" cy="18.5" r="1.8" fill="#43d17a"/><circle cx="21.5" cy="32" r="1.8" fill="#43d17a"/><circle cx="21.5" cy="45.5" r="1.8" fill="#f2b53a"/>
      <path d="M28 18.5 h14 M28 32 h14 M28 45.5 h14" stroke="#7c8899" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 2.4"/>`,
  },
  {
    id: 'rocket', group: 'other', name: 'Rocket',
    svg: `<circle cx="32" cy="32" r="32" fill="#232a4d"/>
      <circle cx="14" cy="16" r="1" fill="#fff"/><circle cx="50" cy="12" r="1.2" fill="#fff"/><circle cx="52" cy="40" r=".9" fill="#fff"/><circle cx="10" cy="40" r=".8" fill="#fff"/>
      <path d="M26 44 Q32 58 38 44 Z" fill="#f59f2a"/><path d="M28.5 44 Q32 53 35.5 44 Z" fill="#ffe066"/>
      <path d="M24 36 L17 44 L25 43 Z M40 36 L47 44 L39 43 Z" fill="#f2545b"/>
      <path d="M32 9 Q42 18 40 44 L24 44 Q22 18 32 9 Z" fill="#eef1f6"/>
      <path d="M32 9 Q37.5 13 39 19 L25 19 Q26.5 13 32 9 Z" fill="#f2545b"/>
      <circle cx="32" cy="28" r="4.6" fill="#5ab0ff" stroke="#9aa6b8" stroke-width="1.6"/>`,
  },
  {
    id: 'ghost', group: 'other', name: 'Ghost',
    svg: `<circle cx="32" cy="32" r="32" fill="#ece4ff"/>
      <path d="M16 50 L16 30 Q16 13 32 13 Q48 13 48 30 L48 50 L43 46 L38 50 L32 46 L26 50 L21 46 Z" fill="#ffffff" stroke="#d8cdf5" stroke-width="1.5" stroke-linejoin="round"/>
      <ellipse cx="26" cy="30" rx="2.8" ry="3.6" fill="#3a2f55"/><ellipse cx="38" cy="30" rx="2.8" ry="3.6" fill="#3a2f55"/>
      <ellipse cx="32" cy="38" rx="2.4" ry="3" fill="#3a2f55"/>
      <ellipse cx="21.5" cy="35" rx="2.4" ry="1.4" fill="#ff8ab0" opacity=".45"/><ellipse cx="42.5" cy="35" rx="2.4" ry="1.4" fill="#ff8ab0" opacity=".45"/>`,
  },
  {
    id: 'alien', group: 'other', name: 'Alien',
    svg: `<circle cx="32" cy="32" r="32" fill="#1f2a3a"/>
      <line x1="24" y1="16" x2="20" y2="8" stroke="#7fe08a" stroke-width="2"/><circle cx="20" cy="8" r="2.6" fill="#7fe08a"/>
      <line x1="40" y1="16" x2="44" y2="8" stroke="#7fe08a" stroke-width="2"/><circle cx="44" cy="8" r="2.6" fill="#7fe08a"/>
      <path d="M32 14 Q52 14 50 32 Q48 48 32 54 Q16 48 14 32 Q12 14 32 14 Z" fill="#7fe08a"/>
      <ellipse cx="24" cy="32" rx="5.5" ry="7.5" fill="#1d2420" transform="rotate(-25 24 32)"/>
      <ellipse cx="40" cy="32" rx="5.5" ry="7.5" fill="#1d2420" transform="rotate(25 40 32)"/>
      <ellipse cx="22.5" cy="29.5" rx="1.6" ry="2.2" fill="#fff" opacity=".8"/><ellipse cx="38.5" cy="29.5" rx="1.6" ry="2.2" fill="#fff" opacity=".8"/>
      <path d="M28.5 45 Q32 47.5 35.5 45" fill="none" stroke="#2c6b33" stroke-width="1.6" stroke-linecap="round"/>`,
  },
  {
    id: 'cactus', group: 'other', name: 'Cactus',
    svg: `<circle cx="32" cy="32" r="32" fill="#fff0dc"/>
      <path d="M20 48 L44 48 L41 58 Q32 60 23 58 Z" fill="#d9774a"/>
      <rect x="18" y="45" width="28" height="5" rx="2" fill="#c0643a"/>
      <path d="M17 30 Q17 24 21 24 Q25 24 25 30 L25 36 L28 36" fill="none" stroke="#4fae6a" stroke-width="6" stroke-linecap="round"/>
      <path d="M47 26 Q47 20 43 20 Q39 20 39 26 L39 32 L36 32" fill="none" stroke="#4fae6a" stroke-width="6" stroke-linecap="round"/>
      <rect x="25" y="12" width="14" height="35" rx="7" fill="#5cc277"/>
      <circle cx="29" cy="26" r="1.4" fill="#2b2522"/><circle cx="35" cy="26" r="1.4" fill="#2b2522"/>
      <path d="M30 30 Q32 32 34 30" fill="none" stroke="#2b2522" stroke-width="1.1" stroke-linecap="round"/>
      <circle cx="32" cy="11" r="3.2" fill="#ff7ab0"/>`,
  },
  {
    id: 'coffee', group: 'other', name: 'Coffee',
    svg: `<circle cx="32" cy="32" r="32" fill="#e9ddd1"/>
      <path d="M26 10 Q23 14 26 18 Q29 22 26 26 M34 10 Q31 14 34 18 Q37 22 34 26" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".9"/>
      <path d="M44 34 Q53 34 52 41 Q51 47 43 46" fill="none" stroke="#f6f2ee" stroke-width="4"/>
      <path d="M16 29 L46 29 L43 49 Q42 54 37 54 L25 54 Q20 54 19 49 Z" fill="#f6f2ee"/>
      <ellipse cx="31" cy="29" rx="15" ry="3" fill="#7a4a2c"/>
      <circle cx="26" cy="39" r="1.5" fill="#2b2522"/><circle cx="36" cy="39" r="1.5" fill="#2b2522"/>
      <path d="M29 43 Q31 45 33 43" fill="none" stroke="#2b2522" stroke-width="1.2" stroke-linecap="round"/>
      <ellipse cx="22.5" cy="42" rx="2.2" ry="1.3" fill="#ff8a8a" opacity=".45"/><ellipse cx="39.5" cy="42" rx="2.2" ry="1.3" fill="#ff8a8a" opacity=".45"/>`,
  },
  {
    id: 'paw', group: 'other', name: 'Paw',
    svg: `<circle cx="32" cy="32" r="32" fill="#ffd6d0"/>
      <ellipse cx="32" cy="40" rx="11" ry="9.5" fill="#d9534f"/>
      <ellipse cx="19" cy="29" rx="4.6" ry="5.8" fill="#d9534f" transform="rotate(-20 19 29)"/>
      <ellipse cx="27" cy="21" rx="4.8" ry="6" fill="#d9534f" transform="rotate(-8 27 21)"/>
      <ellipse cx="37" cy="21" rx="4.8" ry="6" fill="#d9534f" transform="rotate(8 37 21)"/>
      <ellipse cx="45" cy="29" rx="4.6" ry="5.8" fill="#d9534f" transform="rotate(20 45 29)"/>`,
  },
];

export const AVATAR_PRESETS: AvatarPreset[] = [
  ...DOGS.map(dog => ({id: `dog-${dog.id}`, group: 'dogs' as const, name: dog.name, svg: dogSvg(dog.face, `avatar-head-${dog.id}`)})),
  ...OTHERS,
];

const BY_ID = new Map(AVATAR_PRESETS.map(preset => [preset.id, preset]));

/** The preset an avatar address names, or null for anything else (no avatar or an address of a picture). */
export function avatarPreset(avatarUrl: string | null | undefined): AvatarPreset | null {
  if (!avatarUrl?.startsWith(AVATAR_PRESET_PREFIX)) return null;
  return BY_ID.get(avatarUrl.slice(AVATAR_PRESET_PREFIX.length)) ?? null;
}

export function presetAvatarUrl(id: string): string {
  return AVATAR_PRESET_PREFIX + id;
}
