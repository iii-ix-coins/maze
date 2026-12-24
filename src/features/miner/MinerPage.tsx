import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createMinerState,
  getMinerTileAt,
  getMinerZone,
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
const MINER_START_X = Math.floor(MINER_GRID_WIDTH / 2);
const SPRITE_FRAME_SIZE = 312;
const SPRITE_FRAME_DURATION = 128;

let minerSpriteImage: HTMLImageElement | null = null;
let minerSpriteRequested = false;

function getMinerSpriteImage(): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  if (!minerSpriteRequested) {
    minerSpriteRequested = true;
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => { minerSpriteImage = image; };
    image.onerror = () => { minerSpriteImage = null; };
    image.src = '/images/miner/miner-adventurer-sprites.png';
    minerSpriteImage = image;
  }
  return minerSpriteImage?.complete && minerSpriteImage.naturalWidth > 0 ? minerSpriteImage : null;
}

type BestRun = { depth: number; score: number };
type MotionState = {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  at: number;
  actionAt: number;
  action: 'mine' | 'blast' | 'hurt' | null;
  facing: -1 | 1;
};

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

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function hashNoise(seed: number, x: number, y: number, index: number) {
  const value = Math.sin(seed * 0.00013 + x * 127.1 + y * 311.7 + index * 74.7) * 43_758.5453;
  return value - Math.floor(value);
}

const TILE_PALETTES: Partial<Record<MinerTileType, [string, string, string, string]>> = {
  grass: ['#294e46', '#477e63', '#9cdb92', '#18352f'],
  dirt: ['#48372f', '#79513b', '#a97953', '#2b2427'],
  stone: ['#303b4b', '#657487', '#a4b7c8', '#1d2634'],
  coal: ['#1e2b36', '#3b4a57', '#75818c', '#101923'],
  copper: ['#593d35', '#b76f50', '#f0ad79', '#382a29'],
  silver: ['#3b4b5b', '#a2b9c9', '#ecf7ff', '#25313d'],
  gold: ['#59451f', '#d2a643', '#ffed9a', '#392b1b'],
  ruby: ['#4b203c', '#d94f83', '#ffb2c7', '#301a35'],
  emerald: ['#143c3c', '#2cb48c', '#9bffe0', '#102d35'],
  amethyst: ['#342957', '#9375e2', '#e3d4ff', '#241d43'],
  sapphire: ['#163d63', '#4b9ce7', '#b4e6ff', '#122d4e'],
  uranium: ['#344b25', '#9acb42', '#e6ff88', '#20321e'],
  crystal: ['#28435a', '#70d4ec', '#e4ffff', '#19324c'],
  airTank: ['#1e465a', '#39a8ce', '#b2f3ff', '#163247'],
  medkit: ['#552b3d', '#d65e75', '#ffe4ea', '#392338'],
  lava: ['#512519', '#dd6031', '#ffd06b', '#321b23'],
  relic: ['#52401d', '#d9b552', '#fff1aa', '#382b21'],
};

function drawGem(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, colors: [string, string, string, string], pulse: number) {
  const [base, middle, light, dark] = colors;
  const glow = 5 + pulse * 8;
  ctx.save();
  ctx.shadowColor = light;
  ctx.shadowBlur = glow;
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx + radius * 0.72, cy - radius * 0.2);
  ctx.lineTo(cx + radius * 0.48, cy + radius * 0.75);
  ctx.lineTo(cx, cy + radius);
  ctx.lineTo(cx - radius * 0.48, cy + radius * 0.75);
  ctx.lineTo(cx - radius * 0.72, cy - radius * 0.2);
  ctx.closePath();
  ctx.fillStyle = base;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx + radius * 0.72, cy - radius * 0.2);
  ctx.lineTo(cx, cy + radius * 0.1);
  ctx.lineTo(cx - radius * 0.72, cy - radius * 0.2);
  ctx.closePath();
  ctx.fillStyle = light;
  ctx.globalAlpha = 0.86;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy + radius * 0.1);
  ctx.lineTo(cx + radius * 0.72, cy - radius * 0.2);
  ctx.lineTo(cx + radius * 0.48, cy + radius * 0.75);
  ctx.lineTo(cx, cy + radius);
  ctx.closePath();
  ctx.fillStyle = middle;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx, cy + radius * 0.1);
  ctx.lineTo(cx - radius * 0.72, cy - radius * 0.2);
  ctx.lineTo(cx - radius * 0.48, cy + radius * 0.75);
  ctx.lineTo(cx, cy + radius);
  ctx.closePath();
  ctx.fillStyle = dark;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.52)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius + 1);
  ctx.lineTo(cx - radius * 0.58, cy - radius * 0.18);
  ctx.stroke();
  ctx.restore();
}

function drawTile(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, tile: MinerTile, seed: number, worldY: number, time: number, verticalOffset = 0) {
  const px = x * size;
  const py = y * size + verticalOffset;
  const colors = TILE_PALETTES[tile.type] ?? TILE_PALETTES.dirt!;
  const [deep, base, highlight, shadow] = colors;
  const inset = 1.4;
  ctx.save();

  const gradient = ctx.createLinearGradient(px + 1, py + 1, px + size, py + size);
  gradient.addColorStop(0, base);
  gradient.addColorStop(0.52, deep);
  gradient.addColorStop(1, shadow);
  roundedRect(ctx, px + inset, py + inset, size - inset * 2, size - inset * 2, 5);
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,.075)';
  roundedRect(ctx, px + 2, py + 2, size - 4, 4, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  roundedRect(ctx, px + 2, py + size - 6, size - 4, 4, 2);
  ctx.fill();

  const speckCount = tile.type === 'dirt' || tile.type === 'stone' ? 8 : 4;
  for (let i = 0; i < speckCount; i += 1) {
    const nx = hashNoise(seed, x, worldY, i * 2);
    const ny = hashNoise(seed, x, worldY, i * 2 + 1);
    const dotSize = 1 + (i % 3);
    ctx.globalAlpha = 0.12 + hashNoise(seed + 11, x, worldY, i) * 0.22;
    ctx.fillStyle = i % 2 ? highlight : shadow;
    ctx.beginPath();
    ctx.arc(px + 5 + nx * (size - 10), py + 6 + ny * (size - 12), dotSize * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (tile.type === 'grass') {
    const turf = ctx.createLinearGradient(0, py, 0, py + 12);
    turf.addColorStop(0, '#a7ed8a');
    turf.addColorStop(1, '#4b9d71');
    roundedRect(ctx, px + 1, py + 1, size - 2, 8, 3);
    ctx.fillStyle = turf;
    ctx.fill();
    ctx.fillStyle = 'rgba(196,255,151,.6)';
    ctx.fillRect(px + 6, py + 2, 9, 1.5);
    ctx.fillRect(px + 25, py + 3, 5, 1.5);
  } else if (tile.type === 'dirt') {
    ctx.strokeStyle = 'rgba(241,190,133,.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 15);
    ctx.lineTo(px + 13, py + 19);
    ctx.lineTo(px + 10, py + 25);
    ctx.moveTo(px + 25, py + 8);
    ctx.lineTo(px + 29, py + 13);
    ctx.stroke();
  } else if (tile.type === 'stone' || tile.type === 'coal') {
    ctx.fillStyle = tile.type === 'coal' ? 'rgba(6,12,20,.62)' : 'rgba(190,211,228,.16)';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 10);
    ctx.lineTo(px + 17, py + 7);
    ctx.lineTo(px + 29, py + 12);
    ctx.lineTo(px + 25, py + 27);
    ctx.lineTo(px + 12, py + 29);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,237,255,.18)';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 10);
    ctx.lineTo(px + 17, py + 7);
    ctx.lineTo(px + 22, py + 12);
    ctx.stroke();
  } else if (['copper', 'silver', 'gold', 'ruby', 'emerald', 'amethyst', 'sapphire', 'uranium', 'crystal'].includes(tile.type)) {
    const pulse = 0.5 + Math.sin(time / 430 + x * 0.7 + worldY * 0.35) * 0.5;
    const sizeFactor = tile.type === 'crystal' || tile.type === 'uranium' ? 0.76 : 0.62;
    drawGem(ctx, px + size / 2, py + size / 2 + 1, size * sizeFactor * 0.5, colors, pulse);
    if (tile.type === 'gold' || tile.type === 'silver' || tile.type === 'copper') {
      ctx.strokeStyle = 'rgba(255,240,190,.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px + 7, py + 27);
      ctx.lineTo(px + 13, py + 21);
      ctx.lineTo(px + 17, py + 24);
      ctx.stroke();
    }
  } else if (tile.type === 'airTank') {
    ctx.shadowColor = '#69dfff';
    ctx.shadowBlur = 8;
    roundedRect(ctx, px + 12, py + 8, 16, 25, 6);
    ctx.fillStyle = '#b7f4ff';
    ctx.fill();
    ctx.shadowBlur = 0;
    roundedRect(ctx, px + 15, py + 5, 10, 6, 2);
    ctx.fillStyle = '#4cc1e8';
    ctx.fill();
    ctx.fillStyle = '#237fa7';
    roundedRect(ctx, px + 15, py + 17, 10, 8, 3);
    ctx.fill();
    ctx.fillStyle = '#e8ffff';
    ctx.fillRect(px + 17, py + 11, 3, 4);
  } else if (tile.type === 'medkit') {
    roundedRect(ctx, px + 7, py + 10, 26, 21, 5);
    ctx.fillStyle = '#fff0f1';
    ctx.fill();
    roundedRect(ctx, px + 16, py + 7, 9, 6, 2);
    ctx.fillStyle = '#ef8b9b';
    ctx.fill();
    ctx.fillStyle = '#d94165';
    ctx.fillRect(px + 18, py + 14, 4, 13);
    ctx.fillRect(px + 13, py + 18, 14, 4);
  } else if (tile.type === 'lava') {
    const wave = Math.sin(time / 160 + x + worldY) * 2;
    const lava = ctx.createLinearGradient(0, py + 8, 0, py + size);
    lava.addColorStop(0, '#ffe16e');
    lava.addColorStop(0.35, '#ff873b');
    lava.addColorStop(1, '#ad2f31');
    ctx.shadowColor = '#ff703b';
    ctx.shadowBlur = 12;
    ctx.fillStyle = lava;
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 29);
    ctx.lineTo(px + 7, py + 17 + wave);
    ctx.lineTo(px + 15, py + 21 - wave);
    ctx.lineTo(px + 23, py + 13 + wave);
    ctx.lineTo(px + 34, py + 18);
    ctx.lineTo(px + 35, py + 35);
    ctx.lineTo(px + 4, py + 35);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
  } else if (tile.type === 'relic') {
    const pulse = 0.55 + Math.sin(time / 280) * 0.25;
    drawGem(ctx, px + size / 2, py + size / 2, size * 0.43, colors, pulse);
    ctx.strokeStyle = `rgba(255,233,154,${0.4 + pulse * 0.5})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px + size / 2, py + size / 2, size * (0.36 + pulse * 0.05), 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(220,242,255,.14)';
  ctx.lineWidth = 0.9;
  roundedRect(ctx, px + 1.2, py + 1.2, size - 2.4, size - 2.4, 5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,.36)';
  ctx.beginPath();
  ctx.moveTo(px + 3, py + size - 2);
  ctx.lineTo(px + size - 3, py + size - 2);
  ctx.stroke();
  ctx.restore();
}

function drawMinerFallback(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, time: number, action: MotionState['action']) {
  const cx = x * size + size / 2;
  const cy = y * size + size / 2;
  const bob = Math.sin(time / 190) * 1.6;
  const swing = action === 'mine' ? Math.sin(time / 55) * 0.8 : Math.sin(time / 700) * 0.12;
  ctx.save();
  ctx.translate(cx, cy + bob);

  ctx.fillStyle = 'rgba(0,0,0,.42)';
  ctx.beginPath();
  ctx.ellipse(0, 15, 13, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Backpack and suit silhouette.
  ctx.shadowColor = '#54e6d3';
  ctx.shadowBlur = 10;
  roundedRect(ctx, -13, -2, 8, 19, 4);
  ctx.fillStyle = '#1a7580';
  ctx.fill();
  ctx.shadowBlur = 0;
  roundedRect(ctx, -10, -5, 20, 22, 6);
  const suit = ctx.createLinearGradient(-9, -6, 10, 17);
  suit.addColorStop(0, '#b8fff0');
  suit.addColorStop(0.3, '#38c8b7');
  suit.addColorStop(1, '#087e89');
  ctx.fillStyle = suit;
  ctx.fill();
  ctx.strokeStyle = 'rgba(221,255,248,.72)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Shoulder lamps and utility belt.
  ctx.fillStyle = '#f6c56e';
  ctx.beginPath();
  ctx.arc(-8, -2, 2.5, 0, Math.PI * 2);
  ctx.arc(8, -2, 2.5, 0, Math.PI * 2);
  ctx.fill();
  roundedRect(ctx, -9, 10, 18, 4, 2);
  ctx.fillStyle = '#1b3c4d';
  ctx.fill();
  ctx.fillStyle = '#f6bd63';
  ctx.fillRect(-2, 10, 4, 4);

  // Boots.
  ctx.fillStyle = '#12394d';
  roundedRect(ctx, -9, 15, 7, 5, 2);
  ctx.fill();
  roundedRect(ctx, 3, 15, 7, 5, 2);
  ctx.fill();
  ctx.fillStyle = '#73f2dd';
  ctx.fillRect(-8, 18, 5, 1.3);
  ctx.fillRect(4, 18, 5, 1.3);

  // Helmet with illuminated visor.
  ctx.shadowColor = '#71f4ec';
  ctx.shadowBlur = 13;
  ctx.beginPath();
  ctx.arc(0, -11, 12, Math.PI, 0);
  ctx.lineTo(12, -8);
  ctx.quadraticCurveTo(0, 1, -12, -8);
  ctx.closePath();
  const helmet = ctx.createLinearGradient(0, -24, 0, -3);
  helmet.addColorStop(0, '#f2fff8');
  helmet.addColorStop(0.38, '#8cebd9');
  helmet.addColorStop(1, '#267f94');
  ctx.fillStyle = helmet;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.ellipse(0, -10, 8.5, 5.3, 0, 0, Math.PI * 2);
  const visor = ctx.createLinearGradient(-7, -15, 7, -5);
  visor.addColorStop(0, '#2b667f');
  visor.addColorStop(0.5, '#183e62');
  visor.addColorStop(1, '#63e5d9');
  ctx.fillStyle = visor;
  ctx.fill();
  ctx.strokeStyle = 'rgba(224,255,247,.8)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.72)';
  ctx.beginPath();
  ctx.ellipse(-3, -12, 2.3, 1, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Animated high-tech pickaxe.
  ctx.save();
  ctx.translate(11, -2);
  ctx.rotate(-0.45 + swing);
  roundedRect(ctx, -1.5, -1, 3, 19, 1.5);
  ctx.fillStyle = '#c28b56';
  ctx.fill();
  ctx.shadowColor = '#c5f8ff';
  ctx.shadowBlur = 7;
  ctx.fillStyle = '#d9f4f3';
  ctx.beginPath();
  ctx.moveTo(-9, -4);
  ctx.lineTo(9, -8);
  ctx.lineTo(7, -3);
  ctx.lineTo(0, 0);
  ctx.lineTo(-8, 1);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();
  ctx.restore();
}


function drawMiner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  time: number,
  motion: MotionState,
  status: MinerState['status'],
) {
  const sprite = getMinerSpriteImage();
  if (!sprite) {
    drawMinerFallback(ctx, x, y, size, time, motion.action);
    return;
  }

  const moving = (motion.fromX !== motion.toX || motion.fromY !== motion.toY)
    && time - motion.at < 245;
  const actionAge = Math.max(0, time - motion.actionAt);
  const actionActive = motion.action !== null && actionAge < 540;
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

  const row = mode === 'mine' ? 1 : mode === 'hurt' ? 2 : mode === 'victory' ? 3 : 0;
  const animationAge = status === 'over' ? 0 : mode === 'mine' || mode === 'hurt' ? actionAge : Math.max(0, time - motion.at);
  const frameDuration = mode === 'walk' ? 58 : mode === 'victory' ? 150 : SPRITE_FRAME_DURATION;
  let frame = mode === 'idle' ? 0 : Math.floor(animationAge / frameDuration) % 4;
  if (mode === 'hurt') frame = Math.min(1, Math.floor(animationAge / 150));

  const cx = x * size + size / 2;
  const cy = y * size + size / 2;
  const bob = mode === 'walk'
    ? Math.abs(Math.sin(animationAge / 58 * Math.PI / 2)) * 2.2
    : mode === 'victory'
      ? Math.sin(animationAge / 150 * Math.PI * 2) * 3
      : mode === 'mine'
        ? Math.sin(animationAge / 95) * 1.5
        : Math.sin(time / 330) * 0.7;
  const drawWidth = size * 1.82;
  const drawHeight = size * 1.9;
  const drawTop = size * 1.25;

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.42)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + size * 0.47, size * 0.43, size * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(cx, cy + bob);
  ctx.scale(motion.facing, 1);
  ctx.imageSmoothingEnabled = false;
  if (mode === 'hurt' && Math.floor(animationAge / 65) % 2 === 0) {
    ctx.globalAlpha = 0.62;
  }
  ctx.shadowColor = mode === 'victory' ? 'rgba(111,235,255,.62)' : 'rgba(17,29,44,.48)';
  ctx.shadowBlur = mode === 'victory' ? 15 : 7;
  ctx.drawImage(
    sprite,
    frame * SPRITE_FRAME_SIZE,
    row * SPRITE_FRAME_SIZE,
    SPRITE_FRAME_SIZE,
    SPRITE_FRAME_SIZE,
    -drawWidth / 2,
    -drawTop,
    drawWidth,
    drawHeight,
  );
  ctx.restore();
}

function drawMinerScene(ctx: CanvasRenderingContext2D, game: MinerState, time: number, motion: MotionState) {
  const cameraTop = Math.max(0, game.y - 7);
  // Ease the opening camera down from the surface so the full miner sprite is visible on the first frame.
  const verticalOffset = Math.max(0, (7 - game.y) / 7) * MINER_TILE_SIZE;
  const background = ctx.createLinearGradient(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
  background.addColorStop(0, '#08121e');
  background.addColorStop(0.55, '#111e2c');
  background.addColorStop(1, '#101421');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

  // Deep-space particles give the empty shafts a sense of scale.
  for (let i = 0; i < 54; i += 1) {
    const x = hashNoise(game.seed, i, 7, 2) * BOARD_WIDTH;
    const drift = (time * (0.004 + (i % 4) * 0.001) + i * 31) % BOARD_HEIGHT;
    const y = drift;
    const alpha = 0.12 + (Math.sin(time / 800 + i) + 1) * 0.09;
    ctx.fillStyle = `rgba(132,207,218,${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.6 + (i % 3) * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let row = 0; row < MINER_VIEW_ROWS; row += 1) {
    const worldY = cameraTop + row;
    for (let col = 0; col < MINER_GRID_WIDTH; col += 1) {
      const tile = getMinerTileAt(game, col, worldY);
      const px = col * MINER_TILE_SIZE;
      const py = row * MINER_TILE_SIZE + verticalOffset;
      if (!tile) {
        const open = ctx.createLinearGradient(px, py, px + MINER_TILE_SIZE, py + MINER_TILE_SIZE);
        open.addColorStop(0, worldY < 2 ? '#183d3d' : '#101f2d');
        open.addColorStop(1, worldY < 2 ? '#102a35' : '#0b1524');
        ctx.fillStyle = open;
        ctx.fillRect(px, py, MINER_TILE_SIZE, MINER_TILE_SIZE);
        ctx.strokeStyle = 'rgba(130,206,214,.055)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, MINER_TILE_SIZE - 1, MINER_TILE_SIZE - 1);
        if ((col * 5 + worldY * 3) % 17 === 0) {
          ctx.fillStyle = 'rgba(132,223,221,.2)';
          ctx.beginPath();
          ctx.arc(px + 10 + (col % 3) * 5, py + 12 + (worldY % 4) * 4, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        drawTile(ctx, col, row, MINER_TILE_SIZE, tile, game.seed, worldY, time, verticalOffset);
        const key = minerTileKey(col, worldY);
        if (game.hits[key]) {
          const severity = game.hits[key] > 1 ? 1 : 0.75;
          ctx.strokeStyle = `rgba(231,248,255,${severity})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(px + 9, py + 8);
          ctx.lineTo(px + 21, py + 17);
          ctx.lineTo(px + 15, py + 26);
          ctx.moveTo(px + 21, py + 17);
          ctx.lineTo(px + 31, py + 10);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(3,10,19,.65)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    }
  }

  const movementProgress = Math.min(1, Math.max(0, (time - motion.at) / 210));
  const eased = 1 - Math.pow(1 - movementProgress, 3);
  const playerX = motion.fromX + (motion.toX - motion.fromX) * eased;
  const playerY = motion.fromY + (motion.toY - motion.fromY) * eased - cameraTop + verticalOffset / MINER_TILE_SIZE;
  const px = playerX * MINER_TILE_SIZE + MINER_TILE_SIZE / 2;
  const py = playerY * MINER_TILE_SIZE + MINER_TILE_SIZE / 2;

  // Dynamic miner headlamp.
  const lamp = ctx.createRadialGradient(px, py, 8, px, py, 178);
  lamp.addColorStop(0, 'rgba(106,238,218,.18)');
  lamp.addColorStop(0.42, 'rgba(75,168,191,.075)');
  lamp.addColorStop(1, 'rgba(5,12,22,0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

  if (motion.action && time - motion.actionAt < 520) {
    const age = Math.max(0, time - motion.actionAt);
    const progress = age / 520;
    const burstX = (motion.toX * MINER_TILE_SIZE) + MINER_TILE_SIZE / 2;
    const burstY = (motion.toY - cameraTop) * MINER_TILE_SIZE + MINER_TILE_SIZE / 2 + verticalOffset;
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

  drawMiner(ctx, playerX, playerY, MINER_TILE_SIZE, time, motion, game.status);

  const vignette = ctx.createRadialGradient(BOARD_WIDTH / 2, BOARD_HEIGHT / 2, BOARD_HEIGHT * 0.2, BOARD_WIDTH / 2, BOARD_HEIGHT / 2, BOARD_WIDTH * 0.65);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(2,7,17,.36)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
}

function formatNumber(value: number) {
  return Math.round(value).toLocaleString();
}

function statLabel(value: number) {
  return String(Math.round(value)).padStart(2, '0');
}

export function MinerPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<MinerState>(null);
  const previousGameRef = useRef<MinerState>(null);
  const motionRef = useRef<MotionState>({ fromX: MINER_START_X, fromY: 0, toX: MINER_START_X, toY: 0, at: 0, actionAt: 0, action: null, facing: 1 });
  const [game, setGame] = useState<MinerState>(() => createMinerState());
  const [best, setBest] = useState<BestRun>(() => readBestRun());

  const depth = game.y * 10;
  const depthProgress = Math.min(100, (depth / (MINER_TARGET_DEPTH * 10)) * 100);
  const zone = getMinerZone(game.y);
  const xpProgress = Math.min(100, (game.xp / (game.level * 100)) * 100);

  const dispatchMove = useCallback((dx: number, dy: number) => {
    setGame((current) => moveMiner(current, dx, dy));
  }, []);

  const startOrResume = useCallback(() => {
    setGame((current) => current.status === 'ready' || current.status === 'paused'
      ? { ...current, status: 'playing', message: current.status === 'ready' ? 'Drop sequence confirmed. Keep your oxygen above zero.' : 'Systems online. Back to the excavation.' }
      : current);
  }, []);

  const restart = useCallback(() => {
    const next = createMinerState();
    previousGameRef.current = null;
    motionRef.current = { fromX: next.x, fromY: next.y, toX: next.x, toY: next.y, at: performance.now(), actionAt: 0, action: null, facing: 1 };
    setGame(next);
  }, []);

  const pause = useCallback(() => {
    setGame((current) => current.status === 'playing'
      ? { ...current, status: 'paused', message: 'Expedition suspended. All systems are safe.' }
      : current.status === 'paused'
        ? { ...current, status: 'playing', message: 'Systems online. Back to the excavation.' }
        : current);
  }, []);

  const blast = useCallback(() => setGame((current) => useMinerDynamite(current)), []);

  useEffect(() => {
    const previous = previousGameRef.current;
    gameRef.current = game;
    if (previous) {
      const now = performance.now();
      if (previous.x !== game.x || previous.y !== game.y) {
        motionRef.current = {
          ...motionRef.current,
          fromX: previous.x,
          fromY: previous.y,
          toX: game.x,
          toY: game.y,
          at: now,
          facing: game.x < previous.x ? -1 : game.x > previous.x ? 1 : motionRef.current.facing,
        };
      }
      if (previous.mined !== game.mined || previous.hits !== game.hits) {
        // Play the pickaxe swing on every impact, including the first hit on reinforced stone.
        motionRef.current = { ...motionRef.current, actionAt: now, action: 'mine' };
      }
      if (previous.health > game.health) {
        motionRef.current = { ...motionRef.current, actionAt: now, action: 'hurt' };
      }
      if (previous.dynamite !== game.dynamite) {
        motionRef.current = { ...motionRef.current, actionAt: now, action: 'blast' };
      }
    } else {
      motionRef.current = { fromX: game.x, fromY: game.y, toX: game.x, toY: game.y, at: performance.now(), actionAt: 0, action: null, facing: 1 };
    }
    previousGameRef.current = game;
  }, [game]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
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
      } else if (key === 'e') {
        blast();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [blast, dispatchMove, pause, startOrResume]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !ctx) return undefined;

    const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = BOARD_WIDTH * pixelRatio;
    canvas.height = BOARD_HEIGHT * pixelRatio;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.imageSmoothingEnabled = true;

    let frame = 0;
    let lastPaint = 0;
    let lastRenderedGame: MinerState | null = null;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animate = (time: number) => {
      const activeGame = gameRef.current;
      const shouldPaint = reduceMotion
        ? activeGame !== lastRenderedGame
        : time - lastPaint > 30;
      if (shouldPaint && activeGame) {
        drawMinerScene(ctx, activeGame, time, motionRef.current);
        lastRenderedGame = activeGame;
        lastPaint = time;
      }
      frame = window.requestAnimationFrame(animate);
    };
    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
  }, []);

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
    ? 'Core recovered'
    : game.status === 'over'
      ? 'Expedition complete'
      : game.status === 'paused'
        ? 'Systems on standby'
        : 'Ready to descend?';

  return (
    <section className="route-view miner-page" aria-label="Miner game">
      <header className="miner-hero">
        <div className="miner-hero-copy">
          <span className="miner-eyebrow"><i /> HOLLlD EXPLORATION DIVISION <b>·</b> SEASON 2026</span>
          <h1>THE <span>DEEP</span> RUN</h1>
          <p>Descend into a living world. Read the geology, upgrade your drill, and extract what has never seen daylight.</p>
          <div className="miner-hero-tags"><span>✦ ROGUELITE MINING</span><span>◈ PROCEDURAL GEOLOGY</span><span>⌁ LIVE EXPEDITION</span></div>
        </div>
        <div className="miner-mission-card">
          <div className="miner-mission-orb"><span>✧</span></div>
          <div className="miner-mission-copy"><small>PRIMARY SIGNAL</small><strong>THE ANCIENT CORE</strong><span>550 METRES BELOW</span></div>
          <div className="miner-mission-ping"><i /></div>
        </div>
      </header>

      <section className="miner-hud" aria-live="polite">
        <div className="miner-stat miner-stat--depth"><span><i className="miner-stat-icon">⌖</i> DEPTH REACHED</span><strong>{formatNumber(depth)}<small>m</small></strong><em>{zone.name}</em></div>
        <div className="miner-stat miner-stat--score"><span><i className="miner-stat-icon">✧</i> EXTRACTION VALUE</span><strong>{formatNumber(game.score)}</strong><em>{game.combo >= 2 ? `${game.combo}× mineral streak active` : 'Keep the haul coming'}</em></div>
        <div className={`miner-stat miner-stat--oxygen ${game.oxygen < 30 ? 'is-critical' : ''}`}>
          <span><i className="miner-stat-icon">◉</i> OXYGEN RESERVE</span>
          <strong>{statLabel(game.oxygen)}<small>%</small></strong>
          <i className="miner-meter"><b style={{ width: `${game.oxygen}%` }} /></i>
          <em>{game.oxygen < 30 ? 'Critical · find an air capsule' : 'Life-support nominal'}</em>
        </div>
        <div className="miner-stat miner-stat--health">
          <span><i className="miner-stat-icon">♡</i> SUIT INTEGRITY</span>
          <strong>{'◆'.repeat(game.health)}<small>{'◇'.repeat(3 - game.health)}</small></strong>
          <em>{game.health}/3 protection cells</em>
        </div>
      </section>

      <div className="miner-progress-wrap">
        <div className="miner-progress-copy"><span>DESCENT TELEMETRY <b>·</b> {zone.subtitle}</span><strong>{formatNumber(depth)} <small>/ 550 m</small></strong></div>
        <div className="miner-progress-track"><i style={{ width: `${depthProgress}%` }} /><b style={{ left: `${depthProgress}%` }} /></div>
        <div className="miner-progress-labels"><span>SURFACE</span><span>CORE SIGNAL</span></div>
      </div>

      <div className="miner-layout">
        <section className="miner-board-panel">
          <div className="miner-board-topline">
            <div className="miner-board-live"><i /><span>EXCAVATION FEED</span><b>LIVE</b></div>
            <div className="miner-board-location"><span>{zone.name}</span><small className="miner-board-grid-size">21 BLOCKS WIDE</small><b>SECTOR {String(Math.floor(depth / 100) + 1).padStart(2, '0')}</b></div>
          </div>
          <div className="miner-canvas-wrap">
            <canvas
              ref={canvasRef}
              className="miner-canvas"
              width={BOARD_WIDTH}
              height={BOARD_HEIGHT}
              aria-label="Animated underground excavation. Use the arrow keys or WASD to move and mine."
              role="img"
            />
            <div className="miner-board-corner miner-board-corner--tl">DEPTH // {formatNumber(depth)}M · 21-BLOCK GRID</div>
            <div className="miner-board-corner miner-board-corner--tr">GEO-SCAN <i /></div>
            {game.status !== 'playing' ? (
              <div className={`miner-overlay miner-overlay--${game.status}`}>
                <div className="miner-overlay-card">
                  <div className="miner-overlay-emblem"><span>{game.status === 'won' ? '✧' : game.status === 'over' ? '◈' : '⛏'}</span></div>
                  <small>{game.status === 'won' ? 'MISSION ACCOMPLISHED' : game.status === 'over' ? 'EXPEDITION REPORT' : game.status === 'paused' ? 'SYSTEMS PAUSED' : 'READY FOR DESCENT'}</small>
                  <h2>{overlayTitle}</h2>
                  <p>{game.status === 'won'
                    ? `The core is secured. ${formatNumber(game.score)} extraction points recorded.`
                    : game.status === 'over'
                      ? `You reached ${formatNumber(depth)} metres and recovered ${formatNumber(game.score)} points.`
                      : game.status === 'paused'
                        ? 'Your equipment is secure. Resume the expedition when ready.'
                        : 'A signal is pulsing 550 metres below. Your drill is charged. The rest is up to you.'}</p>
                  {game.status === 'ready' ? <button type="button" className="miner-primary-button" onClick={startOrResume}>INITIALISE EXPEDITION <span>↘</span></button> : null}
                  {game.status === 'paused' ? <button type="button" className="miner-primary-button" onClick={startOrResume}>RESUME DESCENT <span>↗</span></button> : null}
                  {game.status === 'over' || game.status === 'won' ? <button type="button" className="miner-primary-button" onClick={restart}>START NEW RUN <span>↻</span></button> : null}
                </div>
              </div>
            ) : null}
          </div>
          <div className="miner-board-footer">
            <div className="miner-message-pulse"><i /><span>{game.message}</span></div>
            <span className="miner-best-inline">PERSONAL BEST <b>{formatNumber(best.depth)}M</b></span>
          </div>
        </section>

        <aside className="miner-side-panel">
          <section className="miner-control-card miner-pilot-card">
            <header><span><b>01</b> PILOT CONTROL</span><small>INPUT READY</small></header>
            <div className="miner-pilot-layout">
              <div className="miner-dpad" aria-label="Mining movement controls">
                <button type="button" className="miner-dpad-up" onClick={() => dispatchMove(0, -1)} aria-label="Dig up">↑</button>
                <button type="button" className="miner-dpad-left" onClick={() => dispatchMove(-1, 0)} aria-label="Dig left">←</button>
                <button type="button" className="miner-dpad-down" onClick={() => dispatchMove(0, 1)} aria-label="Dig down">↓</button>
                <button type="button" className="miner-dpad-right" onClick={() => dispatchMove(1, 0)} aria-label="Dig right">→</button>
              </div>
              <div className="miner-key-guide"><span><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></span><small>OR ARROW KEYS</small><small className="miner-key-alt"><kbd>E</kbd> BLAST</small></div>
            </div>
            <div className="miner-control-actions">
              <button type="button" onClick={pause} disabled={game.status === 'ready' || game.status === 'over' || game.status === 'won'}>{game.status === 'paused' ? 'RESUME' : 'PAUSE'} <span>Ⅱ</span></button>
              <button type="button" onClick={restart}>NEW RUN <span>↻</span></button>
            </div>
          </section>

          <section className="miner-control-card miner-tools-card">
            <header><span><b>02</b> FIELD EQUIPMENT</span><small>TACTICAL</small></header>
            <button type="button" className="miner-dynamite-button" onClick={blast} disabled={game.status !== 'playing' || game.dynamite <= 0}>
              <span className="miner-dynamite-icon" aria-hidden="true">✹</span>
              <span><strong>SEISMIC CHARGE</strong><small>Clear a 3 × 3 extraction zone</small></span>
              <b>×{game.dynamite}</b>
            </button>
            <p className="miner-tool-note">A controlled blast clears nearby rock and exposes hidden deposits. Charges are limited.</p>
          </section>

          <section className="miner-control-card miner-upgrade-card">
            <header><span className="miner-upgrade-title"><b>03</b><img src="/images/miner/pickaxe-icon.png" alt="" /> DRILL PROGRESSION</span><small>LVL {String(game.level).padStart(2, '0')}</small></header>
            <div className="miner-upgrade-head"><span>MK-{Math.min(9, game.level).toString().padStart(2, '0')} EXCAVATOR</span><strong>{formatNumber(game.xp)} <small>XP</small></strong></div>
            <div className="miner-xp-track"><i style={{ width: `${xpProgress}%` }} /></div>
            <p>Every extraction earns experience. Higher drill levels break reinforced material faster.</p>
          </section>

          <section className="miner-control-card miner-haul-card">
            <header><span><b>04</b> LIVE MANIFEST</span><small>{game.mined} RECOVERED</small></header>
            <div className="miner-haul-grid">
              <HaulItem color="#9ba8b5" label="Coal" count={game.inventory.coal} icon="⬡" />
              <HaulItem color="#e9a16f" label="Copper" count={game.inventory.copper} icon="◈" />
              <HaulItem color="#d9e8f4" label="Silver" count={game.inventory.silver} icon="✧" />
              <HaulItem color="#ffdb75" label="Gold" count={game.inventory.gold} icon="✦" />
              <HaulItem color="#ff759e" label="Ruby" count={game.inventory.ruby} icon="◆" />
              <HaulItem color="#63e6b1" label="Emerald" count={game.inventory.emerald} icon="◆" />
              <HaulItem color="#bd9bff" label="Amethyst" count={game.inventory.amethyst} icon="◆" />
              <HaulItem color="#7acbff" label="Sapphire" count={game.inventory.sapphire} icon="◆" />
              <HaulItem color="#c3ee67" label="Uranium" count={game.inventory.uranium} icon="☢" />
              <HaulItem color="#a8f4ff" label="Crystal" count={game.inventory.crystal} icon="✧" />
            </div>
          </section>

          <section className="miner-record-card">
            <div><span>BEST EXPEDITION</span><small>LOCAL RECORD</small></div>
            <strong>{formatNumber(best.depth)}<small>m</small></strong>
            <div className="miner-record-score"><b>{formatNumber(best.score)}</b><span>total score</span></div>
          </section>
        </aside>
      </div>
      <footer className="miner-footer-note"><span>◈ PROCEDURAL WORLD / SEED {game.seed.toString(16).toUpperCase()}</span><span>LOCAL SAVE ONLY · WALLET AND TOKEN BALANCES ARE NOT AFFECTED</span></footer>
    </section>
  );
}

function HaulItem({ color, label, count, icon }: { color: string; label: string; count: number; icon: string }) {
  return (
    <div className="miner-haul-item">
      <i style={{ color, borderColor: `${color}66` }}>{icon}</i>
      <span>{label}</span>
      <strong>{count}</strong>
    </div>
  );
}
