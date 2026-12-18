import { CardInstance, CardType, Player, RoomSettings } from './types';

/**
 * Pure Fisher-Yates shuffle returning a new array.
 */
export function shuffleArray<T>(
  items: readonly T[],
  rng: () => number = Math.random
): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Dynamic deck scaling by player count (2-7 standard, flexible up to 10).
 * Excludes Exploding Kitten & Defuse (handled explicitly during deal).
 */
export function getDynamicDeckRecipe(
  playerCount: number,
  enableNope: boolean
): Record<CardType, number> {
  // Scale factor: 2-3 (1x), 4-5 (1.4x), 6-7 (1.8x), 8-10 (2.3x)
  const tier =
    playerCount <= 3 ? 0 : playerCount <= 5 ? 1 : playerCount <= 7 ? 2 : 3;

  const base: Record<CardType, number> = {
    exploding_kitten: 0,
    defuse: 0,
    nope: enableNope ? [4, 5, 6, 8][tier] : 0,
    attack: [3, 4, 5, 7][tier],
    personal_attack: [2, 3, 4, 5][tier],
    skip: [4, 5, 6, 8][tier],
    super_skip: [1, 2, 2, 3][tier],
    favor: [3, 4, 5, 7][tier],
    shuffle: [3, 4, 5, 7][tier],
    see_the_future: [4, 5, 6, 8][tier],
    alter_the_future_now: [2, 3, 4, 5][tier],
    share_the_future: [2, 2, 3, 4][tier],
    bury: [2, 3, 4, 5][tier],
    potluck: [2, 2, 3, 4][tier],
    taco_cat: [4, 4, 5, 7][tier],
    hairy_potato_cat: [4, 4, 5, 7][tier],
    cattermelon: [4, 4, 5, 7][tier],
    beard_cat: [4, 4, 5, 7][tier],
    rainbow_ralphing_cat: [4, 4, 5, 7][tier],
  };

  // Keep total deck size balanced when Nope is disabled
  if (!enableNope) {
    base.skip += 1;
    base.shuffle += 1;
    base.see_the_future += 1;
    base.favor += 1;
    if (tier >= 2) {
      base.attack += 1;
      base.bury += 1;
    }
  }

  return base;
}

/**
 * Deals 7 random base cards + 1 Defuse (= 8 cards/player),
 * then inserts (N - 1) Exploding Kittens + exactly 3 extra Defuse cards into the draw pile.
 */
export function buildAndDealDeck(
  players: Player[],
  settings: RoomSettings,
  rng: () => number = Math.random
): { playersWithHands: Player[]; drawPile: CardInstance[] } {
  const recipe = getDynamicDeckRecipe(players.length, settings.enableNope);
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const baseCards: CardInstance[] = [];
  (Object.keys(recipe) as CardType[]).forEach((type) => {
    const count = recipe[type];
    for (let i = 0; i < count; i++) {
      baseCards.push({ id: nextId('card'), type });
    }
  });

  const shuffledBase = shuffleArray(baseCards, rng);

  let cursor = 0;
  const playersWithHands: Player[] = players.map((p) => {
    const seven = shuffledBase.slice(cursor, cursor + 7);
    cursor += 7;
    const initialDefuse: CardInstance = {
      id: nextId('defuse'),
      type: 'defuse',
    };
    return {
      ...p,
      isAlive: true,
      eliminatedAtTurn: undefined,
      hand: [...seven, initialDefuse],
    };
  });

  const remainingBase = shuffledBase.slice(cursor);

  const kittensCount = Math.max(1, players.length - 1);
  const kittens: CardInstance[] = Array.from({ length: kittensCount }, () => ({
    id: nextId('ek'),
    type: 'exploding_kitten',
  }));

  // Exactly 3 extra Defuse cards added to the draw pile per spec
  const extraDefuses: CardInstance[] = Array.from({ length: 3 }, () => ({
    id: nextId('defuse_extra'),
    type: 'defuse',
  }));

  const drawPile = shuffleArray(
    [...remainingBase, ...kittens, ...extraDefuses],
    rng
  );

  return { playersWithHands, drawPile };
}
