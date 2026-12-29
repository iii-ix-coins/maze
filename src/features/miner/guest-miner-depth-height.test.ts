import { describe, expect, it } from 'vitest';
import { buildGuestMinerDepthHeightBands, getGuestMinerDepthHeightBarMetrics } from './guest-miner-depth-height';

describe('guest Miner depth and height ruler', () => {
  it('labels the six 50m sky blocks from 300m down to 50m', () => {
    const bands = buildGuestMinerDepthHeightBands(6);
    expect(bands.map((band) => band.label)).toEqual(['300M', '250M', '200M', '150M', '100M', '50M']);
    expect(bands.every((band) => band.region === 'sky')).toBe(true);
  });

  it('continues below the surface with negative depth labels', () => {
    const bands = buildGuestMinerDepthHeightBands(10);
    expect(bands.slice(6).map((band) => band.label)).toEqual(['-50M', '-100M', '-150M', '-200M']);
    expect(bands.slice(6).every((band) => band.region === 'depth')).toBe(true);
  });

  it('creates labels for every world row and handles invalid row counts safely', () => {
    expect(buildGuestMinerDepthHeightBands(18)).toHaveLength(18);
    expect(buildGuestMinerDepthHeightBands(-5)).toEqual([]);
    expect(buildGuestMinerDepthHeightBands(Number.NaN)).toEqual([]);
  });
});


describe('guest Miner depth and height ruler zoom styling', () => {
  it('changes rail width and font size by the same restrained zoom factor', () => {
    const baseline = getGuestMinerDepthHeightBarMetrics(4, 1400);
    const zoomedIn = getGuestMinerDepthHeightBarMetrics(8, 1400);
    const zoomedOut = getGuestMinerDepthHeightBarMetrics(2, 1400);

    expect(zoomedIn.widthPx / baseline.widthPx).toBeCloseTo(zoomedIn.fontSizePx / baseline.fontSizePx, 8);
    expect(zoomedOut.widthPx / baseline.widthPx).toBeCloseTo(zoomedOut.fontSizePx / baseline.fontSizePx, 8);
    expect(zoomedIn.widthPx).toBeGreaterThan(baseline.widthPx);
    expect(zoomedOut.widthPx).toBeLessThan(baseline.widthPx);
    expect(baseline.widthPx).toBeCloseTo(30, 5);
    expect(baseline.fontSizePx).toBeCloseTo(16, 5);
  });

  it('returns a counter-scale to prevent rotated text distortion', () => {
    const metrics = getGuestMinerDepthHeightBarMetrics(4, 1400);
    expect(metrics.inverseCameraScale).toBeCloseTo(0.25, 8);
  });

  it('keeps the visual response within the intended subtle range', () => {
    const minimum = getGuestMinerDepthHeightBarMetrics(0.001, 1400);
    const maximum = getGuestMinerDepthHeightBarMetrics(100, 1400);
    expect(minimum.zoomFactor).toBe(0.9);
    expect(maximum.zoomFactor).toBe(1.1);
  });
});
