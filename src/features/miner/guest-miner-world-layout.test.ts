import { describe, expect, it } from 'vitest';
import { buildGuestMinerTerrainLayout, getGuestMinerTerrainMaterial } from './guest-miner-world-layout';

describe('guest Miner fixed world terrain layout', () => {
  it('keeps every existing block at the same material when the viewport needs more rows', () => {
    const compactViewportWorld = buildGuestMinerTerrainLayout(27, 6, 26);
    const tallerViewportWorld = buildGuestMinerTerrainLayout(27, 6, 58);
    const expandedByCoordinate = new Map(tallerViewportWorld.map((cell) => [`${cell.x}:${cell.y}`, cell.material]));

    for (const cell of compactViewportWorld) {
      expect(expandedByCoordinate.get(`${cell.x}:${cell.y}`)).toBe(cell.material);
    }
  });

  it('returns the same material for a world coordinate across repeated calls', () => {
    for (let y = 6; y < 100; y += 1) {
      for (let x = 0; x < 27; x += 1) {
        expect(getGuestMinerTerrainMaterial(x, y)).toBe(getGuestMinerTerrainMaterial(x, y));
      }
    }
  });

  it('preserves an approximately 90/10 soil-to-stone distribution', () => {
    const cells = buildGuestMinerTerrainLayout(27, 6, 206);
    const stoneRatio = cells.filter((cell) => cell.material === 'stone').length / cells.length;
    expect(stoneRatio).toBeGreaterThan(0.07);
    expect(stoneRatio).toBeLessThan(0.13);
  });

  it('does not change positions when generation is extended at the bottom', () => {
    const before = buildGuestMinerTerrainLayout(27, 6, 20);
    const after = buildGuestMinerTerrainLayout(27, 6, 40);
    expect(after.slice(0, before.length)).toEqual(before);
  });
});
