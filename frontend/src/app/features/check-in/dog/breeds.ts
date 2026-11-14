/** The breeds the check-in dog can be, each with its own build and a few typical coats. */

export type BreedId = 'labrador' | 'golden' | 'beagle' | 'corgi' | 'husky' | 'shepherd' | 'dachshund' | 'shiba'
  | 'frenchie' | 'collie' | 'poodle' | 'dalmatian';
export type EarStyle = 'floppy' | 'long' | 'pointy' | 'bat' | 'folded' | 'curly';
export type TailStyle = 'otter' | 'plume' | 'whip' | 'curl' | 'stub' | 'saber' | 'pompom';
export type CoatType = 'short' | 'feathered' | 'plush' | 'curly';
/** Patches of a second colour, each drawn on the parts of the body where that marking grows. */
export type MarkingId = 'chest' | 'belly' | 'muzzle' | 'face' | 'mask' | 'blaze' | 'brows' | 'socks' | 'saddle'
  | 'tailTip' | 'ears' | 'spots';

export const MARKINGS: MarkingId[] = ['chest', 'belly', 'muzzle', 'face', 'mask', 'blaze', 'brows', 'socks', 'saddle',
  'tailTip', 'ears', 'spots'];
export const EAR_STYLES: EarStyle[] = ['floppy', 'long', 'pointy', 'bat', 'folded', 'curly'];
export const TAIL_STYLES: TailStyle[] = ['otter', 'plume', 'whip', 'curl', 'stub', 'saber', 'pompom'];
export const COAT_TYPES: CoatType[] = ['short', 'feathered', 'plush', 'curly'];

export interface Label {
  en: string;
  pl: string;
}

export interface CoatColors {
  base: string;
  nose: string;
  eye: string;
  markings: Partial<Record<MarkingId, string>>;
  /** Spots are dots on a Dalmatian, patches on a pied or merle dog. */
  spotSize?: number;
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

export const BREEDS: Breed[] = [
  {
    id: 'labrador', label: {en: 'Labrador', pl: 'Labrador'},
    shape: {...base},
    coats: [
      coat('yellow', 'Yellow', 'Biszkoptowy', '#f2cf86', {muzzle: '#f7e0ae', chest: '#f7e0ae'}),
      coat('black', 'Black', 'Czarny', '#2d2826', {}, '#141110'),
      coat('chocolate', 'Chocolate', 'Czekoladowy', '#6e4128', {}, '#3b2216', '#5a3a1c'),
      coat('foxred', 'Fox red', 'Rudy', '#cf8443', {muzzle: '#dda06a'}),
    ],
  },
  {
    id: 'golden', label: {en: 'Golden Retriever', pl: 'Golden Retriever'},
    shape: {...base, bodyLength: 63, muzzleLength: 0.95, coat: 'feathered', fluff: 0.8, tail: 'plume', earSize: 1.05, tuck: 0.25},
    coats: [
      coat('golden', 'Golden', 'Złoty', '#dfa24c', {chest: '#ebc283', muzzle: '#e8b871'}),
      coat('cream', 'Light cream', 'Jasnokremowy', '#efd3a0', {chest: '#f7e7c8'}),
      coat('red', 'Dark red', 'Ciemnorudy', '#bd6b2d', {chest: '#cf8a4c'}),
    ],
  },
  {
    id: 'beagle', label: {en: 'Beagle', pl: 'Beagle'},
    shape: {...base, size: 0.78, bodyLength: 54, chestDepth: 37, legLength: 31, legThickness: 1.05, muzzleLength: 0.9,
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
    shape: {...base, size: 0.74, bodyLength: 64, chestDepth: 37, legLength: 17, legThickness: 1.15, neckLength: 15,
      muzzleLength: 0.85, ears: 'pointy', earSize: 1.3, tail: 'stub', coat: 'plush', fluff: 0.45, tuck: 0.1},
    coats: [
      coat('red', 'Red', 'Rudy', '#d47a35', {chest: WHITE, muzzle: WHITE, socks: WHITE, blaze: WHITE, belly: WHITE}),
      coat('tricolor', 'Tricolour', 'Trójkolorowy', '#c27a3c', {saddle: '#2a2421', chest: WHITE, muzzle: WHITE, socks: WHITE, blaze: WHITE}),
      coat('sable', 'Sable', 'Sobolowy', '#b8743c', {saddle: '#7a4a28', chest: WHITE, muzzle: WHITE, socks: WHITE}),
    ],
  },
  {
    id: 'husky', label: {en: 'Siberian Husky', pl: 'Husky syberyjski'},
    shape: {...base, size: 0.95, bodyLength: 60, chestDepth: 38, legLength: 39, muzzleLength: 0.95, ears: 'pointy',
      earSize: 0.95, tail: 'curl', coat: 'plush', fluff: 0.65, tuck: 0.3},
    coats: [
      coat('grey', 'Grey & white', 'Szaro-biały', '#868c96', {face: WHITE, chest: WHITE, belly: WHITE, socks: WHITE}, BLACK_NOSE, '#6fb6e6'),
      coat('black', 'Black & white', 'Czarno-biały', '#2f2f35', {face: WHITE, chest: WHITE, belly: WHITE, socks: WHITE}, BLACK_NOSE, '#6fb6e6'),
      coat('red', 'Red & white', 'Rudo-biały', '#b56a3f', {face: WHITE, chest: WHITE, belly: WHITE, socks: WHITE}, '#5b2f1e', '#c48a3a'),
    ],
  },
  {
    id: 'shepherd', label: {en: 'German Shepherd', pl: 'Owczarek niemiecki'},
    shape: {...base, size: 1.05, bodyLength: 66, chestDepth: 42, legLength: 39, muzzleLength: 1.15, muzzleDepth: 0.95,
      ears: 'pointy', earSize: 1.3, tail: 'saber', tailLength: 1.1, coat: 'plush', fluff: 0.35, backSlope: 7},
    coats: [
      coat('blacktan', 'Black & tan', 'Czarny podpalany', '#c58641', {saddle: '#262120', mask: '#262120', ears: '#2b2522'}),
      coat('sable', 'Sable', 'Sobolowy', '#a17a4a', {saddle: '#4b3a2a', mask: '#3a2f27'}),
      coat('black', 'Black', 'Czarny', '#28231f', {}, '#141110'),
    ],
  },
  {
    id: 'dachshund', label: {en: 'Dachshund', pl: 'Jamnik'},
    shape: {...base, size: 0.62, bodyLength: 84, chestDepth: 34, legLength: 14, legThickness: 1.05, neckLength: 15,
      muzzleLength: 1.2, muzzleDepth: 0.9, ears: 'long', earSize: 1, tail: 'whip', tailLength: 0.9, tuck: 0.15},
    coats: [
      coat('red', 'Red', 'Rudy', '#b9592b'),
      coat('blacktan', 'Black & tan', 'Czarny podpalany', '#2b2320', {brows: '#c1793b', muzzle: '#c1793b', chest: '#c1793b', socks: '#c1793b'}),
      coat('dapple', 'Dapple', 'Marmurkowy', '#5d3a2a', {spots: '#b9a08c', brows: '#c1793b', muzzle: '#c1793b'}, BLACK_NOSE, DARK_EYE, 1.7),
    ],
  },
  {
    id: 'shiba', label: {en: 'Shiba Inu', pl: 'Shiba inu'},
    shape: {...base, size: 0.76, bodyLength: 54, chestDepth: 36, legLength: 33, muzzleLength: 0.8, ears: 'pointy',
      earSize: 0.85, tail: 'curl', coat: 'plush', fluff: 0.4, tuck: 0.3},
    coats: [
      coat('red', 'Red', 'Rudy', '#d4853c', {face: '#f6e7cd', chest: '#f6e7cd', belly: '#f6e7cd', socks: '#f6e7cd'}),
      coat('sesame', 'Sesame', 'Sezamowy', '#b0763f', {saddle: '#5a3d26', face: '#f2e2c6', chest: '#f2e2c6', belly: '#f2e2c6'}),
      coat('blacktan', 'Black & tan', 'Czarny podpalany', '#2d2622', {face: '#efdcc0', chest: '#efdcc0', brows: '#c9894a', socks: '#c9894a'}),
    ],
  },
  {
    id: 'frenchie', label: {en: 'French Bulldog', pl: 'Buldog francuski'},
    shape: {...base, size: 0.6, bodyLength: 46, chestDepth: 42, legLength: 22, legThickness: 1.3, neckLength: 14,
      headSize: 1.1, muzzleLength: 0.32, muzzleDepth: 1.15, ears: 'bat', earSize: 1.15, tail: 'stub', tuck: 0.35},
    coats: [
      coat('fawn', 'Fawn', 'Płowy', '#d9b07c', {mask: '#3b302a'}),
      coat('cream', 'Cream', 'Kremowy', '#ecdcbf'),
      coat('pied', 'Pied', 'Łaciaty', WHITE, {spots: '#2c2724', ears: '#2c2724'}, BLACK_NOSE, DARK_EYE, 3.2),
      coat('brindle', 'Brindle', 'Pręgowany', '#3f342d', {chest: WHITE}),
    ],
  },
  {
    id: 'collie', label: {en: 'Border Collie', pl: 'Border collie'},
    shape: {...base, size: 0.9, bodyLength: 58, chestDepth: 36, legLength: 37, muzzleLength: 0.95, ears: 'folded',
      earSize: 0.95, tail: 'plume', coat: 'feathered', fluff: 0.75, tuck: 0.3},
    coats: [
      coat('black', 'Black & white', 'Czarno-biały', '#211e1e', {chest: WHITE, blaze: WHITE, muzzle: WHITE, socks: WHITE, tailTip: WHITE}),
      coat('red', 'Red & white', 'Rudo-biały', '#8b4a2c', {chest: WHITE, blaze: WHITE, muzzle: WHITE, socks: WHITE, tailTip: WHITE}, '#4a2a1d', '#9a6a32'),
      coat('merle', 'Blue merle', 'Blue merle', '#9198a3', {spots: '#2b2b30', chest: WHITE, blaze: WHITE, muzzle: WHITE, socks: WHITE}, BLACK_NOSE, '#6fb6e6', 2),
    ],
  },
  {
    id: 'poodle', label: {en: 'Poodle', pl: 'Pudel'},
    shape: {...base, size: 0.9, bodyLength: 52, chestDepth: 37, legLength: 45, legThickness: 0.95, neckLength: 21,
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
    shape: {...base, size: 1, bodyLength: 62, chestDepth: 40, legLength: 42, muzzleLength: 1.05, ears: 'floppy',
      earSize: 0.9, tail: 'whip', tailLength: 1.15, tuck: 0.45},
    coats: [
      coat('black', 'Black spots', 'Czarne cętki', '#f7f4ee', {spots: '#1f1d1d'}),
      coat('liver', 'Liver spots', 'Brązowe cętki', '#f7f4ee', {spots: '#7a3e25'}, '#6b3a22', '#8a5a2a'),
    ],
  },
];

export function findBreed(id: string | undefined): Breed {
  return BREEDS.find(breed => breed.id === id) ?? BREEDS[0];
}

export function labelIn(label: Label, language: string): string {
  return language === 'pl' ? label.pl : label.en;
}
