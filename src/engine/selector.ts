import { canPlayerAlterNow, canPlayerNope } from './rules';
import {
  CardInstance,
  GameEvent,
  GameState,
  LogEntry,
  MatchStats,
  PendingAction,
  ResolutionState,
  RoomSettings,
  TurnPhase,
} from './types';

export interface MaskedPlayer {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  isHost: boolean;
  isAlive: boolean;
  isConnected?: boolean;
  cardCount: number;
  hand: CardInstance[]; // Non-empty ONLY for viewer
  eliminatedAtTurn?: number;
}

export interface PlayerView {
  roomCode: string;
  phase: TurnPhase;
  settings: RoomSettings;
  viewerId: string;
  isViewerHost: boolean;
  players: MaskedPlayer[];
  drawPileCount: number;
  explodingKittensLeft: number;
  topDiscard: CardInstance | null;
  recentDiscardCards: CardInstance[];
  lastDiscardActorId: string | null;
  discardCount: number;
  currentPlayerIndex: number;
  currentPlayerId: string;
  turnsRemaining: number;
  pendingAction: PendingAction | null;
  resolution: ResolutionState | null;
  winnerId: string | null;
  logs: LogEntry[];
  lastEvent: GameEvent | null;
  turnStartedAt: number;
  stats: MatchStats;
  canViewerPlay: boolean;
  canViewerNope: boolean;
  canViewerAlterNow: boolean;
  hasViewerPassedNope: boolean;
}

function maskResolution(
  resolution: ResolutionState | null,
  viewerId: string
): ResolutionState | null {
  if (!resolution) return null;

  switch (resolution.type) {
    case 'defuse':
      return resolution.playerId === viewerId
        ? resolution
        : {
            type: 'defuse',
            playerId: resolution.playerId,
            kittenCard: { id: 'hidden', type: 'exploding_kitten' },
            ...(resolution.afterElimination ? { afterElimination: true } : {}),
          };

    case 'bury':
      return resolution.playerId === viewerId
        ? resolution
        : {
            type: 'bury',
            playerId: resolution.playerId,
            drawnCard: { id: 'hidden', type: 'taco_cat' },
          };

    case 'see_future':
      return resolution.playerId === viewerId
        ? resolution
        : {
            type: 'see_future',
            playerId: resolution.playerId,
            cards: [],
          };

    case 'alter_future':
      return resolution.playerId === viewerId
        ? resolution
        : {
            type: 'alter_future',
            playerId: resolution.playerId,
            cards: [],
          };

    case 'share_future': {
      const canSeeCards =
        (resolution.step === 'arrange' && resolution.actorId === viewerId) ||
        (resolution.step === 'reveal_to_next' &&
          resolution.nextPlayerId === viewerId);
      return canSeeCards
        ? resolution
        : {
            ...resolution,
            cards: [],
          };
    }

    case 'favor':
    case 'potluck':
    case 'combo2_steal':
    case 'combo3_name':
      return resolution;
  }
}

/**
 * Produces a client-safe PlayerView with opponent hands, draw pile,
 * and private peek secrets completely hidden from unauthorized viewers.
 */
export function getPlayerView(state: GameState, viewerId: string): PlayerView {
  const currentPlayer = state.players[state.currentPlayerIndex];

  const viewer = state.players.find((p) => p.id === viewerId);

  return {
    roomCode: state.roomCode,
    phase: state.phase,
    settings: state.settings,
    viewerId,
    isViewerHost: Boolean(viewer?.isHost),
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      isBot: p.isBot,
      isHost: p.isHost,
      isAlive: p.isAlive,
      isConnected: p.isConnected ?? true,
      cardCount: p.hand.length,
      hand: p.id === viewerId ? p.hand : [],
      eliminatedAtTurn: p.eliminatedAtTurn,
    })),
    drawPileCount: state.drawPile.length,
    explodingKittensLeft:
      state.phase === 'lobby'
        ? 0
        : state.drawPile.filter((c) => c.type === 'exploding_kitten').length,
    topDiscard:
      state.discardPile.length > 0
        ? state.discardPile[state.discardPile.length - 1]
        : null,
    recentDiscardCards: state.discardPile.slice(-8),
    lastDiscardActorId: state.lastDiscardActorId ?? null,
    discardCount: state.discardPile.length,
    currentPlayerIndex: state.currentPlayerIndex,
    currentPlayerId: currentPlayer?.id ?? '',
    turnsRemaining: state.turnsRemaining,
    pendingAction: state.pendingAction,
    resolution: maskResolution(state.resolution, viewerId),
    winnerId: state.winnerId,
    logs: state.logs,
    lastEvent: state.lastEvent,
    turnStartedAt: state.turnStartedAt,
    stats: state.stats,
    canViewerPlay:
      state.phase === 'playing' && currentPlayer?.id === viewerId,
    canViewerNope: canPlayerNope(state, viewerId),
    canViewerAlterNow: canPlayerAlterNow(state, viewerId),
    hasViewerPassedNope: Boolean(
      state.pendingAction?.passedPlayerIds.includes(viewerId)
    ),
  };
}
