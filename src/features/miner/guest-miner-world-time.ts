import platformWorldClock from '../../../shared/platform-world-clock.json';

/**
 * The guest world uses the platform-wide UTC clock. One in-game minute takes
 * 1.5 real seconds, so the complete 24-hour game day lasts exactly 36 minutes.
 */
export const GUEST_MINER_REAL_MS_PER_GAME_MINUTE = platformWorldClock.realMillisecondsPerGameMinute;
export const GUEST_MINER_WORLD_CLOCK_EPOCH_MS = Date.parse(platformWorldClock.epochUtc);
export const GUEST_MINER_DAY_CYCLE_MS = 24 * 60 * GUEST_MINER_REAL_MS_PER_GAME_MINUTE;
export const GUEST_MINER_HALF_DAY_MS = GUEST_MINER_DAY_CYCLE_MS / 2;
export const GUEST_MINER_START_MINUTE_OF_DAY = platformWorldClock.gameStartMinuteOfDay;

// A single color is used for the entire sky at every moment. These stops only
// describe how that one color changes over time; there is no vertical gradient.
const SUNRISE_COLOR = '#ef9f22';
const DAY_COLOR = '#0098e5';
const SUNSET_COLOR = '#f25a30';
const NIGHT_COLOR = '#07182c';

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function mixHex(first: string, second: string, amount: number): string {
  const t = clamp01(amount);
  const channel = (offset: number) => {
    const a = Number.parseInt(first.slice(offset, offset + 2), 16);
    const b = Number.parseInt(second.slice(offset, offset + 2), 16);
    return Math.round(a + (b - a) * t).toString(16).padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

function getSkyColor(cycleProgress: number): string {
  // 4:20 AM sunrise, clear single-color daytime, 4:20 PM sunset, then night.
  if (cycleProgress < 0.08) return mixHex(SUNRISE_COLOR, DAY_COLOR, cycleProgress / 0.08);
  if (cycleProgress < 0.40) return DAY_COLOR;
  if (cycleProgress < 0.50) return mixHex(DAY_COLOR, SUNSET_COLOR, (cycleProgress - 0.40) / 0.10);
  if (cycleProgress < 0.58) return mixHex(SUNSET_COLOR, NIGHT_COLOR, (cycleProgress - 0.50) / 0.08);
  if (cycleProgress < 0.90) return NIGHT_COLOR;
  return mixHex(NIGHT_COLOR, SUNRISE_COLOR, (cycleProgress - 0.90) / 0.10);
}

function formatGameClock(elapsedMs: number): string {
  // A game minute advances after 1,500 real milliseconds (36 minutes per day).
  const elapsedGameMinutes = Math.floor(elapsedMs / GUEST_MINER_REAL_MS_PER_GAME_MINUTE);
  const minuteOfDay = (GUEST_MINER_START_MINUTE_OF_DAY + elapsedGameMinutes) % (24 * 60);
  const hour24 = Math.floor(minuteOfDay / 60);
  const minute = minuteOfDay % 60;
  const hour12 = hour24 % 12 || 12;
  const meridiem = hour24 < 12 ? 'AM' : 'PM';
  return `${hour12}:${String(minute).padStart(2, '0')} ${meridiem}`;
}

export type GuestMinerWorldTimeState = {
  cycleElapsedMs: number;
  clockLabel: string;
  isDay: boolean;
  celestial: 'sun' | 'moon';
  celestialLeft: number;
  skyColor: string;
};

/**
 * Returns the synchronized in-game clock, one-color sky and celestial position.
 * elapsedMs is measured from the immutable platform UTC epoch, not from mount.
 * The sun moves right-to-left from 4:20 AM to 4:20 PM; the moon repeats at night.
 */
export function getGuestMinerWorldTime(
  elapsedMs: number,
  worldWidth: number,
  celestialSize = 100,
): GuestMinerWorldTimeState {
  const positiveElapsed = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  const cycleElapsedMs = positiveElapsed % GUEST_MINER_DAY_CYCLE_MS;
  const isDay = cycleElapsedMs < GUEST_MINER_HALF_DAY_MS;
  const halfDayElapsed = isDay ? cycleElapsedMs : cycleElapsedMs - GUEST_MINER_HALF_DAY_MS;
  const travelProgress = clamp01(halfDayElapsed / GUEST_MINER_HALF_DAY_MS);
  const maxLeft = Math.max(0, worldWidth - celestialSize);

  return {
    cycleElapsedMs,
    clockLabel: formatGameClock(cycleElapsedMs),
    isDay,
    celestial: isDay ? 'sun' : 'moon',
    celestialLeft: maxLeft * (1 - travelProgress),
    skyColor: getSkyColor(cycleElapsedMs / GUEST_MINER_DAY_CYCLE_MS),
  };
}
