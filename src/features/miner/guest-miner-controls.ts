export type GuestMinerControlAxis = 'horizontal' | 'vertical';
export type GuestMinerControlDirection = 'up' | 'right' | 'down' | 'left';

/** Slightly over the authored 260ms travel cycle so held controls remain fluid. */
export const GUEST_MINER_CONTINUOUS_MOVE_INTERVAL_MS = 280;

export function clampGuestMinerHandleOffset(offset: number, maxTravel: number): number {
  const safeOffset = Number.isFinite(offset) ? offset : 0;
  const safeTravel = Math.max(0, Number.isFinite(maxTravel) ? Math.abs(maxTravel) : 0);
  return Math.min(safeTravel, Math.max(-safeTravel, safeOffset));
}

export function getGuestMinerDragDirection(
  axis: GuestMinerControlAxis,
  offset: number,
  threshold = 8,
): GuestMinerControlDirection | null {
  const safeOffset = Number.isFinite(offset) ? offset : 0;
  const safeThreshold = Math.max(0, Number.isFinite(threshold) ? threshold : 8);
  if (Math.abs(safeOffset) < safeThreshold) return null;
  if (axis === 'horizontal') return safeOffset < 0 ? 'left' : 'right';
  return safeOffset < 0 ? 'up' : 'down';
}
