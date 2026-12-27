import { describe, expect, it } from 'vitest';
import { buildGuestMinerCloudSpecs, getGuestMinerCloudPosition } from './guest-miner-clouds';

describe('Guest Miner SVG cloud system', () => {
  const worldWidth = 27 * 50;
  const skyHeight = 6 * 50;

  it('creates all 22 deterministic SVG clouds with a maximum height of one block and uses the first sky row', () => {
    const first = buildGuestMinerCloudSpecs(worldWidth, skyHeight, 50);
    const second = buildGuestMinerCloudSpecs(worldWidth, skyHeight, 50);

    expect(first).toHaveLength(22);
    expect(first).toEqual(second);
    expect(first.every((cloud) => cloud.src.endsWith('.svg'))).toBe(true);
    expect(first.every((cloud) => cloud.height <= 50)).toBe(true);
    expect(first.every((cloud) => cloud.top >= 0 && cloud.top + cloud.height <= skyHeight)).toBe(true);
    expect(first.some((cloud) => cloud.top < 50)).toBe(true);
    expect(first.some((cloud) => cloud.top >= 250)).toBe(true);
    expect(first.filter((cloud) => cloud.direction === 'left-to-right')).toHaveLength(11);
    expect(first.filter((cloud) => cloud.direction === 'right-to-left')).toHaveLength(11);

    const visibleCounts = Array.from({ length: 616 }, (_, sample) => (
      first.filter((cloud) => getGuestMinerCloudPosition(cloud, sample * 1_000, worldWidth).visible).length
    ));
    const averageVisible = visibleCounts.reduce((sum, count) => sum + count, 0) / visibleCounts.length;
    expect(averageVisible).toBeGreaterThan(2);
    expect(averageVisible).toBeLessThan(4.5);
    expect(Math.max(...visibleCounts)).toBeLessThanOrEqual(5);
  });

  it('enters and exits fully beyond the viewport instead of appearing or vanishing inside it', () => {
    const cloud = {
      id: 1,
      src: '/images/world/Cloud-1.svg',
      width: 120,
      height: 75,
      top: 70,
      direction: 'right-to-left' as const,
      travelDurationMs: 10_000,
      offscreenPauseMs: 5_000,
      phaseOffsetMs: 0,
      accelerationAmplitude: 0.3,
    };

    expect(getGuestMinerCloudPosition(cloud, 0, worldWidth)).toEqual({ left: worldWidth, visible: true });
    const justBeforeExit = getGuestMinerCloudPosition(cloud, 9_999, worldWidth);
    const atPause = getGuestMinerCloudPosition(cloud, 10_000, worldWidth);
    expect(justBeforeExit.left).toBeLessThan(-cloud.width + 2);
    expect(atPause).toEqual({ left: -cloud.width - 1, visible: false });
    expect(getGuestMinerCloudPosition(cloud, 15_000, worldWidth)).toEqual({ left: worldWidth, visible: true });
  });

  it('varies speed during a traversal while keeping the path monotonic', () => {
    const cloud = {
      id: 2,
      src: '/images/world/Cloud-2.svg',
      width: 100,
      height: 60,
      top: 80,
      direction: 'left-to-right' as const,
      travelDurationMs: 12_000,
      offscreenPauseMs: 4_000,
      phaseOffsetMs: 0,
      accelerationAmplitude: 0.35,
    };
    const positions = [0, 3_000, 6_000, 9_000, 11_999]
      .map((time) => getGuestMinerCloudPosition(cloud, time, worldWidth).left);
    const distances = positions.slice(1).map((position, index) => position - positions[index]);

    expect(positions.every((position, index) => index === 0 || position >= positions[index - 1])).toBe(true);
    expect(Math.max(...distances) - Math.min(...distances)).toBeGreaterThan(1);
  });
});
