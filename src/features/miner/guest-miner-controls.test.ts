import { describe, expect, it } from 'vitest';
import {
  clampGuestMinerHandleOffset,
  getGuestMinerDragDirection,
  GUEST_MINER_CONTINUOUS_MOVE_INTERVAL_MS,
} from './guest-miner-controls';

describe('guest Miner controls', () => {
  it('keeps dragged handles within the physical rail travel', () => {
    expect(clampGuestMinerHandleOffset(48, 36)).toBe(36);
    expect(clampGuestMinerHandleOffset(-48, 36)).toBe(-36);
    expect(clampGuestMinerHandleOffset(12, 36)).toBe(12);
  });

  it('maps horizontal and vertical handle drags to the intended directions', () => {
    expect(getGuestMinerDragDirection('horizontal', -20)).toBe('left');
    expect(getGuestMinerDragDirection('horizontal', 20)).toBe('right');
    expect(getGuestMinerDragDirection('vertical', -20)).toBe('up');
    expect(getGuestMinerDragDirection('vertical', 20)).toBe('down');
  });

  it('does not trigger movement until the handle is dragged beyond its dead zone', () => {
    expect(getGuestMinerDragDirection('horizontal', 7)).toBeNull();
    expect(getGuestMinerDragDirection('vertical', -7)).toBeNull();
    expect(getGuestMinerDragDirection('vertical', -8)).toBe('up');
  });

  it('repeats movement slightly slower than the 260ms sprite travel cycle', () => {
    expect(GUEST_MINER_CONTINUOUS_MOVE_INTERVAL_MS).toBeGreaterThan(260);
    expect(GUEST_MINER_CONTINUOUS_MOVE_INTERVAL_MS).toBeLessThan(320);
  });
});
