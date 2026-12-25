export type MinerDirection = 'left' | 'right' | 'up' | 'down';
export type MinerAnimationMode = 'idle' | 'walk' | 'mine' | 'hurt' | 'victory';

const DIRECTIONAL_ROWS = {
  side: { idle: 0, walk: 0, mine: 1 },
  rear: { idle: 2, walk: 2, mine: 3 },
  front: { idle: 4, walk: 4, mine: 5 },
  victory: 6,
  hurt: 7,
} as const;

/** Returns the 0-based row in the 4-column × 8-row standalone pickaxe atlas. */
export function getMinerSpriteRow(mode: MinerAnimationMode, direction: MinerDirection): number {
  if (mode === 'victory') return DIRECTIONAL_ROWS.victory;
  if (mode === 'hurt') return DIRECTIONAL_ROWS.hurt;

  const pose = direction === 'up'
    ? DIRECTIONAL_ROWS.rear
    : direction === 'down'
      ? DIRECTIONAL_ROWS.front
      : DIRECTIONAL_ROWS.side;

  return mode === 'mine' ? pose.mine : mode === 'walk' ? pose.walk : pose.idle;
}

/** Side-facing pickaxe art is authored toward the right; left movement mirrors only those side frames. */
export function shouldMirrorMiner(direction: MinerDirection): boolean {
  return direction === 'left';
}

/** Keeps idle stable and lets the hurt animation finish on its final recovery frame. */
export function getMinerSpriteFrame(mode: MinerAnimationMode, ageMs: number, frameDurationMs: number): number {
  if (mode === 'idle') return 0;
  const frame = Math.max(0, Math.floor(ageMs / Math.max(1, frameDurationMs)));
  return mode === 'hurt' ? Math.min(3, frame) : frame % 4;
}
