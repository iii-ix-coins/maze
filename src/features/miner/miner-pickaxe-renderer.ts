import { getMinerSpriteFrame, getMinerSpriteRow, shouldMirrorMiner, type MinerDirection } from './miner-character-animation';
import type { MinerState } from './miner-engine';

export type MinerMotionState = {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  at: number;
  actionAt: number;
  action: 'mine' | 'blast' | 'hurt' | null;
  direction: MinerDirection;
  /** Adjacent world tile currently being struck, when an action has a target. */
  targetX?: number;
  targetY?: number;
};

export const MINER_SPRITE_FRAME_WIDTH = 256;
export const MINER_SPRITE_FRAME_HEIGHT = 192;
export const MINER_SPRITE_FRAME_DURATION = 112;

/** Forward travel of the tool during a strike, measured in CSS pixels. */
export function getMinerPickaxeStrikeTravel(ageMs: number, durationMs: number, tileSize: number): number {
  if (durationMs <= 0 || tileSize <= 0) return 0;
  const progress = Math.min(1, Math.max(0, ageMs / durationMs));
  const easeOut = (value: number) => 1 - Math.pow(1 - value, 3);

  // Briefly draw back, drive the head into the adjacent tile, then recover.
  if (progress < 0.24) return -tileSize * 0.06 * easeOut(progress / 0.24);
  if (progress < 0.78) {
    const strike = easeOut((progress - 0.24) / 0.54);
    return tileSize * (-0.06 + 0.78 * strike);
  }
  if (progress < 0.98) return tileSize * 0.72 * (1 - easeOut((progress - 0.78) / 0.20));
  return 0;
}

let pickaxeAtlasPromise: Promise<HTMLImageElement> | null = null;

/** Resolve the same standalone pickaxe atlas for both authenticated and guest worlds. */
export function loadMinerPickaxeAtlas(): Promise<HTMLImageElement> {
  if (!pickaxeAtlasPromise) {
    pickaxeAtlasPromise = new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => {
        void image.decode().catch(() => undefined).then(() => resolve(image));
      };
      image.onerror = () => reject(new Error('The standalone pickaxe atlas could not be loaded.'));
      image.src = '/images/miner/pickaxe-directional-atlas-v2026.png';
      if (image.complete && image.naturalWidth > 0) {
        void image.decode().catch(() => undefined).then(() => resolve(image));
      }
    });
  }
  return pickaxeAtlasPromise;
}

/** Shared renderer: keep the exact sprite rows, swing timings, mirroring and easing used in-game. */
export function drawMinerPickaxe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  time: number,
  motion: MinerMotionState,
  status: MinerState['status'],
  level: number,
  pickaxeAtlas: HTMLImageElement | null,
) {
  // Draw only the standalone pickaxe; no person, character fallback, or character shadow is painted.
  if (!pickaxeAtlas) return;

  const hasMovement = motion.fromX !== motion.toX || motion.fromY !== motion.toY;
  const moving = hasMovement && time - motion.at < 280;
  const actionAge = Math.max(0, time - motion.actionAt);
  const actionDuration = motion.action === 'mine' ? (level >= 3 ? 88 : MINER_SPRITE_FRAME_DURATION) * 4 : motion.action ? 520 : 0;
  const actionActive = motion.action !== null && actionAge < actionDuration;
  const mode: 'idle' | 'walk' | 'mine' | 'hurt' | 'victory' = status === 'won'
    ? 'victory'
    : status === 'over'
      ? 'hurt'
      : actionActive && motion.action === 'mine'
        ? 'mine'
        : actionActive && (motion.action === 'blast' || motion.action === 'hurt')
          ? 'hurt'
          : moving
            ? 'walk'
            : 'idle';

  // Rows: side walk/mine, rear walk/up-mine, front walk/down-mine, victory, hurt.
  const row = getMinerSpriteRow(mode, motion.direction);
  const animationAge = mode === 'mine' || mode === 'hurt' ? actionAge : Math.max(0, time - motion.at);
  const frameDuration = mode === 'walk'
    ? 72
    : mode === 'mine'
      ? (level >= 3 ? 88 : MINER_SPRITE_FRAME_DURATION)
      : mode === 'victory' ? 142 : mode === 'hurt' ? 118 : 160;
  const frame = getMinerSpriteFrame(mode, animationAge, frameDuration);

  const cx = x * size + size / 2;
  const cy = y * size + size / 2;
  const bob = mode === 'walk'
    ? Math.abs(Math.sin(animationAge / 72 * Math.PI / 2)) * 1.35
    : mode === 'victory'
      ? Math.sin(animationAge / 142 * Math.PI * 2) * 2.2
      : mode === 'mine'
        ? Math.sin(animationAge / 82) * 0.9
        : Math.sin(time / 330) * 0.35;

  // Keep the 4:3 atlas cell ratio and reduce the tool footprint to leave the tiles readable.
  const drawWidth = size * 1.18;
  const drawHeight = drawWidth * (MINER_SPRITE_FRAME_HEIGHT / MINER_SPRITE_FRAME_WIDTH);
  const strikeTravel = mode === 'mine' && !hasMovement
    ? getMinerPickaxeStrikeTravel(actionAge, actionDuration, size)
    : 0;
  const directionX = motion.direction === 'left' ? -1 : motion.direction === 'right' ? 1 : 0;
  const directionY = motion.direction === 'up' ? -1 : motion.direction === 'down' ? 1 : 0;

  ctx.save();

  const hurtShake = mode === 'hurt' ? Math.sin(animationAge / 22) * 1.8 : 0;
  ctx.translate(
    cx + hurtShake + directionX * strikeTravel,
    cy + bob + directionY * strikeTravel,
  );
  // Only horizontal travel mirrors the right-facing tool poses; vertical directions use dedicated rows.
  ctx.scale(shouldMirrorMiner(motion.direction) ? -1 : 1, 1);
  ctx.imageSmoothingEnabled = true;
  if (mode === 'hurt') {
    ctx.filter = 'saturate(.58) sepia(.24)';
    if (Math.floor(animationAge / 70) % 2 === 0) ctx.globalAlpha = 0.78;
  }
  ctx.shadowColor = mode === 'victory' ? 'rgba(255,171,76,.58)' : 'rgba(17,29,44,.4)';
  ctx.shadowBlur = mode === 'victory' ? 11 : 5;
  ctx.drawImage(
    pickaxeAtlas,
    frame * MINER_SPRITE_FRAME_WIDTH,
    row * MINER_SPRITE_FRAME_HEIGHT,
    MINER_SPRITE_FRAME_WIDTH,
    MINER_SPRITE_FRAME_HEIGHT,
    -drawWidth / 2,
    -drawHeight / 2,
    drawWidth,
    drawHeight,
  );
  ctx.restore();
}

/** Same impact particles used by the authenticated Miner board. */
export function drawMinerPickaxeEffects(
  ctx: CanvasRenderingContext2D,
  time: number,
  motion: MinerMotionState,
  tileSize: number,
) {
  if (!motion.action || time - motion.actionAt >= 520) return;

  const age = Math.max(0, time - motion.actionAt);
  const progress = age / 520;
  const impactX = motion.targetX ?? motion.toX;
  const impactY = motion.targetY ?? motion.toY;
  const burstX = (impactX * tileSize) + tileSize / 2;
  const burstY = impactY * tileSize + tileSize / 2;
  for (let i = 0; i < (motion.action === 'blast' ? 26 : 9); i += 1) {
    const angle = i * 2.399;
    const speed = 5 + (i % 5) * 2.2;
    const radius = progress * speed * 7;
    ctx.globalAlpha = Math.max(0, 1 - progress);
    ctx.fillStyle = motion.action === 'blast' ? (i % 2 ? '#ffb36b' : '#83f0e2') : motion.action === 'hurt' ? (i % 2 ? '#ff8181' : '#ffd19a') : (i % 2 ? '#f5cb83' : '#8be9e2');
    ctx.beginPath();
    ctx.arc(burstX + Math.cos(angle) * radius, burstY + Math.sin(angle) * radius, motion.action === 'blast' ? 2.5 : 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (motion.action === 'blast') {
    ctx.strokeStyle = `rgba(255,187,115,${Math.max(0, 0.65 - progress)})`;
    ctx.lineWidth = 3 + progress * 5;
    ctx.beginPath();
    ctx.arc(burstX, burstY, progress * 125, 0, Math.PI * 2);
    ctx.stroke();
  }
}
