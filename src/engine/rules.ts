import { CARD_CATALOG } from './cardCatalog';
import {
  CardInstance,
  CardType,
  GameState,
  Player,
  PlayIntent,
} from './types';

export function isCatCard(type: CardType): boolean {
  return CARD_CATALOG[type].isCat;
}

export function getAlivePlayers(players: Player[]): Player[] {
  return players.filter((p) => p.isAlive);
}

export function getNextAlivePlayerIndex(
  players: Player[],
  fromIndex: number
): number {
  const total = players.length;
  if (total === 0) return 0;
  for (let offset = 1; offset <= total; offset++) {
    const idx = (fromIndex + offset) % total;
    if (players[idx]?.isAlive) return idx;
  }
  return fromIndex;
}

/**
 * Valid targets for Favor / Combo 2 / Combo 3: alive opponents holding >= 1 card.
 */
export function getValidTargets(state: GameState, actorId: string): Player[] {
  return state.players.filter(
    (p) => p.id !== actorId && p.isAlive && p.hand.length > 0
  );
}

/**
 * Valid targets for Attack: any alive opponent (even with 0 cards on hand).
 */
export function getValidAttackTargets(
  state: GameState,
  actorId: string
): Player[] {
  return state.players.filter((p) => p.id !== actorId && p.isAlive);
}

export interface PlayValidationResult {
  valid: boolean;
  reason?: string;
  intent?: PlayIntent;
}

export function validatePlayCards(
  state: GameState,
  playerId: string,
  cardIds: string[],
  targetId?: string,
  requestedCardType?: CardType
): PlayValidationResult {
  if (state.phase !== 'playing') {
    return {
      valid: false,
      reason: 'Không thể đánh bài ở giai đoạn hiện tại.',
    };
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.isAlive) {
    return { valid: false, reason: 'Người chơi không hợp lệ hoặc đã bị loại.' };
  }

  if (cardIds.length === 0) {
    return { valid: false, reason: 'Chưa chọn lá bài nào.' };
  }

  // Ensure no duplicate card IDs and player owns every selected card
  const uniqueIds = new Set(cardIds);
  if (uniqueIds.size !== cardIds.length) {
    return { valid: false, reason: 'Danh sách lá bài không hợp lệ.' };
  }

  const selectedCards: CardInstance[] = [];
  for (const id of cardIds) {
    const found = player.hand.find((c) => c.id === id);
    if (!found) {
      return { valid: false, reason: 'Bạn không sở hữu lá bài đã chọn.' };
    }
    selectedCards.push(found);
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  const isActorsTurn = currentPlayer?.id === playerId;

  // Every card (including Alter the Future) may ONLY be played on your own turn.
  if (!isActorsTurn) {
    return { valid: false, reason: 'Chưa tới lượt của bạn!' };
  }

  if (selectedCards.length === 1) {
    const card = selectedCards[0];
    if (card.type === 'exploding_kitten') {
      return { valid: false, reason: 'Không thể chủ động đánh Mèo Nổ.' };
    }
    if (card.type === 'defuse') {
      return {
        valid: false,
        reason: 'Gỡ Bom tự động kích hoạt khi bạn rút trúng Mèo Nổ!',
      };
    }
    if (card.type === 'nope') {
      return {
        valid: false,
        reason: 'Lá Nope chỉ dùng để phản đòn khi có người vừa đánh bài.',
      };
    }
    if (isCatCard(card.type)) {
      return {
        valid: false,
        reason: 'Cần chọn 2 hoặc 3 lá Mèo giống nhau để đánh Combo!',
      };
    }

    if (card.type === 'attack') {
      const validTargets = getValidAttackTargets(state, playerId);
      if (validTargets.length === 0) {
        return {
          valid: false,
          reason: 'Không có đối thủ nào còn sống để Tấn Công!',
        };
      }
      if (!targetId || !validTargets.some((t) => t.id === targetId)) {
        return {
          valid: false,
          reason: 'Vui lòng chọn 1 đối thủ còn sống để Tấn Công!',
        };
      }
    }

    if (card.type === 'favor') {
      const validTargets = getValidTargets(state, playerId);
      if (validTargets.length === 0) {
        return {
          valid: false,
          reason: 'Không có đối thủ nào còn bài trên tay để Xin Bài!',
        };
      }
      if (!targetId || !validTargets.some((t) => t.id === targetId)) {
        return {
          valid: false,
          reason: 'Vui lòng chọn 1 đối thủ còn bài làm mục tiêu.',
        };
      }
    }

    return {
      valid: true,
      intent: {
        kind: 'single',
        cardType: card.type,
        cardIds: [...cardIds],
        actorId: playerId,
        targetId:
          card.type === 'favor' || card.type === 'attack'
            ? targetId
            : undefined,
      },
    };
  }

  if (selectedCards.length === 2 || selectedCards.length === 3) {
    const firstType = selectedCards[0].type;
    if (!isCatCard(firstType)) {
      return {
        valid: false,
        reason: 'Chỉ các lá Mèo thường mới đánh được Combo 2 hoặc 3 lá!',
      };
    }
    const allSame = selectedCards.every((c) => c.type === firstType);
    if (!allSame) {
      return {
        valid: false,
        reason: 'Các lá bài trong Combo phải giống hệt nhau!',
      };
    }

    const validTargets = getValidTargets(state, playerId);
    if (validTargets.length === 0) {
      return {
        valid: false,
        reason: 'Không có đối thủ nào còn bài trên tay để cướp!',
      };
    }
    if (!targetId || !validTargets.some((t) => t.id === targetId)) {
      return {
        valid: false,
        reason: 'Vui lòng chọn 1 đối thủ còn bài làm mục tiêu.',
      };
    }

    if (selectedCards.length === 3 && requestedCardType === 'exploding_kitten') {
      return {
        valid: false,
        reason: 'Không thể gọi tên lá Mèo Nổ (Exploding Kitten).',
      };
    }

    return {
      valid: true,
      intent: {
        kind: selectedCards.length === 2 ? 'combo2' : 'combo3',
        cardType: firstType,
        cardIds: [...cardIds],
        actorId: playerId,
        targetId,
        requestedCardType:
          selectedCards.length === 3 ? requestedCardType : undefined,
      },
    };
  }

  return {
    valid: false,
    reason: 'Chỉ có thể đánh 1 lá chức năng hoặc Combo 2–3 lá Mèo giống nhau.',
  };
}

export function canPlayerNope(state: GameState, playerId: string): boolean {
  if (state.phase !== 'nope_window' || !state.pendingAction) return false;
  if (!state.settings.enableNope) return false;
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.isAlive) return false;
  if (state.pendingAction.lastActorId === playerId) return false;
  return player.hand.some((c) => c.type === 'nope');
}

/**
 * Alter the Future may only be played by the CURRENT player during their own turn.
 */
export function canPlayerAlterNow(state: GameState, playerId: string): boolean {
  if (state.phase !== 'playing') return false;
  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) return false;
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.isAlive) return false;
  return player.hand.some((c) => c.type === 'alter_the_future_now');
}
