import {
  BreedId, BREEDS, BreedShape, COAT_TYPES, CoatColors, CoatType, EAR_STYLES, EarStyle, findBreed, MarkingId, MARKINGS,
  TAIL_STYLES, TailStyle
} from './breeds';
import {findToy, ToyId} from './toys';
import {clamp, isHexColor} from './geometry';

/**
 * Proportions the user can change, as multipliers of the breed's own (1 is the breed as it is). Styles left out
 * follow the breed.
 */
export interface CompanionLook {
  ears?: EarStyle;
  tail?: TailStyle;
  coat?: CoatType;
  size?: number;
  earSize?: number;
  tailLength?: number;
  bodyLength?: number;
  legLength?: number;
  chestDepth?: number;
  headSize?: number;
  muzzleLength?: number;
  fluff?: number;
}

/** Colours the user changed on top of the chosen coat. A marking set to null is removed. */
export interface CompanionColors {
  base?: string;
  nose?: string;
  eye?: string;
  markings?: Partial<Record<MarkingId, string | null>>;
}

/** The dog as saved on the account. */
export interface CompanionConfig {
  v: 1;
  name: string;
  breed: BreedId;
  coat: string;
  look: CompanionLook;
  colors: CompanionColors;
  /** Collar colour, or null for no collar. */
  collar: string | null;
  toy: ToyId;
}

export const LOOK_SLIDERS: {key: keyof CompanionLook & string; min: number; max: number}[] = [
  {key: 'size', min: 0.7, max: 1.3},
  {key: 'bodyLength', min: 0.75, max: 1.3},
  {key: 'legLength', min: 0.6, max: 1.4},
  {key: 'chestDepth', min: 0.8, max: 1.2},
  {key: 'headSize', min: 0.8, max: 1.25},
  {key: 'muzzleLength', min: 0.5, max: 1.5},
  {key: 'earSize', min: 0.7, max: 1.4},
  {key: 'tailLength', min: 0.5, max: 1.5},
  {key: 'fluff', min: 0, max: 1.6},
];

export const COLLAR_COLORS = ['#e5484d', '#3a86ff', '#22c55e', '#8b5cf6', '#f59e0b', '#ec4899', '#111827'];

export function defaultCompanion(): CompanionConfig {
  return {v: 1, name: 'Burek', breed: 'labrador', coat: 'yellow', look: {}, colors: {}, collar: '#e5484d', toy: 'tennis'};
}

/** Accepts whatever the server or an old version saved, keeping only values that make sense. */
export function sanitizeCompanion(raw: unknown): CompanionConfig {
  const fallback = defaultCompanion();
  if (!raw || typeof raw !== 'object') return fallback;
  const value = raw as Record<string, any>;
  const breed = findBreed(value['breed']);
  const coat = breed.coats.find(c => c.id === value['coat']) ?? breed.coats[0];

  const look: CompanionLook = {};
  const rawLook = (value['look'] ?? {}) as Record<string, unknown>;
  if (EAR_STYLES.includes(rawLook['ears'] as EarStyle)) look.ears = rawLook['ears'] as EarStyle;
  if (TAIL_STYLES.includes(rawLook['tail'] as TailStyle)) look.tail = rawLook['tail'] as TailStyle;
  if (COAT_TYPES.includes(rawLook['coat'] as CoatType)) look.coat = rawLook['coat'] as CoatType;
  for (const slider of LOOK_SLIDERS) {
    const n = Number(rawLook[slider.key]);
    if (rawLook[slider.key] !== undefined && Number.isFinite(n)) {
      (look as Record<string, number>)[slider.key] = clamp(n, slider.min, slider.max);
    }
  }

  const colors: CompanionColors = {};
  const rawColors = (value['colors'] ?? {}) as Record<string, any>;
  for (const key of ['base', 'nose', 'eye'] as const) {
    if (isHexColor(rawColors[key])) colors[key] = rawColors[key];
  }
  if (rawColors['markings'] && typeof rawColors['markings'] === 'object') {
    colors.markings = {};
    for (const marking of MARKINGS) {
      const color = rawColors['markings'][marking];
      if (color === null || isHexColor(color)) colors.markings[marking] = color;
    }
  }

  const name = typeof value['name'] === 'string' ? value['name'].trim().slice(0, 24) : '';
  return {
    v: 1,
    name: name || fallback.name,
    breed: breed.id,
    coat: coat.id,
    look,
    colors,
    collar: value['collar'] === null ? null : isHexColor(value['collar']) ? value['collar'] : fallback.collar,
    toy: findToy(value['toy']).id,
  };
}

/** Everything needed to draw one dog: the breed's build with the user's changes applied. */
export interface DogSpec {
  shape: BreedShape;
  colors: CoatColors;
  collar: string | null;
  /** Seeds the spots, so a dog keeps the same pattern. */
  seed: number;
}

export function resolveDog(config: CompanionConfig): DogSpec {
  const breed = findBreed(config.breed);
  const coat = breed.coats.find(c => c.id === config.coat) ?? breed.coats[0];
  const look = config.look;
  const m = (key: keyof CompanionLook) => (look[key] as number | undefined) ?? 1;
  const b = breed.shape;
  const shape: BreedShape = {
    ...b,
    size: b.size * m('size'),
    bodyLength: b.bodyLength * m('bodyLength'),
    legLength: b.legLength * m('legLength'),
    chestDepth: b.chestDepth * m('chestDepth'),
    headSize: b.headSize * m('headSize'),
    muzzleLength: b.muzzleLength * m('muzzleLength'),
    earSize: b.earSize * m('earSize'),
    tailLength: b.tailLength * m('tailLength'),
    fluff: look.fluff === undefined ? b.fluff : clamp((b.fluff || 0.5) * look.fluff, 0, 1.4),
    ears: look.ears ?? b.ears,
    tail: look.tail ?? b.tail,
    coat: look.coat ?? b.coat,
  };

  const markings: Partial<Record<MarkingId, string>> = {...coat.colors.markings};
  for (const [key, color] of Object.entries(config.colors.markings ?? {}) as [MarkingId, string | null][]) {
    if (color === null) delete markings[key];
    else markings[key] = color;
  }
  return {
    shape,
    colors: {
      base: config.colors.base ?? coat.colors.base,
      nose: config.colors.nose ?? coat.colors.nose,
      eye: config.colors.eye ?? coat.colors.eye,
      markings,
      spotSize: coat.colors.spotSize,
    },
    collar: config.collar,
    seed: hashSeed(config.breed + config.coat),
  };
}

function hashSeed(text: string): number {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

export {BREEDS};
