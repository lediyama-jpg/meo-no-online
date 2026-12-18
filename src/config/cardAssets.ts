import { CardType } from '../engine/types';

export interface CardVisualAsset {
  emoji: string;
  accentEmoji: string;
  taglineVi: string;
  customImageUrl: string;
  imageVariants: string[];
  headerTextColor: string;
  artBgColor: string;
  accentBarColor: string;
}

export const CARD_BACK_IMAGE = '/cards/card_back.webp';

function variants(prefix: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => `/cards/${prefix}_${i + 1}.webp`);
}

export const CARD_VISUAL_ASSETS: Record<CardType, CardVisualAsset> = {
  exploding_kitten: {
    emoji: '💣',
    accentEmoji: '💥',
    taglineVi: 'BÙM! NỔ TUNG!',
    customImageUrl: '/cards/exploding_kitten_1.webp',
    imageVariants: variants('exploding_kitten', 4),
    headerTextColor: '#E63946',
    artBgColor: '#FEE2E2',
    accentBarColor: '#E63946',
  },
  defuse: {
    emoji: '🔧',
    accentEmoji: '🛡️',
    taglineVi: 'CẮT DÂY KỊP LÚC',
    customImageUrl: '/cards/defuse_1.webp',
    imageVariants: variants('defuse', 10),
    headerTextColor: '#15803D',
    artBgColor: '#DCFCE7',
    accentBarColor: '#38B000',
  },
  nope: {
    emoji: '🚫',
    accentEmoji: '✋',
    taglineVi: 'KHÔNG ĐÂU NHÉ!',
    customImageUrl: '/cards/nope_1.webp',
    imageVariants: variants('nope', 4),
    headerTextColor: '#DC2626',
    artBgColor: '#FEE2E2',
    accentBarColor: '#E63946',
  },
  attack: {
    emoji: '⚔️',
    accentEmoji: '🔥',
    taglineVi: 'ĐẨY 2 LƯỢT!',
    customImageUrl: '/cards/attack_1.webp',
    imageVariants: variants('attack', 4),
    headerTextColor: '#EA580C',
    artBgColor: '#FFEDD5',
    accentBarColor: '#F26419',
  },
  personal_attack: {
    emoji: '🧨',
    accentEmoji: '😤',
    taglineVi: 'TỰ NHẬN 3 LƯỢT!',
    customImageUrl: '/cards/personal_attack_1.webp',
    imageVariants: variants('personal_attack', 3),
    headerTextColor: '#D9480F',
    artBgColor: '#FFEDD5',
    accentBarColor: '#D9480F',
  },
  skip: {
    emoji: '⏭️',
    accentEmoji: '💨',
    taglineVi: 'CHUỒN LẸ!',
    customImageUrl: '/cards/skip_1.webp',
    imageVariants: variants('skip', 4),
    headerTextColor: '#0284C7',
    artBgColor: '#E0F2FE',
    accentBarColor: '#0284C7',
  },
  super_skip: {
    emoji: '⚡',
    accentEmoji: '🦅',
    taglineVi: 'XÓA SẠCH LƯỢT!',
    customImageUrl: '/cards/super_skip_1.webp',
    imageVariants: variants('super_skip', 3),
    headerTextColor: '#1D4ED8',
    artBgColor: '#DBEAFE',
    accentBarColor: '#1D4ED8',
  },
  favor: {
    emoji: '🙏',
    accentEmoji: '🎁',
    taglineVi: 'CHO XIN 1 LÁ!',
    customImageUrl: '/cards/favor_1.webp',
    imageVariants: variants('favor', 4),
    headerTextColor: '#374151',
    artBgColor: '#F3F4F6',
    accentBarColor: '#4B5563',
  },
  shuffle: {
    emoji: '🔀',
    accentEmoji: '🌀',
    taglineVi: 'XÀO TUNG BÀI!',
    customImageUrl: '/cards/shuffle_1.webp',
    imageVariants: variants('shuffle', 4),
    headerTextColor: '#92400E',
    artBgColor: '#FEF3C7',
    accentBarColor: '#B45309',
  },
  see_the_future: {
    emoji: '🔮',
    accentEmoji: '👁️',
    taglineVi: 'SOI 3 LÁ ĐỈNH',
    customImageUrl: '/cards/see_the_future_1.webp',
    imageVariants: variants('see_the_future', 4),
    headerTextColor: '#C026D3',
    artBgColor: '#FAE8FF',
    accentBarColor: '#C026D3',
  },
  alter_the_future_now: {
    emoji: '⏳',
    accentEmoji: '⚡',
    taglineVi: 'ĐỔI VẬN NGAY!',
    customImageUrl: '/cards/alter_the_future_now_1.webp',
    imageVariants: variants('alter_the_future_now', 3),
    headerTextColor: '#7C3AED',
    artBgColor: '#EDE9FE',
    accentBarColor: '#7C3AED',
  },
  share_the_future: {
    emoji: '🤝',
    accentEmoji: '🔭',
    taglineVi: 'SOI CÙNG NHAU',
    customImageUrl: '/cards/share_the_future_1.webp',
    imageVariants: variants('share_the_future', 3),
    headerTextColor: '#9333EA',
    artBgColor: '#F3E8FF',
    accentBarColor: '#9333EA',
  },
  bury: {
    emoji: '🕳️',
    accentEmoji: '🪏',
    taglineVi: 'RÚT RỒI CHÔN LẠI',
    customImageUrl: '/cards/bury_1.webp',
    imageVariants: variants('bury', 3),
    headerTextColor: '#0F766E',
    artBgColor: '#CCFBF1',
    accentBarColor: '#2EC4B6',
  },
  potluck: {
    emoji: '🍲',
    accentEmoji: '🥢',
    taglineVi: 'GÓP BÀI CẢ BÀN',
    customImageUrl: '/cards/potluck_1.webp',
    imageVariants: variants('potluck', 3),
    headerTextColor: '#0E7490',
    artBgColor: '#CFFAFE',
    accentBarColor: '#0891B2',
  },
  taco_cat: {
    emoji: '🌮',
    accentEmoji: '🐱',
    taglineVi: 'COMBO 2x / 3x',
    customImageUrl: '/cards/taco_cat_1.webp',
    imageVariants: variants('taco_cat', 3),
    headerTextColor: '#B45309',
    artBgColor: '#FEF9C3',
    accentBarColor: '#FFB732',
  },
  hairy_potato_cat: {
    emoji: '🥔',
    accentEmoji: '🐾',
    taglineVi: 'COMBO 2x / 3x',
    customImageUrl: '/cards/hairy_potato_cat_1.webp',
    imageVariants: variants('hairy_potato_cat', 3),
    headerTextColor: '#A16207',
    artBgColor: '#FEF3C7',
    accentBarColor: '#CA8A04',
  },
  cattermelon: {
    emoji: '🍉',
    accentEmoji: '😸',
    taglineVi: 'COMBO 2x / 3x',
    customImageUrl: '/cards/cattermelon_1.webp',
    imageVariants: variants('cattermelon', 3),
    headerTextColor: '#B45309',
    artBgColor: '#FEF9C3',
    accentBarColor: '#FFB732',
  },
  beard_cat: {
    emoji: '🧔',
    accentEmoji: '😼',
    taglineVi: 'COMBO 2x / 3x',
    customImageUrl: '/cards/beard_cat_1.webp',
    imageVariants: variants('beard_cat', 3),
    headerTextColor: '#9A3412',
    artBgColor: '#FFEDD5',
    accentBarColor: '#D97706',
  },
  rainbow_ralphing_cat: {
    emoji: '🌈',
    accentEmoji: '🤮',
    taglineVi: 'COMBO 2x / 3x',
    customImageUrl: '/cards/rainbow_ralphing_cat_1.webp',
    imageVariants: variants('rainbow_ralphing_cat', 3),
    headerTextColor: '#B45309',
    artBgColor: '#FEF9C3',
    accentBarColor: '#FFB732',
  },
};

/**
 * Deterministically picks a card artwork variant for a given cardId so each
 * copy in hand/discard keeps a consistent unique illustration across frames.
 */
export function getCardImageUrl(type: CardType, cardId?: string): string {
  const list = CARD_VISUAL_ASSETS[type].imageVariants;
  if (!cardId || list.length <= 1) {
    return list[0];
  }
  let hash = 0;
  for (let i = 0; i < cardId.length; i++) {
    hash = (hash * 31 + cardId.charCodeAt(i)) >>> 0;
  }
  return list[hash % list.length];
}

let preloadedOnce = false;

export const DEFAULT_AVATAR = '/avatars/avatar_01.webp';

export const AVATAR_PRESETS: string[] = Array.from(
  { length: 28 },
  (_, i) => `/avatars/avatar_${String(i + 1).padStart(2, '0')}.webp`
);

export function preloadCardImages(): void {
  if (preloadedOnce || typeof Image === 'undefined') return;
  preloadedOnce = true;

  const urls = new Set<string>([CARD_BACK_IMAGE, ...AVATAR_PRESETS]);
  (Object.keys(CARD_VISUAL_ASSETS) as CardType[]).forEach((t) => {
    CARD_VISUAL_ASSETS[t].imageVariants.forEach((u) => urls.add(u));
  });

  urls.forEach((url) => {
    const img = new Image();
    img.src = url;
  });
}

export const QUICK_EMOTES = ['😼', '😱', '💥', '😂', '🔥', '🙏'];

export const QUICK_REACTIONS = [
  'Đừng đánh tui!',
  'Gắt quá!',
  'Cứu với!',
  'Haha!',
  'Chết chắc!',
  'Tới công chuyện!',
];
