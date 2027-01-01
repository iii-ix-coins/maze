import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { WalletConnectButton } from '../../platform/wallet/WalletConnectButton';
import {
  GUEST_DRILL_ACTION_DURATION,
  GUEST_DRILL_MOVE_DURATION,
  getGuestDrillCeilingAnchoredAnchorY,
  getGuestDrillGroundedAnchorY,
  getGuestDrillImpactProgress,
  getGuestDrillSpriteKey,
  getGuestDrillSpriteLayout,
  getGuestDrillSpritePath,
  getGuestDrillScreenPlacement,
  getGuestDrillStrikeTravel,
  type GuestDrillSpriteKey,
  type GuestDrillSpriteLayout,
  type GuestMinerMotionState,
} from './guest-miner-drill';
import './guest-miner-world.css';
import { getGuestMinerWorldTime } from './guest-miner-world-time';
import { buildGuestMinerCloudSpecs, getGuestMinerCloudPosition } from './guest-miner-clouds';
import { buildGuestMinerDepthHeightBands, getGuestMinerDepthHeightBarMetrics } from './guest-miner-depth-height';
import { usePlatformWorldClock } from '../../services/time/usePlatformWorldClock';
import { AmberAudioController, type AmberDrillMaterial } from './amber-audio-controller';
import { drawGuestMinerLightEffects } from './guest-miner-lights';
import {
  advanceGuestMinerMovementAccumulator,
  getGuestMinerDragDirection,
  getGuestMinerHandleSpeedFactor,
  clampGuestMinerHandleOffset,
  GUEST_MINER_CONTINUOUS_MOVE_INTERVAL_MS,
  type GuestMinerControlAxis,
} from './guest-miner-controls';
import { canGuestMinerMoveUp, getGuestMinerCameraCenterTarget, getGuestMinerCameraFollowTarget } from './guest-miner-camera';
import { buildGuestMinerTerrainLayout } from './guest-miner-world-layout';

const TILE_SIZE = 50;
const WORLD_COLUMNS = 27;
const MIN_VISIBLE_COLUMNS = 21;
const MAX_VISIBLE_COLUMNS = 3;
const INITIAL_VISIBLE_COLUMNS = 7;
const INITIAL_FOCUS_COLUMN = Math.floor(INITIAL_VISIBLE_COLUMNS / 2);
const SKY_ROWS = 6;
const FIRST_SOIL_ROW = SKY_ROWS;
const CELESTIAL_SIZE = TILE_SIZE * 2;
const WALLET_STORAGE_KEY = 'guest-miner:last-wallet-tile:v2';

type MaterialKind = 'soil' | 'stone' | 'wallet';
type WorldTile = { key: string; x: number; y: number; src: string; kind: MaterialKind; hardness: number };
type TileState = { hits: number; destroyed: boolean };
type Direction = 'up' | 'right' | 'down' | 'left';
type PlayerPosition = { x: number; y: number; direction: Direction };
type CameraTransform = { x: number; y: number; scale: number };
type PointerPoint = { x: number; y: number };
type CameraGesture =
  | { kind: 'pan'; pointerId: number; startPoint: PointerPoint; startCamera: CameraTransform }
  | { kind: 'pinch'; pointerIds: [number, number]; startDistance: number; startScale: number; worldX: number; worldY: number };

// The underground has only two materials: 90% soil and 10% stone.
const HARDNESS: Record<Exclude<MaterialKind, 'wallet'>, number> = {
  soil: 3,
  stone: 5,
};

const TILE_ASSETS: Record<Exclude<MaterialKind, 'wallet'>, string> = {
  soil: '/images/world/soil.svg',
  stone: '/images/world/stone.svg',
};

function buildWorld(columns: number, rows: number, walletX: number, walletY: number): WorldTile[] {
  const tiles: WorldTile[] = [];

  // Generate cells from fixed world coordinates. Viewport/DevTools resize may
  // extend the world downward, but never re-rolls an existing block.
  const terrainCells = buildGuestMinerTerrainLayout(columns, FIRST_SOIL_ROW, rows);
  for (const cell of terrainCells) {
    let kind: MaterialKind;
    let src: string;
    let hardness: number;

    if (cell.x === walletX && cell.y === walletY) {
      kind = 'wallet';
      hardness = 1;
      src = '/images/world/connect-wallet.svg';
    } else {
      kind = cell.material;
      hardness = HARDNESS[kind];
      src = TILE_ASSETS[kind];
    }

    tiles.push({ key: `${cell.x}:${cell.y}`, x: cell.x, y: cell.y, src, kind, hardness });
  }
  return tiles;
}

function getCameraScaleLimits(viewportWidth: number) {
  const width = Math.max(1, viewportWidth);
  return {
    min: width / (MIN_VISIBLE_COLUMNS * TILE_SIZE),
    max: width / (MAX_VISIBLE_COLUMNS * TILE_SIZE),
  };
}

function clampCameraScale(scale: number, viewportWidth: number) {
  const limits = getCameraScaleLimits(viewportWidth);
  return Math.min(limits.max, Math.max(limits.min, scale));
}

function getWorldRows(viewport: { width: number; height: number }) {
  const minScale = getCameraScaleLimits(viewport.width).min;
  // Extra rows keep the stage covered while the camera is panned at minimum zoom.
  return Math.max(SKY_ROWS + 5, Math.ceil(viewport.height / (TILE_SIZE * minScale)) + 6);
}

function clampAxis(offset: number, viewportSize: number, worldSize: number) {
  if (worldSize <= viewportSize) return (viewportSize - worldSize) / 2;
  return Math.min(0, Math.max(viewportSize - worldSize, offset));
}

function getRulerGutterWidth(scale: number, viewportWidth: number) {
  return getGuestMinerDepthHeightBarMetrics(
    scale, viewportWidth, INITIAL_VISIBLE_COLUMNS, TILE_SIZE,
  ).widthPx;
}

/** Camera X is measured in the usable world viewport, to the right of the ruler gutter. */
function clampCamera(camera: CameraTransform, viewport: { width: number; height: number }, rows: number): CameraTransform {
  const scale = clampCameraScale(camera.scale, viewport.width);
  const worldWidth = WORLD_COLUMNS * TILE_SIZE * scale;
  const worldHeight = rows * TILE_SIZE * scale;
  const rulerGutter = getRulerGutterWidth(scale, viewport.width);
  const usableWorldViewportWidth = Math.max(1, viewport.width - rulerGutter);
  return {
    x: clampAxis(camera.x, usableWorldViewportWidth, worldWidth),
    y: clampAxis(camera.y, viewport.height, worldHeight),
    scale,
  };
}

function getInitialCamera(viewport: { width: number; height: number }, player: PlayerPosition, rows: number): CameraTransform {
  // Make seven world columns fit to the right of the dedicated left-hand ruler.
  const initialScale = clampCameraScale(viewport.width / (INITIAL_VISIBLE_COLUMNS * TILE_SIZE), viewport.width);
  const initialGutter = getRulerGutterWidth(initialScale, viewport.width);
  const scale = clampCameraScale(
    (viewport.width - initialGutter) / (INITIAL_VISIBLE_COLUMNS * TILE_SIZE),
    viewport.width,
  );
  const playerCenterY = (player.y + 0.5) * TILE_SIZE * scale;
  // X=0 means the first full world block begins immediately after the ruler.
  return clampCamera({
    x: 0,
    y: viewport.height * 0.34 - playerCenterY,
    scale,
  }, viewport, rows);
}

function chooseWalletPosition(columns: number): { x: number; y: number } {
  const playerX = Math.min(columns - 1, INITIAL_FOCUS_COLUMN);
  const candidates = Array.from({ length: Math.min(INITIAL_VISIBLE_COLUMNS, columns) }, (_, index) => index)
    .filter((x) => x !== playerX);
  let previousX: number | null = null;
  try {
    const stored = window.sessionStorage.getItem(WALLET_STORAGE_KEY);
    if (stored !== null && Number.isInteger(Number(stored))) previousX = Number(stored);
  } catch {
    // Storage can be unavailable in private browsing; random selection still works.
  }
  const freshCandidates = candidates.filter((x) => x !== previousX);
  const pool = freshCandidates.length > 0 ? freshCandidates : candidates;
  const pickedX = pool[Math.floor(Math.random() * pool.length)] ?? Math.max(0, playerX - 1);
  try {
    window.sessionStorage.setItem(WALLET_STORAGE_KEY, String(pickedX));
  } catch {
    // The wallet tile remains randomly placed even when session storage is disabled.
  }
  return { x: pickedX, y: FIRST_SOIL_ROW };
}

type GuestDrillSprites = Record<GuestDrillSpriteKey, HTMLImageElement>;

let guestDrillSpritesPromise: Promise<GuestDrillSprites> | null = null;

function loadGuestDrillSprites(): Promise<GuestDrillSprites> {
  if (!guestDrillSpritesPromise) {
    const directions = ['up', 'left', 'right', 'down'] as const;
    const keys = directions.flatMap((direction) => [
      `move-${direction}` as const,
      `blow-${direction}` as const,
    ]);
    guestDrillSpritesPromise = Promise.all(keys.map((key) => new Promise<[GuestDrillSpriteKey, HTMLImageElement]>((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => {
        void image.decode().catch(() => undefined).then(() => resolve([key, image]));
      };
      image.onerror = () => reject(new Error(`The guest Miner drill sprite could not be loaded: ${key}`));
      image.src = getGuestDrillSpritePath(key);
      if (image.complete && image.naturalWidth > 0) {
        void image.decode().catch(() => undefined).then(() => resolve([key, image]));
      }
    }))).then((entries) => Object.fromEntries(entries) as GuestDrillSprites);
  }
  return guestDrillSpritesPromise;
}

function drawGuestDrillImpact(
  ctx: CanvasRenderingContext2D,
  time: number,
  motion: GuestMinerMotionState,
  tileSize: number,
  reduceMotion: boolean,
) {
  if (reduceMotion || motion.action !== 'mine') return;
  const age = Math.max(0, time - motion.actionAt);
  const progress = getGuestDrillImpactProgress(age);
  if (progress <= 0) return;

  const directionX = motion.direction === 'left' ? -1 : motion.direction === 'right' ? 1 : 0;
  const directionY = motion.direction === 'up' ? -1 : motion.direction === 'down' ? 1 : 0;
  const targetX = motion.targetX ?? motion.toX;
  const targetY = motion.targetY ?? motion.toY;
  const impactX = (targetX + 0.5) * tileSize;
  const impactY = (targetY + 0.5) * tileSize;
  const fade = Math.max(0, 1 - progress);

  // Small, deterministic stone chips and dust; kept deliberately light for a 2D game.
  for (let index = 0; index < 8; index += 1) {
    const angle = (Math.PI * 2 * index) / 8 + 0.24;
    const spread = tileSize * (0.10 + (index % 3) * 0.045) * progress;
    const offsetX = Math.cos(angle) * spread - directionX * tileSize * 0.08;
    const offsetY = Math.sin(angle) * spread - directionY * tileSize * 0.08;
    ctx.globalAlpha = fade * 0.86;
    ctx.fillStyle = index % 3 === 0 ? '#d7b18b' : index % 3 === 1 ? '#84766b' : '#b0a093';
    ctx.beginPath();
    ctx.arc(impactX + offsetX, impactY + offsetY, 1.1 + (index % 3) * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGuestDrillMovementDust(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tileSize: number,
  time: number,
  motion: GuestMinerMotionState,
  moving: boolean,
  reduceMotion: boolean,
) {
  if (!moving || reduceMotion) return;
  const age = Math.max(0, time - motion.at);
  const directionX = motion.direction === 'left' ? -1 : motion.direction === 'right' ? 1 : 0;
  const directionY = motion.direction === 'up' ? -1 : motion.direction === 'down' ? 1 : 0;
  const phase = (age % 180) / 180;
  const trailX = (x + 0.5) * tileSize - directionX * tileSize * 0.48;
  const trailY = (y + 0.5) * tileSize - directionY * tileSize * 0.38 + tileSize * 0.34;

  ctx.save();
  for (let index = 0; index < 3; index += 1) {
    const drift = phase * tileSize * (0.12 + index * 0.045);
    const spread = (index - 1) * tileSize * 0.09;
    ctx.globalAlpha = (1 - phase) * 0.22;
    ctx.fillStyle = index === 1 ? '#c1a58d' : '#887a6c';
    ctx.beginPath();
    ctx.arc(
      trailX - directionX * drift - directionY * spread,
      trailY - directionY * drift + directionX * spread,
      1.4 + index * 0.45,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();
}

type GuestDrillMachinePose = {
  spriteKey: GuestDrillSpriteKey;
  sprite: HTMLImageElement;
  spriteLayout: GuestDrillSpriteLayout;
  centerX: number;
  centerY: number;
  moving: boolean;
  drilling: boolean;
  movementAge: number;
  actionAge: number;
};

/** Computes the exact animated chassis pose once for both the SVG and its lights. */
function getGuestDrillMachinePose(
  x: number,
  y: number,
  tileSize: number,
  time: number,
  motion: GuestMinerMotionState,
  sprites: GuestDrillSprites | null,
  reduceMotion: boolean,
): GuestDrillMachinePose | null {
  if (!sprites) return null;

  const hasMovement = motion.fromX !== motion.toX || motion.fromY !== motion.toY;
  const movementAge = Math.max(0, time - motion.at);
  const moving = hasMovement && movementAge < GUEST_DRILL_MOVE_DURATION;
  const actionAge = Math.max(0, time - motion.actionAt);
  const drilling = motion.action === 'mine' && actionAge < GUEST_DRILL_ACTION_DURATION;
  const spriteKey = getGuestDrillSpriteKey(motion.direction, drilling);
  const sprite = sprites[spriteKey];
  if (!sprite) return null;

  const directionX = motion.direction === 'left' ? -1 : motion.direction === 'right' ? 1 : 0;
  const travel = drilling && !hasMovement && !reduceMotion
    ? getGuestDrillStrikeTravel(actionAge, tileSize)
    : 0;
  const spriteLayout = getGuestDrillSpriteLayout(
    spriteKey, tileSize, sprite.naturalWidth, sprite.naturalHeight,
  );
  const chassisShake = reduceMotion ? 0 : drilling
    ? Math.sin(actionAge / 15) * 0.8
    : moving ? Math.sin(movementAge / 23) * 0.45 : 0;
  const centerX = (x + 0.5) * tileSize + directionX * travel + chassisShake;
  const ceilingAnchored = drilling && motion.direction === 'up' && !hasMovement;
  const centerY = ceilingAnchored
    ? getGuestDrillCeilingAnchoredAnchorY(y, tileSize, spriteLayout.anchorY)
    : getGuestDrillGroundedAnchorY(y, tileSize, spriteLayout.floorOffsetY);

  return {
    spriteKey,
    sprite,
    spriteLayout,
    centerX,
    centerY,
    moving,
    drilling,
    movementAge,
    actionAge,
  };
}

function drawGuestDrillMachine(
  ctx: CanvasRenderingContext2D,
  imageElement: HTMLImageElement,
  x: number,
  y: number,
  tileSize: number,
  time: number,
  motion: GuestMinerMotionState,
  pose: GuestDrillMachinePose | null,
  reduceMotion: boolean,
  camera: CameraTransform,
) {
  if (!pose) {
    imageElement.style.visibility = 'hidden';
    return;
  }

  const { sprite, spriteLayout, centerX, centerY, moving, drilling } = pose;
  const { chassisWidth, floorOffsetY } = spriteLayout;
  const placement = getGuestDrillScreenPlacement(spriteLayout, centerX, centerY, camera);
  if (imageElement.src !== sprite.src) imageElement.src = sprite.src;
  imageElement.style.left = `${placement.left}px`;
  imageElement.style.top = `${placement.top}px`;
  imageElement.style.width = `${placement.width}px`;
  imageElement.style.height = `${placement.height}px`;
  imageElement.style.transformOrigin = `${placement.transformOriginX}px ${placement.transformOriginY}px`;
  imageElement.style.transform = 'none';
  imageElement.style.visibility = 'visible';

  // All effects are drawn in world coordinates through a stage-space camera
  // transform. Their canvas is viewport-sized, so zoom never magnifies a
  // low-resolution, full-world bitmap.
  drawGuestDrillMovementDust(ctx, x, y, tileSize, time, motion, moving, reduceMotion);
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = '#090909';
  ctx.beginPath();
  ctx.ellipse(centerX, centerY + floorOffsetY - 0.35, chassisWidth * 0.36, tileSize * 0.045, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawGuestDrillImpact(ctx, time, motion, tileSize, reduceMotion);
}

function getInitialPlayer(columns: number): PlayerPosition {
  // The first seven columns are the initial focus; the miner starts in their center.
  return { x: Math.max(0, Math.min(columns - 1, INITIAL_FOCUS_COLUMN)), y: SKY_ROWS - 1, direction: 'down' };
}

function getDistance(a: PointerPoint, b: PointerPoint) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function getMidpoint(a: PointerPoint, b: PointerPoint): PointerPoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function createInitialMotion(player: PlayerPosition): GuestMinerMotionState {
  return {
    fromX: player.x,
    fromY: player.y,
    toX: player.x,
    toY: player.y,
    at: 0,
    actionAt: 0,
    action: null,
    direction: player.direction,
  };
}

type MinerDragHandleProps = {
  axis: GuestMinerControlAxis;
  engineRunning: boolean;
  keyboardDirection: Direction | null;
  onDirectionChange: (direction: Direction | null, speedFactor: number) => void;
};

function MinerDragHandle({ axis, engineRunning, keyboardDirection, onDirectionChange }: MinerDragHandleProps) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ pointerId: number; start: number; maxTravel: number } | null>(null);
  const [offsetPx, setOffsetPx] = useState(0);
  const [maxTravelPx, setMaxTravelPx] = useState(16);
  const vertical = axis === 'vertical';
  const axisKeyboardDirection = vertical
    ? (keyboardDirection === 'up' || keyboardDirection === 'down' ? keyboardDirection : null)
    : (keyboardDirection === 'left' || keyboardDirection === 'right' ? keyboardDirection : null);
  const keyboardOffset = axisKeyboardDirection
    ? (axisKeyboardDirection === 'up' || axisKeyboardDirection === 'left' ? -maxTravelPx : maxTravelPx)
    : null;
  const renderedOffset = engineRunning && keyboardOffset !== null ? keyboardOffset : (engineRunning ? offsetPx : 0);
  const trackSrc = vertical
    ? '/images/miner/miner%20controls/up-down-track.svg'
    : '/images/miner/miner%20controls/left-right-track.svg';
  const knobSrc = vertical
    ? '/images/miner/miner%20controls/up-down-knob.svg'
    : '/images/miner/miner%20controls/left-right-knob.svg';

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return undefined;
    const measure = () => {
      const rect = rail.getBoundingClientRect();
      const travel = (vertical ? rect.height : rect.width) * 0.34;
      setMaxTravelPx(Math.max(16, travel));
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(rail);
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [vertical]);

  useEffect(() => {
    if (!engineRunning) {
      dragRef.current = null;
      setOffsetPx(0);
      onDirectionChange(null, 0);
    }
  }, [engineRunning, onDirectionChange]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!engineRunning) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const rect = railRef.current?.getBoundingClientRect();
    if (!rect) return;
    const start = vertical ? event.clientY : event.clientX;
    const railLength = vertical ? rect.height : rect.width;
    dragRef.current = {
      pointerId: event.pointerId,
      start,
      maxTravel: maxTravelPx || Math.max(16, railLength * 0.34),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const current = vertical ? event.clientY : event.clientX;
    const offset = clampGuestMinerHandleOffset(current - drag.start, drag.maxTravel);
    setOffsetPx(offset);
    const direction = getGuestMinerDragDirection(axis, offset);
    onDirectionChange(direction, direction ? getGuestMinerHandleSpeedFactor(offset, drag.maxTravel) : 0);
    event.preventDefault();
  };

  const finishDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setOffsetPx(0);
    onDirectionChange(null, 0);
  };

  return (
    <div ref={railRef} className={`guest-miner-control-slider guest-miner-control-slider--${axis}`}>
      <img className="guest-miner-control-slider__track" src={trackSrc} alt="" draggable={false} />
      <button
        type="button"
        className="guest-miner-control-slider__knob"
        disabled={!engineRunning}
        aria-disabled={!engineRunning}
        style={{ transform: vertical
          ? `translate(-50%, -50%) translate3d(0, ${renderedOffset}px, 0)`
          : `translate(-50%, -50%) translate3d(${renderedOffset}px, 0, 0)` }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        aria-label={vertical ? 'Drag and hold the handle up or down to move Amber' : 'Drag and hold the handle left or right to move Amber'}
      >
        <img src={knobSrc} alt="" draggable={false} />
      </button>
    </div>
  );
}

/** Full-screen signed-out Miner surface using world SVGs and eight authored directional SVG drill poses. */
export function GuestMinerWorld() {
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const [worldRows, setWorldRows] = useState(() => getWorldRows({ width: window.innerWidth, height: window.innerHeight }));
  const columns = WORLD_COLUMNS;
  const rows = worldRows;
  const depthHeightBands = useMemo(() => buildGuestMinerDepthHeightBands(rows, SKY_ROWS, TILE_SIZE), [rows]);
  const walletPosition = useState(() => chooseWalletPosition(columns))[0];
  const initialPlayer = getInitialPlayer(columns);
  const gameClock = usePlatformWorldClock();
  const gameElapsedMs = gameClock.elapsedMs;
  const gameTime = useMemo(
    () => getGuestMinerWorldTime(gameElapsedMs, columns * TILE_SIZE, CELESTIAL_SIZE),
    [columns, gameElapsedMs],
  );
  const cloudSpecs = useMemo(
    () => buildGuestMinerCloudSpecs(columns * TILE_SIZE, SKY_ROWS * TILE_SIZE, TILE_SIZE),
    [columns],
  );
  const tiles = useMemo(
    () => buildWorld(columns, rows, walletPosition.x, walletPosition.y),
    [columns, rows, walletPosition.x, walletPosition.y],
  );
  const [tileStates, setTileStates] = useState<Record<string, TileState>>({});
  const [engineRunning, setEngineRunning] = useState(false);
  const [lightsOn, setLightsOn] = useState(false);
  const [keyboardDirection, setKeyboardDirection] = useState<Direction | null>(null);
  const amberAudioRef = useRef<AmberAudioController | null>(null);
  const tileStatesRef = useRef<Record<string, TileState>>({});
  const playerRef = useRef<PlayerPosition>(initialPlayer);
  const engineRunningRef = useRef(false);
  const lightsOnRef = useRef(false);
  lightsOnRef.current = lightsOn;
  const heldDirectionRef = useRef<Direction | null>(null);
  const keyboardDirectionRef = useRef<Direction | null>(null);
  const movementSpeedFactorRef = useRef(1);
  const movementAccumulatorRef = useRef(0);
  const movementIntervalRef = useRef<number | null>(null);
  const cameraFocusAnimationRef = useRef<number | null>(null);
  const actRef = useRef<((direction: Direction) => void) | null>(null);
  const motionRef = useRef<GuestMinerMotionState>(createInitialMotion(initialPlayer));
  const effectsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drillSpriteRef = useRef<HTMLImageElement | null>(null);
  const skyRef = useRef<HTMLDivElement | null>(null);
  const clockDisplayRef = useRef<HTMLDivElement | null>(null);
  const sunRef = useRef<HTMLImageElement | null>(null);
  const moonRef = useRef<HTMLImageElement | null>(null);
  const cloudImageRefs = useRef<Array<HTMLImageElement | null>>([]);
  const clockAnchorRef = useRef(gameClock);
  const renderDrillFrameRef = useRef<((time: number) => boolean) | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const playfieldRef = useRef<HTMLDivElement | null>(null);
  const cameraLayerRef = useRef<HTMLDivElement | null>(null);
  const depthHeightBarRef = useRef<HTMLDivElement | null>(null);
  const depthHeightWorldRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<CameraTransform>(getInitialCamera(viewport, initialPlayer, rows));
  const cameraFollowActiveRef = useRef(false);
  const initialRulerMetrics = getGuestMinerDepthHeightBarMetrics(cameraRef.current.scale, viewport.width, INITIAL_VISIBLE_COLUMNS, TILE_SIZE);
  const activePointersRef = useRef(new Map<number, PointerPoint>());
  const gestureRef = useRef<CameraGesture | null>(null);
  const walletTriggerRef = useRef<(() => void) | null>(null);
  const walletHitCooldownRef = useRef(Number.NEGATIVE_INFINITY);
  const [animationRevision, setAnimationRevision] = useState(0);

  const bumpAnimationRevision = useCallback(() => {
    setAnimationRevision((revision) => revision + 1);
  }, []);

  const ensureAmberAudioController = useCallback(() => {
    if (!amberAudioRef.current) {
      const controller = new AmberAudioController();
      amberAudioRef.current = controller;
      void controller.preload().catch((error) => {
        console.warn('[Amber audio] Audio assets could not be preloaded.', error);
      });
    }
    return amberAudioRef.current;
  }, []);

  const applyCamera = useCallback((nextCamera: CameraTransform) => {
    const next = clampCamera(nextCamera, viewport, rows);
    cameraRef.current = next;
    const layer = cameraLayerRef.current;
    // The playfield itself begins after the fixed ruler gutter. World camera X
    // is local to that clipped viewport, so no block can render underneath the bar.
    const rulerMetrics = getGuestMinerDepthHeightBarMetrics(next.scale, viewport.width, INITIAL_VISIBLE_COLUMNS, TILE_SIZE);
    if (playfieldRef.current) {
      playfieldRef.current.style.left = `${rulerMetrics.widthPx}px`;
      const canvas = effectsCanvasRef.current;
      if (canvas) {
        const pixelRatio = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
        const nextCanvasWidth = Math.ceil(playfieldRef.current.clientWidth * pixelRatio);
        if (canvas.width !== nextCanvasWidth) canvas.width = nextCanvasWidth;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
      }
    }
    if (layer) {
      layer.style.transform = `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.scale})`;
    }
    // The ruler rail stays screen-pinned. Its width and type size respond
    // subtly to zoom, while its rows follow world Y and camera scale.
    if (depthHeightBarRef.current) {
      depthHeightBarRef.current.style.setProperty('--depth-height-bar-width', `${rulerMetrics.widthPx}px`);
      depthHeightBarRef.current.style.setProperty('--depth-height-label-size', `${rulerMetrics.fontSizePx}px`);
    }
    if (depthHeightWorldRef.current) {
      depthHeightWorldRef.current.style.setProperty('--depth-height-inverse-camera-scale', String(rulerMetrics.inverseCameraScale));
      depthHeightWorldRef.current.style.transform = `translate3d(0, ${next.y}px, 0) scaleY(${next.scale})`;
    }
    renderDrillFrameRef.current?.(performance.now());
  }, [rows, viewport.height, viewport.width]);

  // Audio files are prefetched while the world loads, but playback remains
  // completely silent until the user explicitly presses START.
  useEffect(() => {
    const controller = ensureAmberAudioController();
    return () => {
      controller?.dispose();
      if (amberAudioRef.current === controller) amberAudioRef.current = null;
    };
  }, [ensureAmberAudioController]);

  // Keep the most recent UTC/server sample available to the visual animation
  // loop without causing the terrain grid to re-render on every animation frame.
  useEffect(() => {
    clockAnchorRef.current = gameClock;
  }, [gameClock]);

  // Celestials and clouds use a continuous monotonic animation clock. Their
  // positions are recomputed from the shared platform epoch, so every visitor
  // sees the same deterministic paths while reloads never restart animations.
  useEffect(() => {
    let animationFrame = 0;
    let active = true;
    const worldWidth = columns * TILE_SIZE;

    const animateSky = (frameTime: number) => {
      if (!active) return;
      const anchor = clockAnchorRef.current;
      const elapsedMs = Math.max(0, anchor.elapsedMs + Math.max(0, frameTime - anchor.monotonicAt));
      const worldTime = getGuestMinerWorldTime(elapsedMs, worldWidth, CELESTIAL_SIZE);
      if (skyRef.current) skyRef.current.style.backgroundColor = worldTime.skyColor;
      if (clockDisplayRef.current && clockDisplayRef.current.textContent !== worldTime.clockLabel) {
        clockDisplayRef.current.textContent = worldTime.clockLabel;
        clockDisplayRef.current.setAttribute('aria-label', `In-game time ${worldTime.clockLabel}`);
      }
      const stageLabel = worldTime.isDay
        ? 'Day sky and underground terrain'
        : 'Night sky and underground terrain';
      if (stageRef.current?.getAttribute('aria-label') !== stageLabel) {
        stageRef.current?.setAttribute('aria-label', stageLabel);
      }
      if (sunRef.current) {
        sunRef.current.style.transform = `translate3d(${worldTime.sunLeft}px, 0, 0)`;
      }
      if (moonRef.current) {
        moonRef.current.style.transform = `translate3d(${worldTime.moonLeft}px, 0, 0)`;
      }

      cloudSpecs.forEach((cloud, index) => {
        const image = cloudImageRefs.current[index];
        if (!image) return;
        const position = getGuestMinerCloudPosition(cloud, elapsedMs, worldWidth);
        image.style.transform = `translate3d(${position.left}px, 0, 0)`;
        image.style.visibility = position.visible ? 'visible' : 'hidden';
      });

      animationFrame = window.requestAnimationFrame(animateSky);
    };

    animationFrame = window.requestAnimationFrame(animateSky);
    return () => {
      active = false;
      window.cancelAnimationFrame(animationFrame);
    };
  }, [cloudSpecs, columns]);

  const getStagePoint = useCallback((clientX: number, clientY: number): PointerPoint => {
    const rect = stageRef.current?.getBoundingClientRect();
    return {
      x: clientX - (rect?.left ?? 0),
      y: clientY - (rect?.top ?? 0),
    };
  }, []);

  const startGestureFromPointers = useCallback(() => {
    const entries = Array.from(activePointersRef.current.entries());
    if (entries.length >= 2) {
      const [first, second] = entries.slice(0, 2);
      const midpoint = getMidpoint(first[1], second[1]);
      const camera = cameraRef.current;
      gestureRef.current = {
        kind: 'pinch',
        pointerIds: [first[0], second[0]],
        startDistance: Math.max(1, getDistance(first[1], second[1])),
        startScale: camera.scale,
        worldX: (midpoint.x - camera.x) / camera.scale,
        worldY: (midpoint.y - camera.y) / camera.scale,
      };
      return;
    }
    if (entries.length === 1) {
      const [pointerId, point] = entries[0];
      gestureRef.current = {
        kind: 'pan',
        pointerId,
        startPoint: point,
        startCamera: { ...cameraRef.current },
      };
      return;
    }
    gestureRef.current = null;
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;

    const updateViewport = () => {
      // Use the actual game stage, not the outer browser window. This also
      // handles docked DevTools, split panes and responsive site-frame changes.
      const bounds = stage.getBoundingClientRect();
      const nextViewport = {
        width: Math.max(1, Math.round(bounds.width)),
        height: Math.max(1, Math.round(bounds.height)),
      };
      setViewport((current) => current.width === nextViewport.width && current.height === nextViewport.height
        ? current
        : nextViewport);
      // World rows only grow when a larger viewport needs more coverage.
      // Shrinking DevTools/F12 never deletes existing world cells or resets play.
      setWorldRows((currentRows) => Math.max(currentRows, getWorldRows(nextViewport)));
    };

    updateViewport();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateViewport) : null;
    observer?.observe(stage);
    window.addEventListener('resize', updateViewport, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateViewport);
    };
  }, []);

  useEffect(() => {
    applyCamera(cameraRef.current);
  }, [applyCamera]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;

    const onWheel = (event: WheelEvent) => {
      if (cameraFocusAnimationRef.current !== null) {
        window.cancelAnimationFrame(cameraFocusAnimationRef.current);
        cameraFocusAnimationRef.current = null;
      }
      event.preventDefault();
      const point = getStagePoint(event.clientX, event.clientY);
      const camera = cameraRef.current;
      const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? event.deltaY * 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? event.deltaY * viewport.height
          : event.deltaY;
      const nextScale = clampCameraScale(camera.scale * Math.exp(-delta * 0.0016), viewport.width);
      const currentGutter = getRulerGutterWidth(camera.scale, viewport.width);
      const nextGutter = getRulerGutterWidth(nextScale, viewport.width);
      const anchorX = Math.max(point.x, currentGutter) - currentGutter;
      const worldX = (anchorX - camera.x) / camera.scale;
      const worldY = (point.y - camera.y) / camera.scale;
      applyCamera({
        scale: nextScale,
        x: (Math.max(point.x, nextGutter) - nextGutter) - worldX * nextScale,
        y: point.y - worldY * nextScale,
      });
    };

    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [applyCamera, getStagePoint, viewport.height, viewport.width]);

  const handleStagePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (cameraFocusAnimationRef.current !== null) {
      window.cancelAnimationFrame(cameraFocusAnimationRef.current);
      cameraFocusAnimationRef.current = null;
    }
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const point = getStagePoint(event.clientX, event.clientY);
    const rulerGutter = depthHeightBarRef.current?.getBoundingClientRect().width ?? 30;
    if (point.x < rulerGutter) return;
    activePointersRef.current.set(event.pointerId, { ...point, x: point.x - rulerGutter });
    startGestureFromPointers();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }, [getStagePoint, startGestureFromPointers]);

  const handleStagePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(event.pointerId)) return;
    const stagePoint = getStagePoint(event.clientX, event.clientY);
    const rulerGutter = depthHeightBarRef.current?.getBoundingClientRect().width ?? 30;
    const point = { ...stagePoint, x: stagePoint.x - rulerGutter };
    activePointersRef.current.set(event.pointerId, point);
    const gesture = gestureRef.current;
    if (!gesture) return;

    if (gesture.kind === 'pinch') {
      const first = activePointersRef.current.get(gesture.pointerIds[0]);
      const second = activePointersRef.current.get(gesture.pointerIds[1]);
      if (!first || !second) return;
      const midpoint = getMidpoint(first, second);
      const distance = Math.max(1, getDistance(first, second));
      const nextScale = clampCameraScale(gesture.startScale * (distance / gesture.startDistance), viewport.width);
      applyCamera({
        scale: nextScale,
        x: midpoint.x - gesture.worldX * nextScale,
        y: midpoint.y - gesture.worldY * nextScale,
      });
    } else if (gesture.pointerId === event.pointerId) {
      applyCamera({
        ...gesture.startCamera,
        x: gesture.startCamera.x + point.x - gesture.startPoint.x,
        y: gesture.startCamera.y + point.y - gesture.startPoint.y,
      });
    }
    event.preventDefault();
  }, [applyCamera, getStagePoint]);

  const handleStagePointerEnd = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(event.pointerId);
    startGestureFromPointers();
  }, [startGestureFromPointers]);

  const stopContinuousMovement = useCallback(() => {
    heldDirectionRef.current = null;
    movementSpeedFactorRef.current = 1;
    movementAccumulatorRef.current = 0;
    if (movementIntervalRef.current !== null) {
      window.clearInterval(movementIntervalRef.current);
      movementIntervalRef.current = null;
    }
    // The travel layer fades out, while the engine idle loop continues.
    amberAudioRef.current?.setMovementActive(false);
    amberAudioRef.current?.setDrillingMaterial(null);
  }, []);

  const setEnginePower = useCallback((running: boolean) => {
    // Ignore duplicate presses so START/STOP one-shots never restart accidentally.
    if (engineRunningRef.current === running) return;

    engineRunningRef.current = running;
    setEngineRunning(running);
    if (running) {
      // Called directly from the START button gesture to unlock Web Audio.
      ensureAmberAudioController()?.start();
      return;
    }

    keyboardDirectionRef.current = null;
    setKeyboardDirection(null);
    stopContinuousMovement();
    amberAudioRef.current?.stop();
  }, [ensureAmberAudioController, stopContinuousMovement]);

  const beginContinuousMovement = useCallback((direction: Direction, speedFactor = 1) => {
    if (!engineRunningRef.current) return;
    const safeSpeed = Math.min(1, Math.max(0.5, Number.isFinite(speedFactor) ? speedFactor : 1));
    if (heldDirectionRef.current === direction) {
      movementSpeedFactorRef.current = safeSpeed;
      return;
    }
    stopContinuousMovement();
    heldDirectionRef.current = direction;
    movementSpeedFactorRef.current = safeSpeed;
    actRef.current?.(direction);
    movementIntervalRef.current = window.setInterval(() => {
      const activeDirection = heldDirectionRef.current;
      if (!engineRunningRef.current || !activeDirection) {
        stopContinuousMovement();
        return;
      }
      const step = advanceGuestMinerMovementAccumulator(
        movementAccumulatorRef.current,
        movementSpeedFactorRef.current,
      );
      movementAccumulatorRef.current = step.accumulator;
      if (step.shouldMove) actRef.current?.(activeDirection);
    }, GUEST_MINER_CONTINUOUS_MOVE_INTERVAL_MS);
  }, [stopContinuousMovement]);

  const tileMap = useMemo(() => new Map(tiles.map((tile) => [tile.key, tile])), [tiles]);
  const renderedTiles = useMemo(() => tiles.map((tile) => {
    const state = tileStates[tile.key];
    const positionStyle = { left: `${tile.x * TILE_SIZE}px`, top: `${tile.y * TILE_SIZE}px` };
    if (state?.destroyed) {
      return <div key={tile.key} className="guest-miner-tile guest-miner-tile--empty" style={positionStyle} aria-hidden="true" />;
    }
    return (
      <img
        key={tile.key}
        className={`guest-miner-tile guest-miner-tile--${tile.kind}${state?.hits ? ' is-damaged' : ''}`}
        src={tile.src}
        width={TILE_SIZE}
        height={TILE_SIZE}
        style={positionStyle}
        alt={tile.kind === 'wallet' ? 'Connect Wallet block. Drill into this tile to activate.' : ''}
        draggable={false}
        data-hits={state?.hits ?? 0}
      />
    );
  }), [tileStates, tiles]);

  const act = useCallback((direction: Direction) => {
    if (!engineRunningRef.current) {
      amberAudioRef.current?.setMovementActive(false);
      amberAudioRef.current?.setDrillingMaterial(null);
      return;
    }
    const delta: Record<Direction, [number, number]> = {
      up: [0, -1],
      right: [1, 0],
      down: [0, 1],
      left: [-1, 0],
    };
    const [dx, dy] = delta[direction];
    const currentPlayer = playerRef.current;
    const x = currentPlayer.x + dx;
    const y = currentPlayer.y + dy;
    const now = performance.now();

    // The miner may travel along the surface or return to it from underground,
    // but it can never enter the sky rows above the ground line.
    if (direction === 'up' && !canGuestMinerMoveUp(currentPlayer.y, SKY_ROWS)) {
      amberAudioRef.current?.setMovementActive(false);
      amberAudioRef.current?.setDrillingMaterial(null);
      motionRef.current = {
        ...motionRef.current,
        fromX: currentPlayer.x,
        fromY: currentPlayer.y,
        toX: currentPlayer.x,
        toY: currentPlayer.y,
        at: now,
        actionAt: 0,
        action: null,
        direction,
        targetX: currentPlayer.x,
        targetY: currentPlayer.y,
      };
      playerRef.current = { ...currentPlayer, direction };
      bumpAnimationRevision();
      return;
    }

    if (x < 0 || x >= columns || y < 0 || y >= rows) {
      amberAudioRef.current?.setMovementActive(false);
      amberAudioRef.current?.setDrillingMaterial(null);
      motionRef.current = {
        ...motionRef.current,
        fromX: currentPlayer.x,
        fromY: currentPlayer.y,
        toX: currentPlayer.x,
        toY: currentPlayer.y,
        at: now,
        actionAt: 0,
        action: null,
        direction,
        targetX: currentPlayer.x,
        targetY: currentPlayer.y,
      };
      playerRef.current = { ...currentPlayer, direction };
      bumpAnimationRevision();
      return;
    }

    const key = `${x}:${y}`;
    const tile = tileMap.get(key);
    const tileState = tileStatesRef.current[key];
    if (!tile || tileState?.destroyed) {
      amberAudioRef.current?.setDrillingMaterial(null);
      // Excavation movement sound is layered over the idle engine only while
      // the vehicle is actually travelling through a cleared cell.
      amberAudioRef.current?.setMovementActive(true);
      const nextPlayer = { x, y, direction };
      motionRef.current = {
        fromX: currentPlayer.x,
        fromY: currentPlayer.y,
        toX: x,
        toY: y,
        at: now,
        actionAt: 0,
        action: null,
        direction,
        targetX: x,
        targetY: y,
      };
      playerRef.current = nextPlayer;
      cameraFollowActiveRef.current = true;
      bumpAnimationRevision();
      return;
    }

    if (tile.kind === 'wallet') {
      // Wallet interaction has no material excavation sound.
      amberAudioRef.current?.setMovementActive(false);
      amberAudioRef.current?.setDrillingMaterial(null);
      // A strike is the only activation path. The image itself has no pointer handler.
      motionRef.current = {
        fromX: currentPlayer.x,
        fromY: currentPlayer.y,
        toX: currentPlayer.x,
        toY: currentPlayer.y,
        at: now,
        actionAt: now,
        action: 'mine',
        direction,
        targetX: x,
        targetY: y,
      };
      const triggerWallet = walletTriggerRef.current;
      if (triggerWallet && now - walletHitCooldownRef.current > 650) {
        walletHitCooldownRef.current = now;
        triggerWallet();
      }
      bumpAnimationRevision();
      return;
    }

    // Route the struck block through an explicit runtime material guard.
    // Soil and stone have separate loops; neither falls through to movement SFX.
    const drillMaterial: AmberDrillMaterial | null = tile.kind === 'soil'
      ? 'soil'
      : tile.kind === 'stone'
        ? 'stone'
        : null;
    amberAudioRef.current?.setMovementActive(false);
    amberAudioRef.current?.setDrillingMaterial(drillMaterial);
    const hits = (tileState?.hits ?? 0) + 1;
    const destroyed = hits >= tile.hardness;
    const nextTileStates = { ...tileStatesRef.current, [key]: { hits, destroyed } };
    tileStatesRef.current = nextTileStates;
    setTileStates(nextTileStates);

    motionRef.current = {
      fromX: currentPlayer.x,
      fromY: currentPlayer.y,
      toX: destroyed ? x : currentPlayer.x,
      toY: destroyed ? y : currentPlayer.y,
      at: now,
      actionAt: now,
      action: 'mine',
      direction,
      targetX: x,
      targetY: y,
    };
    if (destroyed) {
      playerRef.current = { x, y, direction };
      cameraFollowActiveRef.current = true;
    }
    else playerRef.current = { ...currentPlayer, direction };
    bumpAnimationRevision();
  }, [bumpAnimationRevision, columns, rows, tileMap]);
  actRef.current = act;

  useEffect(() => {
    const keyDirections: Record<string, Direction> = {
      arrowup: 'up', w: 'up',
      arrowright: 'right', d: 'right',
      arrowdown: 'down', s: 'down',
      arrowleft: 'left', a: 'left',
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const direction = keyDirections[event.key.toLowerCase()];
      if (!direction) return;
      event.preventDefault();
      if (event.repeat || !engineRunningRef.current) return;
      keyboardDirectionRef.current = direction;
      setKeyboardDirection(direction);
      beginContinuousMovement(direction, 1);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const direction = keyDirections[event.key.toLowerCase()];
      if (!direction || keyboardDirectionRef.current !== direction) return;
      keyboardDirectionRef.current = null;
      setKeyboardDirection(null);
      stopContinuousMovement();
    };
    const onWindowBlur = () => {
      keyboardDirectionRef.current = null;
      setKeyboardDirection(null);
      stopContinuousMovement();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      stopContinuousMovement();
    };
  }, [beginContinuousMovement, stopContinuousMovement]);

  const handleControlDirectionChange = useCallback((direction: Direction | null, speedFactor: number) => {
    if (!engineRunningRef.current) return;
    if (direction) beginContinuousMovement(direction, speedFactor);
    else stopContinuousMovement();
  }, [beginContinuousMovement, stopContinuousMovement]);

  const focusAmber = useCallback(() => {
    if (cameraFocusAnimationRef.current !== null) {
      window.cancelAnimationFrame(cameraFocusAnimationRef.current);
      cameraFocusAnimationRef.current = null;
    }
    const startCamera = { ...cameraRef.current };
    const rulerWidth = getRulerGutterWidth(startCamera.scale, viewport.width);
    const target = clampCamera(getGuestMinerCameraCenterTarget({
      camera: startCamera,
      player: { x: playerRef.current.x, y: playerRef.current.y },
      viewport,
      rulerWidth,
      tileSize: TILE_SIZE,
    }), viewport, rows);
    const startedAt = performance.now();
    const duration = 420;
    const animateFocus = (time: number) => {
      const progress = Math.min(1, Math.max(0, (time - startedAt) / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      applyCamera({
        scale: startCamera.scale,
        x: startCamera.x + (target.x - startCamera.x) * eased,
        y: startCamera.y + (target.y - startCamera.y) * eased,
      });
      if (progress < 1) cameraFocusAnimationRef.current = window.requestAnimationFrame(animateFocus);
      else cameraFocusAnimationRef.current = null;
    };
    cameraFocusAnimationRef.current = window.requestAnimationFrame(animateFocus);
  }, [applyCamera, rows, viewport]);

  useEffect(() => () => {
    if (cameraFocusAnimationRef.current !== null) {
      window.cancelAnimationFrame(cameraFocusAnimationRef.current);
      cameraFocusAnimationRef.current = null;
    }
  }, []);

  // Repaint the light cones immediately when the lamp state changes, even
  // while Amber and the camera are otherwise stationary.
  useEffect(() => {
    renderDrillFrameRef.current?.(performance.now());
  }, [lightsOn]);

  useEffect(() => {
    const canvas = effectsCanvasRef.current;
    const playfield = playfieldRef.current;
    const imageElement = drillSpriteRef.current;
    const ctx = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !playfield || !imageElement || !ctx) return undefined;

    const stageWidth = Math.max(1, playfield.clientWidth);
    const stageHeight = Math.max(1, playfield.clientHeight);
    const pixelRatio = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.ceil(stageWidth * pixelRatio);
    canvas.height = Math.ceil(stageHeight * pixelRatio);
    canvas.style.width = '100%';
    canvas.style.height = '100%';

    let frame = 0;
    let cancelled = false;
    let lastPaint = 0;
    let wasAnimating = false;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let drillSprites: GuestDrillSprites | null = null;
    const renderFrame = (time: number, forcePaint = false): boolean => {
      if (cancelled) return false;
      const motion = motionRef.current;
      const movementAge = Math.max(0, time - motion.at);
      const actionAge = Math.max(0, time - motion.actionAt);
      const moving = (motion.fromX !== motion.toX || motion.fromY !== motion.toY)
        && movementAge < GUEST_DRILL_MOVE_DURATION;
      const drilling = motion.action === 'mine' && actionAge < GUEST_DRILL_ACTION_DURATION;
      const animating = !reduceMotion && (moving || drilling || cameraFollowActiveRef.current);
      const shouldPaint = forcePaint || reduceMotion || animating || wasAnimating || lastPaint === 0;

      if (shouldPaint) {
        const movementProgress = reduceMotion ? 1 : Math.min(1, Math.max(0, movementAge / GUEST_DRILL_MOVE_DURATION));
        const eased = 1 - Math.pow(1 - movementProgress, 3);
        const playerX = motion.fromX + (motion.toX - motion.fromX) * eased;
        const playerY = motion.fromY + (motion.toY - motion.fromY) * eased;
        let camera = cameraRef.current;

        if (cameraFollowActiveRef.current) {
          const rulerWidth = getRulerGutterWidth(camera.scale, viewport.width);
          const followTarget = getGuestMinerCameraFollowTarget({
            camera,
            player: { x: playerX, y: playerY },
            viewport,
            rulerWidth,
            tileSize: TILE_SIZE,
          });
          const followedCamera = clampCamera(followTarget, viewport, rows);
          cameraRef.current = followedCamera;
          camera = followedCamera;
          cameraLayerRef.current?.style.setProperty(
            'transform',
            `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})`,
          );
          depthHeightWorldRef.current?.style.setProperty(
            'transform',
            `translate3d(0, ${camera.y}px, 0) scaleY(${camera.scale})`,
          );
          if (!moving || reduceMotion) cameraFollowActiveRef.current = false;
        }

        // Clear in backing-store pixels, then draw effects through the current
        // camera matrix. The vehicle itself is an SVG DOM image at screen size.
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const renderedCamera = camera;
        ctx.setTransform(
          pixelRatio * camera.scale, 0, 0, pixelRatio * camera.scale,
          pixelRatio * renderedCamera.x, pixelRatio * camera.y,
        );
        ctx.imageSmoothingEnabled = true;
        const machinePose = getGuestDrillMachinePose(
          playerX,
          playerY,
          TILE_SIZE,
          time,
          motion,
          drillSprites,
          reduceMotion,
        );
        if (lightsOnRef.current && machinePose) {
          drawGuestMinerLightEffects(ctx, {
            direction: motion.direction,
            spriteKey: machinePose.spriteKey,
            centerX: machinePose.centerX,
            centerY: machinePose.centerY,
            spriteLayout: machinePose.spriteLayout,
          }, TILE_SIZE);
        }
        drawGuestDrillMachine(
          ctx, imageElement, playerX, playerY, TILE_SIZE, time, motion,
          machinePose, reduceMotion, renderedCamera,
        );
        lastPaint = time || 1;
      }

      wasAnimating = animating;
      return animating;
    };

    renderDrillFrameRef.current = (time) => renderFrame(time, true);

    void loadGuestDrillSprites().catch(() => null).then((loadedSprites) => {
      if (cancelled) return;
      // Cache the successfully loaded sprites for this painter instance.
      drillSprites = loadedSprites;
      const animate = (time: number) => {
        if (renderFrame(time)) frame = window.requestAnimationFrame(animate);
      };
      if (renderFrame(performance.now(), true)) frame = window.requestAnimationFrame(animate);
    });

    return () => {
      cancelled = true;
      if (frame) window.cancelAnimationFrame(frame);
      if (renderDrillFrameRef.current) renderDrillFrameRef.current = null;
      imageElement.style.visibility = 'hidden';
    };
  }, [animationRevision, columns, rows, viewport.width, viewport.height]);

  return (
    <section
      className={`route-view guest-miner-world${engineRunning ? ' is-engine-running' : ' is-engine-off'}`}
      aria-label="Miner world"
    >
      <div
        ref={stageRef}
        className="guest-miner-stage"
        aria-label={gameTime.isDay ? 'Day sky and underground terrain' : 'Night sky and underground terrain'}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerEnd}
        onPointerCancel={handleStagePointerEnd}
      >
        <div
          ref={playfieldRef}
          className="guest-miner-playfield"
          style={{ left: `${initialRulerMetrics.widthPx}px` }}
        >
        <div
          ref={cameraLayerRef}
          className="guest-miner-camera"
          data-world-columns={columns}
          data-min-visible-columns={MIN_VISIBLE_COLUMNS}
          data-max-visible-columns={MAX_VISIBLE_COLUMNS}
          data-initial-visible-columns={INITIAL_VISIBLE_COLUMNS}
          style={{
            width: `${columns * TILE_SIZE}px`,
            height: `${rows * TILE_SIZE}px`,
            transform: `translate3d(${cameraRef.current.x}px, ${cameraRef.current.y}px, 0) scale(${cameraRef.current.scale})`,
          }}
        >
          <div
            ref={skyRef}
            className="guest-miner-sky"
            aria-hidden="true"
            style={{
              width: `${columns * TILE_SIZE}px`,
              height: `${SKY_ROWS * TILE_SIZE}px`,
              backgroundColor: gameTime.skyColor,
            }}
          >
            {/* Both remain mounted: one exits the left edge as the other enters from the right. */}
            <img
              ref={sunRef}
              className="guest-miner-celestial"
              src="/images/world/sun.svg"
              alt=""
              draggable={false}
              width={CELESTIAL_SIZE}
              height={CELESTIAL_SIZE}
              style={{ left: 0, top: `${TILE_SIZE}px`, transform: `translate3d(${gameTime.sunLeft}px, 0, 0)` }}
            />
            <img
              ref={moonRef}
              className="guest-miner-celestial"
              src="/images/world/moon.svg"
              alt=""
              draggable={false}
              width={CELESTIAL_SIZE}
              height={CELESTIAL_SIZE}
              style={{ left: 0, top: `${TILE_SIZE}px`, transform: `translate3d(${gameTime.moonLeft}px, 0, 0)` }}
            />
            <div className="guest-miner-cloud-layer">
              {cloudSpecs.map((cloud, index) => {
                const position = getGuestMinerCloudPosition(cloud, gameElapsedMs, columns * TILE_SIZE);
                return (
                  <img
                    key={cloud.id}
                    ref={(element) => { cloudImageRefs.current[index] = element; }}
                    className="guest-miner-cloud"
                    src={cloud.src}
                    alt=""
                    draggable={false}
                    width={Math.ceil(cloud.width)}
                    height={Math.ceil(cloud.height)}
                    style={{
                      top: `${cloud.top}px`,
                      width: `${cloud.width}px`,
                      height: `${cloud.height}px`,
                      transform: `translate3d(${position.left}px, 0, 0)`,
                      visibility: position.visible ? 'visible' : 'hidden',
                    }}
                  />
                );
              })}
            </div>
          </div>

          <div className="guest-miner-grid" style={{ width: `${columns * TILE_SIZE}px`, height: `${rows * TILE_SIZE}px` }}>
            {renderedTiles}
          </div>

          <div className="guest-miner-wallet-trigger" aria-hidden="true">
            <WalletConnectButton variant="primary" triggerRef={walletTriggerRef} />
          </div>
        </div>
        <canvas ref={effectsCanvasRef} className="guest-miner-effects-canvas" aria-hidden="true" />
        <img ref={drillSpriteRef} className="guest-miner-drill-sprite" alt="" aria-hidden="true" draggable={false} />
        </div>
      </div>

      <div
        ref={depthHeightBarRef}
        className="guest-miner-depth-height-bar"
        aria-hidden="true"
        style={{
          '--depth-height-bar-width': `${initialRulerMetrics.widthPx}px`,
          '--depth-height-label-size': `${initialRulerMetrics.fontSizePx}px`,
        } as CSSProperties}
      >
        <div
          ref={depthHeightWorldRef}
          className="guest-miner-depth-height-world"
          style={{
            transform: `translate3d(0, ${cameraRef.current.y}px, 0) scaleY(${cameraRef.current.scale})`,
            '--depth-height-inverse-camera-scale': String(initialRulerMetrics.inverseCameraScale),
          } as CSSProperties}
        >
          {depthHeightBands.map((band) => (
            <div
              key={band.row}
              className={`guest-miner-depth-height-band guest-miner-depth-height-band--${band.region}`}
              style={{ top: `${band.row * TILE_SIZE}px` }}
            >
              <span>{band.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div ref={clockDisplayRef} className="guest-miner-clock" role="timer" aria-label={`In-game time ${gameTime.clockLabel}`}>
        {gameTime.clockLabel}
      </div>

      <div
        className={`guest-miner-control-system${engineRunning ? ' is-engine-running' : ' is-engine-off'}${lightsOn ? ' are-lights-on' : ' are-lights-off'}`}
        aria-label="Amber engine, lighting and movement controls"
      >
        <div className="guest-miner-control-console" aria-label={`Amber controls; engine ${engineRunning ? 'running' : 'stopped'}; lights ${lightsOn ? 'on' : 'off'}`}>
          <img
            className="guest-miner-control-console__layout"
            src="/images/miner/miner%20controls/full-controls.svg?v=amber-controls-20270101a"
            alt=""
            draggable={false}
          />

          <img className="guest-miner-control-console__fuel-face" src="/images/miner/miner%20controls/fuel.svg?v=amber-controls-20270101a" alt="Fuel gauge face" draggable={false} />
          <img
            className="guest-miner-control-console__fuel-needle"
            src="/images/miner/miner%20controls/fuel-gauge.svg?v=amber-controls-20270101a"
            alt="Fuel level indicator"
            draggable={false}
          />

          <button
            type="button"
            className="guest-miner-control-console__switch guest-miner-control-console__switch--engine"
            onClick={() => setEnginePower(!engineRunning)}
            aria-label={engineRunning ? 'Turn Amber engine off' : 'Start Amber engine'}
            aria-pressed={engineRunning}
          >
            <img
              key={engineRunning ? 'engine-on' : 'engine-off'}
              src={engineRunning
                ? '/images/miner/miner%20controls/start-stop-turn-on.svg?v=amber-controls-20270101a'
                : '/images/miner/miner%20controls/start-stop-turn-off.svg?v=amber-controls-20270101a'}
              alt=""
              draggable={false}
            />
          </button>

          <button
            type="button"
            className="guest-miner-control-console__switch guest-miner-control-console__switch--lights"
            onClick={() => setLightsOn((current) => !current)}
            aria-label={lightsOn ? 'Turn Amber lights off' : 'Turn Amber lights on'}
            aria-pressed={lightsOn}
          >
            <img
              key={lightsOn ? 'lights-on' : 'lights-off'}
              src={lightsOn
                ? '/images/miner/miner%20controls/light-on.svg?v=amber-controls-20270101a'
                : '/images/miner/miner%20controls/light-off.svg?v=amber-controls-20270101a'}
              alt=""
              draggable={false}
            />
          </button>

          <button
            type="button"
            className="guest-miner-control-console__find"
            onClick={focusAmber}
            aria-label="Find Amber and center the camera on the vehicle"
            title="Find Amber"
          >
            <img
              src="/images/miner/miner%20controls/find-amber.svg?v=amber-find-20270101a"
              alt=""
              draggable={false}
            />
          </button>

          <MinerDragHandle
            axis="vertical"
            engineRunning={engineRunning}
            keyboardDirection={keyboardDirection}
            onDirectionChange={handleControlDirectionChange}
          />
          <MinerDragHandle
            axis="horizontal"
            engineRunning={engineRunning}
            keyboardDirection={keyboardDirection}
            onDirectionChange={handleControlDirectionChange}
          />
        </div>
        <span className="sr-only" aria-live="polite">
          Amber engine {engineRunning ? 'running' : 'stopped'}; lights {lightsOn ? 'on' : 'off'}
        </span>
      </div>
    </section>
  );
}
