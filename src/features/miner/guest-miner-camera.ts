export type GuestMinerCameraTransform = { x: number; y: number; scale: number };
export type GuestMinerCameraViewport = { width: number; height: number };
export type GuestMinerCameraPlayer = { x: number; y: number };

export type GuestMinerCameraFollowOptions = {
  camera: GuestMinerCameraTransform;
  player: GuestMinerCameraPlayer;
  viewport: GuestMinerCameraViewport;
  rulerWidth: number;
  tileSize?: number;
  floorOffsetY?: number;
  horizontalDeadZone?: readonly [number, number];
  verticalDeadZone?: readonly [number, number];
};

/**
 * Keeps Amber inside a responsive dead-zone. Camera coordinates are local to
 * the playfield (the depth ruler has its own reserved gutter), and are always
 * calculated from world coordinates so zoom does not change the follow logic.
 */
export function getGuestMinerCameraFollowTarget({
  camera,
  player,
  viewport,
  rulerWidth,
  tileSize = 50,
  floorOffsetY = 15.65,
  horizontalDeadZone = [0.48, 0.52],
  verticalDeadZone = [0.48, 0.52],
}: GuestMinerCameraFollowOptions): GuestMinerCameraTransform {
  const scale = Math.max(0.001, Number.isFinite(camera.scale) ? camera.scale : 1);
  const width = Math.max(1, Number.isFinite(viewport.width) ? viewport.width : 1);
  const height = Math.max(1, Number.isFinite(viewport.height) ? viewport.height : 1);
  const gutter = Math.min(width - 1, Math.max(0, Number.isFinite(rulerWidth) ? rulerWidth : 0));
  const playfieldWidth = Math.max(1, width - gutter);
  const safeTileSize = Math.max(1, Number.isFinite(tileSize) ? tileSize : 50);
  const safeFloorOffset = Math.max(0, Number.isFinite(floorOffsetY) ? floorOffsetY : 0);
  const worldX = (player.x + 0.5) * safeTileSize;
  const worldY = (player.y + 1) * safeTileSize - safeFloorOffset;
  const screenX = worldX * scale + camera.x;
  const screenY = worldY * scale + camera.y;

  const left = playfieldWidth * Math.min(0.5, Math.max(0.05, horizontalDeadZone[0]));
  const right = playfieldWidth * Math.min(0.95, Math.max(0.5, horizontalDeadZone[1]));
  const top = height * Math.min(0.5, Math.max(0.05, verticalDeadZone[0]));
  const bottom = height * Math.min(0.95, Math.max(0.5, verticalDeadZone[1]));

  let x = camera.x;
  let y = camera.y;
  if (screenX < left) x += left - screenX;
  else if (screenX > right) x -= screenX - right;
  if (screenY < top) y += top - screenY;
  else if (screenY > bottom) y -= screenY - bottom;

  return { ...camera, x, y };
}

/** Allows travel back to the surface row, but never into the sky above it. */
export function canGuestMinerMoveUp(currentRow: number, skyRows: number): boolean {
  const safeCurrentRow = Math.floor(Number.isFinite(currentRow) ? currentRow : 0);
  const safeSkyRows = Math.max(0, Math.floor(Number.isFinite(skyRows) ? skyRows : 0));
  return safeCurrentRow > safeSkyRows - 1;
}


/** Returns a camera transform that places Amber's chassis center at viewport center. */
export function getGuestMinerCameraCenterTarget({
  camera,
  player,
  viewport,
  rulerWidth,
  tileSize = 50,
  chassisCenterYOffset = 0,
}: Omit<GuestMinerCameraFollowOptions, 'horizontalDeadZone' | 'verticalDeadZone' | 'floorOffsetY'> & {
  chassisCenterYOffset?: number;
}): GuestMinerCameraTransform {
  const scale = Math.max(0.001, Number.isFinite(camera.scale) ? camera.scale : 1);
  const width = Math.max(1, Number.isFinite(viewport.width) ? viewport.width : 1);
  const height = Math.max(1, Number.isFinite(viewport.height) ? viewport.height : 1);
  const gutter = Math.min(width - 1, Math.max(0, Number.isFinite(rulerWidth) ? rulerWidth : 0));
  const playfieldWidth = Math.max(1, width - gutter);
  const safeTileSize = Math.max(1, Number.isFinite(tileSize) ? tileSize : 50);
  const worldX = (player.x + 0.5) * safeTileSize;
  const worldY = (player.y + 0.5) * safeTileSize + chassisCenterYOffset;

  return {
    ...camera,
    x: playfieldWidth * 0.5 - worldX * scale,
    y: height * 0.5 - worldY * scale,
  };
}
