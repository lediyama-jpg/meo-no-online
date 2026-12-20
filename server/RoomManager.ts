import crypto from 'node:crypto';
import {
  applyAction,
  canPlayerNope,
  createInitialState,
  decideBotModalAction,
  decideBotNope,
  decideBotTurnAction,
  GameAction,
  GameState,
  generateRoomCode,
  getPlayerView,
} from '../src/engine';
import {
  ClientActionPayload,
  RoomSessionAck,
  RoomStatePayload,
  SimpleAck,
  StealHoverPayload,
} from './protocol';

interface ManagedRoom {
  roomCode: string;
  state: GameState;
  tokens: Map<string, string>; // playerId -> reconnectToken
  playerToSocket: Map<string, string>; // playerId -> socketId
  dealingGraceUntil: number;
  botNextActAt: number;
  nopeWaitKey: string;
  botScheduleKey: string;
  stealHover: StealHoverPayload | null;
  tickTimer: ReturnType<typeof setInterval> | null;
  gcTimer: ReturnType<typeof setTimeout> | null;
}

interface SocketSession {
  roomCode: string;
  playerId: string;
}

export interface RoomManagerOptions {
  /** Override dealing grace period (ms) — useful in automated tests. */
  dealingGraceMsOverride?: number;
  /** Disable background 200ms timers in unit tests if needed. */
  enableAutomation?: boolean;
  /** Disconnected room garbage collection timeout in ms (default 5 minutes). */
  roomGcMs?: number;
  /** Optional callback when a socket is forcibly removed from a room. */
  onSocketClosed?: (socketId: string, reason: string) => void;
}

const DEFAULT_GC_MS = 5 * 60 * 1000;

function computeDealingGraceMs(playerCount: number): number {
  const totalCards = playerCount * 8;
  const maxTotal = 2650;
  const flightMs = 340;
  const defusePauseMs = 150;
  const availableForStagger = Math.max(
    450,
    maxTotal - flightMs - defusePauseMs - 140
  );
  const staggerMs = Math.max(
    24,
    Math.min(72, Math.floor(availableForStagger / Math.max(1, totalCards)))
  );
  const totalDurationMs =
    Math.max(0, totalCards - 1) * staggerMs +
    defusePauseMs +
    flightMs +
    140;
  return totalDurationMs;
}

export class RoomManager {
  private rooms = new Map<string, ManagedRoom>();
  private socketToSession = new Map<string, SocketSession>();
  private emitToSocket: (
    socketId: string,
    payload: RoomStatePayload
  ) => void;
  private emitStealHover: (
    socketId: string,
    payload: StealHoverPayload | null
  ) => void;
  private options: RoomManagerOptions;

  constructor(
    emitToSocket: (socketId: string, payload: RoomStatePayload) => void,
    options: RoomManagerOptions = {},
    emitStealHover: (
      socketId: string,
      payload: StealHoverPayload | null
    ) => void = () => {}
  ) {
    this.emitToSocket = emitToSocket;
    this.emitStealHover = emitStealHover;
    this.options = options;
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  getRoomState(roomCode: string): GameState | null {
    return this.rooms.get(roomCode.toUpperCase())?.state ?? null;
  }

  private generateUniqueRoomCode(): string {
    for (let i = 0; i < 40; i++) {
      const code = generateRoomCode();
      if (!this.rooms.has(code)) return code;
    }
    return generateRoomCode();
  }

  private broadcastRoom(room: ManagedRoom): void {
    const serverNow = Date.now();
    if (room.state.phase !== 'resolving_combo2_steal' && room.stealHover) {
      room.stealHover = null;
      this.broadcastStealHover(room, null);
    }
    for (const p of room.state.players) {
      if (p.isBot) continue;
      const socketId = room.playerToSocket.get(p.id);
      if (!socketId) continue;
      this.emitToSocket(socketId, {
        view: getPlayerView(room.state, p.id),
        serverNow,
      });
    }
  }

  private broadcastStealHover(
    room: ManagedRoom,
    payload: StealHoverPayload | null
  ): void {
    for (const p of room.state.players) {
      if (p.isBot) continue;
      const socketId = room.playerToSocket.get(p.id);
      if (!socketId) continue;
      this.emitStealHover(socketId, payload);
    }
  }

  handleStealHover(socketId: string, rawIndex: number | null): void {
    const session = this.socketToSession.get(socketId);
    if (!session) return;
    const room = this.rooms.get(session.roomCode);
    if (!room) return;
    const res = room.state.resolution;
    if (
      room.state.phase !== 'resolving_combo2_steal' ||
      res?.type !== 'combo2_steal' ||
      res.actorId !== session.playerId
    ) {
      return;
    }
    let cardIndex: number | null = null;
    if (typeof rawIndex === 'number' && Number.isFinite(rawIndex)) {
      const clamped = Math.floor(rawIndex);
      if (clamped >= 0 && clamped < res.targetCardCount) {
        cardIndex = clamped;
      }
    }
    if (
      room.stealHover &&
      room.stealHover.actorId === res.actorId &&
      room.stealHover.targetId === res.targetId &&
      room.stealHover.cardIndex === cardIndex
    ) {
      return;
    }
    const payload: StealHoverPayload = {
      actorId: res.actorId,
      targetId: res.targetId,
      cardIndex,
    };
    room.stealHover = payload;
    this.broadcastStealHover(room, payload);
  }

  private clearRoomTimers(room: ManagedRoom): void {
    if (room.tickTimer) {
      clearInterval(room.tickTimer);
      room.tickTimer = null;
    }
    if (room.gcTimer) {
      clearTimeout(room.gcTimer);
      room.gcTimer = null;
    }
  }

  private scheduleGcIfAllDisconnected(room: ManagedRoom): void {
    const anyHumanConnected = room.state.players.some(
      (p) => !p.isBot && room.playerToSocket.has(p.id)
    );
    if (anyHumanConnected) {
      if (room.gcTimer) {
        clearTimeout(room.gcTimer);
        room.gcTimer = null;
      }
      return;
    }
    if (room.gcTimer) return;
    const gcMs = this.options.roomGcMs ?? DEFAULT_GC_MS;
    room.gcTimer = setTimeout(() => {
      const current = this.rooms.get(room.roomCode);
      if (!current) return;
      const stillAnyoneConnected = current.state.players.some(
        (p) => !p.isBot && current.playerToSocket.has(p.id)
      );
      if (!stillAnyoneConnected) {
        this.clearRoomTimers(current);
        this.rooms.delete(current.roomCode);
      }
    }, gcMs);
  }

  private ensureAutomationLoop(room: ManagedRoom): void {
    if (this.options.enableAutomation === false) return;
    const activeMatch =
      room.state.phase !== 'lobby' && room.state.phase !== 'game_over';

    if (!activeMatch) {
      if (room.tickTimer) {
        clearInterval(room.tickTimer);
        room.tickTimer = null;
      }
      return;
    }

    if (room.tickTimer) return;
    room.tickTimer = setInterval(() => {
      this.tickRoom(room.roomCode);
    }, 200);
  }

  private getBotTurnKey(state: GameState): string {
    const pendingKey = state.pendingAction
      ? `${state.pendingAction.nopeCount}:${state.pendingAction.passedPlayerIds.length}`
      : '';
    const resKey = state.resolution
      ? `${state.resolution.type}:${
          state.resolution.type === 'potluck'
            ? state.resolution.queue.join(',')
            : state.resolution.type === 'share_future'
              ? state.resolution.step
              : ''
        }`
      : '';
    return `${state.phase}|${state.currentPlayerIndex}|${state.turnsRemaining}|${state.stats.turnsPlayed}|${state.discardPile.length}|${pendingKey}|${resKey}`;
  }

  tickRoom(roomCode: string, now = Date.now()): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    const state = room.state;

    if (state.phase === 'lobby' || state.phase === 'game_over') {
      this.ensureAutomationLoop(room);
      return;
    }

    if (now < room.dealingGraceUntil) {
      return;
    }

    // 1. Handle Nope Window expiration, bot decisions, and smart fast-forward
    if (state.phase === 'nope_window' && state.pendingAction) {
      const pending = state.pendingAction;
      if (now >= pending.expiresAt) {
        room.state = applyAction(state, { type: 'RESOLVE_NOPE_WINDOW' }, now);
        room.botScheduleKey = '';
        this.broadcastRoom(room);
        this.ensureAutomationLoop(room);
        return;
      }

      const eligibleBotsUndecided = state.players.some(
        (p) =>
          p.isBot &&
          p.isAlive &&
          p.id !== pending.lastActorId &&
          !pending.passedPlayerIds.includes(p.id)
      );
      const eligibleHumanWaiting = state.players.some(
        (p) =>
          !p.isBot &&
          canPlayerNope(state, p.id) &&
          !pending.passedPlayerIds.includes(p.id)
      );

      if (!eligibleBotsUndecided && !eligibleHumanWaiting) {
        if (room.nopeWaitKey !== `${pending.nopeCount}:${pending.expiresAt}`) {
          room.nopeWaitKey = `${pending.nopeCount}:${pending.expiresAt}`;
          room.botNextActAt = now + 420;
        }
        if (now >= room.botNextActAt) {
          room.state = applyAction(
            state,
            { type: 'RESOLVE_NOPE_WINDOW' },
            now
          );
          room.nopeWaitKey = '';
          room.botScheduleKey = '';
          this.broadcastRoom(room);
          this.ensureAutomationLoop(room);
        }
        return;
      }

      if (eligibleBotsUndecided) {
        const key = this.getBotTurnKey(state);
        if (room.botScheduleKey !== key) {
          room.botScheduleKey = key;
          room.botNextActAt = now + 480 + Math.floor(Math.random() * 260);
        }
        if (now >= room.botNextActAt) {
          for (const p of state.players) {
            if (!p.isBot || !p.isAlive) continue;
            if (p.id === pending.lastActorId) continue;
            if (pending.passedPlayerIds.includes(p.id)) continue;
            const act = decideBotNope(state, p.id);
            if (act) {
              room.state = applyAction(state, act, now);
              room.botScheduleKey = '';
              this.broadcastRoom(room);
              break;
            }
          }
        }
      }
      return;
    }

    // 2. Check turn/resolution timeout
    const limitSec =
      state.phase === 'playing'
        ? state.settings.turnTimeSeconds
        : state.settings.turnTimeSeconds > 0
          ? Math.max(25, state.settings.turnTimeSeconds)
          : 0;

    const effectiveStart = Math.max(
      state.turnStartedAt,
      room.dealingGraceUntil
    );

    if (limitSec > 0 && now - effectiveStart >= limitSec * 1000) {
      room.state = applyAction(state, { type: 'HANDLE_TIMEOUT' }, now);
      room.botScheduleKey = '';
      this.broadcastRoom(room);
      this.ensureAutomationLoop(room);
      return;
    }

    // 3. Drive Bots during 'playing' or resolution modals
    if (state.phase === 'playing') {
      const current = state.players[state.currentPlayerIndex];
      const key = this.getBotTurnKey(state);
      if (current?.isBot && current.isAlive) {
        if (room.botScheduleKey !== key) {
          room.botScheduleKey = key;
          room.botNextActAt = now + 720 + Math.floor(Math.random() * 340);
        }
        if (now >= room.botNextActAt) {
          const act = decideBotTurnAction(state, current.id);
          room.state = applyAction(state, act, now);
          room.botScheduleKey = '';
          this.broadcastRoom(room);
          this.ensureAutomationLoop(room);
        }
      }
      return;
    }

    if (state.resolution) {
      let responsiblePlayerId: string | null = null;
      switch (state.resolution.type) {
        case 'defuse':
        case 'bury':
        case 'see_future':
        case 'alter_future':
          responsiblePlayerId = state.resolution.playerId;
          break;
        case 'share_future':
          responsiblePlayerId =
            state.resolution.step === 'arrange'
              ? state.resolution.actorId
              : state.resolution.nextPlayerId;
          break;
        case 'favor':
          responsiblePlayerId = state.resolution.targetId;
          break;
        case 'potluck':
          responsiblePlayerId = state.resolution.queue[0] ?? null;
          break;
        case 'combo2_steal':
          responsiblePlayerId = state.resolution.actorId;
          break;
        case 'combo3_name':
          responsiblePlayerId = state.resolution.actorId;
          break;
      }

      const owner = state.players.find((p) => p.id === responsiblePlayerId);
      if (owner?.isBot) {
        const key = this.getBotTurnKey(state);
        if (room.botScheduleKey !== key) {
          room.botScheduleKey = key;
          room.botNextActAt =
            now + (state.resolution.type === 'combo2_steal' ? 1350 : 700);
        }
        if (now >= room.botNextActAt) {
          const act = decideBotModalAction(state, owner.id);
          if (act) {
            room.state = applyAction(state, act, now);
            room.botScheduleKey = '';
            this.broadcastRoom(room);
            this.ensureAutomationLoop(room);
          }
        }
      }
    }
  }

  createRoom(socketId: string, name: string, avatar: string): RoomSessionAck {
    const cleanName = name.trim().slice(0, 18);
    if (!cleanName) {
      return { ok: false, error: 'Vui lòng nhập tên người chơi trước khi tạo phòng.' };
    }

    // Leave any existing session cleanly before creating a new room
    if (this.socketToSession.has(socketId)) {
      this.leaveRoom(socketId);
    }

    const roomCode = this.generateUniqueRoomCode();
    const playerId = `p_${crypto.randomUUID().slice(0, 8)}`;
    const reconnectToken = crypto.randomUUID();
    const now = Date.now();

    let state = createInitialState(cleanName, avatar, now, Math.random, playerId);
    state = { ...state, roomCode };

    const room: ManagedRoom = {
      roomCode,
      state,
      tokens: new Map([[playerId, reconnectToken]]),
      playerToSocket: new Map([[playerId, socketId]]),
      dealingGraceUntil: 0,
      botNextActAt: 0,
      nopeWaitKey: '',
      botScheduleKey: '',
      stealHover: null,
      tickTimer: null,
      gcTimer: null,
    };

    this.rooms.set(roomCode, room);
    this.socketToSession.set(socketId, { roomCode, playerId });

    return {
      ok: true,
      roomCode,
      playerId,
      reconnectToken,
      view: getPlayerView(room.state, playerId),
      serverNow: now,
    };
  }

  joinRoom(
    socketId: string,
    rawRoomCode: string,
    name: string,
    avatar: string
  ): RoomSessionAck {
    const cleanName = name.trim().slice(0, 18);
    if (!cleanName) {
      return { ok: false, error: 'Vui lòng nhập tên người chơi trước khi vào phòng.' };
    }

    const roomCode = rawRoomCode.trim().toUpperCase().slice(0, 4);
    if (roomCode.length < 4) {
      return { ok: false, error: 'Mã phòng phải gồm đúng 4 ký tự.' };
    }

    const room = this.rooms.get(roomCode);
    if (!room) {
      return { ok: false, error: `Không tìm thấy phòng #${roomCode}.` };
    }
    if (room.state.phase !== 'lobby') {
      return {
        ok: false,
        error: `Phòng #${roomCode} đang trong trận đấu, không thể vào giữa ván.`,
      };
    }
    if (room.state.players.length >= room.state.settings.maxPlayers) {
      return { ok: false, error: `Phòng #${roomCode} đã đủ người chơi.` };
    }

    if (this.socketToSession.has(socketId)) {
      this.leaveRoom(socketId);
    }

    const playerId = `p_${crypto.randomUUID().slice(0, 8)}`;
    const reconnectToken = crypto.randomUUID();
    const now = Date.now();

    room.state = applyAction(
      room.state,
      {
        type: 'ADD_HUMAN_PLAYER',
        playerId,
        name: cleanName,
        avatar,
      },
      now
    );

    room.tokens.set(playerId, reconnectToken);
    room.playerToSocket.set(playerId, socketId);
    this.socketToSession.set(socketId, { roomCode, playerId });
    this.scheduleGcIfAllDisconnected(room);

    this.broadcastRoom(room);

    return {
      ok: true,
      roomCode,
      playerId,
      reconnectToken,
      view: getPlayerView(room.state, playerId),
      serverNow: now,
    };
  }

  reconnectPlayer(
    socketId: string,
    rawRoomCode: string,
    playerId: string,
    reconnectToken: string
  ): RoomSessionAck {
    const roomCode = rawRoomCode.trim().toUpperCase().slice(0, 4);
    const room = this.rooms.get(roomCode);
    if (!room) {
      return { ok: false, error: `Phòng #${roomCode} không còn tồn tại.` };
    }
    const expectedToken = room.tokens.get(playerId);
    if (!expectedToken || expectedToken !== reconnectToken) {
      return { ok: false, error: 'Phiên kết nối không hợp lệ hoặc đã hết hạn.' };
    }
    const exists = room.state.players.some((p) => p.id === playerId && !p.isBot);
    if (!exists) {
      return { ok: false, error: 'Không tìm thấy vị trí của bạn trong phòng.' };
    }

    // Detach previous socket if any
    const prevSocket = room.playerToSocket.get(playerId);
    if (prevSocket && prevSocket !== socketId) {
      this.socketToSession.delete(prevSocket);
    }

    if (this.socketToSession.has(socketId)) {
      const curr = this.socketToSession.get(socketId)!;
      if (curr.roomCode !== roomCode || curr.playerId !== playerId) {
        this.leaveRoom(socketId);
      }
    }

    const now = Date.now();
    room.playerToSocket.set(playerId, socketId);
    this.socketToSession.set(socketId, { roomCode, playerId });
    room.state = applyAction(
      room.state,
      { type: 'SET_PLAYER_CONNECTED', playerId, isConnected: true },
      now
    );

    this.scheduleGcIfAllDisconnected(room);
    this.broadcastRoom(room);

    return {
      ok: true,
      roomCode,
      playerId,
      reconnectToken,
      view: getPlayerView(room.state, playerId),
      serverNow: now,
    };
  }

  handleDisconnect(socketId: string): void {
    const session = this.socketToSession.get(socketId);
    if (!session) return;
    this.socketToSession.delete(socketId);

    const room = this.rooms.get(session.roomCode);
    if (!room) return;

    if (room.playerToSocket.get(session.playerId) === socketId) {
      room.playerToSocket.delete(session.playerId);
    }

    room.state = applyAction(
      room.state,
      {
        type: 'SET_PLAYER_CONNECTED',
        playerId: session.playerId,
        isConnected: false,
      },
      Date.now()
    );

    if (
      room.state.phase === 'resolving_combo2_steal' &&
      room.state.resolution?.type === 'combo2_steal' &&
      room.state.resolution.actorId === session.playerId
    ) {
      room.stealHover = null;
      this.broadcastStealHover(room, null);
    }

    this.scheduleGcIfAllDisconnected(room);
    this.broadcastRoom(room);
  }

  leaveRoom(socketId: string): SimpleAck {
    const session = this.socketToSession.get(socketId);
    if (!session) return { ok: true };
    this.socketToSession.delete(socketId);

    const room = this.rooms.get(session.roomCode);
    if (!room) return { ok: true };

    room.playerToSocket.delete(session.playerId);
    room.tokens.delete(session.playerId);

    const now = Date.now();
    const inActiveMatch =
      room.state.phase !== 'lobby' && room.state.phase !== 'game_over';

    room.state = applyAction(
      room.state,
      {
        type: 'LEAVE_PLAYER',
        playerId: session.playerId,
        convertToBotInGame: inActiveMatch,
      },
      now
    );

    const hasHumans = room.state.players.some((p) => !p.isBot);
    if (!hasHumans) {
      this.clearRoomTimers(room);
      this.rooms.delete(room.roomCode);
      return { ok: true };
    }

    room.botScheduleKey = '';
    this.scheduleGcIfAllDisconnected(room);
    this.broadcastRoom(room);
    this.ensureAutomationLoop(room);
    return { ok: true };
  }

  handleClientAction(socketId: string, payload: ClientActionPayload): SimpleAck {
    const session = this.socketToSession.get(socketId);
    if (!session) {
      return { ok: false, error: 'Bạn chưa tham gia phòng nào.' };
    }

    const room = this.rooms.get(session.roomCode);
    if (!room) {
      return { ok: false, error: 'Phòng không còn tồn tại.' };
    }

    const actor = room.state.players.find((p) => p.id === session.playerId);
    if (!actor) {
      return { ok: false, error: 'Người chơi không hợp lệ.' };
    }

    const now = Date.now();
    const hostOnlyTypes = new Set<ClientActionPayload['type']>([
      'CREATE_ROOM',
      'ADD_BOT',
      'REMOVE_PLAYER',
      'UPDATE_SETTINGS',
      'START_GAME',
      'PLAY_AGAIN',
      'RETURN_TO_LOBBY',
    ]);

    if (hostOnlyTypes.has(payload.type) && !actor.isHost) {
      return { ok: false, error: 'Chỉ chủ phòng mới có quyền thực hiện thao tác này.' };
    }

    const isGameplayAction =
      payload.type === 'PLAY_CARDS' ||
      payload.type === 'DRAW_CARD' ||
      payload.type === 'PLAY_NOPE' ||
      payload.type === 'PASS_NOPE' ||
      payload.type.startsWith('CONFIRM_');

    if (isGameplayAction && now < room.dealingGraceUntil) {
      return { ok: false, error: 'Đang chia bài, vui lòng chờ giây lát.' };
    }

    // Regenerating room code in lobby keeps all players & re-keys ManagedRoom
    if (payload.type === 'CREATE_ROOM') {
      if (room.state.phase !== 'lobby') {
        return { ok: false, error: 'Chỉ đổi mã phòng khi ở phòng chờ.' };
      }
      const newCode = this.generateUniqueRoomCode();
      const oldCode = room.roomCode;
      room.state = applyAction(
        room.state,
        { type: 'CREATE_ROOM', roomCode: newCode, keepPlayers: true },
        now
      );
      room.roomCode = room.state.roomCode;
      this.rooms.delete(oldCode);
      this.rooms.set(room.roomCode, room);
      for (const [, sess] of this.socketToSession) {
        if (sess.roomCode === oldCode) {
          sess.roomCode = room.roomCode;
        }
      }
      this.broadcastRoom(room);
      return { ok: true };
    }

    let action: GameAction;
    switch (payload.type) {
      case 'UPDATE_PROFILE':
        if (!payload.name.trim()) {
          return { ok: false, error: 'Tên người chơi không được để trống.' };
        }
        action = {
          type: 'UPDATE_PROFILE',
          playerId: actor.id,
          name: payload.name,
          avatar: payload.avatar,
        };
        break;
      case 'ADD_BOT':
        action = { type: 'ADD_BOT', name: payload.name, avatar: payload.avatar };
        break;
      case 'REMOVE_PLAYER': {
        const target = room.state.players.find((p) => p.id === payload.playerId);
        if (target && !target.isBot) {
          // Kick human gracefully if host removes them
          const targetSocket = room.playerToSocket.get(target.id);
          if (targetSocket) {
            this.socketToSession.delete(targetSocket);
            this.options.onSocketClosed?.(
              targetSocket,
              'Chủ phòng đã mời bạn ra khỏi phòng.'
            );
          }
          room.playerToSocket.delete(target.id);
          room.tokens.delete(target.id);
        }
        action = { type: 'REMOVE_PLAYER', playerId: payload.playerId };
        break;
      }
      case 'UPDATE_SETTINGS':
        action = { type: 'UPDATE_SETTINGS', settings: payload.settings };
        break;
      case 'START_GAME':
        if (room.state.players.length < 2) {
          return { ok: false, error: 'Cần tối thiểu 2 người chơi để bắt đầu.' };
        }
        action = { type: 'START_GAME' };
        break;
      case 'PLAY_AGAIN':
        if (room.state.players.length < 2) {
          return { ok: false, error: 'Cần tối thiểu 2 người chơi để chơi tiếp.' };
        }
        action = { type: 'PLAY_AGAIN' };
        break;
      case 'RETURN_TO_LOBBY':
        action = { type: 'RETURN_TO_LOBBY' };
        break;
      case 'PLAY_CARDS':
        action = {
          type: 'PLAY_CARDS',
          playerId: actor.id,
          cardIds: payload.cardIds,
          targetId: payload.targetId,
          requestedCardType: payload.requestedCardType,
        };
        break;
      case 'DRAW_CARD':
        action = { type: 'DRAW_CARD', playerId: actor.id };
        break;
      case 'PLAY_NOPE':
        action = {
          type: 'PLAY_NOPE',
          playerId: actor.id,
          cardId: payload.cardId,
          expectedNopeCount: payload.expectedNopeCount,
        };
        break;
      case 'PASS_NOPE':
        action = { type: 'PASS_NOPE', playerId: actor.id };
        break;
      case 'CONFIRM_INSERT_CARD':
        action = {
          type: 'CONFIRM_INSERT_CARD',
          playerId: actor.id,
          position: payload.position,
        };
        break;
      case 'CONFIRM_SEE_FUTURE':
        action = { type: 'CONFIRM_SEE_FUTURE', playerId: actor.id };
        break;
      case 'CONFIRM_ALTER_FUTURE':
        action = {
          type: 'CONFIRM_ALTER_FUTURE',
          playerId: actor.id,
          orderedCardIds: payload.orderedCardIds,
        };
        break;
      case 'CONFIRM_SHARE_FUTURE_ARRANGE':
        action = {
          type: 'CONFIRM_SHARE_FUTURE_ARRANGE',
          playerId: actor.id,
          orderedCardIds: payload.orderedCardIds,
        };
        break;
      case 'CONFIRM_SHARE_FUTURE_VIEW':
        action = { type: 'CONFIRM_SHARE_FUTURE_VIEW', playerId: actor.id };
        break;
      case 'CONFIRM_GIVE_CARD':
        action = {
          type: 'CONFIRM_GIVE_CARD',
          playerId: actor.id,
          cardId: payload.cardId,
        };
        break;
      case 'CONFIRM_STEAL_CARD':
        action = {
          type: 'CONFIRM_STEAL_CARD',
          playerId: actor.id,
          cardIndex: payload.cardIndex,
        };
        break;
      case 'CONFIRM_NAME_CARD':
        action = {
          type: 'CONFIRM_NAME_CARD',
          playerId: actor.id,
          requestedCardType: payload.requestedCardType,
        };
        break;
      case 'SEND_EMOTE': {
        const cleanEmoji = payload.emoji.trim().slice(0, 28);
        if (!cleanEmoji) {
          return { ok: false, error: 'Biểu cảm không hợp lệ.' };
        }
        action = {
          type: 'SEND_EMOTE',
          playerId: actor.id,
          emoji: cleanEmoji,
        };
        break;
      }
    }

    const prevState = room.state;
    const nextState = applyAction(prevState, action, now);
    if (nextState === prevState) {
      return { ok: false, error: 'Thao tác không hợp lệ ở thời điểm hiện tại.' };
    }

    if (
      (action.type === 'START_GAME' || action.type === 'PLAY_AGAIN') &&
      nextState.phase === 'playing'
    ) {
      const graceMs =
        this.options.dealingGraceMsOverride ??
        computeDealingGraceMs(nextState.players.length);
      room.dealingGraceUntil = now + graceMs;
      room.state = {
        ...nextState,
        turnStartedAt: room.dealingGraceUntil,
      };
    } else {
      if (nextState.phase === 'lobby') {
        room.dealingGraceUntil = 0;
      }
      room.state = nextState;
    }

    room.botScheduleKey = '';
    room.nopeWaitKey = '';
    this.broadcastRoom(room);
    this.ensureAutomationLoop(room);
    return { ok: true };
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      this.clearRoomTimers(room);
    }
    this.rooms.clear();
    this.socketToSession.clear();
  }
}
