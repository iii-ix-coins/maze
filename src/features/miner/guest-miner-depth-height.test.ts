import { describe, expect, it } from 'vitest';
import { buildGuestMinerDepthHeightBands } from './guest-miner-depth-height';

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
