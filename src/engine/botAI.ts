import { CAT_CARD_TYPES } from './cardCatalog';
import {
  canPlayerAlterNow,
  canPlayerNope,
  getAlivePlayers,
  getNextAlivePlayerIndex,
  getValidTargets,
} from './rules';
import { CardInstance, CardType, GameAction, GameState } from './types';

function findCardByType(
  hand: CardInstance[],
  type: CardType
): CardInstance | undefined {
  return hand.find((c) => c.type === type);
}

function findMatchingCats(
  hand: CardInstance[],
  minCount: number
): CardInstance[] | null {
  for (const catType of CAT_CARD_TYPES) {
    const matches = hand.filter((c) => c.type === catType);
    if (matches.length >= minCount) {
      return matches.slice(0, minCount);
    }
  }
  return null;
}

function pickBestTarget(
  state: GameState,
  botId: string,
  rng: () => number
) {
  const valid = getValidTargets(state, botId);
  if (valid.length === 0) return null;
  // Prefer targeting opponent with most cards (or random among top)
  const sorted = [...valid].sort((a, b) => b.hand.length - a.hand.length);
  if (sorted.length > 1 && rng() < 0.35) {
    return sorted[Math.floor(rng() * sorted.length)];
  }
  return sorted[0];
}

function pickLowestValueCard(hand: CardInstance[]): CardInstance {
  const priority: CardType[] = [
    'taco_cat',
    'hairy_potato_cat',
    'cattermelon',
    'beard_cat',
    'rainbow_ralphing_cat',
    'potluck',
    'shuffle',
    'see_the_future',
    'favor',
    'bury',
    'share_the_future',
    'skip',
    'personal_attack',
    'alter_the_future_now',
    'attack',
    'super_skip',
    'nope',
    'defuse',
  ];

  // Prefer giving single cat cards (don't break a pair if avoidable)
  const counts = new Map<CardType, number>();
  hand.forEach((c) => counts.set(c.type, (counts.get(c.type) ?? 0) + 1));

  for (const pType of priority) {
    const candidates = hand.filter((c) => c.type === pType);
    if (candidates.length > 0) {
      if (CAT_CARD_TYPES.includes(pType) && candidates.length >= 2) {
        continue;
      }
      return candidates[0];
    }
  }

  for (const pType of priority) {
    const found = hand.find((c) => c.type === pType);
    if (found) return found;
  }

  return hand[0];
}

/**
 * Decides the next action for a Bot on its turn using ONLY legitimate public info
 * plus the bot's own private peek knowledge (`state.privateKnowledge[botId]`).
 */
export function decideBotTurnAction(
  state: GameState,
  botId: string,
  rng: () => number = Math.random,
  actionsPlayedThisTurn = 0
): GameAction {
  const bot = state.players.find((p) => p.id === botId);
  if (!bot || !bot.isAlive) {
    return { type: 'DRAW_CARD', playerId: botId };
  }

  // Prevent infinite action loops within a single turn
  if (actionsPlayedThisTurn >= 3) {
    return { type: 'DRAW_CARD', playerId: botId };
  }

  const knownTop = state.privateKnowledge[botId]?.knownTopCards;
  const topKnownIsBomb = knownTop?.[0] === 'exploding_kitten';
  const topKnownSafe = Boolean(
    knownTop && knownTop.length > 0 && knownTop[0] !== 'exploding_kitten'
  );

  const aliveCount = getAlivePlayers(state.players).length;
  const ekCount = Math.max(1, aliveCount - 1);
  const dangerRatio =
    state.drawPile.length > 0 ? ekCount / state.drawPile.length : 0;
  const hasDefuse = bot.hand.some((c) => c.type === 'defuse');

  // If bot KNOWS top card is safe, maybe still steal/mess with others occasionally, else draw!
  if (topKnownSafe && state.turnsRemaining === 1) {
    const combo3 = findMatchingCats(bot.hand, 3);
    const target = pickBestTarget(state, botId, rng);
    if (combo3 && target && rng() < 0.55) {
      return {
        type: 'PLAY_CARDS',
        playerId: botId,
        cardIds: combo3.map((c) => c.id),
        targetId: target.id,
        requestedCardType: hasDefuse ? 'attack' : 'defuse',
      };
    }
    return { type: 'DRAW_CARD', playerId: botId };
  }

  // High urgency: top card is KNOWN Exploding Kitten OR stacked attacks >= 2 OR high danger without Defuse
  const highDanger =
    topKnownIsBomb ||
    state.turnsRemaining >= 2 ||
    (!hasDefuse && dangerRatio >= 0.25);

  if (highDanger) {
    if (state.turnsRemaining >= 2) {
      const superSkip = findCardByType(bot.hand, 'super_skip');
      if (superSkip) {
        return {
          type: 'PLAY_CARDS',
          playerId: botId,
          cardIds: [superSkip.id],
        };
      }
    }

    const attack = findCardByType(bot.hand, 'attack');
    if (attack && (topKnownIsBomb || state.turnsRemaining >= 2 || rng() < 0.65)) {
      return { type: 'PLAY_CARDS', playerId: botId, cardIds: [attack.id] };
    }

    const skip = findCardByType(bot.hand, 'skip');
    if (skip && (topKnownIsBomb || state.turnsRemaining >= 2 || rng() < 0.6)) {
      return { type: 'PLAY_CARDS', playerId: botId, cardIds: [skip.id] };
    }

    const bury = findCardByType(bot.hand, 'bury');
    if (bury && (topKnownIsBomb || rng() < 0.55)) {
      return { type: 'PLAY_CARDS', playerId: botId, cardIds: [bury.id] };
    }

    if (topKnownIsBomb) {
      const alter = findCardByType(bot.hand, 'alter_the_future_now');
      if (alter) {
        return { type: 'PLAY_CARDS', playerId: botId, cardIds: [alter.id] };
      }
      const shuffle = findCardByType(bot.hand, 'shuffle');
      if (shuffle) {
        return { type: 'PLAY_CARDS', playerId: botId, cardIds: [shuffle.id] };
      }
      const superSkip = findCardByType(bot.hand, 'super_skip');
      if (superSkip) {
        return {
          type: 'PLAY_CARDS',
          playerId: botId,
          cardIds: [superSkip.id],
        };
      }
    }
  }

  // Proactive utility plays when not already saturated
  if (actionsPlayedThisTurn < 2) {
    // 1. Combo 3 cats
    const combo3 = findMatchingCats(bot.hand, 3);
    const target3 = pickBestTarget(state, botId, rng);
    if (combo3 && target3 && rng() < 0.75) {
      const wishList: CardType[] = hasDefuse
        ? ['attack', 'skip', 'nope', 'defuse']
        : ['defuse', 'attack', 'super_skip', 'nope'];
      return {
        type: 'PLAY_CARDS',
        playerId: botId,
        cardIds: combo3.map((c) => c.id),
        targetId: target3.id,
        requestedCardType: wishList[Math.floor(rng() * wishList.length)],
      };
    }

    // 2. Combo 2 cats
    const combo2 = findMatchingCats(bot.hand, 2);
    const target2 = pickBestTarget(state, botId, rng);
    if (combo2 && target2 && rng() < 0.6) {
      return {
        type: 'PLAY_CARDS',
        playerId: botId,
        cardIds: combo2.map((c) => c.id),
        targetId: target2.id,
      };
    }

    // 3. Favor
    const favor = findCardByType(bot.hand, 'favor');
    const favorTarget = pickBestTarget(state, botId, rng);
    if (favor && favorTarget && rng() < 0.5) {
      return {
        type: 'PLAY_CARDS',
        playerId: botId,
        cardIds: [favor.id],
        targetId: favorTarget.id,
      };
    }

    // 4. See / Share the future if bot doesn't know top cards yet
    if (!knownTop && state.drawPile.length >= 2) {
      const see = findCardByType(bot.hand, 'see_the_future');
      if (see && rng() < 0.55) {
        return { type: 'PLAY_CARDS', playerId: botId, cardIds: [see.id] };
      }
      const share = findCardByType(bot.hand, 'share_the_future');
      if (share && rng() < 0.35) {
        return { type: 'PLAY_CARDS', playerId: botId, cardIds: [share.id] };
      }
    }

    // 5. Potluck if bot has extra cards
    const potluck = findCardByType(bot.hand, 'potluck');
    if (potluck && bot.hand.length >= 5 && rng() < 0.35) {
      return { type: 'PLAY_CARDS', playerId: botId, cardIds: [potluck.id] };
    }

    // 6. Personal attack only if bot also holds an escape (Attack or Super Skip)
    const personal = findCardByType(bot.hand, 'personal_attack');
    const hasEscape = bot.hand.some(
      (c) => c.type === 'attack' || c.type === 'super_skip'
    );
    if (personal && hasEscape && rng() < 0.28) {
      return { type: 'PLAY_CARDS', playerId: botId, cardIds: [personal.id] };
    }
  }

  // Fallback: Draw card
  return { type: 'DRAW_CARD', playerId: botId };
}

/**
 * Decides if a Bot wants to Nope or Pass during `nope_window`.
 */
export function decideBotNope(
  state: GameState,
  botId: string,
  rng: () => number = Math.random
): GameAction | null {
  if (state.phase !== 'nope_window' || !state.pendingAction) return null;
  if (state.pendingAction.passedPlayerIds.includes(botId)) return null;

  const bot = state.players.find((p) => p.id === botId);
  if (!bot || !bot.isAlive) return null;

  if (!canPlayerNope(state, botId)) {
    return { type: 'PASS_NOPE', playerId: botId };
  }

  const nopeCard = findCardByType(bot.hand, 'nope');
  if (!nopeCard) return { type: 'PASS_NOPE', playerId: botId };

  const { intent, nopeCount } = state.pendingAction;
  const isCurrentlyCancelled = nopeCount % 2 === 1;

  // Determine if bot wants to flip the current state
  const isBotOriginalActor = intent.actorId === botId;
  const isBotTargeted = intent.targetId === botId;
  const currentIdx = state.players.findIndex((p) => p.id === intent.actorId);
  const nextAliveIdx = getNextAlivePlayerIndex(state.players, currentIdx);
  const isBotNextInLine = state.players[nextAliveIdx]?.id === botId;

  let shouldNope = false;

  if (isCurrentlyCancelled) {
    // Action is currently cancelled; only counter-Nope (Yup!) if bot WAS the actor of a high-value play
    if (
      isBotOriginalActor &&
      (intent.cardType === 'attack' ||
        intent.cardType === 'super_skip' ||
        intent.kind === 'combo3')
    ) {
      shouldNope = rng() < 0.65;
    }
  } else {
    // Action is currently active; Nope if it hurts the bot
    if (isBotTargeted) {
      shouldNope =
        intent.kind === 'combo3'
          ? rng() < 0.85
          : intent.kind === 'combo2'
            ? rng() < 0.6
            : rng() < 0.45;
    } else if (intent.cardType === 'attack' && isBotNextInLine) {
      shouldNope = rng() < 0.7;
    } else if (
      (intent.cardType === 'super_skip' || intent.kind === 'combo3') &&
      rng() < 0.25
    ) {
      shouldNope = true;
    }
  }

  if (shouldNope) {
    return {
      type: 'PLAY_NOPE',
      playerId: botId,
      cardId: nopeCard.id,
      expectedNopeCount: nopeCount,
    };
  }

  return { type: 'PASS_NOPE', playerId: botId };
}

/**
 * Occasional smart out-of-turn Alter the Future NOW interrupt by bots.
 */
export function decideBotAlterInterrupt(
  state: GameState,
  botId: string,
  rng: () => number = Math.random
): GameAction | null {
  if (!canPlayerAlterNow(state, botId)) return null;
  const current = state.players[state.currentPlayerIndex];
  if (!current || current.id === botId) return null;
  if (state.drawPile.length > 7) return null;

  const bot = state.players.find((p) => p.id === botId);
  const alterCard = bot ? findCardByType(bot.hand, 'alter_the_future_now') : undefined;
  if (!alterCard) return null;

  if (rng() < 0.18) {
    return {
      type: 'PLAY_CARDS',
      playerId: botId,
      cardIds: [alterCard.id],
    };
  }
  return null;
}

/**
 * Resolves any active modal state awaiting a Bot's decision.
 */
export function decideBotModalAction(
  state: GameState,
  botId: string,
  rng: () => number = Math.random
): GameAction | null {
  const res = state.resolution;
  if (!res) return null;

  switch (res.type) {
    case 'defuse': {
      if (res.playerId !== botId) return null;
      const maxPos = state.drawPile.length;
      const aliveCount = getAlivePlayers(state.players).length;
      // If few players or feeling spicy, put EK on top or 2nd slot to trap next player!
      let pos: number;
      const roll = rng();
      if (aliveCount <= 3 && roll < 0.65) {
        pos = roll < 0.45 ? 0 : Math.min(1, maxPos);
      } else if (roll < 0.35) {
        pos = 0;
      } else if (roll < 0.6) {
        pos = Math.min(1, maxPos);
      } else {
        pos = Math.floor(rng() * (maxPos + 1));
      }
      return { type: 'CONFIRM_INSERT_CARD', playerId: botId, position: pos };
    }

    case 'bury': {
      if (res.playerId !== botId) return null;
      const maxPos = state.drawPile.length;
      // If bot drew an Exploding Kitten with Bury, put it on top to trap next player (unless bot still has another turn!)
      if (res.drawnCard.type === 'exploding_kitten') {
        const pos =
          state.turnsRemaining > 1
            ? maxPos
            : rng() < 0.7
              ? 0
              : Math.min(1, maxPos);
        return { type: 'CONFIRM_INSERT_CARD', playerId: botId, position: pos };
      }
      // Safe card: put back near top if bot has more turns, else random/deep
      const pos =
        state.turnsRemaining > 1 ? 0 : Math.floor(rng() * (maxPos + 1));
      return { type: 'CONFIRM_INSERT_CARD', playerId: botId, position: pos };
    }

    case 'see_future': {
      if (res.playerId !== botId) return null;
      return { type: 'CONFIRM_SEE_FUTURE', playerId: botId };
    }

    case 'alter_future': {
      if (res.playerId !== botId) return null;
      const currentPlayer = state.players[state.currentPlayerIndex];
      const isBotsTurn = currentPlayer?.id === botId;
      // If it's bot's turn, move non-EK cards to front; if opponent's turn, move EK to front!
      const sorted = [...res.cards].sort((a, b) => {
        const aIsEk = a.type === 'exploding_kitten' ? 1 : 0;
        const bIsEk = b.type === 'exploding_kitten' ? 1 : 0;
        return isBotsTurn ? aIsEk - bIsEk : bIsEk - aIsEk;
      });
      return {
        type: 'CONFIRM_ALTER_FUTURE',
        playerId: botId,
        orderedCardIds: sorted.map((c) => c.id),
      };
    }

    case 'share_future': {
      if (res.step === 'arrange' && res.actorId === botId) {
        // Put safe cards first or EK 2nd so next player sees safe card or EK trap
        const sorted = [...res.cards].sort((a, b) => {
          const aIsEk = a.type === 'exploding_kitten' ? 1 : 0;
          const bIsEk = b.type === 'exploding_kitten' ? 1 : 0;
          return bIsEk - aIsEk;
        });
        return {
          type: 'CONFIRM_SHARE_FUTURE_ARRANGE',
          playerId: botId,
          orderedCardIds: sorted.map((c) => c.id),
        };
      }
      if (res.step === 'reveal_to_next' && res.nextPlayerId === botId) {
        return { type: 'CONFIRM_SHARE_FUTURE_VIEW', playerId: botId };
      }
      return null;
    }

    case 'favor': {
      if (res.targetId !== botId) return null;
      const bot = state.players.find((p) => p.id === botId);
      if (!bot || bot.hand.length === 0) return null;
      const pick = pickLowestValueCard(bot.hand);
      return { type: 'CONFIRM_GIVE_CARD', playerId: botId, cardId: pick.id };
    }

    case 'potluck': {
      if (res.queue[0] !== botId) return null;
      const bot = state.players.find((p) => p.id === botId);
      if (!bot || bot.hand.length === 0) return null;
      const pick = pickLowestValueCard(bot.hand);
      return { type: 'CONFIRM_GIVE_CARD', playerId: botId, cardId: pick.id };
    }

    case 'combo2_steal': {
      if (res.actorId !== botId) return null;
      const cardIndex = Math.floor(rng() * Math.max(1, res.targetCardCount));
      return { type: 'CONFIRM_STEAL_CARD', playerId: botId, cardIndex };
    }

    case 'combo3_name': {
      if (res.actorId !== botId) return null;
      const bot = state.players.find((p) => p.id === botId);
      const hasDefuse = bot?.hand.some((c) => c.type === 'defuse') ?? false;
      const wishList: CardType[] = hasDefuse
        ? ['attack', 'skip', 'nope', 'defuse']
        : ['defuse', 'attack', 'super_skip', 'nope'];
      const requestedCardType = wishList[Math.floor(rng() * wishList.length)];
      return { type: 'CONFIRM_NAME_CARD', playerId: botId, requestedCardType };
    }
  }
}
