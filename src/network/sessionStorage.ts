export interface StoredRoomSession {
  roomCode: string;
  playerId: string;
  reconnectToken: string;
  savedAt: number;
}

const ACTIVE_TAB_SESSION_KEY = 'meo_no_active_session_v1';
const LAST_ROOM_SESSION_KEY = 'meo_no_last_session_v1';
const LAST_SESSION_TTL_MS = 2 * 60 * 60 * 1000;

export function saveRoomSession(session: Omit<StoredRoomSession, 'savedAt'>): void {
  const payload: StoredRoomSession = {
    ...session,
    savedAt: Date.now(),
  };
  const json = JSON.stringify(payload);
  try {
    sessionStorage.setItem(ACTIVE_TAB_SESSION_KEY, json);
  } catch {
    // ignore storage errors
  }
  try {
    localStorage.setItem(LAST_ROOM_SESSION_KEY, json);
  } catch {
    // ignore storage errors
  }
}

export function loadActiveTabSession(): StoredRoomSession | null {
  try {
    const raw = sessionStorage.getItem(ACTIVE_TAB_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRoomSession>;
    if (!parsed.roomCode || !parsed.playerId || !parsed.reconnectToken) {
      return null;
    }
    return parsed as StoredRoomSession;
  } catch {
    return null;
  }
}

export function loadResumableLastSession(): StoredRoomSession | null {
  try {
    const raw = localStorage.getItem(LAST_ROOM_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRoomSession>;
    if (
      !parsed.roomCode ||
      !parsed.playerId ||
      !parsed.reconnectToken ||
      !parsed.savedAt
    ) {
      return null;
    }
    if (Date.now() - parsed.savedAt > LAST_SESSION_TTL_MS) {
      localStorage.removeItem(LAST_ROOM_SESSION_KEY);
      return null;
    }
    return parsed as StoredRoomSession;
  } catch {
    return null;
  }
}

export function clearRoomSession(clearLastBackup = true): void {
  try {
    sessionStorage.removeItem(ACTIVE_TAB_SESSION_KEY);
  } catch {
    // ignore
  }
  if (clearLastBackup) {
    try {
      localStorage.removeItem(LAST_ROOM_SESSION_KEY);
    } catch {
      // ignore
    }
  }
}

export function readInviteCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('room')?.trim().toUpperCase().slice(0, 4);
  if (!raw || raw.length < 4) return null;
  return raw;
}

export function clearInviteCodeFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has('room')) return;
  url.searchParams.delete('room');
  window.history.replaceState({}, '', url.pathname + url.search + url.hash);
}
