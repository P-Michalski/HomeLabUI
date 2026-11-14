import {describe, expect, it} from 'vitest';
import {defaultCompanion, resolveDog, sanitizeCompanion} from './companion';
import {BREEDS} from './breeds';
import {solvePose, restFoot, standingPose} from './pose';
import {neutralState, RigMetrics} from './dog-rig';
import {pluralForm} from '../check-in-widget/check-in-widget.component';
import {ACHIEVEMENTS} from './achievements';
import {BOWL_STYLES, DECORATIONS, FLOORS, WALLS} from './room';
import {sanitizeRoom} from './room-config';
import {buildCatalog} from './catalog';
import backendCatalog from '../../../../../../backend/src/main/resources/check-in/catalog.json';
import {findToy, TOYS} from './toys';
import {findAccessory} from './accessories';

const metrics = (): RigMetrics => ({
  chestDepth: 40, bodyLength: 62, hipHeight: 46.8, shoulder: [62, -4], hindUpper: 24, hindLower: 23,
  frontUpper: 24, frontLower: 25, pawHeight: 4, farOffset: [3, -2], neckLength: 17, headScale: 1, mouth: [37, 2], centerX: 27.9,
  height: 120, length: 130, earStyle: 'floppy',
});

describe('companion config', () => {
  it('falls back to the Labrador for anything unknown', () => {
    expect(sanitizeCompanion(null)).toEqual(defaultCompanion());
    const config = sanitizeCompanion({breed: 'wolf', coat: 'x', toy: 'bomb', collar: 'red', name: '  '});
    expect(config.breed).toBe('labrador');
    expect(config.coat).toBe('yellow');
    expect(config.toy).toBe('tennis');
    expect(config.collar).toBe('#e5484d');
    expect(config.name).toBe('Burek');
  });

  it('keeps valid looks and clamps proportions to their sliders', () => {
    const config = sanitizeCompanion({
      breed: 'husky', coat: 'black', look: {ears: 'floppy', legLength: 9, tail: 'nope'},
      colors: {base: '#123456', nose: 'blue', markings: {chest: null, spots: '#000000', wings: '#fff000'}},
      collar: null,
    });
    expect(config.look).toEqual({ears: 'floppy', legLength: 1.4});
    expect(config.colors).toEqual({base: '#123456', markings: {chest: null, spots: '#000000'}});
    expect(config.collar).toBeNull();
  });

  it('applies the user changes on top of the breed and coat', () => {
    const spec = resolveDog({...defaultCompanion(), breed: 'husky', coat: 'grey', look: {legLength: 1.2},
      colors: {markings: {chest: null, spots: '#111111'}}});
    const husky = BREEDS.find(b => b.id === 'husky')!;
    expect(spec.shape.legLength).toBeCloseTo(husky.shape.legLength * 1.2);
    expect(spec.colors.markings.chest).toBeUndefined();
    expect(spec.colors.markings.face).toBeDefined();
    expect(spec.pattern?.color).toBe('#111111');
  });
});

describe('leg inverse kinematics', () => {
  it('puts every standing paw on the ground under its joint', () => {
    const m = metrics();
    const state = solvePose(standingPose(), m, neutralState());
    // Walk the hind leg forward from the hip and check the ankle lands where the foot was asked to be.
    const rad = Math.PI / 180;
    const upper = (90 + state.legs.hindNear.upper) * rad;
    const lower = (90 + state.legs.hindNear.upper + state.legs.hindNear.lower) * rad;
    const ankle = [-m.centerX + Math.cos(upper) * m.hindUpper + Math.cos(lower) * m.hindLower,
      -m.hipHeight + Math.sin(upper) * m.hindUpper + Math.sin(lower) * m.hindLower];
    expect(ankle[0]).toBeCloseTo(restFoot(m, 'hindNear')[0], 1);
    expect(ankle[1]).toBeCloseTo(-m.pawHeight, 1);
    // The paw stays flat on the ground.
    expect(state.legs.hindNear.upper + state.legs.hindNear.lower + state.legs.hindNear.paw).toBeCloseTo(0, 1);
  });
});

describe('streak wording', () => {
  it('uses the Polish plural forms', () => {
    expect([1, 2, 4, 5, 12, 22, 25, 112].map(n => pluralForm(n, 'pl'))).toEqual(
      ['ONE', 'FEW', 'FEW', 'MANY', 'MANY', 'FEW', 'MANY', 'MANY']);
    expect([1, 2, 5].map(n => pluralForm(n, 'en'))).toEqual(['ONE', 'MANY', 'MANY']);
  });
});

describe('achievements', () => {
  it('give rewards that exist, each reward once, and every reward item can be earned', () => {
    const rewards = ACHIEVEMENTS.flatMap(a => a.rewards);
    const ids = rewards.map(r => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    const exists: Record<string, (id: string) => boolean> = {
      toy: id => findToy(id).id === id,
      accessory: id => !!findAccessory(id),
      floor: id => FLOORS.some(i => i.id === id),
      wall: id => WALLS.some(i => i.id === id),
      decoration: id => DECORATIONS.some(i => i.id === id),
      bowls: id => BOWL_STYLES.some(i => i.id === id),
    };
    for (const reward of rewards) expect(exists[reward.type](reward.id)).toBe(true);
    const rewardItems = [...TOYS.filter(t => t.mesh), ...FLOORS, ...WALLS, ...DECORATIONS, ...BOWL_STYLES]
      .filter(item => 'mesh' in item ? true : (item as {reward?: boolean}).reward);
    expect(rewardItems.every(item => ids.includes(item.id))).toBe(true);
  });

  it('match the catalog the backend checks against (run npm run check-in-catalog after changing them)', () => {
    expect(JSON.parse(JSON.stringify(buildCatalog()))).toEqual(backendCatalog);
  });

  it('keeps unknown or mismatched gear out of a saved dog', () => {
    const config = sanitizeCompanion({gear: {head: 'crown', eyes: 'crown', neck: 'jetpack'}, neckwear: 'cape'});
    expect(config.gear).toEqual({head: 'crown'});
    expect(config.neckwear).toBeUndefined();
  });

  it('turns spots saved before patterns into a pattern', () => {
    const spec = resolveDog({...defaultCompanion(), colors: {markings: {spots: '#000000'}}});
    expect(spec.pattern?.type).toBe('dots');
    expect(spec.colors.markings.spots).toBeUndefined();
  });

  it('reads a saved room, dropping what it cannot draw', () => {
    const room = sanitizeRoom({floor: {style: 'lava', color: '#000000'}, wall: {style: 'bricks', color: 'red'},
      decorations: [{id: 'plant', x: 2, y: 0.5, s: 1}, {id: 'ufo', x: 0.5, y: 0.5, s: 1}], bowls: {style: 'gold', food: 0.2, water: 0.9}});
    expect(room.floor.style).toBe('wood');
    expect(room.wall).toEqual({style: 'bricks', color: '#c9705a'});
    expect(room.decorations).toEqual([{id: 'plant', x: 1, y: 0.5, s: 1}]);
    expect(room.bowls.style).toBe('gold');
  });
});
