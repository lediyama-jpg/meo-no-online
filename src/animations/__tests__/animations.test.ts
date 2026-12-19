import { describe, expect, it } from 'vitest';
import {
  getDiscardCardTransform,
  getTrailingComboCount,
} from '../../components/DiscardSpread';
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
