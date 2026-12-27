import { describe, expect, it } from 'vitest';
import {
  GUEST_MINER_DAY_CYCLE_MS,
  GUEST_MINER_HALF_DAY_MS,
  getGuestMinerWorldTime,
} from './guest-miner-world-time';

describe('Guest Miner accelerated world clock', () => {
  it('starts at 4:20 AM with the sun at the far-right end of the world', () => {
    expect(getGuestMinerWorldTime(0, 1_350)).toMatchObject({
      clockLabel: '4:20 AM',
      isDay: true,
      celestial: 'sun',
      celestialLeft: 1_250,
    });
  });

  it('advances one in-game minute per real second and one game hour per real minute', () => {
    expect(getGuestMinerWorldTime(1_000, 1_350).clockLabel).toBe('4:21 AM');
    expect(getGuestMinerWorldTime(60_000, 1_350).clockLabel).toBe('5:20 AM');
    expect(getGuestMinerWorldTime(11 * 60_000, 1_350).clockLabel).toBe('3:20 PM');
  });

  it('switches to the moon at 4:20 PM and moves it from right to left', () => {
    const sunset = getGuestMinerWorldTime(GUEST_MINER_HALF_DAY_MS, 1_350);
    const midnight = getGuestMinerWorldTime(18 * 60_000, 1_350);
    expect(sunset).toMatchObject({ clockLabel: '4:20 PM', isDay: false, celestial: 'moon', celestialLeft: 1_250 });
    expect(midnight.celestialLeft).toBeCloseTo(625);
  });

  it('shows 4:19 AM just before sunrise and repeats every 24 real minutes', () => {
    expect(getGuestMinerWorldTime(GUEST_MINER_DAY_CYCLE_MS - 1_000, 1_350).clockLabel).toBe('4:19 AM');
    expect(getGuestMinerWorldTime(GUEST_MINER_DAY_CYCLE_MS, 1_350)).toMatchObject({
      clockLabel: '4:20 AM',
      isDay: true,
      celestial: 'sun',
      celestialLeft: 1_250,
    });
    expect(getGuestMinerWorldTime(GUEST_MINER_DAY_CYCLE_MS + 60_000, 1_350).clockLabel).toBe('5:20 AM');
  });
});
