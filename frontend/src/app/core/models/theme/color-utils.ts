import type {Palette, PaletteStep} from './app-themes';

/**
 * Colour helpers for themes built from a few picked colours: hex parsing, mixing in OKLab (so blends keep
 * their brightness and do not turn muddy), palettes in Tailwind's 50…950 steps and readable text on a fill.
 */

type Rgb = [number, number, number];
type Lab = [number, number, number];

const STEPS: PaletteStep[] = ['0', '50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
}

/** `#abc` or `#aabbcc` to 0–255 channels; anything else reads as black. */
export function parseHex(hex: string): Rgb {
  let value = (hex ?? '').trim().replace('#', '');
  if (value.length === 3) value = value.split('').map(c => c + c).join('');
  const n = parseInt(value, 16);
  if (value.length !== 6 || Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex([r, g, b]: Rgb): string {
  const channel = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/** Lower-case six-digit hex, or the fallback when the value is not a colour. */
export function normalizeHex(value: unknown, fallback: string): string {
  return isHexColor(value) ? toHex(parseHex(value)) : fallback;
}

const toLinear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

function rgbToOklab(rgb: Rgb): Lab {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}

function oklabToRgb([L, a, b]: Lab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  ];
}

/** Blends `a` towards `b`: 0 gives `a`, 1 gives `b`. */
export function mix(a: string, b: string, amount: number): string {
  const t = Math.min(1, Math.max(0, amount));
  const x = rgbToOklab(parseHex(a));
  const y = rgbToOklab(parseHex(b));
  return toHex(oklabToRgb([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]));
}

/** WCAG relative luminance, 0 for black and 1 for white. */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** White or near-black, whichever reads better on the fill. */
export function readableOn(fill: string): string {
  return contrastRatio(fill, '#ffffff') >= contrastRatio(fill, '#111111') ? '#ffffff' : '#111111';
}

export function isDarkColor(hex: string): boolean {
  return luminance(hex) < 0.18;
}

const palette = (values: string[]): Palette =>
  Object.fromEntries(STEPS.map((step, i) => [step, values[i]])) as Palette;

/**
 * An accent scale with the picked colour exactly at 500: lighter steps blend towards white, darker ones
 * towards black, as Tailwind's own scales roughly do.
 */
export function accentPalette(base: string): Palette {
  const hex = normalizeHex(base, '#10b981');
  const light = [1, 0.95, 0.88, 0.74, 0.55, 0.3].map(t => mix(hex, '#ffffff', t));
  const dark = [0.17, 0.33, 0.47, 0.6, 0.76].map(t => mix(hex, '#000000', t));
  return palette([...light, hex, ...dark]);
}

// Lightness of Tailwind's slate in OKLab, from step 0 to 950.
const NEUTRAL_L = [1, 0.984, 0.968, 0.929, 0.869, 0.704, 0.554, 0.446, 0.372, 0.279, 0.208, 0.129];
const NEUTRAL_CHROMA = [0, 0.25, 0.35, 0.5, 0.7, 0.9, 1, 1, 0.95, 0.9, 0.85, 0.8];

/**
 * A gray scale that carries the hue of `tint`. `strength` 0 gives a pure gray and 1 a clearly tinted one,
 * like Tailwind's slate (blue) or stone (brown).
 */
export function neutralPalette(tint: string, strength = 0.5): Palette {
  const [, a, b] = rgbToOklab(parseHex(normalizeHex(tint, '#64748b')));
  const chroma = Math.hypot(a, b);
  const scale = chroma === 0 ? 0 : Math.min(chroma, 0.12) * Math.min(1, Math.max(0, strength)) * 0.6 / chroma;
  return palette(NEUTRAL_L.map((L, i) => toHex(oklabToRgb([L, a * scale * NEUTRAL_CHROMA[i], b * scale * NEUTRAL_CHROMA[i]]))));
}

// How far each step sits between the page and the text (light) or between the card and the text (dark).
const LIGHT_STEPS: [PaletteStep, number][] = [['200', 0.08], ['300', 0.17], ['400', 0.36], ['500', 0.54], ['600', 0.67], ['700', 0.78], ['800', 0.9]];
const DARK_STEPS: [PaletteStep, number][] = [['800', 0.06], ['700', 0.13], ['600', 0.25], ['500', 0.4], ['400', 0.55], ['300', 0.7], ['200', 0.82], ['100', 0.92]];

/**
 * The surface scale of a custom theme. The page, card and text colours land exactly on the steps the app
 * reads them from (see theme-css.ts); the steps between them, used for borders, hovers and muted text,
 * are blended from those colours and take a little of the tint's hue.
 */
export function surfacePalette(mode: 'light' | 'dark', page: string, card: string, text: string, tint: string): Palette {
  const n = neutralPalette(tint, 0.6);
  const steps = {} as Palette;
  if (mode === 'light') {
    steps['0'] = card;
    steps['50'] = mix(card, page, 0.5);
    steps['100'] = page;
    for (const [step, t] of LIGHT_STEPS) steps[step] = mix(mix(page, text, t), n[step], 0.25);
    steps['900'] = text;
    steps['950'] = mix(text, '#000000', 0.4);
  } else {
    steps['950'] = page;
    steps['900'] = card;
    for (const [step, t] of DARK_STEPS) steps[step] = mix(mix(card, text, t), n[step], 0.25);
    steps['50'] = text;
    steps['0'] = mix(text, '#ffffff', 0.5);
  }
  return steps;
}

/** Page, card and text colours that suit a tint in the given mode, as a starting point for a custom theme. */
export function suggestedSurfaces(tint: string, mode: 'light' | 'dark'): { page: string; card: string; text: string } {
  const n = neutralPalette(tint, 0.6);
  return mode === 'light'
    ? {page: n['100'], card: '#ffffff', text: n['800']}
    : {page: n['950'], card: n['900'], text: n['100']};
}
