export type GuestMinerLightDirection = 'up' | 'right' | 'down' | 'left';
export type GuestMinerLightPoint = { x: number; y: number };

export type GuestMinerLightGeometry = {
  headlight: [GuestMinerLightPoint, GuestMinerLightPoint, GuestMinerLightPoint, GuestMinerLightPoint];
  tailLight: [GuestMinerLightPoint, GuestMinerLightPoint, GuestMinerLightPoint, GuestMinerLightPoint];
};

/**
 * Builds translucent light cones in world coordinates. The forward beam reaches
 * 4.2 tiles (within the requested 3–5 block range); the rear halo reaches 0.5 tile.
 */
export function getGuestMinerLightGeometry(
  centerX: number,
  centerY: number,
  direction: GuestMinerLightDirection,
  tileSize = 50,
): GuestMinerLightGeometry {
  const safeTile = Math.max(1, Number.isFinite(tileSize) ? tileSize : 50);
  const forward = direction === 'right'
    ? { x: 1, y: 0 }
    : direction === 'left'
      ? { x: -1, y: 0 }
      : direction === 'up'
        ? { x: 0, y: -1 }
        : { x: 0, y: 1 };
  const side = { x: -forward.y, y: forward.x };

  const headStart = {
    x: centerX + forward.x * safeTile * 0.16,
    y: centerY + forward.y * safeTile * 0.16,
  };
  const headEnd = {
    x: centerX + forward.x * safeTile * 4.2,
    y: centerY + forward.y * safeTile * 4.2,
  };
  const headNearHalf = safeTile * 0.22;
  const headFarHalf = safeTile * 1.18;
  const headlight: GuestMinerLightGeometry['headlight'] = [
    { x: headStart.x + side.x * headNearHalf, y: headStart.y + side.y * headNearHalf },
    { x: headStart.x - side.x * headNearHalf, y: headStart.y - side.y * headNearHalf },
    { x: headEnd.x - side.x * headFarHalf, y: headEnd.y - side.y * headFarHalf },
    { x: headEnd.x + side.x * headFarHalf, y: headEnd.y + side.y * headFarHalf },
  ];

  const tailStart = {
    x: centerX - forward.x * safeTile * 0.24,
    y: centerY - forward.y * safeTile * 0.24,
  };
  const tailEnd = {
    x: centerX - forward.x * safeTile * 0.74,
    y: centerY - forward.y * safeTile * 0.74,
  };
  const tailNearHalf = safeTile * 0.2;
  const tailFarHalf = safeTile * 0.32;
  const tailLight: GuestMinerLightGeometry['tailLight'] = [
    { x: tailStart.x + side.x * tailNearHalf, y: tailStart.y + side.y * tailNearHalf },
    { x: tailStart.x - side.x * tailNearHalf, y: tailStart.y - side.y * tailNearHalf },
    { x: tailEnd.x - side.x * tailFarHalf, y: tailEnd.y - side.y * tailFarHalf },
    { x: tailEnd.x + side.x * tailFarHalf, y: tailEnd.y + side.y * tailFarHalf },
  ];

  return { headlight, tailLight };
}

function fillLightPolygon(
  ctx: CanvasRenderingContext2D,
  points: readonly GuestMinerLightPoint[],
  color: string | CanvasGradient | CanvasPattern,
) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) {
    ctx.lineTo(points[index].x, points[index].y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** Draws soft transparent headlights and a short red tail glow below the Amber sprite layer. */
export function drawGuestMinerLightEffects(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  direction: GuestMinerLightDirection,
  tileSize = 50,
) {
  const geometry = getGuestMinerLightGeometry(centerX, centerY, direction, tileSize);
  const headStart = geometry.headlight[0];
  const headEnd = geometry.headlight[2];

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const headGradient = ctx.createLinearGradient(headStart.x, headStart.y, headEnd.x, headEnd.y);
  headGradient.addColorStop(0, 'rgba(255, 236, 150, 0.26)');
  headGradient.addColorStop(0.42, 'rgba(255, 225, 112, 0.17)');
  headGradient.addColorStop(1, 'rgba(255, 218, 94, 0.035)');
  fillLightPolygon(ctx, geometry.headlight, headGradient);

  const tailStart = geometry.tailLight[0];
  const tailEnd = geometry.tailLight[2];
  const tailGradient = ctx.createLinearGradient(tailStart.x, tailStart.y, tailEnd.x, tailEnd.y);
  tailGradient.addColorStop(0, 'rgba(255, 48, 36, 0.24)');
  tailGradient.addColorStop(1, 'rgba(245, 35, 26, 0.025)');
  fillLightPolygon(ctx, geometry.tailLight, tailGradient);
  ctx.restore();
}
