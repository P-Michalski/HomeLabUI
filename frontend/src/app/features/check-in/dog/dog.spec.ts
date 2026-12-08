import {describe, expect, it} from 'vitest';
import {defaultCompanion, resolveDog, sanitizeCompanion} from './companion';
import {BREEDS} from './breeds';
import {solvePose, restFoot, standingPose} from './pose';
import {DogRig, neutralState, RigMetrics} from './dog-rig';
import {DOG_STYLES} from './styles';
import {Camera, circlePath, hullPath} from './solid';
import {SHOWCASE} from './dog-actor';
import en from '../../../../assets/i18n/en/app';
import pl from '../../../../assets/i18n/pl/app';
import de from '../../../../assets/i18n/de/app';
import fr from '../../../../assets/i18n/fr/app';
import es from '../../../../assets/i18n/es/app';
import it_ from '../../../../assets/i18n/it/app';
import pt from '../../../../assets/i18n/pt/app';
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
    expect(config.toy).toBe('vial');
    expect(config.collar).toBe('#e5484d');
    expect(config.name).toBe('Lui');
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

describe('the dog as one model for every angle', () => {
  it('turns the dog to the viewer: forward goes from across the screen to straight at them', () => {
    const cam = new Camera();
    cam.set(0, 0);
    expect(cam.x([1, 0, 0])).toBeCloseTo(1);
    expect(cam.depth([1, 0, 0])).toBeCloseTo(0);
    cam.set(Math.PI / 2, 0);
    expect(cam.x([1, 0, 0])).toBeCloseTo(0);
    expect(cam.depth([1, 0, 0])).toBeCloseTo(1);
    // Seen from the side, the dog's left is the side nearer the viewer.
    cam.set(0, 0);
    expect(cam.depth([0, 0, 1])).toBeCloseTo(1);
  });

  it('joins two spheres into one outline, or keeps the bigger when it swallows the other', () => {
    expect(hullPath(0, 0, 10, 2, 0, 3)).toBe(circlePath(0, 0, 10));
    expect(hullPath(0, 0, 5, 20, 0, 5)).toContain('A5 5');
  });

  it('draws every breed in every style from every side', () => {
    for (const breed of BREEDS) {
      for (const style of DOG_STYLES) {
        const rig = new DogRig(resolveDog({...defaultCompanion(), breed: breed.id, coat: breed.coats[0].id, gear: {head: 'headphones', eyes: 'sunglasses', neck: 'scarf'}}), style.id);
        const state = solvePose(standingPose(), rig.metrics, neutralState());
        state.jaw = 0.6;
        state.tongue = 0.6;
        for (const yaw of [0, 0.6, Math.PI / 2, 2.4, Math.PI, 4.2, Math.PI * 1.5]) {
          state.yaw = yaw;
          rig.render(state);
          expect(rig.mouthPoint().every(Number.isFinite), `${breed.id} ${style.id} ${yaw}`).toBe(true);
        }
        const broken = [...rig.root.querySelectorAll('*')].filter(node =>
          [...node.attributes].some(attr => attr.value.includes('NaN') || attr.value.includes('undefined')));
        expect(broken.length, `${breed.id} in ${style.id}`).toBe(0);
      }
    }
  }, 60_000);

  it('casts a narrower shadow when it faces the viewer than when it stands side on', () => {
    const rig = new DogRig(resolveDog(defaultCompanion()));
    const state = solvePose(standingPose(), rig.metrics, neutralState());
    state.yaw = 0;
    rig.render(state);
    const side = rig.groundSpan();
    state.yaw = Math.PI / 2;
    rig.render(state);
    expect(rig.groundSpan()).toBeLessThan(side * 0.6);
  });

  it('names every preview animation in every language', () => {
    for (const text of [en, pl, de, fr, es, it_, pt] as unknown as {CHECK_IN: {EDITOR: {ANIM: Record<string, string>}}}[]) {
      for (const item of SHOWCASE) expect(text.CHECK_IN.EDITOR.ANIM[item.id.toUpperCase()], item.id).toBeTruthy();
    }
  });
});

describe('names in every language', () => {
  it('translates every breed, coat, style, accessory, toy and room item', async () => {
    const {LABEL_TRANSLATIONS} = await import('./label-translations');
    const {ACCESSORIES} = await import('./accessories');
    const room = await import('./room');
    const labels = [
      ...BREEDS.flatMap(b => [b.label, ...b.coats.map(c => c.label)]),
      ...DOG_STYLES.flatMap(s => [s.label, s.description]),
      ...ACCESSORIES.map(a => a.label), ...TOYS.map(t => t.label),
      ...[...room.FLOORS, ...room.WALLS, ...room.DECORATIONS, ...room.BOWL_STYLES].map(i => i.label),
    ];
    const missing = labels.filter(l => !LABEL_TRANSLATIONS[l.en]).map(l => l.en);
    expect(missing).toEqual([]);
  });
});

describe('walking on a stage with edges', () => {
  it('reaches the edge of its walking range facing either way, without being held back', async () => {
    const {DogActor} = await import('./dog-actor');
    const rig = new DogRig(resolveDog(defaultCompanion()));
    const dog = new DogActor(rig, {emit: () => undefined}, () => 0.5);
    dog.autoIdle = false;
    dog.scale = 0.7;
    dog.bounds = {left: 0, right: 700, ground: 100, confine: true};
    for (const [from, side] of [[600, 0], [100, 1]] as const) {
      dog.placeAt(from, 100, side ? -1 : 1);
      const goal = dog.walkRange()[side];
      let arrived = false;
      for (let frame = 0; frame < 600 && !arrived; frame++) {
        arrived = dog.moveTo(goal, 100, 230, 1 / 60);
        dog.update(1 / 60);
      }
      expect(arrived, `walking to ${goal}`).toBe(true);
    }
  });
});
