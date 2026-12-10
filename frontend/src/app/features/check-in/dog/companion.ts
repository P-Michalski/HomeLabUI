import {
  BreedId, BREEDS, BreedShape, COAT_TYPES, CoatColors, CoatPattern, CoatType, EAR_STYLES, EarStyle, findBreed, MarkingId,
  MARKINGS, PATTERN_TYPES, PatternType, TAIL_STYLES, TailStyle
} from './breeds';
import {findToy, ToyId} from './toys';
import {clamp, isHexColor} from './geometry';
import {AccessoryId, findAccessory, GearSlot} from './accessories';
import {DogStyleId, findStyle} from './styles';

export type NeckwearStyle = 'collar' | 'bandana' | 'bowtie' | 'none';
export const NECKWEAR_STYLES: NeckwearStyle[] = ['collar', 'bandana', 'bowtie', 'none'];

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
  eyeSize?: number;
  noseSize?: number;
  /** Absolute amounts (0 is none), unlike the multipliers above. */
  beard?: number;
  brows?: number;
}

/** Colours the user changed on top of the chosen coat. A marking set to null is removed. */
export interface CompanionColors {
  base?: string;
  nose?: string;
  eye?: string;
  markings?: Partial<Record<MarkingId, string | null>>;
  /** Size of each marking: 1 is as the coat has it. */
  markingSizes?: Partial<Record<MarkingId, number>>;
  /** A coat pattern instead of the coat's own; null removes the coat's pattern. */
  pattern?: CoatPattern | null;
}

/** The dog as saved on the account. */
export interface CompanionConfig {
  v: 1;
  /** How the dog is drawn (2D or 3D style); every style shows the same dog. */
  style?: DogStyleId;
  name: string;
  breed: BreedId;
  coat: string;
  look: CompanionLook;
  colors: CompanionColors;
  /** Colour of what the dog wears round its neck, or null for nothing (configs from before neckwear styles). */
  collar: string | null;
  neckwear?: NeckwearStyle;
  /** The gold name tag on the collar. */
  tag?: boolean;
  toy: ToyId;
  /** Rewards worn, one per slot. */
  gear?: Partial<Record<GearSlot, AccessoryId>>;
  /** Where the dog lives: in the widget, walking the bottom of the screen, or in the widget while it is in view (default). */
  mode?: CompanionMode;
  /** How big the toy is next to the dog (medium when left out); it always follows the dog's own size. */
  toySize?: ToySize;
}

export type CompanionMode = 'widget' | 'bar' | 'mixed';
export const COMPANION_MODES: CompanionMode[] = ['mixed', 'widget', 'bar'];

export type ToySize = 'small' | 'medium' | 'large';
export const TOY_SIZES: ToySize[] = ['small', 'medium', 'large'];
const TOY_SIZE_FACTORS: Record<ToySize, number> = {small: 0.72, medium: 1, large: 1.32};

/** The dog's scale on the bottom bar (pixels per dog unit), for a breed of the given size. */
export function barDogScale(size: number): number {
  return clamp(0.7 * size, 0.42, 0.86);
}

/**
 * The toy's scale for a dog drawn at `dogScale` pixels per unit: a toy grows with the dog, a little less than the dog
 * does (a small dog's toy is not quite as small), times the size the user picked.
 */
export function toyScaleFor(dogScale: number, dogSize: number, toySize: ToySize | undefined): number {
  return Math.max(0.25, dogScale * 0.95 / Math.sqrt(Math.max(0.3, dogSize)) * TOY_SIZE_FACTORS[toySize ?? 'medium']);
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
  {key: 'eyeSize', min: 0.7, max: 1.5},
  {key: 'noseSize', min: 0.7, max: 1.6},
  {key: 'beard', min: 0, max: 1.5},
  {key: 'brows', min: 0, max: 1.2},
];

/** Sliders whose value is an amount rather than a multiplier of the breed. */
export const ABSOLUTE_LOOKS = new Set<string>(['beard', 'brows']);

export const COLLAR_COLORS = ['#e5484d', '#3a86ff', '#22c55e', '#8b5cf6', '#f59e0b', '#ec4899', '#111827'];

export function defaultCompanion(): CompanionConfig {
  return {v: 1, name: 'Lui', breed: 'labrador', coat: 'yellow', look: {}, colors: {}, collar: '#e5484d', toy: 'vial'};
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
    // 'spots' is not offered any more but old saves have it; resolveDog turns it into a pattern.
    for (const marking of [...MARKINGS, 'spots'] as MarkingId[]) {
      const color = rawColors['markings'][marking];
      if (color === null || isHexColor(color)) colors.markings[marking] = color;
    }
  }
  if (rawColors['markingSizes'] && typeof rawColors['markingSizes'] === 'object') {
    colors.markingSizes = {};
    for (const marking of MARKINGS) {
      const n = Number(rawColors['markingSizes'][marking]);
      if (rawColors['markingSizes'][marking] !== undefined && Number.isFinite(n)) colors.markingSizes[marking] = clamp(n, 0.4, 1.8);
    }
  }
  if (rawColors['pattern'] === null) colors.pattern = null;
  else if (rawColors['pattern'] && PATTERN_TYPES.includes(rawColors['pattern'].type) && isHexColor(rawColors['pattern'].color)) {
    const p = rawColors['pattern'];
    colors.pattern = {type: p.type as PatternType, color: p.color, density: clamp(Number(p.density) || 1, 0.3, 2.5),
      size: clamp(Number(p.size) || 1, 0.4, 2.5)};
  }

  const gear: Partial<Record<GearSlot, AccessoryId>> = {};
  for (const [slot, id] of Object.entries(value['gear'] ?? {})) {
    const item = findAccessory(id as string);
    if (item && item.slot === slot) gear[item.slot] = item.id;
  }
  const neckwear = ['collar', 'bandana', 'bowtie', 'none'].includes(value['neckwear']) ? value['neckwear'] as NeckwearStyle : undefined;

  const name = typeof value['name'] === 'string' ? value['name'].trim().slice(0, 24) : '';
  return {
    v: 1,
    name: name || fallback.name,
    breed: breed.id,
    coat: coat.id,
    look,
    colors,
    collar: value['collar'] === null ? null : isHexColor(value['collar']) ? value['collar'] : fallback.collar,
    neckwear,
    ...(value['style'] ? {style: findStyle(value['style']).id} : {}),
    tag: value['tag'] !== false,
    toy: findToy(value['toy']).id,
    ...(COMPANION_MODES.includes(value['mode']) ? {mode: value['mode'] as CompanionMode} : {}),
    ...(TOY_SIZES.includes(value['toySize']) ? {toySize: value['toySize'] as ToySize} : {}),
    gear,
  };
}

/** Everything needed to draw one dog: the breed's build with the user's changes applied. */
export interface DogSpec {
  shape: BreedShape & {eyeSize: number; noseSize: number; beard: number; brows: number};
  colors: CoatColors;
  markingSizes: Partial<Record<MarkingId, number>>;
  pattern: CoatPattern | null;
  /** Colour of the neckwear, or null for none. */
  collar: string | null;
  neckwear: NeckwearStyle;
  tag: boolean;
  gear: Partial<Record<GearSlot, AccessoryId>>;
  /** Seeds the spots, so a dog keeps the same pattern. */
  seed: number;
}

export function resolveDog(config: CompanionConfig): DogSpec {
  const breed = findBreed(config.breed);
  const coat = breed.coats.find(c => c.id === config.coat) ?? breed.coats[0];
  const look = config.look;
  const m = (key: keyof CompanionLook) => (look[key] as number | undefined) ?? 1;
  const b = breed.shape;
  const shape: DogSpec['shape'] = {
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
    eyeSize: m('eyeSize'),
    noseSize: m('noseSize'),
    beard: look.beard ?? b.beard ?? 0,
    brows: look.brows ?? b.brows ?? 0,
  };

  const markings: Partial<Record<MarkingId, string>> = {...coat.colors.markings};
  for (const [key, color] of Object.entries(config.colors.markings ?? {}) as [MarkingId, string | null][]) {
    if (color === null) delete markings[key];
    else markings[key] = color;
  }
  // Spots from configs saved before patterns became a pattern of their own.
  let pattern: CoatPattern | null = coat.colors.pattern ?? null;
  if (markings.spots) {
    const size = coat.colors.spotSize ?? 1;
    pattern = {type: size > 2.5 ? 'patches' : size > 1.5 ? 'merle' : 'dots', color: markings.spots, density: 1, size: 1};
    delete markings.spots;
  }
  if (config.colors.pattern !== undefined) pattern = config.colors.pattern;
  const neckwear: NeckwearStyle = config.collar === null ? 'none' : config.neckwear ?? 'collar';
  return {
    shape,
    markingSizes: config.colors.markingSizes ?? {},
    pattern,
    neckwear,
    tag: config.tag !== false,
    gear: config.gear ?? {},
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
