import { describe, expect, it } from 'vitest';
import {
  clampGuestMinerHandleOffset,
  getGuestMinerDragDirection,
  getGuestMinerHandleSpeedFactor,
  advanceGuestMinerMovementAccumulator,
  GUEST_MINER_CONTINUOUS_MOVE_INTERVAL_MS,
  GUEST_MINER_MIN_HANDLE_SPEED_FACTOR,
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

  it('scales handle movement smoothly from 50% to 100% speed', () => {
    expect(getGuestMinerHandleSpeedFactor(0, 100)).toBe(0.5);
    expect(getGuestMinerHandleSpeedFactor(50, 100)).toBe(0.75);
    expect(getGuestMinerHandleSpeedFactor(100, 100)).toBe(1);
    expect(GUEST_MINER_MIN_HANDLE_SPEED_FACTOR).toBe(0.5);
  });

  it('keeps keyboard speed at maximum and accumulates fractional handle ticks', () => {
    let accumulator = 0;
    const movements: boolean[] = [];
    for (let tick = 0; tick < 4; tick += 1) {
      const result = advanceGuestMinerMovementAccumulator(accumulator, 0.5);
      movements.push(result.shouldMove);
      accumulator = result.accumulator;
    }
    expect(movements).toEqual([false, true, false, true]);

    const keyboardTick = advanceGuestMinerMovementAccumulator(0, 1);
    expect(keyboardTick).toEqual({ shouldMove: true, accumulator: 0 });
  });
});
