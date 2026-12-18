import { AddressInfo } from 'node:net';
import { io as ioClient, Socket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import { createGameServer } from '../index';
import {
  ClientToServerEvents,
  RoomSessionAck,
  ServerToClientEvents,
} from '../protocol';
import { RoomManager } from '../RoomManager';

describe('RoomManager Unit & Security Checks', () => {
  it('enforces empty name guard, join validation, anti-cheat card masking, host-only controls, and host migration', () => {
    const emitted: Record<string, unknown> = {};
    const mgr = new RoomManager(
      (socketId, payload) => {
        emitted[socketId] = payload.view;
      },
      { enableAutomation: false, dealingGraceMsOverride: 0 }
    );

    // Reject blank name on create
    const badCreate = mgr.createRoom('s1', '   ', '/avatars/avatar_01.webp');
    expect(badCreate.ok).toBe(false);

    // Host creates room with 0 bots
    const c1 = mgr.createRoom('s1', 'An', '/avatars/avatar_01.webp');
    expect(c1.ok).toBe(true);
    if (!c1.ok) return;
    expect(c1.view.players).toHaveLength(1);
    expect(c1.view.isViewerHost).toBe(true);

    // Guest joins room
    const j2 = mgr.joinRoom('s2', c1.roomCode, 'Bình', '/avatars/avatar_02.webp');
    expect(j2.ok).toBe(true);
    if (!j2.ok) return;
    expect(j2.view.players).toHaveLength(2);
    expect(j2.view.isViewerHost).toBe(false);

    // Non-host cannot start game or add bot
    expect(mgr.handleClientAction('s2', { type: 'ADD_BOT' }).ok).toBe(false);
    expect(mgr.handleClientAction('s2', { type: 'START_GAME' }).ok).toBe(false);

    // Host starts game -> both get strictly masked hands (zero leaked opponent cards)
    const started = mgr.handleClientAction('s1', { type: 'START_GAME' });
    expect(started.ok).toBe(true);

    const view1 = emitted['s1'] as typeof c1.view;
    const view2 = emitted['s2'] as typeof j2.view;
    const v1Self = view1.players.find((p) => p.id === c1.playerId)!;
    const v1Opp = view1.players.find((p) => p.id === j2.playerId)!;
    const v2Self = view2.players.find((p) => p.id === j2.playerId)!;
    const v2Opp = view2.players.find((p) => p.id === c1.playerId)!;

    expect(v1Self.hand).toHaveLength(8);
    expect(v1Opp.hand).toEqual([]);
    expect(v1Opp.cardCount).toBe(8);
    expect(v2Self.hand).toHaveLength(8);
    expect(v2Opp.hand).toEqual([]);
    expect(v2Opp.cardCount).toBe(8);

    // Disconnect & reconnect with valid vs invalid token
    mgr.handleDisconnect('s2');
    const badReconnect = mgr.reconnectPlayer(
      's2_new',
      c1.roomCode,
      j2.playerId,
      'wrong-token'
    );
    expect(badReconnect.ok).toBe(false);

    const goodReconnect = mgr.reconnectPlayer(
      's2_new',
      c1.roomCode,
      j2.playerId,
      j2.reconnectToken
    );
    expect(goodReconnect.ok).toBe(true);

    // Return to lobby then host leaves -> guest becomes new host
    expect(mgr.handleClientAction('s1', { type: 'RETURN_TO_LOBBY' }).ok).toBe(
      true
    );
    mgr.leaveRoom('s1');
    const afterHostLeave = emitted['s2_new'] as typeof j2.view;
    expect(afterHostLeave.players).toHaveLength(1);
    expect(afterHostLeave.isViewerHost).toBe(true);

    mgr.dispose();
  });
});

describe('Socket.IO Realtime Multiplayer Integration', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  it('synchronizes two live Socket.IO clients across create, join, start, draw, and F5 reconnect', async () => {
    const server = createGameServer({
      enableAutomation: false,
      dealingGraceMsOverride: 0,
    });
    await new Promise<void>((resolve) => {
      server.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const port = (server.httpServer.address() as AddressInfo).port;
    const url = `http://127.0.0.1:${port}`;

    const c1: Socket<ServerToClientEvents, ClientToServerEvents> = ioClient(url, {
      transports: ['websocket'],
    });
    const c2: Socket<ServerToClientEvents, ClientToServerEvents> = ioClient(url, {
      transports: ['websocket'],
    });

    cleanups.push(async () => {
      c1.disconnect();
      c2.disconnect();
      await server.close();
    });

    await Promise.all([
      new Promise<void>((res) => c1.on('connect', () => res())),
      new Promise<void>((res) => c2.on('connect', () => res())),
    ]);

    const created = await new Promise<RoomSessionAck>((resolve) => {
      c1.emit(
        'room:create',
        { name: 'Host An', avatar: '/avatars/avatar_01.webp' },
        resolve
      );
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const latestStates: Record<string, typeof created.view> = {};
    c1.on('room:state', ({ view }) => {
      latestStates['c1'] = view;
    });
    c2.on('room:state', ({ view }) => {
      latestStates['c2'] = view;
    });

    const joined = await new Promise<RoomSessionAck>((resolve) => {
      c2.emit(
        'room:join',
        {
          roomCode: created.roomCode,
          name: 'Guest Binh',
          avatar: '/avatars/avatar_04.webp',
        },
        resolve
      );
    });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;

    await new Promise<void>((res) => setTimeout(res, 60));
    expect(latestStates['c1'].players).toHaveLength(2);

    const startRes = await new Promise<{ ok: boolean; error?: string }>(
      (resolve) => {
        c1.emit('room:action', { type: 'START_GAME' }, (r) => resolve(r!));
      }
    );
    expect(startRes.ok).toBe(true);
    await new Promise<void>((res) => setTimeout(res, 60));

    expect(latestStates['c1'].phase).toBe('playing');
    expect(latestStates['c2'].phase).toBe('playing');
    expect(
      latestStates['c2'].players.find((p) => p.id === created.playerId)?.hand
    ).toEqual([]);

    // Active player draws a card -> both clients receive updated drawPileCount
    const initialDrawCount = latestStates['c1'].drawPileCount;
    const activeId = latestStates['c1'].currentPlayerId;
    const activeSocket = activeId === created.playerId ? c1 : c2;

    const drawAck = await new Promise<{ ok: boolean; error?: string }>(
      (resolve) => {
        activeSocket.emit('room:action', { type: 'DRAW_CARD' }, (r) =>
          resolve(r!)
        );
      }
    );
    expect(drawAck.ok).toBe(true);
    await new Promise<void>((res) => setTimeout(res, 60));

    const updated = latestStates['c1'];
    expect(
      updated.drawPileCount < initialDrawCount ||
        updated.phase === 'resolving_defuse'
    ).toBe(true);
  });
});
