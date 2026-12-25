import { useCallback, useEffect, useMemo, useState } from 'react';
import { WalletConnectButton } from '../../platform/wallet/WalletConnectButton';
import './guest-miner-world.css';

const TILE_SIZE = 50;
const SKY_ROWS = 6;
const SURFACE_ROW = SKY_ROWS;

type MaterialKind = 'sky' | 'grass' | 'soft-soil' | 'hard-soil' | 'soft-rock' | 'hard-rock';
type WorldTile = { key: string; x: number; y: number; src: string; kind: MaterialKind; hardness: number };
type TileState = { hits: number; destroyed: boolean };
type Direction = 'up' | 'right' | 'down' | 'left';
type PlayerPosition = { x: number; y: number; direction: Direction };

const HARDNESS: Record<Exclude<MaterialKind, 'sky'>, number> = {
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

function buildWorld(columns: number, rows: number, isNight: boolean): WorldTile[] {
  const random = createRandom((Date.now() ^ (columns << 8) ^ rows) >>> 0);
  const tiles: WorldTile[] = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      let kind: MaterialKind;
      let src: string;
      let hardness = Number.POSITIVE_INFINITY;

      if (y < SKY_ROWS) {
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
        const prefix = kind;
        src = pickVariant(random, prefix, 4);
      }

      tiles.push({ key: `${x}:${y}`, x, y, src, kind, hardness });
    }
  }
  return tiles;
}

function getInitialPlayer(columns: number): PlayerPosition {
  return { x: Math.max(0, Math.floor(columns * 0.4375)), y: SKY_ROWS - 1, direction: 'down' };
}

/** Full-screen signed-out Miner surface assembled only from the supplied world PNGs. */
export function GuestMinerWorld() {
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const isNight = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 6 || hour >= 20;
  }, []);
  const columns = Math.max(1, Math.ceil(viewport.width / TILE_SIZE));
  const rows = Math.max(SKY_ROWS + 1, Math.ceil(Math.max(0, viewport.height - 100) / TILE_SIZE));
  const tiles = useMemo(() => buildWorld(columns, rows, isNight), [columns, rows, isNight]);
  const [tileStates, setTileStates] = useState<Record<string, TileState>>({});
  const [player, setPlayer] = useState<PlayerPosition>(() => getInitialPlayer(columns));

  useEffect(() => {
    const updateViewport = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', updateViewport, { passive: true });
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    setTileStates({});
    setPlayer(getInitialPlayer(columns));
  }, [columns, rows]);

  const tileMap = useMemo(() => new Map(tiles.map((tile) => [tile.key, tile])), [tiles]);

  const act = useCallback((direction: Direction) => {
    const delta: Record<Direction, [number, number]> = {
      up: [0, -1],
      right: [1, 0],
      down: [0, 1],
      left: [-1, 0],
    };
    const [dx, dy] = delta[direction];
    const x = player.x + dx;
    const y = player.y + dy;
    if (x < 0 || x >= columns || y < 0 || y >= rows) {
      setPlayer({ ...player, direction });
      return;
    }

    const key = `${x}:${y}`;
    const tile = tileMap.get(key);
    const tileState = tileStates[key];
    if (!tile || tileState?.destroyed || tile.kind === 'sky') {
      setPlayer({ x, y, direction });
      return;
    }

    const hits = (tileState?.hits ?? 0) + 1;
    const destroyed = hits >= tile.hardness;
    setTileStates((currentStates) => ({ ...currentStates, [key]: { hits, destroyed } }));
    setPlayer(destroyed ? { x, y, direction } : { ...player, direction });
  }, [columns, player, rows, tileMap, tileStates]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)) return;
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

  return (
    <section className="route-view guest-miner-world" aria-label="Miner world">
      <div className="guest-miner-stage" aria-label={isNight ? 'Night sky and underground terrain' : 'Day sky and underground terrain'}>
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
                alt=""
                draggable={false}
                data-hits={state?.hits ?? 0}
              />
            );
          })}
        </div>

        <div
          className={`guest-miner-pickaxe guest-miner-pickaxe--${player.direction}`}
          style={{ left: `${player.x * TILE_SIZE}px`, top: `${player.y * TILE_SIZE}px` }}
          aria-hidden="true"
        >
          <img src="/images/world/pickaxe.png" alt="" draggable={false} />
        </div>

        <div className="guest-miner-wallet" aria-label="Connect wallet">
          <WalletConnectButton variant="primary" />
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
