import { io, Socket } from 'socket.io-client';
import type {
  ClientActionPayload,
  ClientToServerEvents,
  RoomSessionAck,
  RoomStatePayload,
  ServerToClientEvents,
  SimpleAck,
  StealHoverPayload,
} from '../../server/protocol';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

const SERVER_URL =
  import.meta.env.VITE_SERVER_URL?.trim() ||
  (typeof window !== 'undefined' ? window.location.origin : '');

class GameSocketClient {
  private socket: Socket<ServerToClientEvents, ClientToServerEvents> | null =
    null;

  connect(): Socket<ServerToClientEvents, ClientToServerEvents> {
    if (this.socket) return this.socket;
    this.socket = io(SERVER_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
    });
    return this.socket;
  }

  getSocket(): Socket<ServerToClientEvents, ClientToServerEvents> {
    return this.connect();
  }

  createRoom(name: string, avatar: string): Promise<RoomSessionAck> {
    const s = this.connect();
    return new Promise((resolve) => {
      s.emit('room:create', { name, avatar }, (res) => {
        resolve(res);
      });
    });
  }

  joinRoom(
    roomCode: string,
    name: string,
    avatar: string
  ): Promise<RoomSessionAck> {
    const s = this.connect();
    return new Promise((resolve) => {
      s.emit('room:join', { roomCode, name, avatar }, (res) => {
        resolve(res);
      });
    });
  }

  reconnectRoom(
    roomCode: string,
    playerId: string,
    reconnectToken: string
  ): Promise<RoomSessionAck> {
    const s = this.connect();
    return new Promise((resolve) => {
      s.emit('room:reconnect', { roomCode, playerId, reconnectToken }, (res) => {
        resolve(res);
      });
    });
  }

  leaveRoom(): Promise<SimpleAck> {
    const s = this.connect();
    return new Promise((resolve) => {
      s.emit('room:leave', (res) => {
        resolve(res ?? { ok: true });
      });
    });
  }

  sendAction(payload: ClientActionPayload): Promise<SimpleAck> {
    const s = this.connect();
    return new Promise((resolve) => {
      s.emit('room:action', payload, (res) => {
        resolve(res ?? { ok: true });
      });
    });
  }

  emitStealHover(cardIndex: number | null): void {
    const s = this.connect();
    if (!s.connected) return;
    s.emit('room:steal_hover', { cardIndex });
  }

  onStealHover(cb: (payload: StealHoverPayload | null) => void): () => void {
    const s = this.connect();
    s.on('room:steal_hover', cb);
    return () => {
      s.off('room:steal_hover', cb);
    };
  }

  onState(cb: (payload: RoomStatePayload) => void): () => void {
    const s = this.connect();
    s.on('room:state', cb);
    return () => {
      s.off('room:state', cb);
    };
  }

  onError(cb: (payload: { message: string }) => void): () => void {
    const s = this.connect();
    s.on('room:error', cb);
    return () => {
      s.off('room:error', cb);
    };
  }

  onClosed(cb: (payload: { reason: string }) => void): () => void {
    const s = this.connect();
    s.on('room:closed', cb);
    return () => {
      s.off('room:closed', cb);
    };
  }

  onStatusChange(cb: (status: ConnectionStatus) => void): () => void {
    const s = this.connect();
    const update = () => {
      cb(s.connected ? 'connected' : s.active ? 'connecting' : 'disconnected');
    };
    s.on('connect', update);
    s.on('disconnect', update);
    s.io.on('reconnect_attempt', () => cb('connecting'));
    update();
    return () => {
      s.off('connect', update);
      s.off('disconnect', update);
    };
  }
}

export const gameSocket = new GameSocketClient();
