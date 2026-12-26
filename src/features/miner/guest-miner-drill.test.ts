import { describe, expect, it } from 'vitest';
import type { MinerMotionState } from './miner-pickaxe-renderer';
import {
  GUEST_DRILL_ACTION_DURATION,
  GUEST_DRILL_FRAME_DURATION,
  GUEST_DRILL_MOVE_DURATION,
  getGuestDrillFrameIndex,
  getGuestDrillStrikeTravel,
} from './guest-miner-drill';

function motion(overrides: Partial<MinerMotionState> = {}): MinerMotionState {
  return {
    fromX: 4,
    fromY: 5,
    toX: 4,
    toY: 5,
    at: 1000,
    actionAt: 1000,
    action: null,
    direction: 'down',
    ...overrides,
  };
}

describe('guest Miner drill vehicle animation', () => {
  it('uses the idle frame until a movement or drill action starts', () => {
    expect(getGuestDrillFrameIndex(motion(), 1100)).toBe(0);
  });

  it('cycles the drive frames while the vehicle moves', () => {
    const moving = motion({ toY: 6 });
    expect(getGuestDrillFrameIndex(moving, 1000)).toBe(2);
    expect(getGuestDrillFrameIndex(moving, 1080)).toBe(3);
    expect(getGuestDrillFrameIndex(moving, 1000 + GUEST_DRILL_MOVE_DURATION + 1)).toBe(0);
  });

  it('plays the seven drilling frames in order', () => {
    const drilling = motion({ action: 'mine' });
    expect(getGuestDrillFrameIndex(drilling, 1000)).toBe(4);
    expect(getGuestDrillFrameIndex(drilling, 1000 + GUEST_DRILL_FRAME_DURATION)).toBe(5);
    expect(getGuestDrillFrameIndex(drilling, 1000 + GUEST_DRILL_FRAME_DURATION * 6)).toBe(10);
    expect(getGuestDrillFrameIndex(drilling, 1000 + GUEST_DRILL_ACTION_DURATION)).toBe(0);
  });

  it('respects reduced motion', () => {
    expect(getGuestDrillFrameIndex(motion({ action: 'mine' }), 1200, true)).toBe(0);
  });

  it('drives the vehicle into the block, holds impact, and retracts', () => {
    expect(getGuestDrillStrikeTravel(0, 50)).toBe(0);
    expect(getGuestDrillStrikeTravel(GUEST_DRILL_ACTION_DURATION * 0.48, 50)).toBeCloseTo(12.5);
    expect(getGuestDrillStrikeTravel(GUEST_DRILL_ACTION_DURATION * 0.65, 50)).toBeCloseTo(12.5);
    expect(getGuestDrillStrikeTravel(GUEST_DRILL_ACTION_DURATION, 50)).toBe(0);
  });
});
