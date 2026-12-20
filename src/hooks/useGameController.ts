import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAnimationSystem } from '../animations';
import { AVATAR_PRESETS, DEFAULT_AVATAR } from '../config/cardAssets';
import {
  CardType,
  DEFAULT_SETTINGS,
  PlayerView,
  RoomSettings,
} from '../engine';
import { ConnectionStatus, gameSocket } from '../network/socketClient';
import type { StealHoverPayload } from '../../server/protocol';
import {
  clearInviteCodeFromUrl,
  clearRoomSession,
  loadActiveTabSession,
  loadResumableLastSession,
  readInviteCodeFromUrl,
  saveRoomSession,
  StoredRoomSession,
} from '../network/sessionStorage';
import { soundEngine } from '../utils/sound';

const LEGACY_PROFILE_STORAGE_KEY = 'meo_no_profile_v1';
const PROFILE_STORAGE_KEY = 'meo_no_profile_v2';

function loadSavedProfile(): { name: string; avatar: string } {
  let fallbackAvatar = DEFAULT_AVATAR;
  try {
    const legacyRaw = localStorage.getItem(LEGACY_PROFILE_STORAGE_KEY);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw) as { avatar?: string };
      if (legacyParsed.avatar && AVATAR_PRESETS.includes(legacyParsed.avatar)) {
        fallbackAvatar = legacyParsed.avatar;
      }
      localStorage.removeItem(LEGACY_PROFILE_STORAGE_KEY);
    }

    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { name?: string; avatar?: string };
      const avatar =
        parsed.avatar && AVATAR_PRESETS.includes(parsed.avatar)
          ? parsed.avatar
          : fallbackAvatar;
      return {
        name: parsed.name?.trim() || '',
        avatar,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { name: '', avatar: fallbackAvatar };
}

export interface EmoteBubble {
  playerId: string;
  emoji: string;
  seq: number;
}

export function useGameController() {
  const [profile, setProfile] = useState<{ name: string; avatar: string }>(() =>
    loadSavedProfile()
  );
  const [serverView, setServerView] = useState<PlayerView | null>(null);
  const [serverTimeOffsetMs, setServerTimeOffsetMs] = useState<number>(0);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('connecting');
  const [roomError, setRoomError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [inviteRoomCode, setInviteRoomCode] = useState<string | null>(() =>
    readInviteCodeFromUrl()
  );
  const [resumableSession, setResumableSession] =
    useState<StoredRoomSession | null>(() =>
      loadActiveTabSession() ? null : loadResumableLastSession()
    );

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isMuted, setIsMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [activeEmotes, setActiveEmotes] = useState<Record<string, EmoteBubble>>(
    {}
  );
  const [stealHover, setStealHover] = useState<StealHoverPayload | null>(null);

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const serverViewRef = useRef(serverView);
  serverViewRef.current = serverView;
  const lastHandledEventSeqRef = useRef<number>(0);
  const dealingCompletedAtRef = useRef<number>(0);
  const reconnectAttemptedRef = useRef<boolean>(false);

  const synthesizedLobbyView: PlayerView = useMemo(
    () => ({
      roomCode: '',
      phase: 'lobby',
      settings: { ...DEFAULT_SETTINGS },
      viewerId: 'local_preview',
      isViewerHost: true,
      players: [
        {
          id: 'local_preview',
          name: profile.name,
          avatar: profile.avatar,
          isBot: false,
          isHost: true,
          isAlive: true,
          isConnected: true,
          cardCount: 0,
          hand: [],
        },
      ],
      drawPileCount: 0,
      explodingKittensLeft: 0,
      topDiscard: null,
      recentDiscardCards: [],
      lastDiscardActorId: null,
      discardCount: 0,
      currentPlayerIndex: 0,
      currentPlayerId: 'local_preview',
      turnsRemaining: 1,
      pendingAction: null,
      resolution: null,
      winnerId: null,
      logs: [],
      lastEvent: null,
      turnStartedAt: nowMs,
      stats: {
        turnsPlayed: 0,
        totalNopes: 0,
        totalDefuses: 0,
        totalExplosions: 0,
      },
      canViewerPlay: false,
      canViewerNope: false,
      canViewerAlterNow: false,
      hasViewerPassedNope: false,
    }),
    [profile.name, profile.avatar, nowMs]
  );

  const activeView = serverView ?? synthesizedLobbyView;

  const handleDealingComplete = useCallback(() => {
    const t = Date.now();
    dealingCompletedAtRef.current = t;
    setNowMs(t);
  }, []);

  const {
    anim,
    capturePreActionRects,
    capturePreActionAnchor,
    triggerTimerWarning,
    markCardsPreStaged,
    unmarkCardsPreStaged,
    flyComboToDiscard,
    flyComboBackToHand,
  } = useAnimationSystem(activeView, handleDealingComplete);

  const animRef = useRef(anim);
  animRef.current = anim;

  // Socket lifecycle & F5 auto-reconnect
  useEffect(() => {
    gameSocket.connect();

    const offStatus = gameSocket.onStatusChange(async (status) => {
      setConnectionStatus(status);
      if (status === 'connected') {
        const activeTab = loadActiveTabSession();
        if (activeTab && !reconnectAttemptedRef.current) {
          reconnectAttemptedRef.current = true;
          const res = await gameSocket.reconnectRoom(
            activeTab.roomCode,
            activeTab.playerId,
            activeTab.reconnectToken
          );
          if (res.ok) {
            setServerTimeOffsetMs(res.serverNow - Date.now());
            setServerView(res.view);
            setResumableSession(null);
            setRoomError(null);
          } else {
            clearRoomSession(true);
            setServerView(null);
          }
        } else if (serverViewRef.current) {
          // Reconnect after brief network drop mid-session
          const currentTab = loadActiveTabSession();
          if (currentTab) {
            const res = await gameSocket.reconnectRoom(
              currentTab.roomCode,
              currentTab.playerId,
              currentTab.reconnectToken
            );
            if (res.ok) {
              setServerTimeOffsetMs(res.serverNow - Date.now());
              setServerView(res.view);
            }
          }
        }
      } else if (status === 'disconnected') {
        reconnectAttemptedRef.current = false;
      }
    });

    const offState = gameSocket.onState(({ view: nextView, serverNow }) => {
      setServerTimeOffsetMs(serverNow - Date.now());
      setServerView(nextView);
      const savedTab = loadActiveTabSession();
      if (savedTab && savedTab.roomCode !== nextView.roomCode) {
        saveRoomSession({
          roomCode: nextView.roomCode,
          playerId: nextView.viewerId,
          reconnectToken: savedTab.reconnectToken,
        });
      }
    });

    const offError = gameSocket.onError(({ message }) => {
      setRoomError(message);
    });

    const offClosed = gameSocket.onClosed(({ reason }) => {
      clearRoomSession(true);
      setServerView(null);
      setStealHover(null);
      setRoomError(reason);
    });

    const offStealHover = gameSocket.onStealHover((payload) => {
      setStealHover(payload);
    });

    return () => {
      offStatus();
      offState();
      offError();
      offClosed();
      offStealHover();
    };
  }, []);

  // Reset event tracker & ephemeral hover highlight on room change or phase exit
  useEffect(() => {
    lastHandledEventSeqRef.current = activeView.lastEvent?.seq ?? 0;
    setStealHover(null);
  }, [activeView.roomCode]);

  useEffect(() => {
    if (activeView.phase !== 'resolving_combo2_steal') {
      setStealHover(null);
    }
  }, [activeView.phase]);

  // Trigger audio + floating emotes when game events arrive from server
  useEffect(() => {
    const ev = activeView.lastEvent;
    if (!ev || ev.seq === lastHandledEventSeqRef.current) return;
    lastHandledEventSeqRef.current = ev.seq;

    switch (ev.type) {
      case 'explosion':
        soundEngine.play('explosion');
        break;
      case 'defused':
        soundEngine.play('defuse');
        break;
      case 'noped':
        soundEngine.play('nope');
        break;
      case 'yup':
        soundEngine.play('yup');
        break;
      case 'shuffled':
        soundEngine.play('shuffle');
        break;
      case 'victory':
        soundEngine.play('victory');
        break;
      case 'emote': {
        if (ev.detail) {
          soundEngine.play('emote');
          setActiveEmotes((prev) => ({
            ...prev,
            [ev.actorId]: {
              playerId: ev.actorId,
              emoji: ev.detail!,
              seq: ev.seq,
            },
          }));
          window.setTimeout(() => {
            setActiveEmotes((prev) => {
              if (prev[ev.actorId]?.seq !== ev.seq) return prev;
              const copy = { ...prev };
              delete copy[ev.actorId];
              return copy;
            });
          }, 2200);
        }
        break;
      }
    }
  }, [activeView.lastEvent]);

  // Heartbeat tension when draw pile drops below 5 cards on turn changes
  useEffect(() => {
    if (
      activeView.phase === 'playing' &&
      activeView.drawPileCount > 0 &&
      activeView.drawPileCount < 5
    ) {
      soundEngine.play('heartbeat');
    }
  }, [
    activeView.phase,
    activeView.currentPlayerIndex,
    activeView.drawPileCount,
  ]);

  // Synced client countdown ticker for UI display
  const panicTriggeredTurnRef = useRef<string>('');
  useEffect(() => {
    if (activeView.phase === 'lobby' || activeView.phase === 'game_over') {
      return;
    }

    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);

      const current = serverViewRef.current;
      if (!current || animRef.current.isDealing) return;

      if (
        current.phase === 'playing' &&
        current.settings.turnTimeSeconds > 0
      ) {
        const syncedNow = now + serverTimeOffsetMs;
        const remaining =
          current.settings.turnTimeSeconds -
          (syncedNow - current.turnStartedAt) / 1000;
        const turnKey = `${current.currentPlayerId}:${current.turnStartedAt}`;
        if (
          remaining <= 0.6 &&
          panicTriggeredTurnRef.current !== turnKey
        ) {
          panicTriggeredTurnRef.current = turnKey;
          triggerTimerWarning(() => {});
        }
      }
    }, 200);

    return () => window.clearInterval(timer);
  }, [
    activeView.phase,
    serverTimeOffsetMs,
    triggerTimerWarning,
  ]);

  const view: PlayerView = useMemo(() => {
    if (!anim.isDealing) return activeView;
    return {
      ...activeView,
      canViewerPlay: false,
      canViewerAlterNow: false,
    };
  }, [activeView, anim.isDealing]);

  const turnSecondsLeft = useMemo(() => {
    const syncedNow = nowMs + serverTimeOffsetMs;
    if (activeView.phase === 'nope_window' && activeView.pendingAction) {
      return Math.max(0, (activeView.pendingAction.expiresAt - syncedNow) / 1000);
    }
    if (activeView.settings.turnTimeSeconds === 0) return null;
    if (anim.isDealing) {
      return activeView.settings.turnTimeSeconds;
    }
    const limitSec =
      activeView.phase === 'playing'
        ? activeView.settings.turnTimeSeconds
        : Math.max(25, activeView.settings.turnTimeSeconds);
    const effectiveStart = Math.max(
      activeView.turnStartedAt,
      dealingCompletedAtRef.current
    );
    const elapsed = (syncedNow - effectiveStart) / 1000;
    return Math.max(0, Math.min(limitSec, limitSec - elapsed));
  }, [
    activeView.phase,
    activeView.pendingAction,
    activeView.settings.turnTimeSeconds,
    activeView.turnStartedAt,
    anim.isDealing,
    nowMs,
    serverTimeOffsetMs,
  ]);

  const toggleMute = useCallback(() => {
    const next = !soundEngine.isMuted();
    soundEngine.setMuted(next);
    setIsMuted(next);
  }, []);

  const updateProfile = useCallback((name: string, avatar: string) => {
    setProfile({ name, avatar });
    try {
      localStorage.setItem(
        PROFILE_STORAGE_KEY,
        JSON.stringify({ name: name.trim(), avatar })
      );
    } catch {
      // ignore
    }
    if (serverViewRef.current && name.trim().length > 0) {
      void gameSocket.sendAction({ type: 'UPDATE_PROFILE', name, avatar });
    }
  }, []);

  const applySessionAck = useCallback(
    (res: Awaited<ReturnType<typeof gameSocket.createRoom>>): boolean => {
      if (!res.ok) {
        setRoomError(res.error);
        return false;
      }
      saveRoomSession({
        roomCode: res.roomCode,
        playerId: res.playerId,
        reconnectToken: res.reconnectToken,
      });
      setServerTimeOffsetMs(res.serverNow - Date.now());
      setServerView(res.view);
      setRoomError(null);
      setResumableSession(null);
      setInviteRoomCode(null);
      clearInviteCodeFromUrl();
      return true;
    },
    []
  );

  const actions = useMemo(
    () => ({
      updateProfile,
      clearError: () => setRoomError(null),
      dismissResumableSession: () => {
        clearRoomSession(true);
        setResumableSession(null);
      },
      createRoom: async (regenerateCurrentRoom = false): Promise<boolean> => {
        soundEngine.play('click');
        setRoomError(null);
        if (regenerateCurrentRoom && serverViewRef.current) {
          const res = await gameSocket.sendAction({
            type: 'CREATE_ROOM',
            keepPlayers: true,
          });
          if (!res.ok && res.error) setRoomError(res.error);
          return res.ok;
        }
        setIsBusy(true);
        try {
          const { name, avatar } = profileRef.current;
          const res = await gameSocket.createRoom(name, avatar);
          return applySessionAck(res);
        } finally {
          setIsBusy(false);
        }
      },
      joinRoom: async (roomCode: string): Promise<boolean> => {
        soundEngine.play('click');
        setRoomError(null);
        setIsBusy(true);
        try {
          const { name, avatar } = profileRef.current;
          const res = await gameSocket.joinRoom(roomCode, name, avatar);
          return applySessionAck(res);
        } finally {
          setIsBusy(false);
        }
      },
      reconnectSavedRoom: async (): Promise<boolean> => {
        const saved = resumableSession;
        if (!saved) return false;
        soundEngine.play('click');
        setRoomError(null);
        setIsBusy(true);
        try {
          const res = await gameSocket.reconnectRoom(
            saved.roomCode,
            saved.playerId,
            saved.reconnectToken
          );
          if (!res.ok) {
            clearRoomSession(true);
            setResumableSession(null);
            setRoomError(res.error);
            return false;
          }
          return applySessionAck(res);
        } finally {
          setIsBusy(false);
        }
      },
      leaveRoom: async (): Promise<void> => {
        soundEngine.play('click');
        await gameSocket.leaveRoom();
        clearRoomSession(true);
        setServerView(null);
        setRoomError(null);
      },
      addBot: () => {
        soundEngine.play('click');
        void gameSocket.sendAction({ type: 'ADD_BOT' });
      },
      removePlayer: (playerId: string) => {
        soundEngine.play('click');
        void gameSocket.sendAction({ type: 'REMOVE_PLAYER', playerId });
      },
      updateSettings: (settings: Partial<RoomSettings>) => {
        soundEngine.play('click');
        void gameSocket.sendAction({ type: 'UPDATE_SETTINGS', settings });
      },
      startGame: () => {
        soundEngine.play('shuffle');
        void gameSocket.sendAction({ type: 'START_GAME' });
      },
      playAgain: () => {
        soundEngine.play('shuffle');
        void gameSocket.sendAction({ type: 'PLAY_AGAIN' });
      },
      returnToLobby: () => {
        soundEngine.play('click');
        void gameSocket.sendAction({ type: 'RETURN_TO_LOBBY' });
      },
      playCards: async (
        cardIds: string[],
        targetId?: string,
        requestedCardType?: CardType
      ): Promise<boolean> => {
        if (animRef.current.isDealing) return false;
        capturePreActionRects(cardIds);
        soundEngine.play('play');
        const res = await gameSocket.sendAction({
          type: 'PLAY_CARDS',
          cardIds,
          targetId,
          requestedCardType,
        });
        if (!res.ok) {
          unmarkCardsPreStaged(cardIds);
        }
        return res.ok;
      },
      sendStealHover: (cardIndex: number | null) => {
        gameSocket.emitStealHover(cardIndex);
      },
      markCardsPreStaged,
      unmarkCardsPreStaged,
      flyComboToDiscard,
      flyComboBackToHand,
      drawCard: () => {
        if (animRef.current.isDealing) return;
        soundEngine.play('draw');
        void gameSocket.sendAction({ type: 'DRAW_CARD' });
      },
      playNope: (cardId: string, expectedNopeCount?: number) => {
        capturePreActionRects([cardId]);
        void gameSocket.sendAction({
          type: 'PLAY_NOPE',
          cardId,
          expectedNopeCount,
        });
      },
      passNope: () => {
        soundEngine.play('click');
        void gameSocket.sendAction({ type: 'PASS_NOPE' });
      },
      confirmInsertCard: (position: number | 'random') => {
        soundEngine.play('play');
        void gameSocket.sendAction({ type: 'CONFIRM_INSERT_CARD', position });
      },
      confirmSeeFuture: () => {
        soundEngine.play('click');
        void gameSocket.sendAction({ type: 'CONFIRM_SEE_FUTURE' });
      },
      confirmAlterFuture: (orderedCardIds: string[]) => {
        soundEngine.play('play');
        void gameSocket.sendAction({
          type: 'CONFIRM_ALTER_FUTURE',
          orderedCardIds,
        });
      },
      confirmShareArrange: (orderedCardIds: string[]) => {
        soundEngine.play('play');
        void gameSocket.sendAction({
          type: 'CONFIRM_SHARE_FUTURE_ARRANGE',
          orderedCardIds,
        });
      },
      confirmShareView: () => {
        soundEngine.play('click');
        void gameSocket.sendAction({ type: 'CONFIRM_SHARE_FUTURE_VIEW' });
      },
      confirmGiveCard: (cardId: string) => {
        capturePreActionRects([cardId]);
        soundEngine.play('play');
        void gameSocket.sendAction({ type: 'CONFIRM_GIVE_CARD', cardId });
      },
      confirmStealCard: (cardIndex: number) => {
        capturePreActionAnchor('__steal_origin__', `steal-slot:${cardIndex}`);
        soundEngine.play('play');
        void gameSocket.sendAction({ type: 'CONFIRM_STEAL_CARD', cardIndex });
      },
      confirmNameCard: (requestedCardType: CardType) => {
        soundEngine.play('play');
        void gameSocket.sendAction({
          type: 'CONFIRM_NAME_CARD',
          requestedCardType,
        });
      },
      sendEmote: (emoji: string) => {
        soundEngine.play('click');
        void gameSocket.sendAction({ type: 'SEND_EMOTE', emoji });
      },
    }),
    [
      updateProfile,
      applySessionAck,
      resumableSession,
      capturePreActionRects,
      capturePreActionAnchor,
      markCardsPreStaged,
      unmarkCardsPreStaged,
      flyComboToDiscard,
      flyComboBackToHand,
    ]
  );

  return {
    view,
    inRoom: serverView !== null,
    connectionStatus,
    roomError,
    isBusy,
    inviteRoomCode,
    resumableSession,
    anim,
    turnSecondsLeft,
    isMuted,
    toggleMute,
    activeEmotes,
    stealHover,
    actions,
  };
}
