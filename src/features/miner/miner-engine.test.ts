import { describe, expect, it } from 'vitest';
import {
  createMinerState,
  generateMinerTile,
  MINER_TARGET_DEPTH,
  moveMiner,
  useMinerDynamite,
} from './miner-engine';

describe('Miner expedition engine', () => {
  it('creates a deterministic underground map and places the ancient core at the target depth', () => {
    expect(generateMinerTile(4, 17, 1234)).toEqual(generateMinerTile(4, 17, 1234));
    expect(generateMinerTile(12, MINER_TARGET_DEPTH, 1234)?.type).toBe('relic');
    expect(createMinerState(1234).y).toBe(0);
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
  });

  it('requires multiple strikes to break reinforced stone', () => {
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
