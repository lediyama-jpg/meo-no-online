import { describe, expect, it } from 'vitest';
import { ALL_CARD_TYPES } from '../../engine';
import {
  AVATAR_PRESETS,
  CARD_BACK_IMAGE,
  CARD_VISUAL_ASSETS,
  DEFAULT_AVATAR,
  getCardImageUrl,
} from '../cardAssets';

describe('Card Assets from card-f', () => {
  it('defines valid webp paths for card back and all 19 card types', () => {
    expect(CARD_BACK_IMAGE).toBe('/cards/card_back.webp');
    let totalVariants = 0;

    for (const cardType of ALL_CARD_TYPES) {
      const asset = CARD_VISUAL_ASSETS[cardType];
      expect(asset.imageVariants.length).toBeGreaterThanOrEqual(1);
      for (const url of asset.imageVariants) {
        expect(url).toMatch(/^\/cards\/[a-z0-9_]+\.webp$/);
      }
      totalVariants += asset.imageVariants.length;
    }

    // 61 face variants (5 cat cards use 1 updated image each) + 1 card back = 62 total images
    expect(totalVariants).toBe(61);
  });

  it('deterministically maps cardId across available variants', () => {
    const first = getCardImageUrl('defuse', 'defuse_1');
    const firstAgain = getCardImageUrl('defuse', 'defuse_1');
    expect(first).toBe(firstAgain);

    const seen = new Set<string>();
    for (let i = 1; i <= 30; i++) {
      seen.add(getCardImageUrl('defuse', `card_${i}`));
    }
    expect(seen.size).toBeGreaterThanOrEqual(5);
  });

  it('defines all 28 circular custom avatars matching public/avatars webp files', () => {
    expect(AVATAR_PRESETS).toHaveLength(28);
    expect(AVATAR_PRESETS).toContain(DEFAULT_AVATAR);
    for (const url of AVATAR_PRESETS) {
      expect(url).toMatch(/^\/avatars\/avatar_\d{2}\.webp$/);
    }
  });
});
