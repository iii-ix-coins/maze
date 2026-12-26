import type { MinerMotionState } from './miner-pickaxe-renderer';

/** Dimensions of one transparent cell in the four-column guest vehicle atlas. */
export const GUEST_DRILL_ATLAS_FRAME_WIDTH = 384;
export const GUEST_DRILL_ATLAS_FRAME_HEIGHT = 260;
export const GUEST_DRILL_ATLAS_COLUMNS = 4;

export const GUEST_DRILL_MOVE_DURATION = 210;
export const GUEST_DRILL_FRAME_DURATION = 84;
export const GUEST_DRILL_ACTION_DURATION = 7 * GUEST_DRILL_FRAME_DURATION;

const MOVE_FRAMES = [2, 3] as const;
const DRILL_FRAMES = [4, 5, 6, 7, 8, 9, 10] as const;

/** Choose a deterministic atlas frame for idle, movement, or a full drilling impact. */
export function getGuestDrillFrameIndex(
  motion: MinerMotionState,
  time: number,
  reduceMotion = false,
): number {
  if (reduceMotion) return 0;

  const hasMovement = motion.fromX !== motion.toX || motion.fromY !== motion.toY;
  const movementAge = Math.max(0, time - motion.at);
  if (hasMovement && movementAge < GUEST_DRILL_MOVE_DURATION) {
    return MOVE_FRAMES[Math.floor(movementAge / 70) % MOVE_FRAMES.length];
  }

  const actionAge = Math.max(0, time - motion.actionAt);
  if (motion.action === 'mine' && actionAge < GUEST_DRILL_ACTION_DURATION) {
    const index = Math.min(DRILL_FRAMES.length - 1, Math.floor(actionAge / GUEST_DRILL_FRAME_DURATION));
    return DRILL_FRAMES[index];
  }

  return 0;
}

/** Push the drill tip into the neighboring tile, hold at impact, then retract. */
export function getGuestDrillStrikeTravel(ageMs: number, tileSize: number): number {
  if (tileSize <= 0 || ageMs <= 0) return 0;
  const progress = Math.min(1, Math.max(0, ageMs / GUEST_DRILL_ACTION_DURATION));
  const easeOut = (value: number) => 1 - Math.pow(1 - value, 3);

  if (progress < 0.18) return -tileSize * 0.035 * easeOut(progress / 0.18);
  if (progress < 0.48) {
    const strike = easeOut((progress - 0.18) / 0.3);
    return tileSize * (-0.035 + 0.285 * strike);
  }
  if (progress < 0.8) return tileSize * 0.25;
  if (progress < 1) return tileSize * 0.25 * (1 - easeOut((progress - 0.8) / 0.2));
  return 0;
}
