/**
 * Lui, the HomeLab UI Labrador, as a flat 2D badge in the style of the app's logo: a yellow head with a white rim,
 * ochre fold lines, a black collar, on a cyan shape. Drawn by hand as SVG in a 100 × 100 box, so it stays sharp at
 * any size and costs nothing to show.
 */

export type LabPose = 'happy' | 'curious' | 'wink' | 'proud' | 'alert' | 'tongue' | 'smile' | 'thinking' | 'tag' | 'party' | 'listening';
export type LabBadge = 'circle' | 'house' | 'flask' | 'shield';

const YELLOW = '#f9dc8f';
const YELLOW_SHADE = '#ecc066';
const OCHRE = '#d6a24a';
const CYAN = '#4ccbdc';
const INK = '#151515';
const PINK = '#e58fb0';
const RIM = 'stroke="#fff" stroke-width="3.2" stroke-linejoin="round" paint-order="stroke"';

/** The cyan shape behind the head. */
function badge(kind: LabBadge): string {
  switch (kind) {
    case 'house':
      return `<path d="M50 4L94 42H84V96H16V42H6Z" fill="${CYAN}" stroke="${CYAN}" stroke-width="5" stroke-linejoin="round"/>`;
    case 'flask':
      return `<path d="M38 4H62V10H58V34L86 82C90 90 86 97 78 97H22C14 97 10 90 14 82L42 34V10H38Z" fill="${CYAN}" stroke="${CYAN}"
        stroke-width="4" stroke-linejoin="round"/><path d="M44 16H50M44 22H50M44 28H50" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'shield':
      return `<path d="M50 4L88 16V46C88 70 70 88 50 96C30 88 12 70 12 46V16Z" fill="${CYAN}" stroke="${CYAN}" stroke-width="4"
        stroke-linejoin="round"/>`;
    default:
      return `<circle cx="50" cy="50" r="45" fill="${CYAN}"/>`;
  }
}

/** The collar, drawn round the neck where the head art ends. */
const COLLAR = `<path d="M15 76C28 84 50 84 66 76L67.5 86C51 94 29 94 16 86Z" fill="${INK}" ${RIM}/>
  <path d="M21 83.5C33 88 50 87.6 62 82" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>`;

/**
 * The head seen from the side, looking up and to the right, as in the logo. `mouth` open shows the tongue, `eye`
 * picks the expression.
 */
function profile(mouth: 'open' | 'closed' | 'tongue', eye: 'open' | 'happy' | 'wink' | 'wide'): string {
  // A broad, round skull, a clear stop and a deep, blunt muzzle: a Labrador rather than a hound.
  const head = `<path d="M20 98C18 84 15 70 15 58C15 38 28 24 44 20C53 18 60 20 64 24C70 20 77 15 83 12C88 10 94 13 93 19
      C92 24 90 28 88 31C87 37 83 42 77 45C80 47 79 51 74 53C68 55 64 58 64 65C64 75 66 86 68 98Z" fill="${YELLOW}" ${RIM}/>`;
  // Folds: brow, the cheek round the mouth, down the neck, and the freckles where the whiskers grow.
  const folds = `<path d="M49 27C52 25 56 25 59 27" fill="none" stroke="${OCHRE}" stroke-width="2" stroke-linecap="round"/>
    <path d="M57 46C53 50 52 56 54 61" fill="none" stroke="${OCHRE}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M51 67C49 74 49 80 51 86" fill="none" stroke="${OCHRE}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M58 64C57 70 57.5 76 59 82" fill="none" stroke="${OCHRE}" stroke-width="2" stroke-linecap="round"/>
    <path d="M38 23.5l-2 -3.4M42 22l-1.2 -3.6" stroke="${OCHRE}" stroke-width="1.3" stroke-linecap="round"/>
    <circle cx="72" cy="27" r=".8" fill="${OCHRE}"/><circle cx="75.5" cy="25.5" r=".8" fill="${OCHRE}"/><circle cx="74.5" cy="29.5" r=".8" fill="${OCHRE}"/>`;
  // The near ear hangs over the side of the head, with a fold along its front edge.
  const ear = `<path d="M29 25C37 20 47 24 49 32C47 42 42 52 34 60C30 64 24 63 22.5 57C21 47 23 33 29 25Z" fill="${YELLOW_SHADE}"
      stroke="#fff" stroke-width="2.2" stroke-linejoin="round" paint-order="stroke"/>
    <path d="M44 33C41 42 37 50 31.5 56" fill="none" stroke="${OCHRE}" stroke-width="2.4" stroke-linecap="round"/>`;
  const nose = `<path d="M82 13C86 9 93 11 93 17C93 22 88 25 84 23C80 21 79 16 82 13Z" fill="${INK}"/>
    <path d="M87 12.6C89.6 12.8 91.2 14.6 91.2 17" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>`;
  let mouthArt: string;
  if (mouth === 'closed') {
    mouthArt = `<path d="M61 41C69 39 79 35 88 30" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M61 41C59.5 43 60 45.5 62 46.5" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`;
  } else {
    mouthArt = `<path d="M60 40C69 38 79 33 88 29C88 36 84 41 78 44C71 47 64 47 60 40Z" fill="${INK}"/>
      <path d="M63 43.5C69 42 76 41 83 39.5C80 43 75 45.5 69 46C66 46 64 45 63 43.5Z" fill="${PINK}"/>`;
    if (mouth === 'tongue') mouthArt += `<path d="M69 44C73 43 77 43 80 44C81 51 79 57 75 57C71 57 69 51 69 44Z" fill="${PINK}" stroke="${INK}" stroke-width="1.1"/>
      <path d="M74.6 45.5V53" stroke="#c76a92" stroke-width="1.1" stroke-linecap="round"/>`;
  }
  let eyeArt: string;
  switch (eye) {
    case 'happy':
      eyeArt = `<path d="M51 33C53.5 29.6 58 29.8 60 32.6" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
      break;
    case 'wink':
      eyeArt = `<path d="M51 31.8C54 33.6 57.5 33.6 60 31.8" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
      break;
    case 'wide':
      eyeArt = `<ellipse cx="55.6" cy="31.6" rx="3.8" ry="3.6" fill="${INK}"/><circle cx="57" cy="30.3" r="1.2" fill="#fff"/>`;
      break;
    default:
      eyeArt = `<path d="M51 32C53.4 29 58.2 29 60.4 31.6C58.2 34.4 53.4 34.6 51 32Z" fill="${INK}"/><circle cx="57" cy="30.9" r="1" fill="#fff"/>`;
  }
  return head + folds + mouthArt + nose + eyeArt + ear;
}

/** Things the dog wears or holds in some of the poses. */
const PARTY_HAT = `<g transform="translate(40 19) rotate(-22)"><path d="M-9 0L0 -24L9 0Z" fill="#8b5cf6" stroke="#fff" stroke-width="2"
  stroke-linejoin="round" paint-order="stroke"/><path d="M-6 -7L6 -7L4.6 -11L-4.6 -11ZM-3 -15L3 -15L1.6 -18.6L-1.6 -18.6Z" fill="#ffd166"/>
  <circle cy="-25" r="3.2" fill="#ff5d8f" stroke="#fff" stroke-width="1.4"/></g>`;
const TAG = `<circle cx="44" cy="93" r="5.6" fill="#f4c542" stroke="#8a6412" stroke-width="1.2"/><path d="M41.5 92.6h5" stroke="#8a6412" stroke-width="1.2" stroke-linecap="round"/>`;
const QUESTION = `<g transform="translate(16 20)"><circle r="9" fill="#fff"/><text y="4.6" text-anchor="middle" font-size="13" font-weight="900"
  fill="${CYAN}" font-family="system-ui, sans-serif">?</text></g>`;
const SPARKS = `<path d="M14 20l2.2 -6l2.2 6l6 2.2l-6 2.2l-2.2 6l-2.2 -6l-6 -2.2Z" fill="#fff"/><path d="M90 58l1.4 -3.6l1.4 3.6l3.6 1.4l-3.6 1.4
  l-1.4 3.6l-1.4 -3.6l-3.6 -1.4Z" fill="#fff"/>`;
const NOTES = `<path d="M14 18v10.5a3 3 0 1 1 -2 -2.8V16.5l8 -2v9.5a3 3 0 1 1 -2 -2.8V17Z" fill="#fff"/>`;

/** A whole badge: shape, head (turned and tilted for the pose), extras. */
export function labArt(pose: LabPose, shape: LabBadge = 'circle', mirror = false): string {
  let head: string;
  let turn = '';
  let extra = '';
  switch (pose) {
    case 'curious':
      head = profile('closed', 'wide');
      turn = 'rotate(-10 50 60)';
      extra = QUESTION;
      break;
    case 'wink':
      head = profile('tongue', 'wink');
      break;
    case 'proud':
      head = profile('closed', 'open');
      turn = 'rotate(-6 50 60)';
      extra = SPARKS;
      break;
    case 'alert':
      head = profile('closed', 'wide');
      turn = 'rotate(8 50 60)';
      break;
    case 'tongue':
      head = profile('tongue', 'happy');
      break;
    case 'smile':
      head = profile('open', 'happy');
      turn = 'rotate(6 50 60)';
      break;
    case 'thinking':
      head = profile('closed', 'open');
      turn = 'rotate(-14 50 60)';
      extra = QUESTION;
      break;
    case 'tag':
      head = profile('open', 'open');
      extra = TAG;
      break;
    case 'party':
      head = profile('tongue', 'happy') + PARTY_HAT;
      extra = SPARKS;
      break;
    case 'listening':
      head = profile('closed', 'open');
      turn = 'rotate(4 50 60)';
      extra = NOTES;
      break;
    default:
      head = profile('open', 'open');
  }
  const clip = `<clipPath id="lab-clip-${shape}">${badge(shape).replace(/fill="[^"]*"/, 'fill="#000"')}<rect x="-10" y="-30" width="120" height="104"/></clipPath>`;
  const art = `<defs>${clip}</defs>${badge(shape)}<g clip-path="url(#lab-clip-${shape})"><g transform="${turn}">${head}${COLLAR}</g></g>`;
  // Facing the other way: the dog flips, the marks around it stay readable.
  return (mirror ? `<g transform="matrix(-1 0 0 1 100 0)">${art}</g>` : art) + extra;
}
