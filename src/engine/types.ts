export type CardType =
  | 'exploding_kitten'
  | 'defuse'
  | 'nope'
  | 'attack'
  | 'personal_attack'
  | 'skip'
  | 'super_skip'
  | 'favor'
  | 'shuffle'
  | 'see_the_future'
  | 'alter_the_future_now'
  | 'share_the_future'
  | 'bury'
  | 'potluck'
  | 'taco_cat'
  | 'hairy_potato_cat'
  | 'cattermelon'
  | 'beard_cat'
  | 'rainbow_ralphing_cat';

export type CardCategory =
  | 'special'
  | 'interrupt'
  | 'attack'
  | 'defense'
  | 'interactive'
  | 'control'
  | 'info'
  | 'cat';

export interface CardMeta {
  type: CardType;
  nameEn: string;
  nameVi: string;
  shortNameVi: string;
  category: CardCategory;
  categoryLabelVi: string;
  isCat: boolean;
  isInterrupt: boolean;
  canPlayOutOfTurn: boolean;
  isNopeable: boolean;
  needsTarget: boolean;
  descriptionVi: string;
  comboHintVi?: string;
  gradientClass: string;
  borderClass: string;
  badgeClass: string;
}

export interface CardInstance {
  id: string;
  type: CardType;
}

export interface Player {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  isHost: boolean;
  isAlive: boolean;
  isConnected?: boolean;
  hand: CardInstance[];
  eliminatedAtTurn?: number;
}

export interface RoomSettings {
  enableNope: boolean;
  turnTimeSeconds: 0 | 15 | 30 | 45;
  maxPlayers: number;
  nopeWindowMs: number;
}

export type TurnPhase =
  | 'lobby'
  | 'playing'
  | 'nope_window'
  | 'resolving_defuse'
  | 'resolving_bury'
  | 'resolving_see_future'
  | 'resolving_alter_future'
  | 'resolving_share_future'
  | 'resolving_favor'
  | 'resolving_potluck'
  | 'resolving_combo2_steal'
  | 'resolving_combo3_name'
  | 'game_over';

export interface PlayIntent {
  kind: 'single' | 'combo2' | 'combo3';
  cardType: CardType;
  cardIds: string[];
  actorId: string;
  targetId?: string;
  requestedCardType?: CardType;
}

export interface PendingAction {
  intent: PlayIntent;
  nopeCount: number;
  lastActorId: string;
  passedPlayerIds: string[];
  expiresAt: number;
}

export type ResolutionState =
  | {
      type: 'defuse';
      playerId: string;
      kittenCard: CardInstance;
      afterElimination?: boolean;
    }
  | { type: 'bury'; playerId: string; drawnCard: CardInstance }
  | { type: 'see_future'; playerId: string; cards: CardInstance[] }
  | { type: 'alter_future'; playerId: string; cards: CardInstance[] }
  | {
      type: 'share_future';
      actorId: string;
      nextPlayerId: string;
      step: 'arrange' | 'reveal_to_next';
      cards: CardInstance[];
    }
  | { type: 'favor'; actorId: string; targetId: string }
  | { type: 'potluck'; actorId: string; queue: string[]; placedCount: number }
  | {
      type: 'combo2_steal';
      actorId: string;
      targetId: string;
      targetCardCount: number;
    }
  | { type: 'combo3_name'; actorId: string; targetId: string };

export interface LogEntry {
  id: string;
  timestamp: number;
  message: string;
  tone: 'info' | 'danger' | 'success' | 'interrupt' | 'special';
}

export interface GameEvent {
  type:
    | 'explosion'
    | 'defused'
    | 'noped'
    | 'yup'
    | 'stolen'
    | 'shuffled'
    | 'emote'
    | 'victory';
  actorId: string;
  targetId?: string;
  detail?: string;
  stolenIndex?: number;
  seq: number;
}

export interface MatchStats {
  turnsPlayed: number;
  totalNopes: number;
  totalDefuses: number;
  totalExplosions: number;
}

export interface PrivatePlayerKnowledge {
  knownTopCards?: CardType[];
}

export interface GameState {
  roomCode: string;
  phase: TurnPhase;
  settings: RoomSettings;
  players: Player[];
  drawPile: CardInstance[];
  discardPile: CardInstance[];
  currentPlayerIndex: number;
  turnsRemaining: number;
  pendingAction: PendingAction | null;
  resolution: ResolutionState | null;
  winnerId: string | null;
  logs: LogEntry[];
  lastEvent: GameEvent | null;
  turnStartedAt: number;
  stats: MatchStats;
  privateKnowledge: Record<string, PrivatePlayerKnowledge>;
  eventSeq: number;
  lastDiscardActorId?: string | null;
}

export type GameAction =
  | { type: 'UPDATE_PROFILE'; playerId: string; name: string; avatar: string }
  | { type: 'CREATE_ROOM'; roomCode?: string; keepPlayers?: boolean }
  | { type: 'JOIN_LOCAL_ROOM'; roomCode: string }
  | {
      type: 'ADD_HUMAN_PLAYER';
      playerId: string;
      name: string;
      avatar: string;
    }
  | {
      type: 'LEAVE_PLAYER';
      playerId: string;
      convertToBotInGame?: boolean;
    }
  | {
      type: 'SET_PLAYER_CONNECTED';
      playerId: string;
      isConnected: boolean;
    }
  | { type: 'ADD_BOT'; name?: string; avatar?: string }
  | { type: 'REMOVE_PLAYER'; playerId: string }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<RoomSettings> }
  | { type: 'START_GAME' }
  | { type: 'PLAY_AGAIN' }
  | { type: 'RETURN_TO_LOBBY' }
  | {
      type: 'PLAY_CARDS';
      playerId: string;
      cardIds: string[];
      targetId?: string;
      requestedCardType?: CardType;
    }
  | { type: 'DRAW_CARD'; playerId: string }
  | {
      type: 'PLAY_NOPE';
      playerId: string;
      cardId: string;
      expectedNopeCount?: number;
    }
  | { type: 'PASS_NOPE'; playerId: string }
  | { type: 'RESOLVE_NOPE_WINDOW' }
  | {
      type: 'CONFIRM_INSERT_CARD';
      playerId: string;
      position: number | 'random';
    }
  | { type: 'CONFIRM_SEE_FUTURE'; playerId: string }
  | {
      type: 'CONFIRM_ALTER_FUTURE';
      playerId: string;
      orderedCardIds: string[];
    }
  | {
      type: 'CONFIRM_SHARE_FUTURE_ARRANGE';
      playerId: string;
      orderedCardIds: string[];
    }
  | { type: 'CONFIRM_SHARE_FUTURE_VIEW'; playerId: string }
  | { type: 'CONFIRM_GIVE_CARD'; playerId: string; cardId: string }
  | { type: 'CONFIRM_STEAL_CARD'; playerId: string; cardIndex: number }
  | { type: 'CONFIRM_NAME_CARD'; playerId: string; requestedCardType: CardType }
  | { type: 'HANDLE_TIMEOUT' }
  | { type: 'SEND_EMOTE'; playerId: string; emoji: string };
