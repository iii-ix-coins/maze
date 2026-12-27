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
  const progress = clamp01(cycleProgress);

  // Each stop changes the color of the ENTIRE sky uniformly.
  // Avoid direct interpolation between dark navy and orange.

  const stops = [
    // SUNRISE — 4:20 AM to daytime
    { at: 0.000, color: SUNRISE_COLOR },
    { at: 0.020, color: '#F4B94E' },
    { at: 0.045, color: '#B8DFF0' },
    { at: 0.080, color: DAY_COLOR },

    // DAY — perfectly constant blue
    { at: 0.400, color: DAY_COLOR },

    // SUNSET — blue to warm colors
    { at: 0.425, color: '#78CBEA' },
    { at: 0.450, color: '#F0CC76' },
    { at: 0.465, color: '#F25A30' },
    { at: 0.480, color: '#D95668' },
    { at: 0.495, color: '#A34F78' },

    // EVENING — purple to dark blue
    { at: 0.500, color: '#4B3B63' },
    { at: 0.540, color: '#1D3151' },
    { at: 0.580, color: NIGHT_COLOR },

    // NIGHT — perfectly constant dark navy
    { at: 0.900, color: NIGHT_COLOR },

    // PRE-DAWN — navy to indigo
    { at: 0.925, color: '#102F55' },
    { at: 0.950, color: '#354A83' },
    { at: 0.967, color: '#A44E82' },
    { at: 0.985, color: '#E36E45' },

    // Sunrise begins again
    { at: 1.000, color: SUNRISE_COLOR },
  ];

  for (let i = 1; i < stops.length; i++) {
    const previous = stops[i - 1];
    const next = stops[i];

    if (progress <= next.at) {
      const t =
        (progress - previous.at) /
        (next.at - previous.at);

      return mixHex(previous.color, next.color, t);
    }
  }

  return SUNRISE_COLOR;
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
  /** Active and inactive bodies remain mounted and travel beyond opposite edges. */
  celestialLeft: number;
  sunLeft: number;
  moonLeft: number;
  skyColor: string;
};

/**
 * Returns the synchronized in-game clock, one-color sky and celestial position.
 * elapsedMs is measured from the immutable platform UTC epoch, not from mount.
 * Sun and moon remain mounted at all times and each travels fully beyond the
 * left edge before the other starts entering from the right edge.
 */
export function getGuestMinerWorldTime(
  elapsedMs: number,
  worldWidth: number,
  celestialSize = 100,
): GuestMinerWorldTimeState {
  const positiveElapsed = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  const cycleElapsedMs = positiveElapsed % GUEST_MINER_DAY_CYCLE_MS;
  const isDay = cycleElapsedMs < GUEST_MINER_HALF_DAY_MS;
  const dayProgress = clamp01(cycleElapsedMs / GUEST_MINER_HALF_DAY_MS);
  const nightElapsed = Math.max(0, cycleElapsedMs - GUEST_MINER_HALF_DAY_MS);
  const nightProgress = clamp01(nightElapsed / GUEST_MINER_HALF_DAY_MS);
  const startAtRightEdge = worldWidth - 1;
  const endAtLeftEdge = -celestialSize + 1;
  const fullTravelDistance = startAtRightEdge - endAtLeftEdge;
  // After sunrise/sunset each outgoing body continues moving just beyond the
  // left edge at the same speed, while the incoming body starts at the right.
  // This 1:1 edge continuation avoids teleporting or vanishing at hand-off.
  const handoffProgress = Math.min(1, (celestialSize + 2) / fullTravelDistance);
  const sunLeft = isDay
    ? startAtRightEdge - dayProgress * fullTravelDistance
    : endAtLeftEdge - Math.min(1, nightProgress / handoffProgress) * (celestialSize + 2);
  const moonLeft = isDay
    ? endAtLeftEdge - Math.min(1, dayProgress / handoffProgress) * (celestialSize + 2)
    : startAtRightEdge - nightProgress * fullTravelDistance;

  return {
    cycleElapsedMs,
    clockLabel: formatGameClock(cycleElapsedMs),
    isDay,
    celestial: isDay ? 'sun' : 'moon',
    celestialLeft: isDay ? sunLeft : moonLeft,
    sunLeft,
    moonLeft,
    skyColor: getSkyColor(cycleElapsedMs / GUEST_MINER_DAY_CYCLE_MS),
  };
}
