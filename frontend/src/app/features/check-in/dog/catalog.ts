import {BREEDS, COAT_TYPES, EAR_STYLES, MARKINGS, PATTERN_TYPES, TAIL_STYLES} from './breeds';
import {LOOK_SLIDERS, NECKWEAR_STYLES} from './companion';
import {TOYS} from './toys';
import {ACCESSORIES} from './accessories';
import {BOWL_RATES, BOWL_STYLES, DECORATIONS, FLOORS, WALLS} from './room';
import {ACHIEVEMENTS} from './achievements';
import {DOG_STYLE_IDS} from './styles';

/**
 * Everything the backend checks a saved dog and room against, built from the same lists the app draws from.
 * scripts/check-in-catalog.mjs writes it to backend/src/main/resources/check-in/catalog.json; a test keeps the
 * two in step.
 */
export function buildCatalog() {
  const split = <T extends {id: string; reward?: boolean}>(items: T[]) => ({
    free: items.filter(i => !i.reward).map(i => i.id),
    reward: items.filter(i => i.reward).map(i => i.id),
  });
  return {
    breeds: Object.fromEntries(BREEDS.map(b => [b.id, b.coats.map(c => c.id)])),
    earStyles: EAR_STYLES,
    tailStyles: TAIL_STYLES,
    coatTypes: COAT_TYPES,
    markings: [...MARKINGS, 'spots'],
    patterns: PATTERN_TYPES,
    neckwear: NECKWEAR_STYLES,
    styles: DOG_STYLE_IDS,
    sliders: Object.fromEntries(LOOK_SLIDERS.map(s => [s.key, [s.min, s.max]])),
    toys: {free: TOYS.filter(t => !t.mesh).map(t => t.id), reward: TOYS.filter(t => t.mesh).map(t => t.id)},
    accessories: Object.fromEntries(ACCESSORIES.map(a => [a.id, a.slot])),
    floors: split(FLOORS),
    walls: split(WALLS),
    decorations: split(DECORATIONS),
    bowls: split(BOWL_STYLES),
    bowlRates: BOWL_RATES,
    achievements: ACHIEVEMENTS,
  };
}
