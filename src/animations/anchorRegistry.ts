import { RectSnapshot } from './types';

export function rectToSnapshot(rect: DOMRect): RectSnapshot {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    cx: rect.left + rect.width / 2,
    cy: rect.top + rect.height / 2,
  };
}

/**
 * Finds the first currently VISIBLE DOM element matching `data-anim-anchor`.
 * Essential because responsive Desktop/Mobile trees may render duplicate anchor IDs
 * where one copy is `display: none` (0x0 rect).
 */
export function getVisibleAnchorRect(anchorId: string): RectSnapshot | null {
  if (typeof document === 'undefined') return null;
  const nodes = document.querySelectorAll(`[data-anim-anchor="${anchorId}"]`);
  for (let i = 0; i < nodes.length; i++) {
    const rect = nodes[i].getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return rectToSnapshot(rect);
    }
  }
  return null;
}

export function getViewportCenterRect(
  cardWidth = 104,
  cardHeight = 148
): RectSnapshot {
  if (typeof window === 'undefined') {
    return {
      left: 400,
      top: 300,
      width: cardWidth,
      height: cardHeight,
      cx: 400 + cardWidth / 2,
      cy: 300 + cardHeight / 2,
    };
  }
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  return {
    left: cx - cardWidth / 2,
    top: cy - cardHeight / 2,
    width: cardWidth,
    height: cardHeight,
    cx,
    cy,
  };
}

export function captureCardRects(
  cardIds: string[]
): Record<string, RectSnapshot> {
  const result: Record<string, RectSnapshot> = {};
  for (const id of cardIds) {
    const snap = getVisibleAnchorRect(`hand-card:${id}`);
    if (snap) {
      result[id] = snap;
    }
  }
  return result;
}

export interface DealingSchedule {
  staggerMs: number;
  flightMs: number;
  defusePauseMs: number;
  totalDurationMs: number;
}

/**
 * Computes fast, rhythmic dealing timings (50-75ms per card for 2-5 players,
 * capped <= 2800ms total even at 7-10 players).
 */
export function computeDealingSchedule(
  playerCount: number,
  reducedMotion: boolean
): DealingSchedule {
  if (reducedMotion) {
    return {
      staggerMs: 0,
      flightMs: 140,
      defusePauseMs: 60,
      totalDurationMs: 260,
    };
  }

  const safePlayers = Math.max(2, playerCount);
  const totalCards = safePlayers * 8;
  // Target <= 2600ms total across all players (50-72ms for 2-5 players)
  const maxStagger = Math.floor((2250 - 300) / Math.max(1, totalCards - 1));
  const minStagger = safePlayers >= 8 ? 24 : 32;
  const staggerMs = Math.max(minStagger, Math.min(72, maxStagger));
  const flightMs = safePlayers >= 6 ? 240 : 290;
  const defusePauseMs = safePlayers >= 6 ? 90 : 140;
  const totalDurationMs =
    (totalCards - 1) * staggerMs + defusePauseMs + flightMs + 120;

  return {
    staggerMs,
    flightMs,
    defusePauseMs,
    totalDurationMs,
  };
}
