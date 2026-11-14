import {AccessoryId} from './accessories';
import {ToyId} from './toys';

export type AchievementKind = 'total' | 'streak';

export type Reward = {type: 'toy'; id: ToyId} | {type: 'accessory'; id: AccessoryId};

export interface Achievement {
  id: string;
  kind: AchievementKind;
  /** Days needed: in total, or in a row (the best streak ever counts, so a lost streak keeps its rewards). */
  threshold: number;
  reward: Reward;
}

const total = (threshold: number, reward: Reward): Achievement => ({id: `total-${threshold}`, kind: 'total', threshold, reward});
const streak = (threshold: number, reward: Reward): Achievement => ({id: `streak-${threshold}`, kind: 'streak', threshold, reward});
const toy = (id: ToyId): Reward => ({type: 'toy', id});
const gear = (id: AccessoryId): Reward => ({type: 'accessory', id});

/** Every reward, from the first check-in to a full year. */
export const ACHIEVEMENTS: Achievement[] = [
  total(1, gear('partyHat')),
  total(3, toy('goldenBone')),
  total(5, gear('sunglasses')),
  total(7, toy('polyBall')),
  total(10, gear('starBandana')),
  total(15, toy('polyStar')),
  total(20, gear('beanie')),
  total(30, toy('bronzeTrophy')),
  total(50, gear('headphones')),
  total(75, toy('amberGem')),
  total(100, toy('silverTrophy')),
  total(200, gear('wizardHat')),
  total(365, toy('goldTrophy')),
  streak(3, toy('medal')),
  streak(5, gear('roundGlasses')),
  streak(7, toy('goldFrisbee')),
  streak(10, gear('cowboyHat')),
  streak(14, gear('scarf')),
  streak(21, gear('goldChain')),
  streak(30, toy('dogBust')),
  streak(60, gear('propellerCap')),
  streak(100, gear('crown')),
];

export interface Progress {
  totalDays: number;
  longestStreak: number;
}

export function progressOf(achievement: Achievement, progress: Progress): number {
  return achievement.kind === 'total' ? progress.totalDays : progress.longestStreak;
}

export function isUnlocked(achievement: Achievement, progress: Progress): boolean {
  return progressOf(achievement, progress) >= achievement.threshold;
}

/** The ids of toys and accessories the user has earned. */
export function unlockedRewards(progress: Progress): Set<string> {
  return new Set(ACHIEVEMENTS.filter(a => isUnlocked(a, progress)).map(a => a.reward.id));
}

/** The achievement that gives a reward, to show what is needed for it. */
export function achievementFor(rewardId: string): Achievement | undefined {
  return ACHIEVEMENTS.find(a => a.reward.id === rewardId);
}
