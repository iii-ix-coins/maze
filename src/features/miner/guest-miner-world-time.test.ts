import { describe, expect, it } from 'vitest';
import {
  GUEST_MINER_DAY_CYCLE_MS,
  GUEST_MINER_HALF_DAY_MS,
  GUEST_MINER_REAL_MS_PER_GAME_MINUTE,
  GUEST_MINER_START_MINUTE_OF_DAY,
  getGuestMinerWorldTime,
} from './guest-miner-world-time';

describe('Guest Miner platform-synchronized world clock', () => {
  it('uses the fixed 4:20 AM baseline at the shared UTC epoch', () => {
    expect(GUEST_MINER_START_MINUTE_OF_DAY).toBe(260);
    expect(getGuestMinerWorldTime(0, 1_350)).toMatchObject({
      clockLabel: '4:20 AM',
      isDay: true,
      celestial: 'sun',
      celestialLeft: 1_250,
    });
  });

  it('advances one game minute every 1.5 real seconds', () => {
    expect(GUEST_MINER_REAL_MS_PER_GAME_MINUTE).toBe(1_500);
    expect(GUEST_MINER_DAY_CYCLE_MS).toBe(36 * 60_000);
    expect(getGuestMinerWorldTime(1_499, 1_350).clockLabel).toBe('4:20 AM');
    expect(getGuestMinerWorldTime(1_500, 1_350).clockLabel).toBe('4:21 AM');
    expect(getGuestMinerWorldTime(1_500 * 60, 1_350).clockLabel).toBe('5:20 AM');
    expect(getGuestMinerWorldTime(1_500 * 720, 1_350).clockLabel).toBe('4:20 PM');
  });

  it('switches to the moon at 4:20 PM and traverses the same right-to-left path', () => {
    const sunset = getGuestMinerWorldTime(GUEST_MINER_HALF_DAY_MS, 1_350);
    const midnight = getGuestMinerWorldTime(GUEST_MINER_HALF_DAY_MS + 9 * 60_000, 1_350);
    expect(sunset).toMatchObject({ clockLabel: '4:20 PM', isDay: false, celestial: 'moon', celestialLeft: 1_250 });
    expect(midnight.clockLabel).toBe('10:20 PM');
    expect(midnight.celestialLeft).toBeCloseTo(625);
  });

  it('repeats every 36 minutes without resetting after a page reload', () => {
    expect(getGuestMinerWorldTime(GUEST_MINER_DAY_CYCLE_MS - 1, 1_350).clockLabel).toBe('4:19 AM');
    expect(getGuestMinerWorldTime(GUEST_MINER_DAY_CYCLE_MS, 1_350)).toMatchObject({
      clockLabel: '4:20 AM',
      isDay: true,
      celestial: 'sun',
      celestialLeft: 1_250,
    });
    expect(getGuestMinerWorldTime(GUEST_MINER_DAY_CYCLE_MS + 1_500, 1_350).clockLabel).toBe('4:21 AM');
    // Any two visitors at the same server timestamp calculate from the same epoch.
    expect(getGuestMinerWorldTime(12_345_678, 1_350)).toEqual(getGuestMinerWorldTime(12_345_678, 1_350));
  });

  it('uses a single flat sky color, not a dark-bottom vertical gradient', () => {
    const morning = getGuestMinerWorldTime(0, 1_350);
    const daytime = getGuestMinerWorldTime(10 * 60_000, 1_350);
    const night = getGuestMinerWorldTime(GUEST_MINER_HALF_DAY_MS + 10 * 60_000, 1_350);
    expect(morning.skyColor).toMatch(/^#[0-9a-f]{6}$/i);
    expect(daytime.skyColor).toBe('#0098e5');
    expect(night.skyColor).toBe('#07182c');
  });
});
