import { CardType, PlayerView, RoomSettings } from '../src/engine';

export type ClientActionPayload =
  | { type: 'UPDATE_PROFILE'; name: string; avatar: string }
  | { type: 'CREATE_ROOM'; roomCode?: string; keepPlayers?: boolean }
  | { type: 'ADD_BOT'; name?: string; avatar?: string }
  | { type: 'REMOVE_PLAYER'; playerId: string }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<RoomSettings> }
  | { type: 'START_GAME' }
  | { type: 'PLAY_AGAIN' }
  | { type: 'RETURN_TO_LOBBY' }
  | {
      type: 'PLAY_CARDS';
      cardIds: string[];
      targetId?: string;
      requestedCardType?: CardType;
    }
  | { type: 'DRAW_CARD' }
  | {
      type: 'PLAY_NOPE';
      cardId: string;
      expectedNopeCount?: number;
    }
  | { type: 'PASS_NOPE' }
  | { type: 'CONFIRM_INSERT_CARD'; position: number | 'random' }
  | { type: 'CONFIRM_SEE_FUTURE' }
  | { type: 'CONFIRM_ALTER_FUTURE'; orderedCardIds: string[] }
  | { type: 'CONFIRM_SHARE_FUTURE_ARRANGE'; orderedCardIds: string[] }
  | { type: 'CONFIRM_SHARE_FUTURE_VIEW' }
  | { type: 'CONFIRM_GIVE_CARD'; cardId: string }
  | { type: 'CONFIRM_STEAL_CARD'; cardIndex: number }
  | { type: 'CONFIRM_NAME_CARD'; requestedCardType: CardType }
  | { type: 'SEND_EMOTE'; emoji: string };

export interface RoomStatePayload {
  view: PlayerView;
  serverNow: number;
}

export type RoomSessionAck =
  | {
      ok: true;
      roomCode: string;
      playerId: string;
      reconnectToken: string;
      view: PlayerView;
      serverNow: number;
    }
  | {
      ok: false;
      error: string;
    };

export interface SimpleAck {
  ok: boolean;
  error?: string;
}

export interface StealHoverPayload {
  actorId: string;
  targetId: string;
  cardIndex: number | null;
}

export interface ClientToServerEvents {
  'room:create': (
    payload: { name: string; avatar: string },
    ack: (res: RoomSessionAck) => void
  ) => void;
  'room:join': (
    payload: { roomCode: string; name: string; avatar: string },
    ack: (res: RoomSessionAck) => void
  ) => void;
  'room:reconnect': (
    payload: { roomCode: string; playerId: string; reconnectToken: string },
    ack: (res: RoomSessionAck) => void
  ) => void;
  'room:leave': (ack?: (res: SimpleAck) => void) => void;
  'room:action': (
    payload: ClientActionPayload,
    ack?: (res: SimpleAck) => void
  ) => void;
  'room:steal_hover': (payload: { cardIndex: number | null }) => void;
}

export interface ServerToClientEvents {
  'room:state': (payload: RoomStatePayload) => void;
  'room:error': (payload: { message: string }) => void;
  'room:closed': (payload: { reason: string }) => void;
  'room:steal_hover': (payload: StealHoverPayload | null) => void;
}
