import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { WalletConnectButton } from '../../platform/wallet/WalletConnectButton';
import { drawMinerPickaxe, drawMinerPickaxeEffects, loadMinerPickaxeAtlas, type MinerMotionState } from './miner-pickaxe-renderer';
import './guest-miner-world.css';

const TILE_SIZE = 50;
const SKY_ROWS = 6;
const SURFACE_ROW = SKY_ROWS;

type MaterialKind = 'sky' | 'grass' | 'soft-soil' | 'hard-soil' | 'soft-rock' | 'hard-rock' | 'wallet';
type WorldTile = { key: string; x: number; y: number; src: string; kind: MaterialKind; hardness: number };
type TileState = { hits: number; destroyed: boolean };
type Direction = 'up' | 'right' | 'down' | 'left';
type PlayerPosition = { x: number; y: number; direction: Direction };
type CameraTransform = { x: number; y: number; scale: number };
type PointerPoint = { x: number; y: number };
type CameraGesture =
  | { kind: 'pan'; pointerId: number; startPoint: PointerPoint; startCamera: CameraTransform }
  | { kind: 'pinch'; pointerIds: [number, number]; startDistance: number; startScale: number; worldX: number; worldY: number };

const MIN_CAMERA_SCALE = 0.55;
const MAX_CAMERA_SCALE = 5;

const HARDNESS: Record<Exclude<MaterialKind, 'sky' | 'wallet'>, number> = {
  grass: 2,
  'soft-soil': 3,
  'hard-soil': 4,
  'soft-rock': 5,
  'hard-rock': 6,
};

function createRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function pickVariant(random: () => number, prefix: string, count: number) {
  return `/images/world/${prefix}-${1 + Math.floor(random() * count)}.png`;
}

function buildWorld(columns: number, rows: number, isNight: boolean, walletX: number, walletY: number): WorldTile[] {
  const random = createRandom((Date.now() ^ (columns << 8) ^ rows) >>> 0);
  const tiles: WorldTile[] = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      let kind: MaterialKind;
      let src: string;
      let hardness = Number.POSITIVE_INFINITY;

      if (x === walletX && y === walletY) {
        // The Connect Wallet art is a single, full-size world tile — never a DOM button.
        kind = 'wallet';
        hardness = 1;
        src = '/images/world/connect-wallet.png';
      } else if (y < SKY_ROWS) {
        kind = 'sky';
        src = pickVariant(random, isNight ? 'dark-sky' : 'light-sky', 4);
      } else if (y === SURFACE_ROW) {
        kind = 'grass';
        hardness = HARDNESS.grass;
        src = pickVariant(random, 'grass-soil', 2);
      } else {
        const roll = random();
        if (roll < 0.018) kind = 'hard-rock';
        else if (roll < 0.058) kind = 'soft-rock';
        else if (roll < 0.105) kind = 'hard-soil';
        else kind = 'soft-soil';
        hardness = HARDNESS[kind];
        src = pickVariant(random, kind, 4);
      }

      tiles.push({ key: `${x}:${y}`, x, y, src, kind, hardness });
    }
  }
  return tiles;
}

function getInitialPlayer(columns: number): PlayerPosition {
  return { x: Math.max(0, Math.floor(columns * 0.4375)), y: SKY_ROWS - 1, direction: 'down' };
}

function clampCamera(camera: CameraTransform): CameraTransform {
  // Keep the translation untouched: this is what preserves the exact cursor/pinch focal point,
  // including when zooming below 1× and the world becomes smaller than the viewport.
  const scale = Math.min(MAX_CAMERA_SCALE, Math.max(MIN_CAMERA_SCALE, camera.scale));
  return { x: camera.x, y: camera.y, scale };
}

function getDistance(a: PointerPoint, b: PointerPoint) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function getMidpoint(a: PointerPoint, b: PointerPoint): PointerPoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function createInitialMotion(player: PlayerPosition): MinerMotionState {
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

/** Full-screen signed-out Miner surface assembled only from the supplied world PNGs. */
export function GuestMinerWorld() {
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const isNight = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 6 || hour >= 20;
  }, []);
  const columns = Math.max(1, Math.ceil(viewport.width / TILE_SIZE));
  const stageHeight = Math.max(0, viewport.height);
  const rows = Math.max(SKY_ROWS + 1, Math.ceil(stageHeight / TILE_SIZE));
  // Keep the original wallet block's screen position while the world now fills the former control-bar area.
  const walletReferenceHeight = Math.max(0, viewport.height - 100);
  const walletPosition = useMemo(() => ({
    x: Math.min(columns - 1, Math.max(0, Math.floor(columns * 7 / 12))),
    y: Math.min(rows - 1, Math.max(SKY_ROWS + 1, Math.floor(walletReferenceHeight * (2 / 3) / TILE_SIZE))),
  }), [columns, rows, walletReferenceHeight]);
  const tiles = useMemo(
    () => buildWorld(columns, rows, isNight, walletPosition.x, walletPosition.y),
    [columns, rows, isNight, walletPosition.x, walletPosition.y],
  );
  const [tileStates, setTileStates] = useState<Record<string, TileState>>({});
  const tileStatesRef = useRef<Record<string, TileState>>({});
  const initialPlayer = getInitialPlayer(columns);
  const playerRef = useRef<PlayerPosition>(initialPlayer);
  const motionRef = useRef<MinerMotionState>(createInitialMotion(initialPlayer));
  const animationCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const cameraLayerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<CameraTransform>({ x: 0, y: 0, scale: 1 });
  const activePointersRef = useRef(new Map<number, PointerPoint>());
  const gestureRef = useRef<CameraGesture | null>(null);
  const walletTriggerRef = useRef<(() => void) | null>(null);
  const walletHitCooldownRef = useRef(Number.NEGATIVE_INFINITY);
  const animationRevisionRef = useRef(0);
  const [, setAnimationRevision] = useState(0);

  const bumpAnimationRevision = useCallback(() => {
    animationRevisionRef.current += 1;
    setAnimationRevision(animationRevisionRef.current);
  }, []);

  const applyCamera = useCallback((nextCamera: CameraTransform) => {
    const next = clampCamera(nextCamera);
    cameraRef.current = next;
    const layer = cameraLayerRef.current;
    if (layer) {
      layer.style.transform = `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.scale})`;
    }
  }, []);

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
    const updateViewport = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', updateViewport, { passive: true });
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    applyCamera(cameraRef.current);
  }, [applyCamera]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const point = getStagePoint(event.clientX, event.clientY);
      const camera = cameraRef.current;
      const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? event.deltaY * 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? event.deltaY * viewport.height
          : event.deltaY;
      const nextScale = Math.min(MAX_CAMERA_SCALE, Math.max(MIN_CAMERA_SCALE, camera.scale * Math.exp(-delta * 0.0016)));
      const worldX = (point.x - camera.x) / camera.scale;
      const worldY = (point.y - camera.y) / camera.scale;
      applyCamera({
        scale: nextScale,
        x: point.x - worldX * nextScale,
        y: point.y - worldY * nextScale,
      });
    };

    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [applyCamera, getStagePoint, viewport.height]);

  const handleStagePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const point = getStagePoint(event.clientX, event.clientY);
    activePointersRef.current.set(event.pointerId, point);
    startGestureFromPointers();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }, [getStagePoint, startGestureFromPointers]);

  const handleStagePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(event.pointerId)) return;
    const point = getStagePoint(event.clientX, event.clientY);
    activePointersRef.current.set(event.pointerId, point);
    const gesture = gestureRef.current;
    if (!gesture) return;

    if (gesture.kind === 'pinch') {
      const first = activePointersRef.current.get(gesture.pointerIds[0]);
      const second = activePointersRef.current.get(gesture.pointerIds[1]);
      if (!first || !second) return;
      const midpoint = getMidpoint(first, second);
      const distance = Math.max(1, getDistance(first, second));
      const nextScale = Math.min(MAX_CAMERA_SCALE, Math.max(MIN_CAMERA_SCALE, gesture.startScale * (distance / gesture.startDistance)));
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

  useEffect(() => {
    const nextPlayer = getInitialPlayer(columns);
    tileStatesRef.current = {};
    playerRef.current = nextPlayer;
    motionRef.current = createInitialMotion(nextPlayer);
    walletHitCooldownRef.current = Number.NEGATIVE_INFINITY;
    setTileStates({});
    bumpAnimationRevision();
  }, [columns, rows, bumpAnimationRevision]);

  const tileMap = useMemo(() => new Map(tiles.map((tile) => [tile.key, tile])), [tiles]);

  const act = useCallback((direction: Direction) => {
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

    if (x < 0 || x >= columns || y < 0 || y >= rows) {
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
    if (!tile || tileState?.destroyed || tile.kind === 'sky') {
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
      bumpAnimationRevision();
      return;
    }

    if (tile.kind === 'wallet') {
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
    if (destroyed) playerRef.current = { x, y, direction };
    else playerRef.current = { ...currentPlayer, direction };
    bumpAnimationRevision();
  }, [bumpAnimationRevision, columns, rows, tileMap]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const key = event.key.toLowerCase();
      const direction: Record<string, Direction> = {
        arrowup: 'up', w: 'up',
        arrowright: 'right', d: 'right',
        arrowdown: 'down', s: 'down',
        arrowleft: 'left', a: 'left',
      };
      if (direction[key]) {
        event.preventDefault();
        act(direction[key]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [act]);

  useEffect(() => {
    const canvas = animationCanvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !ctx) return undefined;

    const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = columns * TILE_SIZE * pixelRatio;
    canvas.height = rows * TILE_SIZE * pixelRatio;
    canvas.style.width = `${columns * TILE_SIZE}px`;
    canvas.style.height = `${rows * TILE_SIZE}px`;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.imageSmoothingEnabled = true;

    let frame = 0;
    let cancelled = false;
    let lastPaint = 0;
    let lastRenderedRevision = -1;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    void loadMinerPickaxeAtlas().catch(() => null).then((pickaxeAtlas) => {
      if (cancelled) return;
      const animate = (time: number) => {
        const shouldPaint = reduceMotion
          ? animationRevisionRef.current !== lastRenderedRevision
          : time - lastPaint > 30;
        if (shouldPaint) {
          const motion = motionRef.current;
          const movementProgress = Math.min(1, Math.max(0, (time - motion.at) / 210));
          const eased = 1 - Math.pow(1 - movementProgress, 3);
          const playerX = motion.fromX + (motion.toX - motion.fromX) * eased;
          const playerY = motion.fromY + (motion.toY - motion.fromY) * eased;
          ctx.clearRect(0, 0, columns * TILE_SIZE, rows * TILE_SIZE);
          drawMinerPickaxeEffects(ctx, time, motion, TILE_SIZE);
          drawMinerPickaxe(ctx, playerX, playerY, TILE_SIZE, time, motion, 'playing', 1, pickaxeAtlas);
          lastRenderedRevision = animationRevisionRef.current;
          lastPaint = time;
        }
        frame = window.requestAnimationFrame(animate);
      };
      frame = window.requestAnimationFrame(animate);
    });

    return () => {
      cancelled = true;
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [columns, rows]);

  return (
    <section className="route-view guest-miner-world" aria-label="Miner world">
      <div
        ref={stageRef}
        className="guest-miner-stage"
        aria-label={isNight ? 'Night sky and underground terrain' : 'Day sky and underground terrain'}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerEnd}
        onPointerCancel={handleStagePointerEnd}
      >
        <div
          ref={cameraLayerRef}
          className="guest-miner-camera"
          style={{ width: `${columns * TILE_SIZE}px`, height: `${rows * TILE_SIZE}px` }}
        >
          <div
            className="guest-miner-grid"
            style={{
              width: `${columns * TILE_SIZE}px`,
              height: `${rows * TILE_SIZE}px`,
              gridTemplateColumns: `repeat(${columns}, ${TILE_SIZE}px)`,
              gridAutoRows: `${TILE_SIZE}px`,
            }}
          >
          {tiles.map((tile) => {
            const state = tileStates[tile.key];
            if (state?.destroyed) {
              return <div key={tile.key} className="guest-miner-tile guest-miner-tile--empty" aria-hidden="true" />;
            }
            return (
              <img
                key={tile.key}
                className={`guest-miner-tile guest-miner-tile--${tile.kind}${state?.hits ? ' is-damaged' : ''}`}
                src={tile.src}
                width={TILE_SIZE}
                height={TILE_SIZE}
                alt={tile.kind === 'wallet' ? 'Connect Wallet block. Strike it with the pickaxe to activate.' : ''}
                draggable={false}
                data-hits={state?.hits ?? 0}
              />
            );
          })}
          </div>

          <canvas ref={animationCanvasRef} className="guest-miner-pickaxe-canvas" aria-hidden="true" />
          <div className="guest-miner-wallet-trigger" aria-hidden="true">
            <WalletConnectButton variant="primary" triggerRef={walletTriggerRef} />
          </div>
        </div>
      </div>

      <div className="guest-miner-controls" aria-label="Movement and mining controls">
        <div className="guest-miner-dpad">
          <button type="button" className="guest-miner-arrow guest-miner-arrow--up" onClick={() => act('up')} aria-label="Move and strike up" />
          <button type="button" className="guest-miner-arrow guest-miner-arrow--right" onClick={() => act('right')} aria-label="Move and strike right" />
          <button type="button" className="guest-miner-arrow guest-miner-arrow--down" onClick={() => act('down')} aria-label="Move and strike down" />
          <button type="button" className="guest-miner-arrow guest-miner-arrow--left" onClick={() => act('left')} aria-label="Move and strike left" />
        </div>
      </div>
    </section>
  );
}
