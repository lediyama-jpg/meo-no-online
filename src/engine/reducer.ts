import { CARD_CATALOG } from './cardCatalog';
import { buildAndDealDeck, shuffleArray } from './deckBuilder';
import {
  canPlayerNope,
  getAlivePlayers,
  getNextAlivePlayerIndex,
  validatePlayCards,
} from './rules';
import {
  CardInstance,
  CardType,
  GameAction,
  GameEvent,
  GameState,
  LogEntry,
  Player,
  PlayIntent,
  PrivatePlayerKnowledge,
  RoomSettings,
} from './types';

export const DEFAULT_HOST_AVATAR = '/avatars/avatar_01.webp';

export const DEFAULT_BOT_PRESETS: Array<{ name: string; avatar: string }> = [
  { name: 'Mèo Mướp', avatar: '/avatars/avatar_08.webp' },
  { name: 'Mèo Béo', avatar: '/avatars/avatar_14.webp' },
  { name: 'Mèo Ninja', avatar: '/avatars/avatar_12.webp' },
  { name: 'Mèo Đen', avatar: '/avatars/avatar_07.webp' },
  { name: 'Mèo Quý Tộc', avatar: '/avatars/avatar_26.webp' },
  { name: 'Mèo Ngáo', avatar: '/avatars/avatar_13.webp' },
  { name: 'Mèo Hải Tặc', avatar: '/avatars/avatar_20.webp' },
  { name: 'Mèo Robot', avatar: '/avatars/avatar_11.webp' },
  { name: 'Mèo Cà Phê', avatar: '/avatars/avatar_22.webp' },
];

const EXTRA_BOT_AVATARS: string[] = Array.from(
  { length: 28 },
  (_, i) => `/avatars/avatar_${String(i + 1).padStart(2, '0')}.webp`
);

function formatPlayerTag(
  player?: Pick<Player, 'name' | 'avatar'> | null
): string {
  if (!player) return 'Ai đó';
  if (
    !player.avatar ||
    player.avatar.startsWith('/') ||
    player.avatar.startsWith('http')
  ) {
    return player.name;
  }
  return `${player.avatar} ${player.name}`;
}

export const DEFAULT_SETTINGS: RoomSettings = {
  enableNope: true,
  turnTimeSeconds: 30,
  maxPlayers: 7,
  nopeWindowMs: 4500,
};

export function generateRoomCode(rng: () => number = Math.random): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(rng() * chars.length)];
  }
  return code;
}

export function createInitialState(
  hostName = '',
  hostAvatar = DEFAULT_HOST_AVATAR,
  now = Date.now(),
  rng: () => number = Math.random,
  hostId = 'human_1'
): GameState {
  const host: Player = {
    id: hostId,
    name: hostName.trim().slice(0, 18),
    avatar: hostAvatar,
    isBot: false,
    isHost: true,
    isAlive: true,
    isConnected: true,
    hand: [],
  };

  return {
    roomCode: generateRoomCode(rng),
    phase: 'lobby',
    settings: { ...DEFAULT_SETTINGS },
    players: [host],
    drawPile: [],
    discardPile: [],
    currentPlayerIndex: 0,
    turnsRemaining: 1,
    pendingAction: null,
    resolution: null,
    winnerId: null,
    logs: [],
    lastEvent: null,
    turnStartedAt: now,
    stats: {
      turnsPlayed: 0,
      totalNopes: 0,
      totalDefuses: 0,
      totalExplosions: 0,
    },
    privateKnowledge: {},
    eventSeq: 0,
    lastDiscardActorId: null,
  };
}

function appendLog(
  logs: LogEntry[],
  message: string,
  tone: LogEntry['tone'],
  timestamp: number,
  seq: number
): LogEntry[] {
  const entry: LogEntry = {
    id: `log_${timestamp}_${seq}_${logs.length}`,
    timestamp,
    message,
    tone,
  };
  const next = [...logs, entry];
  return next.length > 60 ? next.slice(next.length - 60) : next;
}

function emitEvent(
  state: GameState,
  event: Omit<GameEvent, 'seq'>
): { lastEvent: GameEvent; eventSeq: number } {
  const nextSeq = state.eventSeq + 1;
  return {
    lastEvent: { ...event, seq: nextSeq },
    eventSeq: nextSeq,
  };
}

function invalidateTopKnowledge(
  preservePlayerId?: string,
  preserveTopCards?: CardType[]
): Record<string, PrivatePlayerKnowledge> {
  if (!preservePlayerId || !preserveTopCards) {
    return {};
  }
  return {
    [preservePlayerId]: { knownTopCards: preserveTopCards },
  };
}

function shiftTopKnowledge(
  knowledge: Record<string, PrivatePlayerKnowledge>
): Record<string, PrivatePlayerKnowledge> {
  const next: Record<string, PrivatePlayerKnowledge> = {};
  for (const [pid, k] of Object.entries(knowledge)) {
    if (k.knownTopCards && k.knownTopCards.length > 1) {
      next[pid] = { knownTopCards: k.knownTopCards.slice(1) };
    }
  }
  return next;
}

function advanceTurn(state: GameState, now: number): GameState {
  const remaining = state.turnsRemaining - 1;
  if (remaining > 0) {
    return {
      ...state,
      phase: 'playing',
      turnsRemaining: remaining,
      resolution: null,
      pendingAction: null,
      turnStartedAt: now,
    };
  }
  const nextIndex = getNextAlivePlayerIndex(
    state.players,
    state.currentPlayerIndex
  );
  return {
    ...state,
    phase: 'playing',
    currentPlayerIndex: nextIndex,
    turnsRemaining: 1,
    resolution: null,
    pendingAction: null,
    turnStartedAt: now,
  };
}

function checkWinner(state: GameState, now: number): GameState {
  const alive = getAlivePlayers(state.players);
  if (alive.length === 1) {
    const winner = alive[0];
    const ev = emitEvent(state, {
      type: 'victory',
      actorId: winner.id,
      detail: winner.name,
    });
    return {
      ...state,
      phase: 'game_over',
      winnerId: winner.id,
      pendingAction: null,
      resolution: null,
      ...ev,
      logs: appendLog(
        state.logs,
        `🏆 ${formatPlayerTag(winner)} là người sống sót cuối cùng và GIÀNH CHIẾN THẮNG!`,
        'success',
        now,
        ev.eventSeq
      ),
    };
  }
  return state;
}

function describeIntentVi(state: GameState, intent: PlayIntent): string {
  const actor = state.players.find((p) => p.id === intent.actorId);
  const actorLabel = actor ? formatPlayerTag(actor) : 'Ai đó';
  const target = intent.targetId
    ? state.players.find((p) => p.id === intent.targetId)
    : undefined;
  const targetLabel = target ? formatPlayerTag(target) : '';
  const meta = CARD_CATALOG[intent.cardType];

  if (intent.kind === 'combo2') {
    return `${actorLabel} đánh Combo 2x ${meta.nameVi} nhắm vào ${targetLabel}`;
  }
  if (intent.kind === 'combo3') {
    if (intent.requestedCardType) {
      const reqName = CARD_CATALOG[intent.requestedCardType].nameVi;
      return `${actorLabel} đánh Combo 3x ${meta.nameVi} đòi "${reqName}" từ ${targetLabel}`;
    }
    return `${actorLabel} đánh Combo 3x ${meta.nameVi} nhắm vào ${targetLabel}`;
  }
  if (intent.cardType === 'attack' && target) {
    return `${actorLabel} Tấn Công (2x) nhắm vào ${targetLabel}`;
  }
  if (intent.cardType === 'favor') {
    return `${actorLabel} dùng ${meta.nameVi} lên ${targetLabel}`;
  }
  return `${actorLabel} đánh ${meta.nameVi}`;
}

function resolveCombo3Steal(
  state: GameState,
  actorId: string,
  targetId: string,
  requestedCardType: CardType,
  now: number
): GameState {
  const actorIndex = state.players.findIndex((p) => p.id === actorId);
  const targetIdx = state.players.findIndex((p) => p.id === targetId);
  const actor = state.players[actorIndex];
  const target = state.players[targetIdx];

  if (!actor || !target || !target.isAlive) {
    return { ...state, phase: 'playing', resolution: null, turnStartedAt: now };
  }

  const foundIdx = target.hand.findIndex((c) => c.type === requestedCardType);
  const reqMeta = CARD_CATALOG[requestedCardType];

  if (foundIdx === -1) {
    return {
      ...state,
      phase: 'playing',
      resolution: null,
      turnStartedAt: now,
      logs: appendLog(
        state.logs,
        `💨 ${formatPlayerTag(actor)} đòi "${reqMeta.nameVi}" từ ${target.name} nhưng đối thủ KHÔNG có!`,
        'info',
        now,
        state.eventSeq
      ),
    };
  }

  const stolenCard = target.hand[foundIdx];
  const updatedPlayers = state.players.map((p, idx) => {
    if (idx === targetIdx) {
      return { ...p, hand: p.hand.filter((_, i) => i !== foundIdx) };
    }
    if (idx === actorIndex) {
      return { ...p, hand: [...p.hand, stolenCard] };
    }
    return p;
  });

  const ev = emitEvent(state, {
    type: 'stolen',
    actorId: actor.id,
    targetId: target.id,
    detail: reqMeta.nameVi,
  });

  return {
    ...state,
    phase: 'playing',
    players: updatedPlayers,
    resolution: null,
    turnStartedAt: now,
    ...ev,
    logs: appendLog(
      state.logs,
      `🎯 ${formatPlayerTag(actor)} lấy thành công "${reqMeta.nameVi}" từ ${formatPlayerTag(target)}!`,
      'special',
      now,
      ev.eventSeq
    ),
  };
}

function executeIntent(
  state: GameState,
  intent: PlayIntent,
  now: number,
  rng: () => number
): GameState {
  const actorIndex = state.players.findIndex((p) => p.id === intent.actorId);
  const actor = state.players[actorIndex];
  if (!actor) return state;

  // Combo 2: Open target's face-down hand fan so actor picks by position (0..n-1)
  if (intent.kind === 'combo2') {
    const targetIdx = state.players.findIndex((p) => p.id === intent.targetId);
    const target = state.players[targetIdx];
    if (!target || !target.isAlive || target.hand.length === 0) {
      return {
        ...state,
        phase: 'playing',
        turnStartedAt: now,
        logs: appendLog(
          state.logs,
          `⚠️ ${target?.name ?? 'Mục tiêu'} không còn bài để cướp!`,
          'info',
          now,
          state.eventSeq
        ),
      };
    }

    return {
      ...state,
      phase: 'resolving_combo2_steal',
      resolution: {
        type: 'combo2_steal',
        actorId: actor.id,
        targetId: target.id,
        targetCardCount: target.hand.length,
      },
      turnStartedAt: now,
      logs: appendLog(
        state.logs,
        `🐾 ${formatPlayerTag(actor)} xòe bài của ${formatPlayerTag(target)} để chọn rút 1 lá bí mật...`,
        'special',
        now,
        state.eventSeq
      ),
    };
  }

  // Combo 3: Named card steal (interactive naming after Nope window when omitted)
  if (intent.kind === 'combo3') {
    const targetIdx = state.players.findIndex((p) => p.id === intent.targetId);
    const target = state.players[targetIdx];
    if (!target || !target.isAlive || target.hand.length === 0) {
      return {
        ...state,
        phase: 'playing',
        turnStartedAt: now,
        logs: appendLog(
          state.logs,
          `⚠️ ${target?.name ?? 'Mục tiêu'} không còn bài để đòi!`,
          'info',
          now,
          state.eventSeq
        ),
      };
    }

    if (!intent.requestedCardType) {
      return {
        ...state,
        phase: 'resolving_combo3_name',
        resolution: {
          type: 'combo3_name',
          actorId: actor.id,
          targetId: target.id,
        },
        turnStartedAt: now,
        logs: appendLog(
          state.logs,
          `🎯 ${formatPlayerTag(actor)} đang gọi tên lá bài muốn đòi từ ${formatPlayerTag(target)}...`,
          'special',
          now,
          state.eventSeq
        ),
      };
    }

    return resolveCombo3Steal(
      state,
      actor.id,
      target.id,
      intent.requestedCardType,
      now
    );
  }

  // Single Action Cards
  switch (intent.cardType) {
    case 'attack': {
      const stackedTurns =
        state.turnsRemaining > 1 ? state.turnsRemaining + 2 : 2;
      let targetIdx = intent.targetId
        ? state.players.findIndex(
            (p) => p.id === intent.targetId && p.id !== actor.id && p.isAlive
          )
        : -1;
      if (targetIdx === -1) {
        targetIdx = getNextAlivePlayerIndex(
          state.players,
          state.currentPlayerIndex
        );
      }
      const targetPlayer = state.players[targetIdx];
      return {
        ...state,
        phase: 'playing',
        currentPlayerIndex: targetIdx,
        turnsRemaining: stackedTurns,
        turnStartedAt: now,
        logs: appendLog(
          state.logs,
          `⚔️ ${formatPlayerTag(actor)} Tấn Công! ${formatPlayerTag(targetPlayer)} phải đi ${stackedTurns} lượt liên tiếp!`,
          'danger',
          now,
          state.eventSeq
        ),
      };
    }

    case 'personal_attack': {
      const stackedTurns =
        state.turnsRemaining > 1 ? state.turnsRemaining + 3 : 3;
      return {
        ...state,
        phase: 'playing',
        turnsRemaining: stackedTurns,
        turnStartedAt: now,
        logs: appendLog(
          state.logs,
          `🔥 ${formatPlayerTag(actor)} Tự Tấn Công bản thân — phải đi ${stackedTurns} lượt liên tiếp!`,
          'danger',
          now,
          state.eventSeq
        ),
      };
    }

    case 'skip': {
      const nextState = advanceTurn(state, now);
      return {
        ...nextState,
        logs: appendLog(
          state.logs,
          `⏭️ ${formatPlayerTag(actor)} dùng Bỏ Lượt (Skip).`,
          'info',
          now,
          state.eventSeq
        ),
      };
    }

    case 'super_skip': {
      const nextIdx = getNextAlivePlayerIndex(
        state.players,
        state.currentPlayerIndex
      );
      return {
        ...state,
        phase: 'playing',
        currentPlayerIndex: nextIdx,
        turnsRemaining: 1,
        turnStartedAt: now,
        logs: appendLog(
          state.logs,
          `🛡️ ${formatPlayerTag(actor)} dùng Bỏ Lượt Siêu Cấp — xóa sạch mọi lượt cộng dồn!`,
          'success',
          now,
          state.eventSeq
        ),
      };
    }

    case 'shuffle': {
      const shuffled = shuffleArray(state.drawPile, rng);
      const ev = emitEvent(state, { type: 'shuffled', actorId: actor.id });
      return {
        ...state,
        phase: 'playing',
        drawPile: shuffled,
        privateKnowledge: {},
        turnStartedAt: now,
        ...ev,
        logs: appendLog(
          state.logs,
          `🔀 ${formatPlayerTag(actor)} đã xào tung chồng bài rút!`,
          'info',
          now,
          ev.eventSeq
        ),
      };
    }

    case 'see_the_future': {
      const topCards = state.drawPile.slice(0, 3);
      return {
        ...state,
        phase: 'resolving_see_future',
        resolution: {
          type: 'see_future',
          playerId: actor.id,
          cards: topCards,
        },
        privateKnowledge: {
          ...state.privateKnowledge,
          [actor.id]: { knownTopCards: topCards.map((c) => c.type) },
        },
        turnStartedAt: now,
        logs: appendLog(
          state.logs,
          `🔮 ${formatPlayerTag(actor)} đang soi ${topCards.length} lá trên cùng...`,
          'special',
          now,
          state.eventSeq
        ),
      };
    }

    case 'alter_the_future_now': {
      const topCards = state.drawPile.slice(0, 3);
      return {
        ...state,
        phase: 'resolving_alter_future',
        resolution: {
          type: 'alter_future',
          playerId: actor.id,
          cards: topCards,
        },
        turnStartedAt: now,
        logs: appendLog(
          state.logs,
          `⚡ ${formatPlayerTag(actor)} kích hoạt Sửa Tương Lai NGAY!`,
          'interrupt',
          now,
          state.eventSeq
        ),
      };
    }

    case 'share_the_future': {
      const topCards = state.drawPile.slice(0, 3);
      const nextIdx = getNextAlivePlayerIndex(state.players, actorIndex);
      const nextPlayer = state.players[nextIdx];
      return {
        ...state,
        phase: 'resolving_share_future',
        resolution: {
          type: 'share_future',
          actorId: actor.id,
          nextPlayerId: nextPlayer.id,
          step: 'arrange',
          cards: topCards,
        },
        turnStartedAt: now,
        logs: appendLog(
          state.logs,
          `🤝 ${formatPlayerTag(actor)} dùng Chia Sẻ Tương Lai với ${formatPlayerTag(nextPlayer)}.`,
          'special',
          now,
          state.eventSeq
        ),
      };
    }

    case 'bury': {
      if (state.drawPile.length === 0) {
        return advanceTurn(state, now);
      }
      const [drawnCard, ...rest] = state.drawPile;
      return {
        ...state,
        phase: 'resolving_bury',
        drawPile: rest,
        privateKnowledge: shiftTopKnowledge(state.privateKnowledge),
        resolution: {
          type: 'bury',
          playerId: actor.id,
          drawnCard,
        },
        turnStartedAt: now,
        logs: appendLog(
          state.logs,
          `🕳️ ${formatPlayerTag(actor)} rút bí mật 1 lá bằng Chôn Bài (Bury)...`,
          'info',
          now,
          state.eventSeq
        ),
      };
    }

    case 'favor': {
      const target = state.players.find((p) => p.id === intent.targetId);
      if (!target || !target.isAlive || target.hand.length === 0) {
        return {
          ...state,
          phase: 'playing',
          turnStartedAt: now,
          logs: appendLog(
            state.logs,
            `⚠️ ${target?.name ?? 'Mục tiêu'} không còn lá bài nào để cho!`,
            'info',
            now,
            state.eventSeq
          ),
        };
      }
      return {
        ...state,
        phase: 'resolving_favor',
        resolution: {
          type: 'favor',
          actorId: actor.id,
          targetId: target.id,
        },
        turnStartedAt: now,
        logs: appendLog(
          state.logs,
          `🙏 ${formatPlayerTag(actor)} Xin Bài từ ${formatPlayerTag(target)}...`,
          'special',
          now,
          state.eventSeq
        ),
      };
    }

    case 'potluck': {
      // Clockwise starting from actor, skipping players with 0 cards
      const queue: string[] = [];
      for (let offset = 0; offset < state.players.length; offset++) {
        const idx = (actorIndex + offset) % state.players.length;
        const p = state.players[idx];
        if (p.isAlive && p.hand.length > 0) {
          queue.push(p.id);
        }
      }

      if (queue.length === 0) {
        return {
          ...state,
          phase: 'playing',
          turnStartedAt: now,
          logs: appendLog(
            state.logs,
            `🍲 Góp Tiệc kết thúc ngay vì cả bàn không còn bài trên tay!`,
            'info',
            now,
            state.eventSeq
          ),
        };
      }

      return {
        ...state,
        phase: 'resolving_potluck',
        resolution: {
          type: 'potluck',
          actorId: actor.id,
          queue,
          placedCount: 0,
        },
        turnStartedAt: now,
        logs: appendLog(
          state.logs,
          `🍲 ${formatPlayerTag(actor)} mở Góp Tiệc! Mọi người lần lượt úp 1 lá lên chồng rút.`,
          'special',
          now,
          state.eventSeq
        ),
      };
    }

    default:
      return { ...state, phase: 'playing', turnStartedAt: now };
  }
}

function handleDrawCard(
  state: GameState,
  playerId: string,
  now: number,
  isTimeout = false
): GameState {
  if (state.phase !== 'playing') return state;
  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer || currentPlayer.id !== playerId || !currentPlayer.isAlive) {
    return state;
  }

  if (state.drawPile.length === 0) {
    const nextState = advanceTurn(state, now);
    return {
      ...nextState,
      logs: appendLog(
        state.logs,
        `📭 Chồng bài rút đã cạn — chuyển lượt!`,
        'info',
        now,
        state.eventSeq
      ),
    };
  }

  const [drawn, ...restDeck] = state.drawPile;
  const nextKnowledge = shiftTopKnowledge(state.privateKnowledge);
  const nextStats = {
    ...state.stats,
    turnsPlayed: state.stats.turnsPlayed + 1,
  };

  const prefix = isTimeout ? '⏰ Hết giờ! ' : '';

  // Safe card drawn
  if (drawn.type !== 'exploding_kitten') {
    const updatedPlayers = state.players.map((p, idx) =>
      idx === state.currentPlayerIndex ? { ...p, hand: [...p.hand, drawn] } : p
    );

    const nextState = advanceTurn(
      {
        ...state,
        players: updatedPlayers,
        drawPile: restDeck,
        privateKnowledge: nextKnowledge,
        stats: nextStats,
        logs: appendLog(
          state.logs,
          `${prefix}🃏 ${formatPlayerTag(currentPlayer)} rút 1 lá an toàn.`,
          'info',
          now,
          state.eventSeq
        ),
      },
      now
    );

    return nextState;
  }

  // Drew an Exploding Kitten!
  const defuseIdx = currentPlayer.hand.findIndex((c) => c.type === 'defuse');
  if (defuseIdx !== -1) {
    const defuseCard = currentPlayer.hand[defuseIdx];
    const updatedPlayers = state.players.map((p, idx) =>
      idx === state.currentPlayerIndex
        ? { ...p, hand: p.hand.filter((_, i) => i !== defuseIdx) }
        : p
    );
    const ev = emitEvent(state, {
      type: 'defused',
      actorId: currentPlayer.id,
    });

    return {
      ...state,
      phase: 'resolving_defuse',
      players: updatedPlayers,
      drawPile: restDeck,
      discardPile: [...state.discardPile, defuseCard],
      lastDiscardActorId: currentPlayer.id,
      privateKnowledge: nextKnowledge,
      resolution: {
        type: 'defuse',
        playerId: currentPlayer.id,
        kittenCard: drawn,
      },
      stats: { ...nextStats, totalDefuses: nextStats.totalDefuses + 1 },
      turnStartedAt: now,
      ...ev,
      logs: appendLog(
        state.logs,
        `${prefix}💣 ${formatPlayerTag(currentPlayer)} rút trúng MÈO NỔ và dùng Gỡ Bom (Defuse) thoát nạn!`,
        'success',
        now,
        ev.eventSeq
      ),
    };
  }

  // No Defuse -> BOOM!
  // Discard remaining hand (keep drawn Exploding Kitten to reinsert unless match is over)
  const discardedHand = [...currentPlayer.hand];
  const updatedPlayers = state.players.map((p, idx) =>
    idx === state.currentPlayerIndex
      ? {
          ...p,
          isAlive: false,
          hand: [],
          eliminatedAtTurn: nextStats.turnsPlayed,
        }
      : p
  );

  const ev = emitEvent(state, {
    type: 'explosion',
    actorId: currentPlayer.id,
    detail: currentPlayer.name,
  });

  const explodedState: GameState = {
    ...state,
    players: updatedPlayers,
    drawPile: restDeck,
    discardPile: [...state.discardPile, ...discardedHand],
    lastDiscardActorId: currentPlayer.id,
    privateKnowledge: nextKnowledge,
    stats: { ...nextStats, totalExplosions: nextStats.totalExplosions + 1 },
    ...ev,
    logs: appendLog(
      state.logs,
      `${prefix}💥 BÙM! ${formatPlayerTag(currentPlayer)} rút trúng Mèo Nổ và không có Gỡ Bom — ĐÃ BỊ LOẠI!`,
      'danger',
      now,
      ev.eventSeq
    ),
  };

  const checkedWinner = checkWinner(explodedState, now);
  if (checkedWinner.phase === 'game_over') {
    return {
      ...checkedWinner,
      discardPile: [...checkedWinner.discardPile, drawn],
    };
  }

  // Eliminated player still places the Exploding Kitten back into the draw pile
  return {
    ...checkedWinner,
    phase: 'resolving_defuse',
    resolution: {
      type: 'defuse',
      playerId: currentPlayer.id,
      kittenCard: drawn,
      afterElimination: true,
    },
    turnStartedAt: now,
    logs: appendLog(
      checkedWinner.logs,
      `📍 ${formatPlayerTag(currentPlayer)} đã bị loại — đang chọn vị trí đặt lại Mèo Nổ vào chồng bài rút...`,
      'danger',
      now,
      checkedWinner.eventSeq
    ),
  };
}

export function applyAction(
  state: GameState,
  action: GameAction,
  now = Date.now(),
  rng: () => number = Math.random
): GameState {
  switch (action.type) {
    case 'UPDATE_PROFILE': {
      return {
        ...state,
        players: state.players.map((p) =>
          p.id === action.playerId
            ? {
                ...p,
                name: action.name.trim().slice(0, 18),
                avatar: action.avatar || p.avatar,
              }
            : p
        ),
      };
    }

    case 'CREATE_ROOM': {
      if (state.phase !== 'lobby') return state;
      const host = state.players.find((p) => p.isHost);
      if (!host?.name.trim()) return state;
      const nextPlayers = action.keepPlayers
        ? state.players
        : state.players.filter((p) => p.isHost);
      return {
        ...state,
        roomCode:
          action.roomCode?.trim().toUpperCase().slice(0, 4) ||
          generateRoomCode(rng),
        players: nextPlayers.length > 0 ? nextPlayers : state.players,
      };
    }

    case 'JOIN_LOCAL_ROOM': {
      if (state.phase !== 'lobby') return state;
      const host = state.players.find((p) => p.isHost);
      if (!host?.name.trim()) return state;
      const code = action.roomCode.trim().toUpperCase().slice(0, 4);
      if (code.length < 4) return state;
      const hostOnly = state.players.filter((p) => p.isHost);
      return {
        ...state,
        roomCode: code,
        players: hostOnly.length > 0 ? hostOnly : state.players,
      };
    }

    case 'ADD_BOT': {
      if (state.phase !== 'lobby') return state;
      if (state.players.length >= state.settings.maxPlayers) return state;
      const usedNames = new Set(state.players.map((p) => p.name));
      const usedAvatars = new Set(state.players.map((p) => p.avatar));
      const preset =
        DEFAULT_BOT_PRESETS.find((b) => !usedNames.has(b.name)) ??
        DEFAULT_BOT_PRESETS[state.players.length % DEFAULT_BOT_PRESETS.length];
      const botNumber = state.players.filter((p) => p.isBot).length + 1;
      const chosenAvatar =
        action.avatar ||
        (!usedAvatars.has(preset.avatar)
          ? preset.avatar
          : EXTRA_BOT_AVATARS.find((a) => !usedAvatars.has(a)) ??
            preset.avatar);
      const newBot: Player = {
        id: `bot_${Date.now()}_${botNumber}_${Math.floor(rng() * 1000)}`,
        name:
          action.name ||
          (usedNames.has(preset.name) ? `Bot ${botNumber}` : preset.name),
        avatar: chosenAvatar,
        isBot: true,
        isHost: false,
        isAlive: true,
        isConnected: true,
        hand: [],
      };
      return {
        ...state,
        players: [...state.players, newBot],
      };
    }

    case 'ADD_HUMAN_PLAYER': {
      if (state.phase !== 'lobby') return state;
      if (state.players.length >= state.settings.maxPlayers) return state;
      const cleanName = action.name.trim().slice(0, 18);
      if (!cleanName) return state;
      if (state.players.some((p) => p.id === action.playerId)) return state;
      const newPlayer: Player = {
        id: action.playerId,
        name: cleanName,
        avatar: action.avatar || DEFAULT_HOST_AVATAR,
        isBot: false,
        isHost: false,
        isAlive: true,
        isConnected: true,
        hand: [],
      };
      return {
        ...state,
        players: [...state.players, newPlayer],
      };
    }

    case 'SET_PLAYER_CONNECTED': {
      return {
        ...state,
        players: state.players.map((p) =>
          p.id === action.playerId
            ? { ...p, isConnected: action.isConnected }
            : p
        ),
      };
    }

    case 'LEAVE_PLAYER': {
      const target = state.players.find((p) => p.id === action.playerId);
      if (!target) return state;

      // Active match leave: convert leaving human into Bot takeover so match continues smoothly
      if (state.phase !== 'lobby' && state.phase !== 'game_over') {
        if (!action.convertToBotInGame) {
          return {
            ...state,
            players: state.players.map((p) =>
              p.id === action.playerId ? { ...p, isConnected: false } : p
            ),
          };
        }

        const nextHostId = target.isHost
          ? state.players.find(
              (p) => !p.isBot && p.id !== action.playerId
            )?.id
          : undefined;

        const botName = target.name.endsWith('(Bot)')
          ? target.name
          : `${target.name} (Bot)`.slice(0, 18);

        return {
          ...state,
          players: state.players.map((p) => {
            if (p.id === action.playerId) {
              return {
                ...p,
                name: botName,
                isBot: true,
                isHost: false,
                isConnected: true,
              };
            }
            if (nextHostId && p.id === nextHostId) {
              return { ...p, isHost: true };
            }
            return p;
          }),
          logs: appendLog(
            state.logs,
            `🤖 ${target.name} đã rời bàn — Bot sẽ tự động chơi thay vị trí này.`,
            'info',
            now,
            state.eventSeq
          ),
        };
      }

      // Lobby or Game Over: remove completely & migrate host to next remaining human
      const remaining = state.players.filter((p) => p.id !== action.playerId);
      if (remaining.length === 0) {
        return { ...state, players: [] };
      }

      const hasHost = remaining.some((p) => p.isHost);
      const nextHuman = !hasHost
        ? remaining.find((p) => !p.isBot) ?? remaining[0]
        : null;

      return {
        ...state,
        players: remaining.map((p) =>
          nextHuman && p.id === nextHuman.id ? { ...p, isHost: true } : p
        ),
      };
    }

    case 'REMOVE_PLAYER': {
      if (state.phase !== 'lobby') return state;
      if (state.players.length <= 1) return state;
      const target = state.players.find((p) => p.id === action.playerId);
      if (!target || target.isHost) return state;
      return {
        ...state,
        players: state.players.filter((p) => p.id !== action.playerId),
      };
    }

    case 'UPDATE_SETTINGS': {
      if (state.phase !== 'lobby') return state;
      const nextSettings: RoomSettings = {
        ...state.settings,
        ...action.settings,
      };
      // Ensure maxPlayers never clips existing players below 2
      nextSettings.maxPlayers = Math.max(
        2,
        Math.min(10, nextSettings.maxPlayers)
      );
      return {
        ...state,
        settings: nextSettings,
      };
    }

    case 'START_GAME':
    case 'PLAY_AGAIN': {
      if (state.players.length < 2) return state;
      const { playersWithHands, drawPile } = buildAndDealDeck(
        state.players,
        state.settings,
        rng
      );
      const startIndex = Math.floor(rng() * playersWithHands.length);
      const starter = playersWithHands[startIndex];
      const nextSeq = state.eventSeq + 1;
      return {
        ...state,
        phase: 'playing',
        players: playersWithHands,
        drawPile,
        discardPile: [],
        currentPlayerIndex: startIndex,
        turnsRemaining: 1,
        pendingAction: null,
        resolution: null,
        winnerId: null,
        lastEvent: null,
        lastDiscardActorId: null,
        turnStartedAt: now,
        privateKnowledge: {},
        stats: {
          turnsPlayed: 0,
          totalNopes: 0,
          totalDefuses: 0,
          totalExplosions: 0,
        },
        eventSeq: nextSeq,
        logs: [
          {
            id: `log_start_${now}`,
            timestamp: now,
            message: `🎮 Ván đấu bắt đầu (${playersWithHands.length} người, ${playersWithHands.length - 1} Mèo Nổ trong chồng bài). ${formatPlayerTag(starter)} đi trước!`,
            tone: 'special',
          },
        ],
      };
    }

    case 'RETURN_TO_LOBBY': {
      return {
        ...state,
        phase: 'lobby',
        drawPile: [],
        discardPile: [],
        pendingAction: null,
        resolution: null,
        winnerId: null,
        lastEvent: null,
        lastDiscardActorId: null,
        privateKnowledge: {},
        players: state.players.map((p) => ({
          ...p,
          isAlive: true,
          hand: [],
          eliminatedAtTurn: undefined,
        })),
      };
    }

    case 'PLAY_CARDS': {
      const check = validatePlayCards(
        state,
        action.playerId,
        action.cardIds,
        action.targetId,
        action.requestedCardType
      );
      if (!check.valid || !check.intent) return state;

      const intent = check.intent;
      const actor = state.players.find((p) => p.id === intent.actorId);
      if (!actor) return state;

      const playedCards = intent.cardIds
        .map((id) => actor.hand.find((c) => c.id === id))
        .filter((c): c is CardInstance => Boolean(c));

      const idSet = new Set(intent.cardIds);
      const updatedPlayers = state.players.map((p) =>
        p.id === actor.id
          ? { ...p, hand: p.hand.filter((c) => !idSet.has(c.id)) }
          : p
      );

      const stateAfterSpend: GameState = {
        ...state,
        players: updatedPlayers,
        discardPile: [...state.discardPile, ...playedCards],
        lastDiscardActorId: actor.id,
      };

      const actionDesc = describeIntentVi(stateAfterSpend, intent);

      if (state.settings.enableNope && CARD_CATALOG[intent.cardType].isNopeable) {
        return {
          ...stateAfterSpend,
          phase: 'nope_window',
          pendingAction: {
            intent,
            nopeCount: 0,
            lastActorId: actor.id,
            passedPlayerIds: [],
            expiresAt: now + state.settings.nopeWindowMs,
          },
          logs: appendLog(
            stateAfterSpend.logs,
            `🃏 ${actionDesc}... (Đang chờ phản đòn Nope)`,
            'info',
            now,
            stateAfterSpend.eventSeq
          ),
        };
      }

      const loggedState: GameState = {
        ...stateAfterSpend,
        logs: appendLog(
          stateAfterSpend.logs,
          `🃏 ${actionDesc}`,
          'info',
          now,
          stateAfterSpend.eventSeq
        ),
      };
      return executeIntent(loggedState, intent, now, rng);
    }

    case 'PLAY_NOPE': {
      if (state.phase !== 'nope_window' || !state.pendingAction) return state;
      if (!canPlayerNope(state, action.playerId)) return state;
      if (
        action.expectedNopeCount !== undefined &&
        action.expectedNopeCount !== state.pendingAction.nopeCount
      ) {
        return state;
      }

      const player = state.players.find((p) => p.id === action.playerId);
      const nopeCard = player?.hand.find(
        (c) => c.id === action.cardId && c.type === 'nope'
      );
      if (!player || !nopeCard) return state;

      const nextNopeCount = state.pendingAction.nopeCount + 1;
      const isYup = nextNopeCount % 2 === 0;

      const updatedPlayers = state.players.map((p) =>
        p.id === player.id
          ? { ...p, hand: p.hand.filter((c) => c.id !== nopeCard.id) }
          : p
      );

      const ev = emitEvent(state, {
        type: isYup ? 'yup' : 'noped',
        actorId: player.id,
      });

      const msg = isYup
        ? `✅ ${formatPlayerTag(player)} đánh NOPE chồng NOPE → YUP! (Hiệu lực trở lại!)`
        : `🚫 ${formatPlayerTag(player)} đánh NOPE! (Đòi hủy hành động!)`;

      return {
        ...state,
        players: updatedPlayers,
        discardPile: [...state.discardPile, nopeCard],
        lastDiscardActorId: player.id,
        pendingAction: {
          ...state.pendingAction,
          nopeCount: nextNopeCount,
          lastActorId: player.id,
          passedPlayerIds: [],
          expiresAt: now + state.settings.nopeWindowMs,
        },
        stats: { ...state.stats, totalNopes: state.stats.totalNopes + 1 },
        ...ev,
        logs: appendLog(state.logs, msg, 'interrupt', now, ev.eventSeq),
      };
    }

    case 'PASS_NOPE': {
      if (state.phase !== 'nope_window' || !state.pendingAction) return state;
      if (state.pendingAction.passedPlayerIds.includes(action.playerId)) {
        return state;
      }
      return {
        ...state,
        pendingAction: {
          ...state.pendingAction,
          passedPlayerIds: [
            ...state.pendingAction.passedPlayerIds,
            action.playerId,
          ],
        },
      };
    }

    case 'RESOLVE_NOPE_WINDOW': {
      if (state.phase !== 'nope_window' || !state.pendingAction) return state;
      const { intent, nopeCount } = state.pendingAction;
      const cleared: GameState = {
        ...state,
        pendingAction: null,
      };

      if (nopeCount % 2 === 1) {
        return {
          ...cleared,
          phase: 'playing',
          turnStartedAt: now,
          logs: appendLog(
            cleared.logs,
            `🚫 Hành động đã bị NOPE vô hiệu hóa!`,
            'interrupt',
            now,
            cleared.eventSeq
          ),
        };
      }

      return executeIntent(cleared, intent, now, rng);
    }

    case 'DRAW_CARD': {
      return handleDrawCard(state, action.playerId, now, false);
    }

    case 'CONFIRM_INSERT_CARD': {
      if (
        (state.phase !== 'resolving_defuse' && state.phase !== 'resolving_bury') ||
        !state.resolution
      ) {
        return state;
      }
      if (
        state.resolution.type !== 'defuse' &&
        state.resolution.type !== 'bury'
      ) {
        return state;
      }
      if (state.resolution.playerId !== action.playerId) return state;

      const card =
        state.resolution.type === 'defuse'
          ? state.resolution.kittenCard
          : state.resolution.drawnCard;

      const maxIdx = state.drawPile.length;
      const insertIndex =
        action.position === 'random'
          ? Math.floor(rng() * (maxIdx + 1))
          : Math.max(0, Math.min(maxIdx, Math.floor(action.position)));

      const nextDrawPile = [...state.drawPile];
      nextDrawPile.splice(insertIndex, 0, card);

      const player = state.players.find((p) => p.id === action.playerId);
      const isDefuseInsert = state.resolution.type === 'defuse';
      const isAfterElimination =
        state.resolution.type === 'defuse' &&
        Boolean(state.resolution.afterElimination);

      if (isDefuseInsert) {
        const humanPos = insertIndex + 1;
        const deckSize = nextDrawPile.length;
        const posHint =
          insertIndex === 0
            ? ' (trên cùng)'
            : insertIndex === deckSize - 1
              ? ' (dưới cùng)'
              : '';
        const detail = `vị trí #${humanPos}/${deckSize}${posHint}`;
        const ev = emitEvent(state, {
          type: 'ek_placed',
          actorId: action.playerId,
          detail,
        });

        // Public announcement: if placed on top (#1), everyone knows the top card is an Exploding Kitten
        const nextKnowledge: Record<string, PrivatePlayerKnowledge> = {};
        if (insertIndex === 0) {
          for (const p of state.players) {
            nextKnowledge[p.id] = { knownTopCards: ['exploding_kitten'] };
          }
        }

        const logMsg = isAfterElimination
          ? `💣 ${formatPlayerTag(player)} (đã bị loại) đã đặt lại Mèo Nổ vào ${detail}!`
          : `💣 ${formatPlayerTag(player)} đã đặt lại Mèo Nổ vào ${detail}!`;

        const baseAfterInsert: GameState = {
          ...state,
          drawPile: nextDrawPile,
          privateKnowledge: nextKnowledge,
          ...ev,
          logs: appendLog(state.logs, logMsg, 'danger', now, ev.eventSeq),
        };

        if (isAfterElimination) {
          const nextIdx = getNextAlivePlayerIndex(
            baseAfterInsert.players,
            baseAfterInsert.currentPlayerIndex
          );
          return {
            ...baseAfterInsert,
            phase: 'playing',
            currentPlayerIndex: nextIdx,
            turnsRemaining: 1,
            resolution: null,
            pendingAction: null,
            turnStartedAt: now,
          };
        }

        return advanceTurn(baseAfterInsert, now);
      }

      // Bury stays secret
      const nextKnowledge =
        insertIndex === 0
          ? invalidateTopKnowledge(action.playerId, [card.type])
          : invalidateTopKnowledge();

      return advanceTurn(
        {
          ...state,
          drawPile: nextDrawPile,
          privateKnowledge: nextKnowledge,
          logs: appendLog(
            state.logs,
            `📍 ${formatPlayerTag(player)} đã chôn lá bài vừa rút bí mật vào chồng bài rút.`,
            'info',
            now,
            state.eventSeq
          ),
        },
        now
      );
    }

    case 'CONFIRM_SEE_FUTURE': {
      if (
        state.phase !== 'resolving_see_future' ||
        state.resolution?.type !== 'see_future' ||
        state.resolution.playerId !== action.playerId
      ) {
        return state;
      }
      return {
        ...state,
        phase: 'playing',
        resolution: null,
        turnStartedAt: now,
      };
    }

    case 'CONFIRM_ALTER_FUTURE': {
      if (
        state.phase !== 'resolving_alter_future' ||
        state.resolution?.type !== 'alter_future' ||
        state.resolution.playerId !== action.playerId
      ) {
        return state;
      }
      const originalCards = state.resolution.cards;
      const ordered = action.orderedCardIds
        .map((id) => originalCards.find((c) => c.id === id))
        .filter((c): c is CardInstance => Boolean(c));

      if (ordered.length !== originalCards.length) {
        return state;
      }

      const nextDrawPile = [
        ...ordered,
        ...state.drawPile.slice(originalCards.length),
      ];

      return {
        ...state,
        phase: 'playing',
        drawPile: nextDrawPile,
        resolution: null,
        privateKnowledge: invalidateTopKnowledge(
          action.playerId,
          ordered.map((c) => c.type)
        ),
        turnStartedAt: now,
      };
    }

    case 'CONFIRM_SHARE_FUTURE_ARRANGE': {
      if (
        state.phase !== 'resolving_share_future' ||
        state.resolution?.type !== 'share_future' ||
        state.resolution.step !== 'arrange' ||
        state.resolution.actorId !== action.playerId
      ) {
        return state;
      }
      const originalCards = state.resolution.cards;
      const ordered = action.orderedCardIds
        .map((id) => originalCards.find((c) => c.id === id))
        .filter((c): c is CardInstance => Boolean(c));

      if (ordered.length !== originalCards.length) {
        return state;
      }

      const nextDrawPile = [
        ...ordered,
        ...state.drawPile.slice(originalCards.length),
      ];
      const topTypes = ordered.map((c) => c.type);

      return {
        ...state,
        drawPile: nextDrawPile,
        resolution: {
          ...state.resolution,
          step: 'reveal_to_next',
          cards: ordered,
        },
        privateKnowledge: {
          [state.resolution.actorId]: { knownTopCards: topTypes },
          [state.resolution.nextPlayerId]: { knownTopCards: topTypes },
        },
        turnStartedAt: now,
      };
    }

    case 'CONFIRM_SHARE_FUTURE_VIEW': {
      if (
        state.phase !== 'resolving_share_future' ||
        state.resolution?.type !== 'share_future' ||
        state.resolution.step !== 'reveal_to_next' ||
        state.resolution.nextPlayerId !== action.playerId
      ) {
        return state;
      }
      return {
        ...state,
        phase: 'playing',
        resolution: null,
        turnStartedAt: now,
      };
    }

    case 'CONFIRM_GIVE_CARD': {
      // Favor resolution
      if (
        state.phase === 'resolving_favor' &&
        state.resolution?.type === 'favor' &&
        state.resolution.targetId === action.playerId
      ) {
        const { actorId, targetId } = state.resolution;
        const target = state.players.find((p) => p.id === targetId);
        const actor = state.players.find((p) => p.id === actorId);
        const chosen = target?.hand.find((c) => c.id === action.cardId);
        if (!target || !actor || !chosen) return state;

        const updatedPlayers = state.players.map((p) => {
          if (p.id === targetId) {
            return { ...p, hand: p.hand.filter((c) => c.id !== chosen.id) };
          }
          if (p.id === actorId) {
            return { ...p, hand: [...p.hand, chosen] };
          }
          return p;
        });

        return {
          ...state,
          phase: 'playing',
          players: updatedPlayers,
          resolution: null,
          turnStartedAt: now,
          logs: appendLog(
            state.logs,
            `🤝 ${formatPlayerTag(target)} đã đưa 1 lá bài cho ${formatPlayerTag(actor)}.`,
            'info',
            now,
            state.eventSeq
          ),
        };
      }

      // Potluck resolution
      if (
        state.phase === 'resolving_potluck' &&
        state.resolution?.type === 'potluck' &&
        state.resolution.queue[0] === action.playerId
      ) {
        const giver = state.players.find((p) => p.id === action.playerId);
        const chosen = giver?.hand.find((c) => c.id === action.cardId);
        if (!giver || !chosen) return state;

        const updatedPlayers = state.players.map((p) =>
          p.id === giver.id
            ? { ...p, hand: p.hand.filter((c) => c.id !== chosen.id) }
            : p
        );

        // Place card face down ON TOP of draw pile (last player ends up at index 0)
        const nextDrawPile = [chosen, ...state.drawPile];

        const remainingQueue = state.resolution.queue.slice(1).filter((pid) => {
          const p = updatedPlayers.find((pl) => pl.id === pid);
          return Boolean(p && p.isAlive && p.hand.length > 0);
        });

        const nextLog = appendLog(
          state.logs,
          `🍲 ${formatPlayerTag(giver)} đã đặt 1 lá lên đỉnh chồng bài rút.`,
          'info',
          now,
          state.eventSeq
        );

        if (remainingQueue.length === 0) {
          return {
            ...state,
            phase: 'playing',
            players: updatedPlayers,
            drawPile: nextDrawPile,
            privateKnowledge: {},
            resolution: null,
            turnStartedAt: now,
            logs: appendLog(
              nextLog,
              `✅ Góp Tiệc hoàn tất!`,
              'success',
              now,
              state.eventSeq
            ),
          };
        }

        return {
          ...state,
          players: updatedPlayers,
          drawPile: nextDrawPile,
          privateKnowledge: {},
          resolution: {
            ...state.resolution,
            queue: remainingQueue,
            placedCount: state.resolution.placedCount + 1,
          },
          turnStartedAt: now,
          logs: nextLog,
        };
      }

      return state;
    }

    case 'CONFIRM_STEAL_CARD': {
      if (
        state.phase !== 'resolving_combo2_steal' ||
        state.resolution?.type !== 'combo2_steal' ||
        state.resolution.actorId !== action.playerId
      ) {
        return state;
      }

      const { actorId, targetId } = state.resolution;
      const actorIdx = state.players.findIndex((p) => p.id === actorId);
      const targetIdx = state.players.findIndex((p) => p.id === targetId);
      const actor = state.players[actorIdx];
      const target = state.players[targetIdx];

      if (!actor || !target || !target.isAlive || target.hand.length === 0) {
        return {
          ...state,
          phase: 'playing',
          resolution: null,
          turnStartedAt: now,
        };
      }

      const idx = Math.max(
        0,
        Math.min(target.hand.length - 1, Math.floor(action.cardIndex))
      );
      const stolenCard = target.hand[idx];
      const updatedPlayers = state.players.map((p, pIdx) => {
        if (pIdx === targetIdx) {
          return { ...p, hand: p.hand.filter((_, i) => i !== idx) };
        }
        if (pIdx === actorIdx) {
          return { ...p, hand: [...p.hand, stolenCard] };
        }
        return p;
      });

      const ev = emitEvent(state, {
        type: 'stolen',
        actorId: actor.id,
        targetId: target.id,
      });

      return {
        ...state,
        phase: 'playing',
        players: updatedPlayers,
        resolution: null,
        turnStartedAt: now,
        ...ev,
        logs: appendLog(
          state.logs,
          `🐾 ${formatPlayerTag(actor)} đã rút lá vị trí #${idx + 1} từ tay ${formatPlayerTag(target)}!`,
          'special',
          now,
          ev.eventSeq
        ),
      };
    }

    case 'CONFIRM_NAME_CARD': {
      if (
        state.phase !== 'resolving_combo3_name' ||
        state.resolution?.type !== 'combo3_name' ||
        state.resolution.actorId !== action.playerId ||
        action.requestedCardType === 'exploding_kitten'
      ) {
        return state;
      }
      return resolveCombo3Steal(
        state,
        state.resolution.actorId,
        state.resolution.targetId,
        action.requestedCardType,
        now
      );
    }

    case 'HANDLE_TIMEOUT': {
      switch (state.phase) {
        case 'playing': {
          const current = state.players[state.currentPlayerIndex];
          if (!current) return state;
          return handleDrawCard(state, current.id, now, true);
        }
        case 'nope_window': {
          return applyAction(state, { type: 'RESOLVE_NOPE_WINDOW' }, now, rng);
        }
        case 'resolving_defuse':
        case 'resolving_bury': {
          if (
            state.resolution?.type === 'defuse' ||
            state.resolution?.type === 'bury'
          ) {
            return applyAction(
              state,
              {
                type: 'CONFIRM_INSERT_CARD',
                playerId: state.resolution.playerId,
                position: 'random',
              },
              now,
              rng
            );
          }
          return state;
        }
        case 'resolving_see_future': {
          if (state.resolution?.type === 'see_future') {
            return applyAction(
              state,
              {
                type: 'CONFIRM_SEE_FUTURE',
                playerId: state.resolution.playerId,
              },
              now,
              rng
            );
          }
          return state;
        }
        case 'resolving_alter_future': {
          if (state.resolution?.type === 'alter_future') {
            return applyAction(
              state,
              {
                type: 'CONFIRM_ALTER_FUTURE',
                playerId: state.resolution.playerId,
                orderedCardIds: state.resolution.cards.map((c) => c.id),
              },
              now,
              rng
            );
          }
          return state;
        }
        case 'resolving_share_future': {
          if (state.resolution?.type === 'share_future') {
            if (state.resolution.step === 'arrange') {
              return applyAction(
                state,
                {
                  type: 'CONFIRM_SHARE_FUTURE_ARRANGE',
                  playerId: state.resolution.actorId,
                  orderedCardIds: state.resolution.cards.map((c) => c.id),
                },
                now,
                rng
              );
            }
            return applyAction(
              state,
              {
                type: 'CONFIRM_SHARE_FUTURE_VIEW',
                playerId: state.resolution.nextPlayerId,
              },
              now,
              rng
            );
          }
          return state;
        }
        case 'resolving_favor': {
          if (state.resolution?.type === 'favor') {
            const targetId = state.resolution.targetId;
            const target = state.players.find((p) => p.id === targetId);
            const fallback =
              target?.hand.find((c) => c.type !== 'defuse') ?? target?.hand[0];
            if (target && fallback) {
              return applyAction(
                state,
                {
                  type: 'CONFIRM_GIVE_CARD',
                  playerId: target.id,
                  cardId: fallback.id,
                },
                now,
                rng
              );
            }
            return {
              ...state,
              phase: 'playing',
              resolution: null,
              turnStartedAt: now,
            };
          }
          return state;
        }
        case 'resolving_potluck': {
          if (state.resolution?.type === 'potluck') {
            const pid = state.resolution.queue[0];
            const giver = state.players.find((p) => p.id === pid);
            const fallback =
              giver?.hand.find((c) => c.type !== 'defuse') ?? giver?.hand[0];
            if (giver && fallback) {
              return applyAction(
                state,
                {
                  type: 'CONFIRM_GIVE_CARD',
                  playerId: giver.id,
                  cardId: fallback.id,
                },
                now,
                rng
              );
            }
            return {
              ...state,
              phase: 'playing',
              resolution: null,
              turnStartedAt: now,
            };
          }
          return state;
        }
        case 'resolving_combo2_steal': {
          const res = state.resolution;
          if (res?.type === 'combo2_steal') {
            const target = state.players.find((p) => p.id === res.targetId);
            if (target && target.hand.length > 0) {
              const randomIdx = Math.floor(rng() * target.hand.length);
              return applyAction(
                state,
                {
                  type: 'CONFIRM_STEAL_CARD',
                  playerId: res.actorId,
                  cardIndex: randomIdx,
                },
                now,
                rng
              );
            }
            return {
              ...state,
              phase: 'playing',
              resolution: null,
              turnStartedAt: now,
            };
          }
          return state;
        }
        case 'resolving_combo3_name': {
          if (state.resolution?.type === 'combo3_name') {
            return applyAction(
              state,
              {
                type: 'CONFIRM_NAME_CARD',
                playerId: state.resolution.actorId,
                requestedCardType: 'defuse',
              },
              now,
              rng
            );
          }
          return state;
        }
        default:
          return state;
      }
    }

    case 'SEND_EMOTE': {
      const sender = state.players.find((p) => p.id === action.playerId);
      if (!sender) return state;
      const ev = emitEvent(state, {
        type: 'emote',
        actorId: sender.id,
        detail: action.emoji,
      });
      return {
        ...state,
        ...ev,
      };
    }

    default:
      return state;
  }
}
