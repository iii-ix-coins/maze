export type GuestDrillDirection = 'up' | 'right' | 'down' | 'left';

export type GuestMinerMotionState = {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  at: number;
  actionAt: number;
  action: 'mine' | null;
  direction: GuestDrillDirection;
  targetX?: number;
  targetY?: number;
};
export type GuestDrillSpriteMode = 'move' | 'blow';
export type GuestDrillSpriteKey = `${GuestDrillSpriteMode}-${GuestDrillDirection}`;

/** The authored orange chassis is 192.693 source units wide in all eight vector poses. */
export const GUEST_DRILL_CHASSIS_SOURCE_WIDTH = 192.693;
export const GUEST_DRILL_CHASSIS_TILE_RATIO = 0.65;

export type GuestDrillSpriteLayout = {
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
  chassisWidth: number;
};

/**
 * Chassis-center anchors measured from the eight groups in 2d-draill.svg.
 * The SVG canvas bounds vary with the drill's reach, so the chassis—not the
 * entire silhouette—is the stable sizing and positioning reference.
 */
const GUEST_DRILL_SPRITE_ANCHORS: Record<GuestDrillSpriteKey, { x: number; y: number }> = {
  'move-up': { x: 96.3465, y: 115.3403 },
  'move-down': { x: 96.3465, y: 115.3403 },
  'move-left': { x: 141.8465, y: 115.3403 },
  'move-right': { x: 96.3465, y: 115.3403 },
  'blow-up': { x: 96.3465, y: 115.3403 },
  'blow-down': { x: 96.3465, y: 115.3403 },
  'blow-left': { x: 202.2565, y: 115.3403 },
  'blow-right': { x: 96.3465, y: 115.3403 },
};

/** A short, eased travel cycle for the 2D drill pose when the drill bites into a tile. */
export const GUEST_DRILL_MOVE_DURATION = 260;
export const GUEST_DRILL_ACTION_DURATION = 540;

/** The authored SVGs already face their named direction; no mirroring or rotation is needed. */
export function getGuestDrillSpriteKey(
  direction: GuestDrillDirection,
  drilling: boolean,
): GuestDrillSpriteKey {
  return `${drilling ? 'blow' : 'move'}-${direction}`;
}

export function getGuestDrillSpritePath(key: GuestDrillSpriteKey): string {
  return `/images/miner/${key}.svg`;
}

/**
 * Render every SVG at one fixed chassis scale: the vehicle body is always 65%
 * of a world tile, even when the drilling pose has a longer/wider drill reach.
 * Width/height are derived from each SVG's intrinsic aspect ratio, while the
 * per-pose anchor keeps the chassis center locked to the same world position.
 */
export function getGuestDrillSpriteLayout(
  key: GuestDrillSpriteKey,
  tileSize: number,
  naturalWidth: number,
  naturalHeight: number,
): GuestDrillSpriteLayout {
  const scale = (tileSize * GUEST_DRILL_CHASSIS_TILE_RATIO) / GUEST_DRILL_CHASSIS_SOURCE_WIDTH;
  const anchor = GUEST_DRILL_SPRITE_ANCHORS[key];
  return {
    width: naturalWidth * scale,
    height: naturalHeight * scale,
    anchorX: anchor.x * scale,
    anchorY: anchor.y * scale,
    chassisWidth: GUEST_DRILL_CHASSIS_SOURCE_WIDTH * scale,
  };
}

/** Pull back slightly, drive into the neighboring block, hold the bite, then recover. */
export function getGuestDrillStrikeTravel(ageMs: number, tileSize: number): number {
  if (tileSize <= 0 || ageMs <= 0 || ageMs >= GUEST_DRILL_ACTION_DURATION) return 0;
  const progress = Math.min(1, Math.max(0, ageMs / GUEST_DRILL_ACTION_DURATION));
  const easeOut = (value: number) => 1 - Math.pow(1 - value, 3);

  if (progress < 0.18) return -tileSize * 0.035 * easeOut(progress / 0.18);
  if (progress < 0.52) {
    const strike = easeOut((progress - 0.18) / 0.34);
    return tileSize * (-0.035 + 0.175 * strike);
  }
  if (progress < 0.72) return tileSize * 0.14;
  return tileSize * 0.14 * (1 - easeOut((progress - 0.72) / 0.28));
}

/** Progress window used by the small debris burst at the moment of contact. */
export function getGuestDrillImpactProgress(ageMs: number): number {
  if (ageMs < 180 || ageMs >= 500) return 0;
  return Math.max(0, Math.min(1, (ageMs - 180) / 320));
}

/** Deterministic chassis bob: no extra sprite frames or heavy animation assets are needed. */
export function getGuestDrillBob(time: number, mode: 'idle' | 'move' | 'blow', reduceMotion = false): number {
  if (reduceMotion) return 0;
  if (mode === 'move') return Math.sin(time / 34) * 1.15;
  if (mode === 'blow') return Math.sin(time / 18) * 0.75;
  return Math.sin(time / 920) * 0.35;
}
