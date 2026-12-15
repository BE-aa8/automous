import type { ItemId } from '../types/game';
import type { IconName } from './PixelIcon';

export const ITEM_INFO: Record<ItemId, { name: string; icon: IconName; description: string; key: string }> = {
  coffee: { name: 'Coffee', icon: 'coffee', description: '+5 seconds on the clock', key: '1' },
  dictionary: { name: 'Dictionary', icon: 'dictionary', description: 'Reveals a letter of a solution', key: '2' },
  bookmark: { name: 'Bookmark', icon: 'bookmark', description: 'Forgives your next mistake', key: '3' },
  nitro: { name: 'Nitro', icon: 'nitro', description: 'Doubles points on your next word', key: '4' },
};
