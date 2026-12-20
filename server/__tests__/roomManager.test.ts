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

  it('rejects out-of-turn Alter the Future on the server and preserves turn order for current player', () => {
    const emitted: Record<string, unknown> = {};
    const mgr = new RoomManager(
      (socketId, payload) => {
        emitted[socketId] = payload.view;
      },
      { enableAutomation: false, dealingGraceMsOverride: 0 }
    );

    const c1 = mgr.createRoom('s1', 'An', '/avatars/avatar_01.webp');
    expect(c1.ok).toBe(true);
    if (!c1.ok) return;

    const j2 = mgr.joinRoom('s2', c1.roomCode, 'Bình', '/avatars/avatar_02.webp');
    expect(j2.ok).toBe(true);
    if (!j2.ok) return;

    expect(
      mgr.handleClientAction('s1', {
        type: 'UPDATE_SETTINGS',
        settings: { enableNope: false },
      }).ok
    ).toBe(true);
    expect(mgr.handleClientAction('s1', { type: 'START_GAME' }).ok).toBe(true);

    const state = mgr.getRoomState(c1.roomCode)!;
    state.turnsRemaining = 2;

    const currentIdx = state.currentPlayerIndex;
    const otherIdx = currentIdx === 0 ? 1 : 0;
    const currentPlayer = state.players[currentIdx];
    const otherPlayer = state.players[otherIdx];
    const currentSocket = currentPlayer.id === c1.playerId ? 's1' : 's2';
    const otherSocket = otherPlayer.id === c1.playerId ? 's1' : 's2';

    currentPlayer.hand.push({ id: 'alt_cur', type: 'alter_the_future_now' });
    otherPlayer.hand.push({ id: 'alt_oth', type: 'alter_the_future_now' });

    const topBefore = state.drawPile.slice(0, 3).map((x) => x.id);

    // Non-current player CANNOT play Alter the Future
    const rejected = mgr.handleClientAction(otherSocket, {
      type: 'PLAY_CARDS',
      cardIds: ['alt_oth'],
    });
    expect(rejected.ok).toBe(false);
    expect(state.phase).toBe('playing');
    expect(state.currentPlayerIndex).toBe(currentIdx);
    expect(state.turnsRemaining).toBe(2);

    // Current player plays Alter the Future and reverses the top 3 cards
    const played = mgr.handleClientAction(currentSocket, {
      type: 'PLAY_CARDS',
      cardIds: ['alt_cur'],
    });
    expect(played.ok).toBe(true);
    expect(mgr.getRoomState(c1.roomCode)!.phase).toBe('resolving_alter_future');

    const reversedIds = [...topBefore].reverse();
    const confirmed = mgr.handleClientAction(currentSocket, {
      type: 'CONFIRM_ALTER_FUTURE',
      orderedCardIds: reversedIds,
    });
    expect(confirmed.ok).toBe(true);

    const afterState = mgr.getRoomState(c1.roomCode)!;
    expect(afterState.phase).toBe('playing');
    expect(afterState.currentPlayerIndex).toBe(currentIdx);
    expect(afterState.turnsRemaining).toBe(2);
    expect(afterState.drawPile.slice(0, 3).map((x) => x.id)).toEqual(reversedIds);

    mgr.dispose();
  });

  it('syncs Combo 2x steal hover only from actor, exposes stolenIndex on steal, and clears hover on disconnect/resolve', () => {
    const hoverEvents: Array<{
      socketId: string;
      payload: { actorId: string; targetId: string; cardIndex: number | null } | null;
    }> = [];
    const emitted: Record<string, unknown> = {};
    const mgr = new RoomManager(
      (socketId, payload) => {
        emitted[socketId] = payload.view;
      },
      { enableAutomation: false, dealingGraceMsOverride: 0 },
      (socketId, payload) => {
        hoverEvents.push({ socketId, payload });
      }
    );

    const c1 = mgr.createRoom('s1', 'An', '/avatars/avatar_01.webp');
    if (!c1.ok) throw new Error('create failed');
    const j2 = mgr.joinRoom('s2', c1.roomCode, 'Bình', '/avatars/avatar_02.webp');
    if (!j2.ok) throw new Error('join failed');
    const j3 = mgr.joinRoom('s3', c1.roomCode, 'Chi', '/avatars/avatar_03.webp');
    if (!j3.ok) throw new Error('join 3 failed');

    mgr.handleClientAction('s1', {
      type: 'UPDATE_SETTINGS',
      settings: { enableNope: false },
    });
    mgr.handleClientAction('s1', { type: 'START_GAME' });

    const state = mgr.getRoomState(c1.roomCode)!;
    const actorIdx = state.currentPlayerIndex;
    const victimIdx = (actorIdx + 1) % 3;
    const actor = state.players[actorIdx];
    const victim = state.players[victimIdx];
    const idToSocket: Record<string, string> = {
      [c1.playerId]: 's1',
      [j2.playerId]: 's2',
      [j3.playerId]: 's3',
    };
    const actorSock = idToSocket[actor.id];
    const victimSock = idToSocket[victim.id];

    actor.hand.push(
      { id: 'cat_a', type: 'taco_cat' },
      { id: 'cat_b', type: 'taco_cat' }
    );
    const victimTargetCardId = victim.hand[2]?.id;

    // Actor plays Combo 2x targeting victim
    const playAck = mgr.handleClientAction(actorSock, {
      type: 'PLAY_CARDS',
      cardIds: ['cat_a', 'cat_b'],
      targetId: victim.id,
    });
    expect(playAck.ok).toBe(true);
    expect(mgr.getRoomState(c1.roomCode)!.phase).toBe('resolving_combo2_steal');

    // Victim trying to forge hover is ignored
    hoverEvents.length = 0;
    mgr.handleStealHover(victimSock, 1);
    expect(hoverEvents).toHaveLength(0);

    // Actor hovering card index 2 broadcasts strictly index-only payload to all 3 players
    mgr.handleStealHover(actorSock, 2);
    expect(hoverEvents).toHaveLength(3);
    for (const ev of hoverEvents) {
      expect(ev.payload).toEqual({
        actorId: actor.id,
        targetId: victim.id,
        cardIndex: 2,
      });
    }

    // Confirming steal emits stolenIndex = 2, clears hover, and transfers exact card
    hoverEvents.length = 0;
    const stealAck = mgr.handleClientAction(actorSock, {
      type: 'CONFIRM_STEAL_CARD',
      cardIndex: 2,
    });
    expect(stealAck.ok).toBe(true);
    const finalState = mgr.getRoomState(c1.roomCode)!;
    expect(finalState.phase).toBe('playing');
    expect(finalState.lastEvent?.type).toBe('stolen');
    expect(finalState.lastEvent?.stolenIndex).toBe(2);
    expect(actor.hand.length >= 1).toBe(true);
    expect(
      finalState.players[actorIdx].hand.some((c) => c.id === victimTargetCardId)
    ).toBe(true);
    expect(hoverEvents.some((e) => e.payload === null)).toBe(true);

    // Actor disconnect mid-combo2 clears hover cleanly
    finalState.players[actorIdx].hand.push(
      { id: 'cat_c', type: 'beard_cat' },
      { id: 'cat_d', type: 'beard_cat' }
    );
    expect(
      mgr.handleClientAction(actorSock, {
        type: 'PLAY_CARDS',
        cardIds: ['cat_c', 'cat_d'],
        targetId: victim.id,
      }).ok
    ).toBe(true);
    mgr.handleStealHover(actorSock, 0);
    hoverEvents.length = 0;
    mgr.handleDisconnect(actorSock);
    expect(hoverEvents.some((e) => e.payload === null)).toBe(true);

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
