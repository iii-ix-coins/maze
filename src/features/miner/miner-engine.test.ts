import { describe, expect, it } from 'vitest';
import {
  createMinerState,
  generateMinerTile,
  getMinerZone,
  MINER_TARGET_DEPTH,
  MINER_GRID_WIDTH,
  moveMiner,
  useMinerDynamite,
} from './miner-engine';

describe('Miner expedition engine', () => {
  it('uses a 21-block wide field and keeps the miner centered', () => {
    const state = createMinerState(2026);
    expect(MINER_GRID_WIDTH).toBe(21);
    expect(state.x).toBe(10);
    expect(generateMinerTile(21, 1, 2026)).toBeNull();
  });

  it('creates a deterministic world and places the ancient core at the target depth', () => {
    expect(generateMinerTile(4, 17, 1234)).toEqual(generateMinerTile(4, 17, 1234));
    expect(generateMinerTile(10, MINER_TARGET_DEPTH, 1234)?.type).toBe('relic');
    expect(createMinerState(1234)).toMatchObject({ x: 10, y: 0, level: 1, xp: 0, combo: 0 });
  });

  it('breaks a block, moves into its space and scores collected material', () => {
    const state = {
      ...createMinerState(7),
      status: 'playing' as const,
      tiles: { '10:1': { type: 'coal' as const, hardness: 1 } },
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
      tiles: { '10:1': { type: 'stone' as const, hardness: 2 } },
    };
    const first = moveMiner(state, 0, 1);
    expect(first.y).toBe(0);
    expect(first.hits['10:1']).toBe(1);
    const second = moveMiner(first, 0, 1);
    expect(second.y).toBe(1);
    expect(second.tiles['10:1']).toBeNull();
  });

  it('levels up the drill from earned extraction experience', () => {
    const state = {
      ...createMinerState(91),
      status: 'playing' as const,
      xp: 95,
      tiles: { '10:1': { type: 'stone' as const, hardness: 1 } },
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
        '10:1': { type: 'coal' as const, hardness: 1 },
        '10:2': { type: 'coal' as const, hardness: 1 },
        '10:3': { type: 'copper' as const, hardness: 1 },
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
      tiles: { '10:1': { type: 'sapphire' as const, hardness: 1 } },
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
        '9:1': { type: 'dirt' as const, hardness: 1 },
        '10:1': { type: 'dirt' as const, hardness: 1 },
        '11:1': { type: 'dirt' as const, hardness: 1 },
      },
    };
    const blasted = useMinerDynamite(state);
    expect(blasted.dynamite).toBe(2);
    expect(blasted.tiles['9:1']).toBeNull();
    expect(blasted.tiles['10:1']).toBeNull();
    expect(blasted.tiles['11:1']).toBeNull();
  });
});
