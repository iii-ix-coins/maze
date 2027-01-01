import {
  GUEST_DRILL_CHASSIS_SOURCE_WIDTH,
  type GuestDrillSpriteKey,
  type GuestDrillSpriteLayout,
} from './guest-miner-drill';

export type GuestMinerLightDirection = 'up' | 'right' | 'down' | 'left';
export type GuestMinerLightPoint = { x: number; y: number };
export type GuestMinerLightPolygon = [
  GuestMinerLightPoint,
  GuestMinerLightPoint,
  GuestMinerLightPoint,
  GuestMinerLightPoint,
];

type SourcePoint = { x: number; y: number };
type SpriteLampLayout = { headlights: SourcePoint[]; tailLights: SourcePoint[] };

/**
 * Lamp centers measured from the authored move/blow SVGs in their intrinsic
 * 96-DPI pixel coordinate systems. Side-facing lamps use their exact cyan/red
 * SVG positions. The front/rear view poses use paired positions on the relevant
 * front/rear edge of the chassis, including the longer upward-drilling pose.
 */
const SPRITE_LAMPS: Record<GuestDrillSpriteKey, SpriteLampLayout> = {
  'move-right': {
    headlights: [{ x: 201.1, y: 159.4 }],
    tailLights: [{ x: 2.6, y: 159.4 }],
  },
  'blow-right': {
    headlights: [{ x: 201.1, y: 145.0 }],
    tailLights: [{ x: 2.6, y: 145.0 }],
  },
  'move-left': {
    headlights: [{ x: 74.4, y: 159.4 }],
    tailLights: [{ x: 272.9, y: 159.4 }],
  },
  'blow-left': {
    headlights: [{ x: 124.3, y: 145.0 }],
    tailLights: [{ x: 322.8, y: 145.0 }],
  },
  'move-up': {
    // The rear lamps are visible on the near edge; the forward emitters sit on
    // the opposite chassis edge, matching the paired lamp spacing of this pose.
    headlights: [{ x: 32.7, y: 106.3 }, { x: 159.7, y: 106.3 }],
    tailLights: [{ x: 32.7, y: 166.6 }, { x: 159.7, y: 166.6 }],
  },
  'blow-up': {
    headlights: [{ x: 32.7, y: 174.1 }, { x: 159.7, y: 174.1 }],
    tailLights: [{ x: 32.7, y: 234.4 }, { x: 159.7, y: 234.4 }],
  },
  'move-down': {
    headlights: [{ x: 32.9, y: 166.6 }, { x: 159.7, y: 166.6 }],
    tailLights: [{ x: 32.9, y: 106.3 }, { x: 159.7, y: 106.3 }],
  },
  'blow-down': {
    headlights: [{ x: 32.9, y: 145.1 }, { x: 159.7, y: 145.1 }],
    tailLights: [{ x: 32.9, y: 84.8 }, { x: 159.7, y: 84.8 }],
  },
};

export type GuestMinerLightPose = {
  direction: GuestMinerLightDirection;
  spriteKey: GuestDrillSpriteKey;
  centerX: number;
  centerY: number;
  spriteLayout: Pick<GuestDrillSpriteLayout, 'anchorX' | 'anchorY' | 'chassisWidth'>;
};

export type GuestMinerLightBeam = {
  origin: GuestMinerLightPoint;
  end: GuestMinerLightPoint;
  polygon: GuestMinerLightPolygon;
};

export type GuestMinerLightGeometry = {
  headlightBeams: GuestMinerLightBeam[];
  tailLightBeams: GuestMinerLightBeam[];
};

function getDirectionVector(direction: GuestMinerLightDirection): GuestMinerLightPoint {
  if (direction === 'right') return { x: 1, y: 0 };
  if (direction === 'left') return { x: -1, y: 0 };
  if (direction === 'up') return { x: 0, y: -1 };
  return { x: 0, y: 1 };
}

function sourceToWorld(
  point: SourcePoint,
  pose: GuestMinerLightPose,
  sourceScale: number,
): GuestMinerLightPoint {
  return {
    x: pose.centerX + point.x * sourceScale - pose.spriteLayout.anchorX,
    y: pose.centerY + point.y * sourceScale - pose.spriteLayout.anchorY,
  };
}

function makeBeam(
  origin: GuestMinerLightPoint,
  direction: GuestMinerLightPoint,
  tileSize: number,
  lengthInTiles: number,
  nearHalfWidthInTiles: number,
  farHalfWidthInTiles: number,
): GuestMinerLightBeam {
  const side = { x: -direction.y, y: direction.x };
  const end = {
    x: origin.x + direction.x * tileSize * lengthInTiles,
    y: origin.y + direction.y * tileSize * lengthInTiles,
  };
  const nearHalf = tileSize * nearHalfWidthInTiles;
  const farHalf = tileSize * farHalfWidthInTiles;
  return {
    origin,
    end,
    polygon: [
      { x: origin.x + side.x * nearHalf, y: origin.y + side.y * nearHalf },
      { x: origin.x - side.x * nearHalf, y: origin.y - side.y * nearHalf },
      { x: end.x - side.x * farHalf, y: end.y - side.y * farHalf },
      { x: end.x + side.x * farHalf, y: end.y + side.y * farHalf },
    ],
  };
}

/**
 * Builds both forward and rear beams from the actual lamp locations in the
 * currently rendered sprite. The same chassis anchor/layout is used by the
 * vehicle painter, so lights follow movement easing, drilling lunge and shake.
 */
export function getGuestMinerLightGeometry(
  pose: GuestMinerLightPose,
  tileSize = 50,
): GuestMinerLightGeometry {
  const safeTile = Math.max(1, Number.isFinite(tileSize) ? tileSize : 50);
  const lamps = SPRITE_LAMPS[pose.spriteKey];
  const sourceScale = pose.spriteLayout.chassisWidth / GUEST_DRILL_CHASSIS_SOURCE_WIDTH;
  const forward = getDirectionVector(pose.direction);
  const backward = { x: -forward.x, y: -forward.y };

  const headlightBeams = lamps.headlights.map((source) => makeBeam(
    sourceToWorld(source, pose, sourceScale),
    forward,
    safeTile,
    4.2,
    0.055,
    pose.direction === 'left' || pose.direction === 'right' ? 1.18 : 0.72,
  ));

  const tailLightBeams = lamps.tailLights.map((source) => makeBeam(
    sourceToWorld(source, pose, sourceScale),
    backward,
    safeTile,
    0.5,
    0.045,
    0.18,
  ));

  return { headlightBeams, tailLightBeams };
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

function drawLampGlow(
  ctx: CanvasRenderingContext2D,
  point: GuestMinerLightPoint,
  radius: number,
  color: 'head' | 'tail',
) {
  const glow = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius);
  if (color === 'head') {
    glow.addColorStop(0, 'rgba(255, 247, 190, 0.72)');
    glow.addColorStop(0.35, 'rgba(255, 226, 130, 0.30)');
    glow.addColorStop(1, 'rgba(255, 216, 92, 0)');
  } else {
    glow.addColorStop(0, 'rgba(255, 48, 36, 0.46)');
    glow.addColorStop(0.45, 'rgba(245, 35, 26, 0.18)');
    glow.addColorStop(1, 'rgba(245, 35, 26, 0)');
  }
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** Draws beams below the sprite, but from its exact moving lamp anchors. */
export function drawGuestMinerLightEffects(
  ctx: CanvasRenderingContext2D,
  pose: GuestMinerLightPose,
  tileSize = 50,
) {
  const safeTile = Math.max(1, Number.isFinite(tileSize) ? tileSize : 50);
  const geometry = getGuestMinerLightGeometry(pose, safeTile);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  for (const beam of geometry.headlightBeams) {
    const gradient = ctx.createLinearGradient(
      beam.origin.x,
      beam.origin.y,
      beam.end.x,
      beam.end.y,
    );
    gradient.addColorStop(0, 'rgba(255, 245, 174, 0.38)');
    gradient.addColorStop(0.18, 'rgba(255, 231, 139, 0.24)');
    gradient.addColorStop(0.62, 'rgba(255, 222, 116, 0.11)');
    gradient.addColorStop(1, 'rgba(255, 218, 94, 0.012)');
    fillLightPolygon(ctx, beam.polygon, gradient);
    drawLampGlow(ctx, beam.origin, safeTile * 0.24, 'head');
  }

  for (const beam of geometry.tailLightBeams) {
    const gradient = ctx.createLinearGradient(
      beam.origin.x,
      beam.origin.y,
      beam.end.x,
      beam.end.y,
    );
    gradient.addColorStop(0, 'rgba(255, 48, 36, 0.24)');
    gradient.addColorStop(1, 'rgba(245, 35, 26, 0.012)');
    fillLightPolygon(ctx, beam.polygon, gradient);
    drawLampGlow(ctx, beam.origin, safeTile * 0.18, 'tail');
  }

  ctx.restore();
}
