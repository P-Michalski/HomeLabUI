import {Reward} from './dog/achievements';
import {findToy} from './dog/toys';
import {findAccessory} from './dog/accessories';
import {labelIn} from './dog/breeds';

/** The name of a reward in the user's language. */
export function rewardLabel(reward: Reward, language: string): string {
  const item = reward.type === 'toy' ? findToy(reward.id) : findAccessory(reward.id);
  return item ? labelIn(item.label, language) : reward.id;
}
