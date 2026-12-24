import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createMinerState,
  getMinerTileAt,
  MINER_GRID_WIDTH,
  MINER_TILE_SIZE,
  MINER_VIEW_ROWS,
  MINER_TARGET_DEPTH,
  minerTileKey,
  moveMiner,
  useMinerDynamite,
  type MinerState,
  type MinerTile,
  type MinerTileType,
} from './miner-engine';
import './miner-page.css';

const BEST_RUN_KEY = 'hollld-miner-best:v1';
const BOARD_WIDTH = MINER_GRID_WIDTH * MINER_TILE_SIZE;
const BOARD_HEIGHT = MINER_VIEW_ROWS * MINER_TILE_SIZE;

type BestRun = { depth: number; score: number };

function readBestRun(): BestRun {
  try {
    const raw = window.localStorage.getItem(BEST_RUN_KEY);
    if (!raw) return { depth: 0, score: 0 };
    const value = JSON.parse(raw) as Partial<BestRun>;
    return {
      depth: Math.max(0, Number(value.depth) || 0),
      score: Math.max(0, Number(value.score) || 0),
    };
  } catch {
    return { depth: 0, score: 0 };
  }
}

function writeBestRun(value: BestRun) {
  try {
    window.localStorage.setItem(BEST_RUN_KEY, JSON.stringify(value));
  } catch {
    // The expedition remains playable when browser storage is disabled.
  }
}

function drawPixelTile(ctx: CanvasRenderingContext2D, x: number, y: number, tileSize: number, tile: MinerTile, seed: number) {
  const px = x * tileSize;
  const py = y * tileSize;
  const type = tile.type;
  const palettes: Partial<Record<MinerTileType, [string, string, string]>> = {
    grass: ['#497c31', '#80b94b', '#a8d66a'],
    dirt: ['#704326', '#93613a', '#bd8b58'],
    stone: ['#343b43', '#4b535c', '#68727c'],
    coal: ['#292e33', '#414950', '#11161a'],
    copper: ['#70452e', '#b86b3d', '#e7a060'],
    silver: ['#58636b', '#b8c2c7', '#edf2ee'],
    gold: ['#705322', '#d2a83c', '#ffe28a'],
    ruby: ['#61243b', '#d94c68', '#ff9a99'],
    emerald: ['#174e3c', '#36b77c', '#9affc2'],
    crystal: ['#34476c', '#71b5e9', '#d5f3ff'],
    airTank: ['#26495c', '#3ca4c5', '#a4f0ff'],
    medkit: ['#5d3131', '#d75d5d', '#ffe0cf'],
    lava: ['#5a241c', '#dc5b27', '#ffd06b'],
    relic: ['#554321', '#e2bd5c', '#fff2a5'],
  };
  const colors = palettes[type] ?? palettes.dirt!;

  ctx.fillStyle = colors[0];
  ctx.fillRect(px, py, tileSize, tileSize);
  ctx.fillStyle = colors[1];

  if (type === 'grass') {
    ctx.fillRect(px, py, tileSize, 5);
    ctx.fillStyle = colors[2];
    ctx.fillRect(px + 2, py + 1, 4, 2);
    ctx.fillRect(px + 13, py + 1, 5, 2);
    ctx.fillRect(px + 23, py + 1, 3, 2);
  } else {
    const seedValue = Math.abs(Math.sin(seed * 0.0001 + x * 12.9898 + y * 78.233) * 43_758.5453);
    for (let i = 0; i < 7; i += 1) {
      const n = (seedValue + i * 0.173) % 1;
      const sx = Math.floor(n * (tileSize - 5));
      const sy = Math.floor(((n * 7.13 + i * 0.31) % 1) * (tileSize - 5));
      const swatch = i % 3 === 0 ? colors[2] : colors[1];
      ctx.fillStyle = swatch;
      ctx.fillRect(px + sx, py + sy, i % 2 === 0 ? 4 : 3, i % 2 === 0 ? 3 : 2);
    }
  }

  if (['coal', 'copper', 'silver', 'gold', 'ruby', 'emerald', 'crystal'].includes(type)) {
    ctx.fillStyle = colors[2];
    ctx.fillRect(px + 10, py + 8, 8, 4);
    ctx.fillRect(px + 7, py + 12, 14, 5);
    ctx.fillStyle = colors[1];
    ctx.fillRect(px + 11, py + 6, 6, 13);
  }
  if (type === 'airTank') {
    ctx.fillStyle = '#d6f7ff';
    ctx.fillRect(px + 10, py + 6, 9, 17);
    ctx.fillStyle = '#2284a4';
    ctx.fillRect(px + 12, py + 3, 5, 4);
    ctx.fillRect(px + 12, py + 12, 5, 5);
  }
  if (type === 'medkit') {
    ctx.fillStyle = '#f9eee2';
    ctx.fillRect(px + 7, py + 8, 14, 12);
    ctx.fillStyle = '#ce373f';
    ctx.fillRect(px + 13, py + 9, 3, 10);
    ctx.fillRect(px + 10, py + 12, 9, 3);
  }
  if (type === 'lava') {
    ctx.fillStyle = '#ffb13b';
    ctx.fillRect(px + 4, py + 7, 7, 3);
    ctx.fillRect(px + 13, py + 15, 11, 4);
    ctx.fillStyle = '#ffe478';
    ctx.fillRect(px + 8, py + 12, 3, 5);
  }
  if (type === 'relic') {
    ctx.fillStyle = '#fff4b1';
    ctx.fillRect(px + 12, py + 4, 4, 20);
    ctx.fillRect(px + 4, py + 12, 20, 4);
    ctx.fillStyle = '#f6d66e';
    ctx.fillRect(px + 9, py + 9, 10, 10);
  }

  ctx.strokeStyle = type === 'grass' ? '#3d662c' : 'rgba(10, 13, 14, .38)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, tileSize - 1, tileSize - 1);
}

function drawMiner(ctx: CanvasRenderingContext2D, x: number, y: number, tileSize: number) {
  const px = x * tileSize;
  const py = y * tileSize;
  const unit = tileSize / 28;
  const rect = (rx: number, ry: number, rw: number, rh: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(px + rx * unit, py + ry * unit, rw * unit, rh * unit);
  };

  rect(4, 24, 20, 3, 'rgba(0,0,0,.32)');
  rect(7, 20, 5, 6, '#183d8e');
  rect(17, 20, 5, 6, '#183d8e');
  rect(6, 25, 7, 2, '#30231b');
  rect(16, 25, 7, 2, '#30231b');
  rect(5, 10, 18, 12, '#d83c25');
  rect(2, 12, 5, 8, '#ed4b2c');
  rect(21, 12, 5, 8, '#ed4b2c');
  rect(8, 7, 12, 9, '#f2b66e');
  rect(8, 5, 12, 4, '#a35f2d');
  rect(10, 10, 2, 2, '#35231c');
  rect(16, 10, 2, 2, '#35231c');
  rect(12, 13, 5, 2, '#7b3828');
  rect(6, 4, 17, 3, '#d38a32');
  rect(9, 1, 11, 4, '#8a4c24');
  rect(12, 0, 5, 2, '#bb7430');
  // Pickaxe, angled over the miner's shoulder.
  rect(21, 4, 2, 10, '#8c603d');
  rect(19, 3, 8, 2, '#aeb8bf');
  rect(24, 1, 3, 3, '#69747d');
}

function formatNumber(value: number) {
  return Math.round(value).toLocaleString();
}

function statLabel(value: number) {
  return String(Math.round(value)).padStart(2, '0');
}

export function MinerPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [game, setGame] = useState<MinerState>(() => createMinerState());
  const [best, setBest] = useState<BestRun>(() => readBestRun());

  const depth = game.y * 10;
  const depthProgress = Math.min(100, (depth / (MINER_TARGET_DEPTH * 10)) * 100);

  const dispatchMove = useCallback((dx: number, dy: number) => {
    setGame((current) => moveMiner(current, dx, dy));
  }, []);

  const startOrResume = useCallback(() => {
    setGame((current) => current.status === 'ready' || current.status === 'paused'
      ? { ...current, status: 'playing', message: current.status === 'ready' ? 'Expedition started. Keep your oxygen above zero.' : 'Back to the mine.' }
      : current);
  }, []);

  const restart = useCallback(() => setGame(createMinerState()), []);

  const pause = useCallback(() => {
    setGame((current) => current.status === 'playing'
      ? { ...current, status: 'paused', message: 'Expedition paused.' }
      : current.status === 'paused'
        ? { ...current, status: 'playing', message: 'Back to the mine.' }
        : current);
  }, []);

  const blast = useCallback(() => setGame((current) => useMinerDynamite(current)), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const direction: Record<string, [number, number]> = {
        arrowup: [0, -1], w: [0, -1],
        arrowdown: [0, 1], s: [0, 1],
        arrowleft: [-1, 0], a: [-1, 0],
        arrowright: [1, 0], d: [1, 0],
      };
      if (direction[key]) {
        event.preventDefault();
        const [dx, dy] = direction[key];
        dispatchMove(dx, dy);
      } else if (key === ' ' || key === 'p') {
        event.preventDefault();
        pause();
      } else if (key === 'enter') {
        startOrResume();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatchMove, pause, startOrResume]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = BOARD_WIDTH * pixelRatio;
    canvas.height = BOARD_HEIGHT * pixelRatio;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = '#111a1d';
    ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
    const cameraTop = Math.max(0, game.y - 8);

    for (let row = 0; row < MINER_VIEW_ROWS; row += 1) {
      const worldY = cameraTop + row;
      for (let col = 0; col < MINER_GRID_WIDTH; col += 1) {
        const tile = getMinerTileAt(game, col, worldY);
        if (!tile) {
          ctx.fillStyle = worldY < 2 ? '#182a2d' : '#1a2428';
          ctx.fillRect(col * MINER_TILE_SIZE, row * MINER_TILE_SIZE, MINER_TILE_SIZE, MINER_TILE_SIZE);
          if ((col + worldY) % 5 === 0) {
            ctx.fillStyle = 'rgba(150,185,173,.12)';
            ctx.fillRect(col * MINER_TILE_SIZE + 12, row * MINER_TILE_SIZE + 10, 2, 2);
          }
        } else {
          drawPixelTile(ctx, col, row, MINER_TILE_SIZE, tile, game.seed);
          const key = minerTileKey(col, worldY);
          if (game.hits[key]) {
            ctx.strokeStyle = 'rgba(255,235,184,.9)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(col * MINER_TILE_SIZE + 7, row * MINER_TILE_SIZE + 7);
            ctx.lineTo(col * MINER_TILE_SIZE + 15, row * MINER_TILE_SIZE + 15);
            ctx.lineTo(col * MINER_TILE_SIZE + 10, row * MINER_TILE_SIZE + 23);
            ctx.stroke();
          }
        }
      }
    }

    const playerScreenY = game.y - cameraTop;
    if (playerScreenY >= 0 && playerScreenY < MINER_VIEW_ROWS) {
      drawMiner(ctx, game.x, playerScreenY, MINER_TILE_SIZE);
    }
  }, [game]);

  useEffect(() => {
    const currentDepth = game.y * 10;
    const nextBest = {
      depth: Math.max(best.depth, currentDepth),
      score: Math.max(best.score, game.score),
    };
    if (nextBest.depth !== best.depth || nextBest.score !== best.score) {
      setBest(nextBest);
      writeBestRun(nextBest);
    }
  }, [best, game.score, game.y]);

  const overlayTitle = game.status === 'won'
    ? 'Core recovered!'
    : game.status === 'over'
      ? 'Expedition ended'
      : game.status === 'paused'
        ? 'Taking a breather?'
        : 'Ready to dig?';

  return (
    <section className="route-view miner-page" aria-label="Miner game">
      <header className="miner-heading">
        <div>
          <span className="miner-eyebrow"><span className="miner-eyebrow-dot" /> UNDERGROUND EXPEDITION</span>
          <h1>MINER <span>—</span> DEEP DOWN</h1>
          <p>Dig through the earth, collect rare minerals and bring the ancient core back to the surface.</p>
        </div>
        <div className="miner-mission-chip">
          <span className="miner-mission-icon" aria-hidden="true">✦</span>
          <span><small>MAIN OBJECTIVE</small><strong>Find the core · 550 m</strong></span>
        </div>
      </header>

      <div className="miner-hud" aria-live="polite">
        <div className="miner-stat"><span>DEPTH</span><strong>{formatNumber(depth)}<small>m</small></strong></div>
        <div className="miner-stat"><span>ORE SCORE</span><strong>{formatNumber(game.score)}</strong></div>
        <div className="miner-stat miner-stat--oxygen">
          <span>OXYGEN</span>
          <strong>{statLabel(game.oxygen)}<small>%</small></strong>
          <i><b style={{ width: `${game.oxygen}%` }} /></i>
        </div>
        <div className="miner-stat miner-stat--health">
          <span>HEARTS</span>
          <strong aria-label={`${game.health} of 3 hearts`}>{'♥'.repeat(game.health)}<small>{'♡'.repeat(3 - game.health)}</small></strong>
        </div>
      </div>

      <div className="miner-progress" aria-label={`Expedition progress ${Math.round(depthProgress)} percent`}>
        <div><span>DESCENT PROGRESS</span><strong>{formatNumber(depth)} / 550 m</strong></div>
        <i><b style={{ width: `${depthProgress}%` }} /></i>
      </div>

      <div className="miner-layout">
        <div className="miner-board-frame">
          <div className="miner-board-topline">
            <span><i /> LIVE EXCAVATION</span>
            <span>SECTOR {String(Math.floor(depth / 100) + 1).padStart(2, '0')}</span>
          </div>
          <div className="miner-canvas-wrap">
            <canvas
              ref={canvasRef}
              className="miner-canvas"
              width={BOARD_WIDTH}
              height={BOARD_HEIGHT}
              aria-label="Pixel-art underground mine. Use the arrow keys or the controls to dig in four directions."
              role="img"
            />
            {game.status !== 'playing' ? (
              <div className={`miner-overlay miner-overlay--${game.status}`}>
                <div className="miner-overlay-card">
                  <span className="miner-overlay-pick" aria-hidden="true">⛏</span>
                  <small>{game.status === 'won' ? 'MISSION COMPLETE' : game.status === 'over' ? 'SHIFT COMPLETE' : 'EXPEDITION CONTROL'}</small>
                  <h2>{overlayTitle}</h2>
                  <p>{game.status === 'won'
                    ? `You recovered the core with ${formatNumber(game.score)} points.`
                    : game.status === 'over'
                      ? `You reached ${formatNumber(depth)} metres and collected ${formatNumber(game.score)} points.`
                      : game.status === 'paused'
                        ? 'Your miner is safe. Resume when you are ready.'
                        : 'A forgotten core is waiting 550 metres below. Keep an eye on your oxygen.'}</p>
                  {game.status === 'ready' ? <button type="button" className="miner-primary-button" onClick={startOrResume}>START EXPEDITION <span>↘</span></button> : null}
                  {game.status === 'paused' ? <button type="button" className="miner-primary-button" onClick={startOrResume}>RESUME DIGGING <span>↗</span></button> : null}
                  {game.status === 'over' || game.status === 'won' ? <button type="button" className="miner-primary-button" onClick={restart}>NEW EXPEDITION <span>↻</span></button> : null}
                </div>
              </div>
            ) : null}
          </div>
          <div className="miner-board-footer">
            <span>{game.message}</span>
            <span>BEST {formatNumber(best.depth)} m</span>
          </div>
        </div>

        <aside className="miner-side-panel">
          <section className="miner-control-card">
            <header><span>01 / MOVEMENT</span><small>KEYBOARD</small></header>
            <div className="miner-dpad" aria-label="Mining movement controls">
              <button type="button" className="miner-dpad-up" onClick={() => dispatchMove(0, -1)} aria-label="Dig up">↑</button>
              <button type="button" className="miner-dpad-left" onClick={() => dispatchMove(-1, 0)} aria-label="Dig left">←</button>
              <button type="button" className="miner-dpad-down" onClick={() => dispatchMove(0, 1)} aria-label="Dig down">↓</button>
              <button type="button" className="miner-dpad-right" onClick={() => dispatchMove(1, 0)} aria-label="Dig right">→</button>
            </div>
            <p>Use <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrow keys to move and mine.</p>
            <div className="miner-control-actions">
              <button type="button" onClick={pause} disabled={game.status === 'ready' || game.status === 'over' || game.status === 'won'}>{game.status === 'paused' ? 'RESUME' : 'PAUSE'} <span>Ⅱ</span></button>
              <button type="button" onClick={restart}>RESTART <span>↻</span></button>
            </div>
          </section>

          <section className="miner-control-card miner-tools-card">
            <header><span>02 / EQUIPMENT</span><small>LIMITED</small></header>
            <button type="button" className="miner-dynamite-button" onClick={blast} disabled={game.status !== 'playing' || game.dynamite <= 0}>
              <span className="miner-dynamite-icon" aria-hidden="true">✹</span>
              <span><strong>BLAST ZONE</strong><small>Clear the 3 × 3 area around you</small></span>
              <b>×{game.dynamite}</b>
            </button>
            <p className="miner-tool-note">Stone and rare gems need two hits. Dynamite clears nearby blocks in one blast.</p>
          </section>

          <section className="miner-control-card miner-haul-card">
            <header><span>03 / YOUR HAUL</span><small>THIS RUN</small></header>
            <div className="miner-haul-grid">
              <HaulItem color="#66737c" label="Coal" count={game.inventory.coal} />
              <HaulItem color="#d58b54" label="Copper" count={game.inventory.copper} />
              <HaulItem color="#d4dfe3" label="Silver" count={game.inventory.silver} />
              <HaulItem color="#f2c65f" label="Gold" count={game.inventory.gold} />
              <HaulItem color="#e76e83" label="Ruby" count={game.inventory.ruby} />
              <HaulItem color="#4fd18b" label="Emerald" count={game.inventory.emerald} />
              <HaulItem color="#91d8ff" label="Crystal" count={game.inventory.crystal} />
            </div>
          </section>

          <section className="miner-record-card">
            <span>PERSONAL BEST</span>
            <strong>{formatNumber(best.depth)}<small>m</small></strong>
            <div><b>{formatNumber(best.score)}</b><span>best score</span></div>
          </section>
        </aside>
      </div>
      <p className="miner-disclaimer">Expedition records are saved in this browser. Wallet balance and site tokens are not affected by in-game ore scores.</p>
    </section>
  );
}

function HaulItem({ color, label, count }: { color: string; label: string; count: number }) {
  return (
    <div className="miner-haul-item">
      <i style={{ background: color }} />
      <span>{label}</span>
      <strong>{count}</strong>
    </div>
  );
}
