/**
 * Deterministic, platform-clock-driven cloud traffic for the guest miner sky.
 * Each cloud traverses the full sky from one edge to the other, then waits while
 * fully off-screen before entering again. A sinusoidal distance curve varies
 * speed and acceleration without creating a discontinuity at either edge.
 */

const CLOUD_ASPECT_RATIOS = [
  771.31103 / 494.91135,
  575.14966 / 245.81547,
  685.80468 / 314.18054,
  606.83349 / 182.66906,
  836.78936 / 408.88135,
  296.785 / 166.36981,
  535.97882 / 180.51441,
  653.29498 / 84.475585,
  442.42682 / 280.47977,
  442.53882 / 75.102515,
  564.15551 / 297.83942,
  353.31778 / 84.589027,
  529.98901 / 297.56943,
  364.46917 / 102.52022,
  494.50665 / 425.92282,
  314.95029 / 110.49906,
  222.16525 / 84.910964,
  175.50244 / 132.94679,
  167.47865 / 62.216869,
  179.54356 / 122.35041,
  180.35178 / 101.26138,
  164.06027 / 47.990997,
] as const;

const TWO_PI = Math.PI * 2;
const CLOUD_SPAWN_SLOT_MS = 28_000;
const CLOUD_TRAFFIC_CYCLE_MS = 22 * CLOUD_SPAWN_SLOT_MS;

type CloudDirection = 'left-to-right' | 'right-to-left';

export type GuestMinerCloudSpec = {
  id: number;
  src: string;
  width: number;
  height: number;
  top: number;
  direction: CloudDirection;
  travelDurationMs: number;
  offscreenPauseMs: number;
  phaseOffsetMs: number;
  accelerationAmplitude: number;
};

export type GuestMinerCloudPosition = {
  left: number;
  visible: boolean;
};

function makeSeededRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function positiveModulo(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

/** Create the same 22 cloud lanes for every visitor and every reload. */
export function buildGuestMinerCloudSpecs(
  worldWidth: number,
  skyHeight: number,
  tileSize = 50,
): GuestMinerCloudSpec[] {
  const random = makeSeededRandom(0x434c4f55);
  const skyRows = Math.max(1, Math.ceil(skyHeight / tileSize));

  return CLOUD_ASPECT_RATIOS.map((aspectRatio, index) => {
    // Every cloud is at most one tile high. Wide SVGs are scaled down while
    // preserving their intrinsic aspect ratio.
    const desiredHeight = tileSize * (0.50 + random() * 0.50);
    const desiredWidth = desiredHeight * aspectRatio;
    const maxWidth = Math.max(tileSize * 2, worldWidth * 0.22);
    const scale = Math.min(1, maxWidth / desiredWidth);
    const height = desiredHeight * scale;
    const width = desiredWidth * scale;

    // Distribute clouds across all sky rows, including row zero at the very
    // top of the sky. Each cloud stays wholly inside its assigned row band.
    const rowIndex = index % skyRows;
    const rowTop = rowIndex * tileSize;
    const rowHeight = Math.max(0, Math.min(tileSize, skyHeight - rowTop));
    const availableVerticalSpace = Math.max(0, rowHeight - height);
    const top = rowTop + random() * availableVerticalSpace;

    // Twenty-two evenly staggered spawn slots cap simultaneous traffic. Each
    // cloud crosses the full world in 70–100 seconds, then waits off-screen
    // for the remainder of the shared traffic cycle (about 10 minutes).
    const travelDurationMs = 70_000 + random() * 30_000;
    const offscreenPauseMs = CLOUD_TRAFFIC_CYCLE_MS - travelDurationMs;
    const slotJitterMs = (random() - 0.5) * 2_500;

    return {
      id: index + 1,
      src: `/images/world/Cloud-${index + 1}.svg`,
      width,
      height,
      top,
      direction: index % 2 === 0 ? 'right-to-left' : 'left-to-right',
      travelDurationMs,
      offscreenPauseMs,
      phaseOffsetMs: index * CLOUD_SPAWN_SLOT_MS + slotJitterMs,
      accelerationAmplitude: 0.16 + random() * 0.25,
    };
  });
}

/**
 * Return a cloud's edge-to-edge position at the supplied shared elapsed time.
 * The result remains outside the viewport during each off-screen pause.
 */
export function getGuestMinerCloudPosition(
  cloud: GuestMinerCloudSpec,
  elapsedMs: number,
  worldWidth: number,
): GuestMinerCloudPosition {
  const duration = Math.max(1, cloud.travelDurationMs);
  const pause = Math.max(0, cloud.offscreenPauseMs);
  const cycleDuration = duration + pause;
  const phase = positiveModulo(Math.max(0, elapsedMs) + cloud.phaseOffsetMs, cycleDuration);

  if (phase >= duration) {
    return {
      left: cloud.direction === 'left-to-right' ? worldWidth + 1 : -cloud.width - 1,
      visible: false,
    };
  }

  const linearProgress = phase / duration;
  const amplitude = Math.min(0.45, Math.max(0, cloud.accelerationAmplitude));
  // Progress stays monotonic (velocity never reverses) while speed and
  // acceleration vary smoothly; endpoints have matching derivatives.
  const easedProgress = linearProgress + (amplitude / TWO_PI) * Math.sin(TWO_PI * linearProgress);
  const travelDistance = worldWidth + cloud.width;
  const left = cloud.direction === 'left-to-right'
    ? -cloud.width + easedProgress * travelDistance
    : worldWidth - easedProgress * travelDistance;

  return { left, visible: true };
}
