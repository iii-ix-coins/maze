import { describe, expect, it } from 'vitest';
import {
  getMinerSpriteFrame,
  getMinerSpriteRow,
  shouldMirrorMiner,
} from './miner-character-animation';

describe('directional standalone pickaxe atlas', () => {
  it('uses side-view walk and diagonal pickaxe rows for left/right', () => {
    expect(getMinerSpriteRow('walk', 'right')).toBe(0);
    expect(getMinerSpriteRow('mine', 'right')).toBe(1);
    expect(getMinerSpriteRow('walk', 'left')).toBe(0);
    expect(getMinerSpriteRow('mine', 'left')).toBe(1);
    expect(shouldMirrorMiner('left')).toBe(true);
    expect(shouldMirrorMiner('right')).toBe(false);
  });

  it('uses a rear-view walking cycle and vertical overhead strike when moving up', () => {
    expect(getMinerSpriteRow('idle', 'up')).toBe(2);
    expect(getMinerSpriteRow('walk', 'up')).toBe(2);
    expect(getMinerSpriteRow('mine', 'up')).toBe(3);
    expect(shouldMirrorMiner('up')).toBe(false);
  });

  it('uses a front-view walking cycle and vertical downward strike when moving down', () => {
    expect(getMinerSpriteRow('idle', 'down')).toBe(4);
    expect(getMinerSpriteRow('walk', 'down')).toBe(4);
    expect(getMinerSpriteRow('mine', 'down')).toBe(5);
    expect(shouldMirrorMiner('down')).toBe(false);
  });

  it('keeps victory and hurt rows independent of facing direction', () => {
    for (const direction of ['left', 'right', 'up', 'down'] as const) {
      expect(getMinerSpriteRow('victory', direction)).toBe(6);
      expect(getMinerSpriteRow('hurt', direction)).toBe(7);
    }
  });

  it('plays four frames, holds idle, and clamps the hurt recovery frame', () => {
    expect(getMinerSpriteFrame('idle', 999, 100)).toBe(0);
    expect(getMinerSpriteFrame('walk', 250, 100)).toBe(2);
    expect(getMinerSpriteFrame('mine', 450, 100)).toBe(0);
    expect(getMinerSpriteFrame('hurt', 900, 100)).toBe(3);
  });
});
