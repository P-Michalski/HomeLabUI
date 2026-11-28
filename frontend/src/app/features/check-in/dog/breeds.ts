import {LABEL_LANGUAGES, LABEL_TRANSLATIONS} from './label-translations';
/** The breeds the check-in dog can be, each with its own build and a few typical coats. */

export type BreedId = 'labrador' | 'golden' | 'beagle' | 'corgi' | 'husky' | 'shepherd' | 'dachshund' | 'shiba'
  | 'frenchie' | 'collie' | 'poodle' | 'dalmatian' | 'pug' | 'shihtzu' | 'chihuahua' | 'rottweiler' | 'doberman'
  | 'bernard' | 'samoyed' | 'akita' | 'cocker' | 'bernese' | 'greyhound' | 'jackrussell';
export type EarStyle = 'floppy' | 'long' | 'pointy' | 'bat' | 'folded' | 'curly' | 'rose';
export type TailStyle = 'otter' | 'plume' | 'whip' | 'curl' | 'stub' | 'saber' | 'pompom';
export type CoatType = 'short' | 'feathered' | 'plush' | 'curly' | 'long';
/**
 * Patches of a second colour, each drawn on the parts of the body where that marking grows. 'spots' is only read
 * from configs saved before patterns existed; it becomes a pattern.
 */
export type MarkingId = 'chest' | 'belly' | 'muzzle' | 'face' | 'mask' | 'eyePatch' | 'blaze' | 'brows' | 'socks'
  | 'saddle' | 'head' | 'ears' | 'earTips' | 'tail' | 'tailTip' | 'spots';

/** Markings the editor offers, in the order it lists them. */
export const MARKINGS: MarkingId[] = ['chest', 'belly', 'muzzle', 'face', 'mask', 'eyePatch', 'blaze', 'brows', 'socks',
  'saddle', 'head', 'ears', 'earTips', 'tail', 'tailTip'];
/** Markings whose size can be changed. */
export const SIZED_MARKINGS: MarkingId[] = ['chest', 'belly', 'muzzle', 'mask', 'eyePatch', 'blaze', 'socks', 'saddle',
  'earTips', 'tailTip'];
export const EAR_STYLES: EarStyle[] = ['floppy', 'long', 'pointy', 'bat', 'folded', 'curly', 'rose'];
export const TAIL_STYLES: TailStyle[] = ['otter', 'plume', 'whip', 'curl', 'stub', 'saber', 'pompom'];
export const COAT_TYPES: CoatType[] = ['short', 'feathered', 'plush', 'curly', 'long'];

/** A pattern over the whole coat, on top of the base colour and under the markings. */
export type PatternType = 'dots' | 'patches' | 'merle' | 'brindle' | 'ticked' | 'tabby' | 'sable';
export const PATTERN_TYPES: PatternType[] = ['dots', 'patches', 'merle', 'brindle', 'ticked', 'tabby', 'sable'];

export interface CoatPattern {
  type: PatternType;
  color: string;
  /** How many: 1 is the breed's usual amount. */
  density: number;
  /** How big: 1 is the usual size. */
  size: number;
}

/** A name in every language of the app; English and Polish are required, the others fall back to English. */
export interface Label {
  en: string;
  pl: string;
  de?: string;
  fr?: string;
  es?: string;
  it?: string;
  pt?: string;
}

export interface CoatColors {
  base: string;
  nose: string;
  eye: string;
  markings: Partial<Record<MarkingId, string>>;
  /** Spots are dots on a Dalmatian, patches on a pied or merle dog. */
  spotSize?: number;
  pattern?: CoatPattern;
}

export interface CoatPreset {
  id: string;
  label: Label;
  colors: CoatColors;
}

/** Sizes are in dog units: a Labrador's chest is 40 units deep. */
export interface BreedShape {
  /** How big the dog is next to a Labrador. */
  size: number;
  bodyLength: number;
  chestDepth: number;
  legLength: number;
  legThickness: number;
  neckLength: number;
  headSize: number;
  muzzleLength: number;
  muzzleDepth: number;
  ears: EarStyle;
  earSize: number;
  tail: TailStyle;
  tailLength: number;
  coat: CoatType;
  /** How much fur sticks out: 0 is smooth, 1 is a full ruff. */
  fluff: number;
  /** How far the back slopes down to the hips, in units (German Shepherd). */
  backSlope: number;
  /** How far the belly tucks up behind the chest: 0 is straight, 1 is a sighthound. */
  tuck: number;
  /** How wide the body is for its depth: 0.8 is a typical dog, a Bulldog is wider, a Greyhound narrower. */
  width?: number;
  /** How broad the skull is for its depth: 1 is typical, a Labrador's or Rottweiler's is broader, a Collie's narrower. */
  skullWidth?: number;
  /** How much the muzzle narrows towards the nose: 1 is a straight block (Boxer), 0.8 a fine, pointed one (Collie). */
  muzzleTaper?: number;
  /** How thick the neck is: 1 is typical. */
  neckThickness?: number;
  /** A beard and moustache under the muzzle (Shih Tzu, Schnauzer look). */
  beard?: number;
  /** Bushy eyebrows over the eyes. */
  brows?: number;
}

export interface Breed {
  id: BreedId;
  label: Label;
  shape: BreedShape;
  coats: CoatPreset[];
}

const DARK_EYE = '#3b2414';
const BLACK_NOSE = '#231d1b';
const WHITE = '#fbf7ef';

const base: BreedShape = {
  size: 1, bodyLength: 62, chestDepth: 40, legLength: 38, legThickness: 1, neckLength: 17, headSize: 1,
  muzzleLength: 1, muzzleDepth: 1, ears: 'floppy', earSize: 1, tail: 'otter', tailLength: 1, coat: 'short',
  fluff: 0, backSlope: 0, tuck: 0.35,
};

function coat(id: string, en: string, pl: string, baseColor: string, markings: Partial<Record<MarkingId, string>> = {},
              nose = BLACK_NOSE, eye = DARK_EYE, spotSize?: number): CoatPreset {
  return {id, label: {en, pl}, colors: {base: baseColor, nose, eye, markings, spotSize}};
}

function patterned(preset: CoatPreset, type: PatternType, color: string, density = 1, size = 1): CoatPreset {
  return {...preset, colors: {...preset.colors, pattern: {type, color, density, size}}};
}

export const BREEDS: Breed[] = [
  {
    id: 'labrador', label: {en: 'Labrador', pl: 'Labrador'},
    shape: {...base, skullWidth: 1.08, muzzleTaper: 0.92, neckThickness: 1.12},
    coats: [
      coat('yellow', 'Yellow', 'Biszkoptowy', '#f2cf86', {muzzle: '#f7e0ae', chest: '#f7e0ae'}),
      coat('black', 'Black', 'Czarny', '#2d2826', {}, '#141110'),
      coat('chocolate', 'Chocolate', 'Czekoladowy', '#6e4128', {}, '#3b2216', '#5a3a1c'),
      coat('foxred', 'Fox red', 'Rudy', '#cf8443', {muzzle: '#dda06a'}),
    ],
  },
  {
    id: 'golden', label: {en: 'Golden Retriever', pl: 'Golden Retriever'},
    shape: {...base, skullWidth: 1.04, muzzleTaper: 0.9, neckThickness: 1.05, bodyLength: 63, muzzleLength: 0.95, coat: 'feathered', fluff: 0.8, tail: 'plume', earSize: 1.05, tuck: 0.25},
    coats: [
      coat('golden', 'Golden', 'Złoty', '#dfa24c', {chest: '#ebc283', muzzle: '#e8b871'}),
      coat('cream', 'Light cream', 'Jasnokremowy', '#efd3a0', {chest: '#f7e7c8'}),
      coat('red', 'Dark red', 'Ciemnorudy', '#bd6b2d', {chest: '#cf8a4c'}),
    ],
  },
  {
    id: 'beagle', label: {en: 'Beagle', pl: 'Beagle'},
    shape: {...base, skullWidth: 1.0, muzzleTaper: 0.92, neckThickness: 1.0, size: 0.78, bodyLength: 54, chestDepth: 37, legLength: 31, legThickness: 1.05, muzzleLength: 0.9,
      muzzleDepth: 1.05, ears: 'long', earSize: 1.1, tail: 'whip', tailLength: 0.85, tuck: 0.25},
    coats: [
      coat('tricolor', 'Tricolour', 'Trójkolorowy', '#c8843f',
        {saddle: '#2b2420', chest: WHITE, muzzle: WHITE, socks: WHITE, tailTip: WHITE, blaze: WHITE}),
      coat('lemon', 'Lemon', 'Cytrynowy', '#e9c98d', {chest: WHITE, muzzle: WHITE, socks: WHITE, tailTip: WHITE, blaze: WHITE}),
      coat('red', 'Red & white', 'Rudo-biały', '#b8622e', {chest: WHITE, muzzle: WHITE, socks: WHITE, tailTip: WHITE, belly: WHITE}),
    ],
  },
  {
    id: 'corgi', label: {en: 'Corgi', pl: 'Corgi'},
    shape: {...base, skullWidth: 1.02, muzzleTaper: 0.86, neckThickness: 1.0, width: 0.9, size: 0.74, bodyLength: 64, chestDepth: 37, legLength: 17, legThickness: 1.15, neckLength: 15,
      muzzleLength: 0.85, ears: 'pointy', earSize: 1.3, tail: 'stub', coat: 'plush', fluff: 0.45, tuck: 0.1},
    coats: [
      coat('red', 'Red', 'Rudy', '#d47a35', {chest: WHITE, muzzle: WHITE, socks: WHITE, blaze: WHITE, belly: WHITE}),
      coat('tricolor', 'Tricolour', 'Trójkolorowy', '#c27a3c', {saddle: '#2a2421', chest: WHITE, muzzle: WHITE, socks: WHITE, blaze: WHITE}),
      coat('sable', 'Sable', 'Sobolowy', '#b8743c', {saddle: '#7a4a28', chest: WHITE, muzzle: WHITE, socks: WHITE}),
    ],
  },
  {
    id: 'husky', label: {en: 'Siberian Husky', pl: 'Husky syberyjski'},
    shape: {...base, skullWidth: 1.0, muzzleTaper: 0.84, neckThickness: 1.02, size: 0.95, bodyLength: 60, chestDepth: 38, legLength: 39, muzzleLength: 0.95, ears: 'pointy',
      earSize: 0.95, tail: 'curl', coat: 'plush', fluff: 0.65, tuck: 0.3},
    coats: [
      coat('grey', 'Grey & white', 'Szaro-biały', '#868c96', {face: WHITE, chest: WHITE, belly: WHITE, socks: WHITE}, BLACK_NOSE, '#6fb6e6'),
      coat('black', 'Black & white', 'Czarno-biały', '#2f2f35', {face: WHITE, chest: WHITE, belly: WHITE, socks: WHITE}, BLACK_NOSE, '#6fb6e6'),
      coat('red', 'Red & white', 'Rudo-biały', '#b56a3f', {face: WHITE, chest: WHITE, belly: WHITE, socks: WHITE}, '#5b2f1e', '#c48a3a'),
    ],
  },
  {
    id: 'shepherd', label: {en: 'German Shepherd', pl: 'Owczarek niemiecki'},
    shape: {...base, skullWidth: 0.98, muzzleTaper: 0.82, neckThickness: 1.05, size: 1.05, bodyLength: 66, chestDepth: 42, legLength: 39, muzzleLength: 1.15, muzzleDepth: 0.95,
      ears: 'pointy', earSize: 1.3, tail: 'saber', tailLength: 1.1, coat: 'plush', fluff: 0.35, backSlope: 7},
    coats: [
      coat('blacktan', 'Black & tan', 'Czarny podpalany', '#c58641', {saddle: '#262120', mask: '#262120', ears: '#2b2522'}),
      patterned(coat('sable', 'Sable', 'Sobolowy', '#a17a4a', {mask: '#3a2f27'}), 'sable', '#3b2c20'),
      coat('black', 'Black', 'Czarny', '#28231f', {}, '#141110'),
    ],
  },
  {
    id: 'dachshund', label: {en: 'Dachshund', pl: 'Jamnik'},
    shape: {...base, skullWidth: 0.95, muzzleTaper: 0.86, neckThickness: 0.95, width: 0.86, size: 0.62, bodyLength: 84, chestDepth: 34, legLength: 14, legThickness: 1.05, neckLength: 15,
      muzzleLength: 1.2, muzzleDepth: 0.9, ears: 'long', earSize: 1, tail: 'whip', tailLength: 0.9, tuck: 0.15},
    coats: [
      coat('red', 'Red', 'Rudy', '#b9592b'),
      coat('blacktan', 'Black & tan', 'Czarny podpalany', '#2b2320', {brows: '#c1793b', muzzle: '#c1793b', chest: '#c1793b', socks: '#c1793b'}),
      patterned(coat('dapple', 'Dapple', 'Marmurkowy', '#5d3a2a', {brows: '#c1793b', muzzle: '#c1793b'}), 'merle', '#b9a08c', 1, 0.8),
    ],
  },
  {
    id: 'shiba', label: {en: 'Shiba Inu', pl: 'Shiba inu'},
    shape: {...base, skullWidth: 1.02, muzzleTaper: 0.82, neckThickness: 1.0, size: 0.76, bodyLength: 54, chestDepth: 36, legLength: 33, muzzleLength: 0.8, ears: 'pointy',
      earSize: 0.85, tail: 'curl', coat: 'plush', fluff: 0.4, tuck: 0.3},
    coats: [
      coat('red', 'Red', 'Rudy', '#d4853c', {face: '#f6e7cd', chest: '#f6e7cd', belly: '#f6e7cd', socks: '#f6e7cd'}),
      patterned(coat('sesame', 'Sesame', 'Sezamowy', '#b0763f', {face: '#f2e2c6', chest: '#f2e2c6', belly: '#f2e2c6'}), 'sable', '#3a2a1e'),
      coat('blacktan', 'Black & tan', 'Czarny podpalany', '#2d2622', {face: '#efdcc0', chest: '#efdcc0', brows: '#c9894a', socks: '#c9894a'}),
    ],
  },
  {
    id: 'frenchie', label: {en: 'French Bulldog', pl: 'Buldog francuski'},
    shape: {...base, skullWidth: 1.15, muzzleTaper: 1.0, neckThickness: 1.18, width: 0.98, size: 0.6, bodyLength: 46, chestDepth: 42, legLength: 22, legThickness: 1.3, neckLength: 14,
      headSize: 1.1, muzzleLength: 0.32, muzzleDepth: 1.15, ears: 'bat', earSize: 1.15, tail: 'stub', tuck: 0.35},
    coats: [
      coat('fawn', 'Fawn', 'Płowy', '#d9b07c', {mask: '#3b302a'}),
      coat('cream', 'Cream', 'Kremowy', '#ecdcbf'),
      patterned(coat('pied', 'Pied', 'Łaciaty', WHITE, {ears: '#2c2724', eyePatch: '#2c2724'}), 'patches', '#2c2724', 0.8, 1.1),
      patterned(coat('brindle', 'Brindle', 'Pręgowany', '#6b4a33', {chest: WHITE}), 'brindle', '#2a1f19', 1.1, 1),
    ],
  },
  {
    id: 'collie', label: {en: 'Border Collie', pl: 'Border collie'},
    shape: {...base, skullWidth: 0.92, muzzleTaper: 0.8, neckThickness: 0.95, size: 0.9, bodyLength: 58, chestDepth: 36, legLength: 37, muzzleLength: 0.95, ears: 'folded',
      earSize: 0.95, tail: 'plume', coat: 'feathered', fluff: 0.75, tuck: 0.3},
    coats: [
      coat('black', 'Black & white', 'Czarno-biały', '#211e1e', {chest: WHITE, blaze: WHITE, muzzle: WHITE, socks: WHITE, tailTip: WHITE}),
      coat('red', 'Red & white', 'Rudo-biały', '#8b4a2c', {chest: WHITE, blaze: WHITE, muzzle: WHITE, socks: WHITE, tailTip: WHITE}, '#4a2a1d', '#9a6a32'),
      patterned(coat('merle', 'Blue merle', 'Blue merle', '#9198a3', {chest: WHITE, blaze: WHITE, muzzle: WHITE, socks: WHITE}, BLACK_NOSE, '#6fb6e6'), 'merle', '#2b2b30'),
    ],
  },
  {
    id: 'poodle', label: {en: 'Poodle', pl: 'Pudel'},
    shape: {...base, skullWidth: 0.94, muzzleTaper: 0.82, neckThickness: 0.92, size: 0.9, bodyLength: 52, chestDepth: 37, legLength: 45, legThickness: 0.95, neckLength: 21,
      muzzleLength: 1.15, muzzleDepth: 0.85, ears: 'curly', earSize: 1.1, tail: 'pompom', coat: 'curly', fluff: 0.9, tuck: 0.4},
    coats: [
      coat('white', 'White', 'Biały', '#f5f1e8'),
      coat('apricot', 'Apricot', 'Morelowy', '#e4b27b'),
      coat('black', 'Black', 'Czarny', '#262326', {}, '#141110'),
      coat('chocolate', 'Chocolate', 'Czekoladowy', '#5f3b27', {}, '#3b2216', '#5a3a1c'),
    ],
  },
  {
    id: 'dalmatian', label: {en: 'Dalmatian', pl: 'Dalmatyńczyk'},
    shape: {...base, skullWidth: 1.0, muzzleTaper: 0.9, neckThickness: 1.0, size: 1, bodyLength: 62, chestDepth: 40, legLength: 42, muzzleLength: 1.05, ears: 'floppy',
      earSize: 0.9, tail: 'whip', tailLength: 1.15, tuck: 0.45},
    coats: [
      patterned(coat('black', 'Black spots', 'Czarne cętki', '#f7f4ee'), 'dots', '#1f1d1d'),
      patterned(coat('liver', 'Liver spots', 'Brązowe cętki', '#f7f4ee', {}, '#6b3a22', '#8a5a2a'), 'dots', '#7a3e25'),
    ],
  },
];

const TAN = '#c27a3a';

BREEDS.push(
  {
    id: 'pug', label: {en: 'Pug', pl: 'Mops'},
    shape: {...base, skullWidth: 1.12, muzzleTaper: 1.0, neckThickness: 1.15, width: 0.98, size: 0.56, bodyLength: 44, chestDepth: 40, legLength: 21, legThickness: 1.2, neckLength: 11,
      headSize: 1.15, muzzleLength: 0.28, muzzleDepth: 1.1, ears: 'rose', earSize: 1.1, tail: 'curl', tailLength: 0.7, tuck: 0.2},
    coats: [
      coat('fawn', 'Fawn', 'Płowy', '#dcbb8a', {mask: '#2d2522', ears: '#2d2522'}),
      coat('black', 'Black', 'Czarny', '#2a2625', {}, '#141110'),
      coat('silver', 'Silver fawn', 'Srebrnopłowy', '#d9cdb8', {mask: '#2d2522', ears: '#2d2522'}),
    ],
  },
  {
    id: 'shihtzu', label: {en: 'Shih Tzu', pl: 'Shih tzu'},
    shape: {...base, skullWidth: 1.05, muzzleTaper: 0.95, neckThickness: 0.95, size: 0.56, bodyLength: 50, chestDepth: 34, legLength: 17, legThickness: 1.05, neckLength: 12,
      headSize: 1.12, muzzleLength: 0.45, ears: 'long', earSize: 1.05, tail: 'plume', tailLength: 0.9, coat: 'long',
      fluff: 1.1, tuck: 0.05, beard: 1, brows: 0.6},
    coats: [
      coat('gold', 'Gold & white', 'Złoto-biały', '#d9a35b', {face: WHITE, blaze: WHITE, chest: WHITE, socks: WHITE, tailTip: WHITE}),
      coat('black', 'Black & white', 'Czarno-biały', '#2b2726', {blaze: WHITE, chest: WHITE, socks: WHITE, muzzle: WHITE}),
      coat('liver', 'Liver & white', 'Wątrobiano-biały', '#7a4a32', {face: WHITE, chest: WHITE, socks: WHITE}, '#5b3122', '#7a4a1f'),
    ],
  },
  {
    id: 'chihuahua', label: {en: 'Chihuahua', pl: 'Chihuahua'},
    shape: {...base, skullWidth: 1.06, muzzleTaper: 0.82, neckThickness: 0.85, width: 0.82, size: 0.46, bodyLength: 42, chestDepth: 30, legLength: 25, legThickness: 0.8, neckLength: 12,
      headSize: 1.28, muzzleLength: 0.55, muzzleDepth: 0.85, ears: 'pointy', earSize: 1.55, tail: 'whip', tailLength: 0.75, tuck: 0.45},
    coats: [
      coat('fawn', 'Fawn', 'Płowy', '#e2b77e', {chest: '#f3dfbf'}),
      coat('chocolate', 'Chocolate & tan', 'Czekoladowy podpalany', '#5b3626', {brows: TAN, muzzle: TAN, chest: TAN, socks: TAN}, '#3b2216'),
      coat('cream', 'Cream', 'Kremowy', '#efdcbc'),
      coat('blacktan', 'Black & tan', 'Czarny podpalany', '#2a2423', {brows: TAN, muzzle: TAN, chest: WHITE, socks: TAN}),
    ],
  },
  {
    id: 'rottweiler', label: {en: 'Rottweiler', pl: 'Rottweiler'},
    shape: {...base, skullWidth: 1.14, muzzleTaper: 0.94, neckThickness: 1.2, width: 0.92, size: 1.1, bodyLength: 62, chestDepth: 46, legLength: 37, legThickness: 1.25, neckLength: 15,
      headSize: 1.12, muzzleLength: 0.85, muzzleDepth: 1.12, ears: 'floppy', earSize: 0.72, tail: 'stub', tuck: 0.25},
    coats: [
      coat('blacktan', 'Black & mahogany', 'Czarny podpalany', '#24201f', {brows: '#a8582a', muzzle: '#a8582a', chest: '#a8582a', socks: '#a8582a'}),
    ],
  },
  {
    id: 'doberman', label: {en: 'Dobermann', pl: 'Doberman'},
    shape: {...base, skullWidth: 0.94, muzzleTaper: 0.84, neckThickness: 1.0, width: 0.72, size: 1.05, bodyLength: 58, chestDepth: 40, legLength: 46, legThickness: 0.9, neckLength: 24,
      headSize: 0.95, muzzleLength: 1.3, muzzleDepth: 0.85, ears: 'pointy', earSize: 1.25, tail: 'stub', tuck: 0.65},
    coats: [
      coat('blacktan', 'Black & rust', 'Czarny podpalany', '#221e1e', {brows: '#b0602f', muzzle: '#b0602f', chest: '#b0602f', socks: '#b0602f'}),
      coat('red', 'Red & rust', 'Brązowy podpalany', '#6e3520', {brows: '#c47a45', muzzle: '#c47a45', chest: '#c47a45', socks: '#c47a45'}, '#4a2416'),
      coat('blue', 'Blue & rust', 'Niebieski podpalany', '#5d6670', {brows: '#b9774a', muzzle: '#b9774a', chest: '#b9774a', socks: '#b9774a'}, '#3b3f45'),
    ],
  },
  {
    id: 'bernard', label: {en: 'St. Bernard', pl: 'Bernardyn'},
    shape: {...base, skullWidth: 1.15, muzzleTaper: 0.96, neckThickness: 1.2, width: 0.92, size: 1.25, bodyLength: 64, chestDepth: 48, legLength: 37, legThickness: 1.35, neckLength: 14,
      headSize: 1.2, muzzleLength: 0.8, muzzleDepth: 1.3, ears: 'floppy', earSize: 1, tail: 'saber', tailLength: 1,
      coat: 'feathered', fluff: 0.55, tuck: 0.15},
    coats: [
      coat('red', 'Red & white', 'Rudo-biały', '#a9552a', {blaze: WHITE, muzzle: WHITE, chest: WHITE, socks: WHITE, tailTip: WHITE, belly: WHITE, eyePatch: '#4a2a1a'}),
      coat('brindle', 'Brindle & white', 'Pręgowany z białym', '#8d5a33', {blaze: WHITE, muzzle: WHITE, chest: WHITE, socks: WHITE, tailTip: WHITE}),
    ],
  },
  {
    id: 'samoyed', label: {en: 'Samoyed', pl: 'Samojed'},
    shape: {...base, skullWidth: 1.0, muzzleTaper: 0.86, neckThickness: 1.08, width: 0.9, size: 0.95, bodyLength: 56, chestDepth: 40, legLength: 35, legThickness: 1.05, neckLength: 15,
      muzzleLength: 0.85, ears: 'pointy', earSize: 0.85, tail: 'curl', tailLength: 1.1, coat: 'plush', fluff: 1.4, tuck: 0.2},
    coats: [
      coat('white', 'White', 'Biały', '#f8f6f1'),
      coat('cream', 'Cream', 'Kremowy', '#f1e3c6'),
      coat('biscuit', 'Biscuit', 'Biszkoptowy', '#ead2a8', {chest: '#f8f6f1', face: '#f8f6f1'}),
    ],
  },
  {
    id: 'akita', label: {en: 'Akita', pl: 'Akita'},
    shape: {...base, skullWidth: 1.08, muzzleTaper: 0.88, neckThickness: 1.15, width: 0.88, size: 1.1, bodyLength: 60, chestDepth: 44, legLength: 37, legThickness: 1.15, neckLength: 15,
      headSize: 1.08, muzzleLength: 0.82, muzzleDepth: 1.05, ears: 'pointy', earSize: 0.7, tail: 'curl', tailLength: 1.15,
      coat: 'plush', fluff: 0.6, tuck: 0.25},
    coats: [
      coat('red', 'Red', 'Rudy', '#c9773d', {face: '#f5ead8', chest: '#f5ead8', belly: '#f5ead8', socks: '#f5ead8'}),
      coat('white', 'White', 'Biały', '#f6f1e6'),
      patterned(coat('brindle', 'Brindle', 'Pręgowany', '#6f5a48', {face: '#f2e6d6', chest: '#f2e6d6', belly: '#f2e6d6'}), 'brindle', '#2a221d', 1.2),
    ],
  },
  {
    id: 'cocker', label: {en: 'Cocker Spaniel', pl: 'Cocker spaniel'},
    shape: {...base, skullWidth: 1.0, muzzleTaper: 0.92, neckThickness: 0.98, size: 0.7, bodyLength: 50, chestDepth: 36, legLength: 26, legThickness: 1, neckLength: 15,
      headSize: 1.08, muzzleLength: 0.85, muzzleDepth: 1.1, ears: 'long', earSize: 1.25, tail: 'otter', tailLength: 0.55,
      coat: 'feathered', fluff: 0.95, tuck: 0.25},
    coats: [
      coat('golden', 'Golden', 'Złoty', '#d69a4e'),
      coat('black', 'Black', 'Czarny', '#262222', {}, '#141110'),
      patterned(coat('parti', 'Orange roan', 'Pomarańczowy dereszowaty', WHITE, {ears: '#c9773d'}), 'patches', '#c9773d', 0.9, 0.9),
      patterned(coat('blueroan', 'Blue roan', 'Niebieski dereszowaty', '#c9ccd1', {ears: '#2b2b30', head: '#2b2b30', muzzle: '#9aa0a8'}), 'ticked', '#2b2b30', 1.4),
    ],
  },
  {
    id: 'bernese', label: {en: 'Bernese Mountain Dog', pl: 'Berneński pies pasterski'},
    shape: {...base, skullWidth: 1.08, muzzleTaper: 0.9, neckThickness: 1.12, width: 0.9, size: 1.15, bodyLength: 60, chestDepth: 46, legLength: 35, legThickness: 1.2, neckLength: 15,
      headSize: 1.08, muzzleLength: 0.9, ears: 'floppy', earSize: 0.9, tail: 'plume', tailLength: 1.05, coat: 'feathered',
      fluff: 0.9, tuck: 0.2},
    coats: [
      coat('tricolor', 'Tricolour', 'Trójkolorowy', '#211d1d', {chest: WHITE, blaze: WHITE, muzzle: WHITE, brows: '#a85a2a', socks: '#a85a2a', tailTip: WHITE}),
    ],
  },
  {
    id: 'greyhound', label: {en: 'Greyhound', pl: 'Chart angielski'},
    shape: {...base, skullWidth: 0.86, muzzleTaper: 0.78, neckThickness: 0.85, width: 0.66, size: 1, bodyLength: 64, chestDepth: 42, legLength: 50, legThickness: 0.72, neckLength: 26,
      headSize: 0.88, muzzleLength: 1.4, muzzleDepth: 0.8, ears: 'rose', earSize: 0.9, tail: 'whip', tailLength: 1.3, tuck: 1},
    coats: [
      patterned(coat('brindle', 'Brindle', 'Pręgowany', '#9a7652'), 'brindle', '#3a2a1f', 1, 1.1),
      coat('grey', 'Blue', 'Niebieski', '#7f8790', {}, '#3b3f45'),
      coat('black', 'Black', 'Czarny', '#262222', {chest: WHITE}, '#141110'),
      patterned(coat('white', 'White & fawn', 'Biało-płowy', WHITE, {head: '#d7a46e', ears: '#d7a46e'}), 'patches', '#d7a46e', 0.6, 1.2),
    ],
  },
  {
    id: 'jackrussell', label: {en: 'Jack Russell Terrier', pl: 'Jack Russell terier'},
    shape: {...base, skullWidth: 0.98, muzzleTaper: 0.86, neckThickness: 0.98, size: 0.6, bodyLength: 46, chestDepth: 34, legLength: 26, legThickness: 0.95, neckLength: 14,
      headSize: 1.05, muzzleLength: 0.9, ears: 'folded', earSize: 0.8, tail: 'whip', tailLength: 0.6, tuck: 0.4, brows: 0.3},
    coats: [
      coat('tan', 'White & tan', 'Biało-rudy', WHITE, {head: '#c4793a', ears: '#c4793a', blaze: WHITE, muzzle: WHITE}),
      coat('tricolor', 'Tricolour', 'Trójkolorowy', WHITE, {head: '#2a2423', ears: '#2a2423', blaze: WHITE, muzzle: WHITE, brows: TAN, saddle: '#2a2423'}),
      patterned(coat('patched', 'Patched', 'Łaciaty', WHITE, {eyePatch: '#c4793a', ears: '#c4793a'}), 'patches', '#c4793a', 0.7, 1),
    ],
  },
);

export function findBreed(id: string | undefined): Breed {
  return BREEDS.find(breed => breed.id === id) ?? BREEDS[0];
}

export function labelIn(label: Label, language: string): string {
  if (language === 'pl') return label.pl;
  const own = (label as unknown as Record<string, string | undefined>)[language];
  if (own) return own;
  const index = (LABEL_LANGUAGES as readonly string[]).indexOf(language);
  return (index >= 0 ? LABEL_TRANSLATIONS[label.en]?.[index] : undefined) ?? label.en;
}
