import { describe, expect, it } from 'vitest';
import { getTrailingComboCount } from '../../components/DiscardSpread';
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
