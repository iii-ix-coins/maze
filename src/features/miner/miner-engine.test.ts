import { describe, expect, it } from 'vitest';
import {
  createMinerState,
  generateMinerTile,
  getMinerZone,
  MINER_TARGET_DEPTH,
  moveMiner,
  useMinerDynamite,
} from './miner-engine';

describe('Miner expedition engine', () => {
  it('creates a deterministic world and places the ancient core at the target depth', () => {
    expect(generateMinerTile(4, 17, 1234)).toEqual(generateMinerTile(4, 17, 1234));
    expect(generateMinerTile(12, MINER_TARGET_DEPTH, 1234)?.type).toBe('relic');
    expect(createMinerState(1234)).toMatchObject({ y: 0, level: 1, xp: 0, combo: 0 });
  });

  it('breaks a block, moves into its space and scores collected material', () => {
    const state = {
      ...createMinerState(7),
      status: 'playing' as const,
      tiles: { '12:1': { type: 'coal' as const, hardness: 1 } },
    };
    const next = moveMiner(state, 0, 1);
    expect(next.y).toBe(1);
    expect(next.mined).toBe(1);
    expect(next.score).toBe(8);
    expect(next.inventory.coal).toBe(1);
    expect(next.combo).toBe(1);
    expect(next.xp).toBeGreaterThan(0);
  });

  it('requires multiple strikes to break reinforced stone before drill upgrades', () => {
    const state = {
      ...createMinerState(9),
      status: 'playing' as const,
      tiles: { '12:1': { type: 'stone' as const, hardness: 2 } },
    };
    const first = moveMiner(state, 0, 1);
    expect(first.y).toBe(0);
    expect(first.hits['12:1']).toBe(1);
    const second = moveMiner(first, 0, 1);
    expect(second.y).toBe(1);
    expect(second.tiles['12:1']).toBeNull();
  });

  it('levels up the drill from earned extraction experience', () => {
    const state = {
      ...createMinerState(91),
      status: 'playing' as const,
      xp: 95,
      tiles: { '12:1': { type: 'stone' as const, hardness: 1 } },
    };
    const next = moveMiner(state, 0, 1);
    expect(next.level).toBe(2);
    expect(next.xp).toBeLessThan(100);
  });

  it('builds a multiplier from consecutive mineral extractions', () => {
    const state = {
      ...createMinerState(17),
      status: 'playing' as const,
      tiles: {
        '12:1': { type: 'coal' as const, hardness: 1 },
        '12:2': { type: 'coal' as const, hardness: 1 },
        '12:3': { type: 'copper' as const, hardness: 1 },
      },
    };
    const first = moveMiner(state, 0, 1);
    const second = moveMiner(first, 0, 1);
    const third = moveMiner(second, 0, 1);
    expect(third.combo).toBe(3);
    expect(third.score).toBe(34);
  });

  it('exposes new rare deposits in the haul inventory', () => {
    const state = {
      ...createMinerState(21),
      status: 'playing' as const,
      tiles: { '12:1': { type: 'sapphire' as const, hardness: 1 } },
    };
    const next = moveMiner(state, 0, 1);
    expect(next.inventory.sapphire).toBe(1);
    expect(next.score).toBe(185);
  });

  it('updates geological sectors as the expedition gets deeper', () => {
    expect(getMinerZone(2).name).toBe('Verdant crust');
    expect(getMinerZone(21).name).toBe('Obsidian belt');
    expect(getMinerZone(47).name).toBe('Luminous hollow');
  });

  it('spends one dynamite charge and clears adjacent blocks', () => {
    const state = {
      ...createMinerState(11),
      status: 'playing' as const,
      tiles: {
        '11:1': { type: 'dirt' as const, hardness: 1 },
        '12:1': { type: 'dirt' as const, hardness: 1 },
        '13:1': { type: 'dirt' as const, hardness: 1 },
      },
    };
    const blasted = useMinerDynamite(state);
    expect(blasted.dynamite).toBe(2);
    expect(blasted.tiles['11:1']).toBeNull();
    expect(blasted.tiles['12:1']).toBeNull();
    expect(blasted.tiles['13:1']).toBeNull();
  });
});
