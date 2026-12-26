import { describe, expect, it } from 'vitest';
import {
  GUEST_DRILL_ACTION_DURATION,
  GUEST_DRILL_MOVE_DURATION,
  getGuestDrillBob,
  getGuestDrillImpactProgress,
  getGuestDrillSpriteKey,
  getGuestDrillSpritePath,
  getGuestDrillStrikeTravel,
} from './guest-miner-drill';

describe('guest Miner directional 2D drill sprites', () => {
  it('maps all four movement directions to their authored move PNGs', () => {
    for (const direction of ['up', 'left', 'right', 'down'] as const) {
      expect(getGuestDrillSpriteKey(direction, false)).toBe(`move-${direction}`);
      expect(getGuestDrillSpritePath(getGuestDrillSpriteKey(direction, false))).toBe(`/images/miner/move-${direction}.png`);
    }
  });

  it('maps all four drilling directions to their authored blow PNGs', () => {
    for (const direction of ['up', 'left', 'right', 'down'] as const) {
      expect(getGuestDrillSpriteKey(direction, true)).toBe(`blow-${direction}`);
      expect(getGuestDrillSpritePath(getGuestDrillSpriteKey(direction, true))).toBe(`/images/miner/blow-${direction}.png`);
    }
  });

  it('uses a short movement cycle for suspension and track motion', () => {
    expect(GUEST_DRILL_MOVE_DURATION).toBeGreaterThanOrEqual(220);
    expect(GUEST_DRILL_MOVE_DURATION).toBeLessThanOrEqual(300);
  });

  it('eases the drill forward, holds the bite, then retracts', () => {
    expect(getGuestDrillStrikeTravel(0, 50)).toBe(0);
    expect(getGuestDrillStrikeTravel(GUEST_DRILL_ACTION_DURATION * 0.18, 50)).toBeLessThan(0);
    expect(getGuestDrillStrikeTravel(GUEST_DRILL_ACTION_DURATION * 0.60, 50)).toBeCloseTo(7);
    expect(getGuestDrillStrikeTravel(GUEST_DRILL_ACTION_DURATION, 50)).toBe(0);
  });

  it('emits debris only around the impact window', () => {
    expect(getGuestDrillImpactProgress(100)).toBe(0);
    expect(getGuestDrillImpactProgress(340)).toBeGreaterThan(0);
    expect(getGuestDrillImpactProgress(540)).toBe(0);
  });

  it('keeps chassis motion subtle and respects reduced-motion preference', () => {
    expect(getGuestDrillBob(100, 'move', true)).toBe(0);
    expect(Math.abs(getGuestDrillBob(100, 'move'))).toBeLessThanOrEqual(1.15);
  });
});
