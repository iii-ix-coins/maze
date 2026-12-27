/** Guest Miner uses a 24-minute in-game clock: one in-game hour per real minute. */
export const GUEST_MINER_DAY_CYCLE_MS = 24 * 60_000;
export const GUEST_MINER_HALF_DAY_MS = GUEST_MINER_DAY_CYCLE_MS / 2;
export const GUEST_MINER_START_MINUTE_OF_DAY = 4 * 60 + 20;

export type GuestMinerSkyStops = readonly [string, string, string];

// The day-blue and solar-orange values are taken from sky-model.svg and sky-colors.svg.
const SUNRISE_STOPS: GuestMinerSkyStops = ['#ef9f22', '#f25a30', '#163247'];
const DAY_STOPS: GuestMinerSkyStops = ['#0074b2', '#0098e5', '#001526'];
const SUNSET_STOPS: GuestMinerSkyStops = ['#f25a30', '#8d4b52', '#10243a'];
const NIGHT_STOPS: GuestMinerSkyStops = ['#07182c', '#0b2031', '#001526'];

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

function mixStops(first: GuestMinerSkyStops, second: GuestMinerSkyStops, amount: number): GuestMinerSkyStops {
  return [mixHex(first[0], second[0], amount), mixHex(first[1], second[1], amount), mixHex(first[2], second[2], amount)];
}

function getSkyStops(cycleProgress: number): GuestMinerSkyStops {
  // 4:20 AM sunrise, clear daytime, 4:20 PM sunset, night, then pre-dawn.
  if (cycleProgress < 0.08) return mixStops(SUNRISE_STOPS, DAY_STOPS, cycleProgress / 0.08);
  if (cycleProgress < 0.40) return DAY_STOPS;
  if (cycleProgress < 0.50) return mixStops(DAY_STOPS, SUNSET_STOPS, (cycleProgress - 0.40) / 0.10);
  if (cycleProgress < 0.58) return mixStops(SUNSET_STOPS, NIGHT_STOPS, (cycleProgress - 0.50) / 0.08);
  if (cycleProgress < 0.90) return NIGHT_STOPS;
  return mixStops(NIGHT_STOPS, SUNRISE_STOPS, (cycleProgress - 0.90) / 0.10);
}

function formatGameClock(cycleElapsedMs: number): string {
  // At 60x speed, each real second advances one in-game minute (one game hour per real minute).
  const elapsedGameMinutes = Math.floor(cycleElapsedMs / 1_000);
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
  skyGradient: string;
};

/**
 * Returns the clock, sky and celestial-object position for the current 24-minute cycle.
 * The sun travels right-to-left from 4:20 AM to 4:20 PM; the moon repeats that path
 * from 4:20 PM to 4:20 AM.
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
  const [top, middle, bottom] = getSkyStops(cycleElapsedMs / GUEST_MINER_DAY_CYCLE_MS);

  return {
    cycleElapsedMs,
    clockLabel: formatGameClock(cycleElapsedMs),
    isDay,
    celestial: isDay ? 'sun' : 'moon',
    celestialLeft: maxLeft * (1 - travelProgress),
    skyGradient: `linear-gradient(180deg, ${top} 0%, ${middle} 50%, ${bottom} 100%)`,
  };
}
