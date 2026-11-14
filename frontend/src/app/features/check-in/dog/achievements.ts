import {AccessoryId} from './accessories';
import {ToyId} from './toys';
import {BowlStyle, DecorationId, FloorId, WallId} from './room';

export type AchievementKind = 'total' | 'streak';

export type Reward =
  | {type: 'toy'; id: ToyId}
  | {type: 'accessory'; id: AccessoryId}
  | {type: 'floor'; id: FloorId}
  | {type: 'wall'; id: WallId}
  | {type: 'decoration'; id: DecorationId}
  | {type: 'bowls'; id: BowlStyle};

export interface Achievement {
  id: string;
  kind: AchievementKind;
  /** Days needed: in total, or in a row (the best streak ever counts, so a lost streak keeps its rewards). */
  threshold: number;
  rewards: Reward[];
}

const toy = (id: ToyId): Reward => ({type: 'toy', id});
const gear = (id: AccessoryId): Reward => ({type: 'accessory', id});
const floor = (id: FloorId): Reward => ({type: 'floor', id});
const wall = (id: WallId): Reward => ({type: 'wall', id});
const deco = (id: DecorationId): Reward => ({type: 'decoration', id});
const bowls = (id: BowlStyle): Reward => ({type: 'bowls', id});
const total = (threshold: number, ...rewards: Reward[]): Achievement => ({id: `total-${threshold}`, kind: 'total', threshold, rewards});
const streak = (threshold: number, ...rewards: Reward[]): Achievement => ({id: `streak-${threshold}`, kind: 'streak', threshold, rewards});

/**
 * Every reward, from the first check-in to a full year. The backend keeps the same list (generated from this file
 * into backend/src/main/resources/check-in/catalog.json by scripts/check-in-catalog.mjs) and decides what is
 * unlocked; this copy is for drawing and naming the rewards.
 */
export const ACHIEVEMENTS: Achievement[] = [
  total(1, gear('partyHat')),
  total(2, wall('bones')),
  total(3, toy('goldenBone')),
  total(4, floor('grass')),
  total(5, gear('sunglasses')),
  total(7, toy('polyBall')),
  total(10, gear('starBandana')),
  total(12, deco('doghouse')),
  total(15, toy('polyStar')),
  total(20, gear('beanie')),
  total(25, deco('serverRack')),
  total(30, toy('bronzeTrophy')),
  total(40, wall('garden')),
  total(50, gear('headphones'), bowls('steel')),
  total(60, deco('aquarium')),
  total(75, toy('amberGem')),
  total(100, toy('silverTrophy'), deco('trophyCabinet')),
  total(150, deco('fireplace')),
  total(200, gear('wizardHat')),
  total(250, floor('marble')),
  total(300, floor('goldTiles')),
  total(365, toy('goldTrophy'), bowls('gold')),
  streak(2, deco('homelabPoster')),
  streak(3, toy('medal')),
  streak(4, floor('checker')),
  streak(5, gear('roundGlasses')),
  streak(7, toy('goldFrisbee')),
  streak(10, gear('cowboyHat')),
  streak(14, gear('scarf'), deco('neonSign')),
  streak(21, gear('goldChain')),
  streak(30, toy('dogBust'), wall('nightSky')),
  streak(45, wall('serverRoom')),
  streak(60, gear('propellerCap')),
  streak(75, deco('discoBall')),
  streak(100, gear('crown')),
];

export interface Progress {
  totalDays: number;
  longestStreak: number;
}

export function progressOf(achievement: Achievement, progress: Progress): number {
  return achievement.kind === 'total' ? progress.totalDays : progress.longestStreak;
}

/** The achievement that gives a reward, to show what is needed for it. */
export function achievementFor(rewardId: string): Achievement | undefined {
  return ACHIEVEMENTS.find(a => a.rewards.some(r => r.id === rewardId));
}
