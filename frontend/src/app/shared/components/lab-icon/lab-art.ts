/**
 * Lui, the HomeLab UI Labrador: a cheerful yellow Labrador head looking up and to the right, laughing with its mouth
 * open, with a glossy nose, a brown eye with a glint, a floppy ear, ochre folds, fur tufts at the back of the neck, a
 * thick black collar and a white rim round the whole dog. It sits on a cyan shape (circle, upright or tilted flask,
 * house or shield) and its head breaks out over the top of the shape.
 *
 * Drawn by hand as SVG on a 100 × 100 shape; with a party hat it reaches up to y = -10, so the host's viewBox is -8 -12 116 112.
 * It stays sharp at any size and costs nothing to show.
 */

export type LabPose = 'happy' | 'curious' | 'wink' | 'proud' | 'alert' | 'tongue' | 'smile' | 'thinking' | 'tag' | 'party' | 'listening';
export type LabBadge = 'circle' | 'house' | 'flask' | 'flask-tilt' | 'shield';

const YELLOW = '#f9dc8f';
const YELLOW_SHADE = '#f0c66e';
const OCHRE = '#cf9a43';
const CYAN = '#4ccbdc';
const INK = '#151515';
const PINK = '#ec8db0';
const PINK_DARK = '#c9628b';
const BROWN = '#7a4a1e';
const RIM = 'stroke="#fff" stroke-width="3.4" stroke-linejoin="round" paint-order="stroke"';
/** The dog's size on the shape; it is moved down so the collar sits in the lower part of the shape. */
const DOG_SCALE = 1;
const LINE = (width: number, color = OCHRE) => `fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;

/** Measurement ticks on a flask's neck. */
const ticks = (x: number, y: number, count: number, step: number) =>
  Array.from({length: count}, (_, i) => `M${x} ${y + i * step}h${i % 2 ? 4 : 6}`).join('');

/** The cyan shape behind the head. */
function badge(kind: LabBadge): string {
  switch (kind) {
    case 'house':
      return `<path d="M50 20L94 56H85V98H15V56H6Z" fill="${CYAN}" stroke="${CYAN}" stroke-width="5" stroke-linejoin="round"/>`;
    case 'flask':
      // An upright flask: a round body with a tall neck marked with ticks.
      return `<path d="M37 4H63V12H59V40A31 31 0 1 1 41 40V12H37Z" fill="${CYAN}" stroke="${CYAN}" stroke-width="4" stroke-linejoin="round"/>
        <path d="${ticks(43, 16, 4, 6)}" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'flask-tilt':
      // The same flask lying over to the left, as if being poured. (A clip path takes no <g>, so each part turns.)
      return `<path transform="rotate(-38 50 68)" d="M37 4H63V12H59V40A31 31 0 1 1 41 40V12H37Z" fill="${CYAN}" stroke="${CYAN}"
        stroke-width="4" stroke-linejoin="round"/><path transform="rotate(-38 50 68)" d="${ticks(43, 16, 4, 6)}" stroke="#fff"
        stroke-width="2.4" stroke-linecap="round"/>`;
    case 'shield':
      return `<path d="M50 18L88 29V55C88 76 71 91 50 99C29 91 12 76 12 55V29Z" fill="${CYAN}" stroke="${CYAN}" stroke-width="4"
        stroke-linejoin="round"/>`;
    default:
      return `<circle cx="50" cy="61" r="38" fill="${CYAN}"/>`;
  }
}

/** Soft tufts of fur sticking out at the back of the head and the neck, drawn behind the head. */
const TUFTS = `<path d="M17 44C12.5 44 8.5 46 7 50.5C9.6 49.6 11.6 50.2 12.8 51.4C10 53.4 8.6 56.6 8.8 60C11.4 57.8 13.8 57.4 16.6 58Z"
    fill="${YELLOW}" ${RIM}/>
  <path d="M30 14C26 10.5 22 10 18.6 11.6C21.4 12.6 22.8 14 23.2 15.6C20.6 15.8 18.4 17.4 17.4 19.8C21 18.8 24.4 19 27 20Z" fill="${YELLOW}" ${RIM}/>`;

/** The collar: a thick black band round the neck with a white shine along it. */
const COLLAR = `<path d="M12 63C29.5 72.5 49.5 72.5 65 63.5L67 76.5C50 86.5 28.5 86.5 13 76.5Z" fill="${INK}" ${RIM}/>
  <path d="M18.5 70.8C32 76.4 49 76 61 70.4" ${LINE(1.8, '#fff')}/>`;

type Mouth = 'open' | 'closed' | 'tongue';
type Eye = 'open' | 'happy' | 'wink' | 'wide';

/**
 * The head seen from the side, looking up and to the right. A broad, round skull, a clear stop and a short, deep,
 * blunt muzzle: a Labrador rather than a hound. The silhouette takes in the open mouth, so the white rim runs round it.
 */
function head(mouth: Mouth, eye: Eye): string {
  const silhouette = `<path d="M16 100C13 84 11 66 13.5 50C16 31 26 12 42 6.5C50 4 57 6.5 61.5 11.5C65.5 7.5 70 3.5 74.5 0C77.5 -2.4 81 -4.6 84.6 -4.6
      C89.4 -4.6 91.6 0 89.6 4C88.6 6 87 7.4 85.6 8.2C86 12.6 84.6 17.6 81.6 21.8C77.6 26.6 72.6 31.6 68.4 36
      C64.2 42 62 50 62.4 60C63 72 65 86 68 100Z" fill="${YELLOW}" ${RIM}/>`;
  // Light from above: a warmer yellow under the jaw and down the throat.
  const shade = `<path d="M68.4 36C64.2 42 62 50 62.4 60C62.6 64 63 68 63.6 72L57 72C56 65 55.8 58 57 51C58.2 44.4 62 39.5 66 35.6Z"
      fill="${YELLOW_SHADE}" opacity=".5"/>`;
  // Folds: the brow over the eye, the cheek behind the mouth, two down the throat, freckles where the whiskers grow.
  const folds = `<path d="M49.5 11.5C52.5 9 57 9 60 11.4" ${LINE(2.1)}/>
    <path d="M63.4 31.5C60.2 35.6 59.6 41 61.4 46" ${LINE(2.6)}/>
    <path d="M55.2 46C53.4 51.5 53.4 56.5 54.8 61.5" ${LINE(2.4)}/>
    <path d="M60 48.5C59.2 52.4 59.4 56.2 60.4 59.6" ${LINE(1.8)}/>
    <circle cx="71.2" cy="5.8" r=".9" fill="${OCHRE}"/><circle cx="74.4" cy="3.6" r=".9" fill="${OCHRE}"/><circle cx="74.6" cy="7.6" r=".9" fill="${OCHRE}"/>`;
  // The floppy ear hangs from the top of the skull over the side of the head, with a fold along its front.
  const ear = `<path d="M30.5 12.5C37.5 7 48 8 51 14.5C52 23.5 48 35 41 44C37 49 30 49.4 27.6 43.4C25 35.4 25.6 21.4 30.5 12.5Z" fill="${YELLOW_SHADE}"
      stroke="#fff" stroke-width="2.4" stroke-linejoin="round" paint-order="stroke"/>
    <path d="M46.6 16C45.4 25.6 41.8 34.8 36 42" ${LINE(2.4)}/>`;
  const nose = `<path d="M79.8 -1.8C81.4 -6.6 88.4 -7.8 90.6 -3.4C92.6 0.8 89.4 5.4 84.8 5C80.6 4.6 78.6 1.6 79.8 -1.8Z" fill="${INK}"/>
    <path d="M83.4 -4.4C85.8 -5.4 88.2 -4.8 89.4 -2.8" ${LINE(1.5, '#fff')}/>`;

  let mouthArt: string;
  if (mouth === 'closed') {
    // A content, closed smile: the lip line from under the nose back to the corner, curling up at the end.
    mouthArt = `<path d="M84.8 10.6C78.8 17.4 71.8 24.4 64.6 29.4" ${LINE(2.4, INK)}/><path d="M64.6 29.4C62.2 29.8 61 32.2 62 34.6" ${LINE(2.2, INK)}/>`;
  } else {
    // Wide open, laughing: black inside the jaws, and the tongue lying on the lower one.
    mouthArt = `<path d="M86.2 7.6C79.2 15 71.6 22.4 63.6 28.8C70.6 28.6 77 25.8 81.8 21.6C84.4 17.4 85.8 12.6 86.2 7.6Z" fill="${INK}"/>
      <path d="M67.8 27.8C72.8 26.2 77.6 24 81.4 21C79.6 25 76 27.4 72 28.4C70.4 28.8 68.8 28.6 67.8 27.8Z" fill="${PINK}"/>`;
    if (mouth === 'tongue') {
      // The tongue lolls out over the lower jaw.
      mouthArt += `<path d="M73.4 26.4C76.6 25 79.6 23.2 82 21C85.6 25.6 86 33.6 82 36.6C78 39.6 74.6 34 73.4 26.4Z" fill="${PINK}"
        stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/><path d="M79.4 25.6C80.4 29 80.6 31.6 80 34.4" ${LINE(1.3, PINK_DARK)}/>`;
    }
  }

  let eyeArt: string;
  switch (eye) {
    case 'happy':
      eyeArt = `<path d="M51.2 18.6C53.6 14.8 58.4 14.8 60.6 17.8" ${LINE(2.4, INK)}/>`;
      break;
    case 'wink':
      eyeArt = `<path d="M51.2 17C54.2 19.2 58 19.2 60.6 17" ${LINE(2.4, INK)}/>`;
      break;
    case 'wide':
      eyeArt = `<ellipse cx="56" cy="16.6" rx="4.6" ry="4.4" fill="${INK}"/><circle cx="56.4" cy="16.8" r="2.8" fill="${BROWN}"/>
        <circle cx="57.7" cy="15.2" r="1.35" fill="#fff"/>`;
      break;
    default:
      // A brown eye in a dark almond, with a white glint.
      eyeArt = `<path d="M50.6 17.6C53 13.6 59 13.4 61.6 16.6C59.2 20.8 53.2 21 50.6 17.6Z" fill="${INK}"/>
        <circle cx="56.2" cy="17" r="2.4" fill="${BROWN}"/><circle cx="57.3" cy="15.9" r="1.1" fill="#fff"/>`;
  }
  return TUFTS + silhouette + shade + folds + mouthArt + nose + eyeArt + ear;
}

/** Things the dog wears or holds in some of the poses. */
const PARTY_HAT = `<g transform="translate(44 6) rotate(-20)"><path d="M-10 0L0 -26L10 0Z" fill="#8b5cf6" stroke="#fff" stroke-width="2.2"
  stroke-linejoin="round" paint-order="stroke"/><path d="M-6.6 -7.5L6.6 -7.5L5 -12L-5 -12ZM-3.3 -16.5L3.3 -16.5L1.8 -20.5L-1.8 -20.5Z" fill="#ffd166"/>
  <circle cy="-27" r="3.4" fill="#ff5d8f" stroke="#fff" stroke-width="1.4"/></g>`;
const TAG = `<circle cx="42" cy="96" r="6" fill="#f4c542" stroke="#8a6412" stroke-width="1.2"/>
  <path d="M39.4 95.6h5.2" stroke="#8a6412" stroke-width="1.2" stroke-linecap="round"/>`;
const QUESTION = `<g transform="translate(10 4)"><circle r="9.5" fill="#fff" stroke="${CYAN}" stroke-width="1.6"/><text y="4.8" text-anchor="middle"
  font-size="14" font-weight="900" fill="${CYAN}" font-family="system-ui, sans-serif">?</text></g>`;
const SPARKS = `<path d="M8 6l2.4 -6.4l2.4 6.4l6.4 2.4l-6.4 2.4l-2.4 6.4l-2.4 -6.4l-6.4 -2.4Z" fill="#ffd166" stroke="#fff" stroke-width="1"/>
  <path d="M93 46l1.5 -3.8l1.5 3.8l3.8 1.5l-3.8 1.5l-1.5 3.8l-1.5 -3.8l-3.8 -1.5Z" fill="#fff"/>`;
const NOTES = `<path d="M8 2v11a3.2 3.2 0 1 1 -2.2 -3V0l9 -2.2v10.5a3.2 3.2 0 1 1 -2.2 -3V0.6Z" fill="#fff" stroke="${CYAN}" stroke-width=".8"/>`;
const EXCLAIM = `<g transform="translate(10 6)"><circle r="9.5" fill="#fff" stroke="#f59e0b" stroke-width="1.6"/><text y="5" text-anchor="middle"
  font-size="14" font-weight="900" fill="#f59e0b" font-family="system-ui, sans-serif">!</text></g>`;

/** A whole badge: shape, head (turned and tilted for the pose), collar and extras. */
export function labArt(pose: LabPose, shape: LabBadge = 'circle', mirror = false): string {
  let art: string;
  let turn = '';
  let extra = '';
  switch (pose) {
    case 'curious':
      art = head('closed', 'wide');
      turn = 'rotate(-8 42 70)';
      extra = QUESTION;
      break;
    case 'wink':
      art = head('tongue', 'wink');
      break;
    case 'proud':
      art = head('closed', 'happy');
      turn = 'rotate(-5 42 70)';
      extra = SPARKS;
      break;
    case 'alert':
      art = head('closed', 'wide');
      turn = 'rotate(6 42 70)';
      extra = EXCLAIM;
      break;
    case 'tongue':
      art = head('tongue', 'happy');
      break;
    case 'smile':
      art = head('open', 'happy');
      turn = 'rotate(5 42 70)';
      break;
    case 'thinking':
      art = head('closed', 'open');
      turn = 'rotate(-12 42 70)';
      extra = QUESTION;
      break;
    case 'tag':
      art = head('open', 'open');
      extra = TAG;
      break;
    case 'party':
      art = head('tongue', 'happy') + PARTY_HAT;
      extra = SPARKS;
      break;
    case 'listening':
      art = head('closed', 'open');
      turn = 'rotate(4 42 70)';
      extra = NOTES;
      break;
    default:
      art = head('open', 'open');
  }
  // Above y = 74 the head may leave the shape; below it the neck is cut along the shape's edge.
  const id = `lab-clip-${shape}`;
  const clip = `<clipPath id="${id}">${badge(shape).replace(/fill="[^"]*"/g, 'fill="#000"')}<rect x="-10" y="-30" width="120" height="104"/></clipPath>`;
  const body = `<defs>${clip}</defs>${badge(shape)}<g clip-path="url(#${id})"><g transform="${turn} translate(50 100) scale(${DOG_SCALE}) translate(-46 -88)">${art}${COLLAR}</g></g>`;
  // Facing the other way: the dog flips, the marks around it stay readable.
  return (mirror ? `<g transform="matrix(-1 0 0 1 100 0)">${body}</g>` : body) + extra;
}
