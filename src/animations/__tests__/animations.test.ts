import { describe, expect, it } from 'vitest';
import {
  getDiscardCardTransform,
  getTrailingComboCount,
} from '../../components/DiscardSpread';
import { computeTabletopFanLayout } from '../../components/TabletopStealFan';
import { computeDealingSchedule } from '../anchorRegistry';

describe('computeDealingSchedule', () => {
  it.each([2, 3, 4, 5, 6, 7, 10])(
    'keeps total dealing time under 2.8 seconds for %i players',
    (playerCount) => {
      const sched = computeDealingSchedule(playerCount, false);
      expect(sched.staggerMs).toBeGreaterThanOrEqual(24);
      expect(sched.staggerMs).toBeLessThanOrEqual(75);
      expect(sched.totalDurationMs).toBeLessThanOrEqual(2800);
    }
  );

  it('uses fast fade schedule under prefers-reduced-motion', () => {
    const sched = computeDealingSchedule(7, true);
    expect(sched.staggerMs).toBe(0);
    expect(sched.totalDurationMs).toBeLessThanOrEqual(350);
  });
});

describe('getTrailingComboCount', () => {
  it('detects trailing cat combo 2x and 3x without flagging non-cat pairs', () => {
    expect(getTrailingComboCount([])).toBe(0);
    expect(getTrailingComboCount([{ id: '1', type: 'taco_cat' }])).toBe(0);
    expect(
      getTrailingComboCount([
        { id: '1', type: 'skip' },
        { id: '2', type: 'taco_cat' },
        { id: '3', type: 'taco_cat' },
      ])
    ).toBe(2);
    expect(
      getTrailingComboCount([
        { id: '1', type: 'beard_cat' },
        { id: '2', type: 'beard_cat' },
        { id: '3', type: 'beard_cat' },
      ])
    ).toBe(3);
    expect(
      getTrailingComboCount([
        { id: '1', type: 'skip' },
        { id: '2', type: 'skip' },
      ])
    ).toBe(0);
  });
});

describe('getDiscardCardTransform', () => {
  it('returns deterministic messy stack bounds (-20..20px X, -15..15px Y, -25..25deg)', () => {
    const first = getDiscardCardTransform('card_42');
    const again = getDiscardCardTransform('card_42');
    expect(first).toEqual(again);

    for (let i = 1; i <= 50; i++) {
      const tf = getDiscardCardTransform(`card_${i}`);
      expect(tf.offsetX).toBeGreaterThanOrEqual(-20);
      expect(tf.offsetX).toBeLessThanOrEqual(20);
      expect(tf.offsetY).toBeGreaterThanOrEqual(-15);
      expect(tf.offsetY).toBeLessThanOrEqual(15);
      expect(tf.rotateDeg).toBeGreaterThanOrEqual(-25);
      expect(tf.rotateDeg).toBeLessThanOrEqual(25);
    }
  });

  it('fans Combo 2x and Combo 3x cards side-by-side around the center', () => {
    const left2 = getDiscardCardTransform('cat_a', 0, 2);
    const right2 = getDiscardCardTransform('cat_b', 1, 2);
    expect(left2.offsetX).toBeLessThan(-20);
    expect(right2.offsetX).toBeGreaterThan(20);
    expect(left2.rotateDeg).toBeLessThan(-5);
    expect(right2.rotateDeg).toBeGreaterThan(5);

    const left3 = getDiscardCardTransform('cat_1', 0, 3);
    const mid3 = getDiscardCardTransform('cat_2', 1, 3);
    const right3 = getDiscardCardTransform('cat_3', 2, 3);
    expect(left3.offsetX).toBeLessThan(mid3.offsetX);
    expect(mid3.offsetX).toBeLessThan(right3.offsetX);
  });
});

describe('computeTabletopFanLayout', () => {
  const viewports = [
    { name: 'Desktop 1280x720', w: 1280, h: 720 },
    { name: 'Mobile 390x844', w: 390, h: 844 },
  ];
  const seats = [
    { name: 'left edge', x: 36, y: 340 },
    { name: 'right edge', x: 1244, y: 340 },
    { name: 'top center', x: 640, y: 62 },
    { name: 'top left', x: 120, y: 120 },
    { name: 'top right', x: 1180, y: 120 },
  ];

  it.each(viewports)(
    'keeps 1, 5, 10, and 12 fanned face-down cards inside $name viewport bounds',
    (vp) => {
      for (const seat of seats) {
        const clampedSeat = {
          x: Math.min(seat.x, vp.w - 20),
          y: Math.min(seat.y, vp.h - 140),
        };
        for (const count of [1, 5, 10, 12]) {
          for (const isSelfVictim of [false, true]) {
            const layout = computeTabletopFanLayout(
              count,
              clampedSeat,
              vp,
              isSelfVictim
            );
            expect(layout.cards).toHaveLength(count);
            for (const c of layout.cards) {
              const absLeft = layout.cx + c.x - layout.cardW / 2;
              const absRight = layout.cx + c.x + layout.cardW / 2;
              const absTop = layout.cy + c.y - layout.cardH / 2;
              const absBottom = layout.cy + c.y + layout.cardH / 2;
              expect(absLeft).toBeGreaterThanOrEqual(4);
              expect(absRight).toBeLessThanOrEqual(vp.w - 4);
              expect(absTop).toBeGreaterThanOrEqual(24);
              expect(absBottom).toBeLessThanOrEqual(vp.h - 120);
            }
          }
        }
      }
    }
  );
});
