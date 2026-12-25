import { describe, expect, it } from 'vitest';
import { getMinerPickaxeStrikeTravel } from './miner-pickaxe-renderer';

describe('shared miner pickaxe strike travel', () => {
  it('starts at rest and briefly pulls back before the impact', () => {
    expect(getMinerPickaxeStrikeTravel(0, 448, 50)).toBe(0);
    expect(getMinerPickaxeStrikeTravel(112, 448, 50)).toBeLessThan(0);
  });

  it('drives the pickaxe into the adjacent tile before recovering', () => {
    const impact = getMinerPickaxeStrikeTravel(336, 448, 50);
    const recovery = getMinerPickaxeStrikeTravel(430, 448, 50);
    expect(impact).toBeGreaterThan(30);
    expect(recovery).toBeLessThan(impact);
    expect(getMinerPickaxeStrikeTravel(448, 448, 50)).toBe(0);
  });

  it('scales the same strike distance with the current tile size', () => {
    const smallTile = getMinerPickaxeStrikeTravel(336, 448, 40);
    const largeTile = getMinerPickaxeStrikeTravel(336, 448, 50);
    expect(largeTile / smallTile).toBeCloseTo(1.25);
  });

  it('returns no travel for invalid durations or tile sizes', () => {
    expect(getMinerPickaxeStrikeTravel(100, 0, 50)).toBe(0);
    expect(getMinerPickaxeStrikeTravel(100, 448, 0)).toBe(0);
  });
});
