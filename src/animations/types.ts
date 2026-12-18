import { CardType } from '../engine';

export interface Point {
  x: number;
  y: number;
}

export interface RectSnapshot {
  left: number;
  top: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface FlyingCardItem {
  id: string;
  cardId?: string;
  cardType?: CardType;
  faceDown: boolean;
  flipToFaceUp?: boolean;
  flipToFaceDown?: boolean;
  highlightDefuse?: boolean;
  from: RectSnapshot;
  to: RectSnapshot;
  arcLiftPx: number;
  endRotateDeg: number;
  durationMs: number;
  delayMs?: number;
  convergePoint?: Point;
  scaleStart?: number;
  scaleEnd?: number;
  holdAtEndMs?: number;
}

export interface ComicStampItem {
  id: string;
  kind:
    | 'nope'
    | 'yup'
    | 'defuse_slam'
    | 'ek_reveal'
    | 'skip_sweep'
    | 'super_skip_sweep'
    | 'combo_callout'
    | 'alter_now';
  label: string;
  sublabel?: string;
  durationMs: number;
}

export interface ImpactBurstItem {
  id: string;
  x: number;
  y: number;
  color: string;
  durationMs: number;
}

export interface StreakItem {
  id: string;
  kind: 'attack' | 'personal_attack' | 'share_future';
  from: Point;
  to: Point;
  durationMs: number;
}

export interface AnimationSnapshot {
  reducedMotion: boolean;
  isDealing: boolean;
  delayModal: boolean;
  hiddenHandCardIds: Set<string>;
  recentlyRevealedHandCardIds: Set<string>;
  highlightedHandCardIds: Set<string>;
  flyingCardIds: Set<string>;
  opponentCountOverrides: Record<string, number> | null;
  drawPileCountOverride: number | null;
  poppingPlayerIds: Set<string>;
  poppingTurnPlayerIds: Set<string>;
  isShuffling: boolean;
  isPeekingFuture: boolean;
  screenShake: boolean;
  redFlash: boolean;
  timerWarningFlash: boolean;
  flyingCards: FlyingCardItem[];
  stamps: ComicStampItem[];
  impacts: ImpactBurstItem[];
  streaks: StreakItem[];
  discardAngleDeg: number;
}
