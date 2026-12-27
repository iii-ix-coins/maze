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
      celestialLeft: 1_349,
      sunLeft: 1_349,
      moonLeft: -99,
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

  it('keeps sun and moon mounted and hands off at opposite edges', () => {
    const sunset = getGuestMinerWorldTime(GUEST_MINER_HALF_DAY_MS, 1_350);
    const midnight = getGuestMinerWorldTime(GUEST_MINER_HALF_DAY_MS + 9 * 60_000, 1_350);
    expect(sunset).toMatchObject({
      clockLabel: '4:20 PM', isDay: false, celestial: 'moon',
      sunLeft: -99, moonLeft: 1_349, celestialLeft: 1_349,
    });
    expect(midnight.clockLabel).toBe('10:20 PM');
    expect(midnight.moonLeft).toBeCloseTo(625);
    const sunrise = getGuestMinerWorldTime(GUEST_MINER_DAY_CYCLE_MS, 1_350);
    expect(sunrise).toMatchObject({ sunLeft: 1_349, moonLeft: -99, celestial: 'sun' });
  });

  it('repeats every 36 minutes without resetting after a page reload', () => {
    expect(getGuestMinerWorldTime(GUEST_MINER_DAY_CYCLE_MS - 1, 1_350).clockLabel).toBe('4:19 AM');
    expect(getGuestMinerWorldTime(GUEST_MINER_DAY_CYCLE_MS, 1_350)).toMatchObject({
      clockLabel: '4:20 AM',
      isDay: true,
      celestial: 'sun',
      celestialLeft: 1_349,
      sunLeft: 1_349,
      moonLeft: -99,
    });
    expect(getGuestMinerWorldTime(GUEST_MINER_DAY_CYCLE_MS + 1_500, 1_350).clockLabel).toBe('4:21 AM');
    // Any two visitors at the same server timestamp calculate from the same epoch.
    expect(getGuestMinerWorldTime(12_345_678, 1_350)).toEqual(getGuestMinerWorldTime(12_345_678, 1_350));
  });


  it('changes the display on equal absolute 1,500ms boundaries', () => {
    const labels = Array.from({ length: 6 }, (_, minute) => (
      getGuestMinerWorldTime(minute * GUEST_MINER_REAL_MS_PER_GAME_MINUTE, 1_350).clockLabel
    ));
    expect(labels).toEqual([
      '4:20 AM', '4:21 AM', '4:22 AM', '4:23 AM', '4:24 AM', '4:25 AM',
    ]);
    expect(getGuestMinerWorldTime(2_999, 1_350).clockLabel).toBe('4:21 AM');
    expect(getGuestMinerWorldTime(3_000, 1_350).clockLabel).toBe('4:22 AM');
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
