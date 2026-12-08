import {Reward} from './dog/achievements';
import {findToy} from './dog/toys';
import {findAccessory} from './dog/accessories';
import {Label, labelIn} from './dog/breeds';
import {BOWL_STYLES, DECORATIONS, FLOORS, WALLS} from './dog/room';

/** The name of a reward in the user's language. */
export function rewardLabel(reward: Reward, language: string): string {
  let label: Label | undefined;
  switch (reward.type) {
    case 'toy': label = findToy(reward.id).label; break;
    case 'accessory': label = findAccessory(reward.id)?.label; break;
    case 'floor': label = FLOORS.find(i => i.id === reward.id)?.label; break;
    case 'wall': label = WALLS.find(i => i.id === reward.id)?.label; break;
    case 'decoration': label = DECORATIONS.find(i => i.id === reward.id)?.label; break;
    case 'bowls': label = BOWL_STYLES.find(i => i.id === reward.id)?.label; break;
  }
  return label ? labelIn(label, language) : reward.id;
}

/** Translation key for what kind of reward it is. */
export function rewardKind(reward: Reward): string {
  return `APP.CHECK_IN.UNLOCK.KIND_${reward.type.toUpperCase()}`;
}
