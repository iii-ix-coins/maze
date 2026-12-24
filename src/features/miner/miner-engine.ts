export const MINER_GRID_WIDTH = 25;
export const MINER_VIEW_ROWS = 18;
export const MINER_TILE_SIZE = 28;
export const MINER_TARGET_DEPTH = 55;

export type MinerTileType =
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'coal'
  | 'copper'
  | 'silver'
  | 'gold'
  | 'ruby'
  | 'emerald'
  | 'crystal'
  | 'airTank'
  | 'medkit'
  | 'lava'
  | 'relic';

export type MinerTile = {
  type: MinerTileType;
  hardness: number;
};

export type MinerStatus = 'ready' | 'playing' | 'paused' | 'over' | 'won';
export type MinerInventory = Record<'coal' | 'copper' | 'silver' | 'gold' | 'ruby' | 'emerald' | 'crystal', number>;

export type MinerState = {
  seed: number;
  x: number;
  y: number;
  tiles: Record<string, MinerTile | null>;
  hits: Record<string, number>;
  score: number;
  oxygen: number;
  health: number;
  dynamite: number;
  mined: number;
  inventory: MinerInventory;
  status: MinerStatus;
  message: string;
};

const CENTER_X = Math.floor(MINER_GRID_WIDTH / 2);
const TILE_VALUES: Partial<Record<MinerTileType, number>> = {
  coal: 8,
  copper: 14,
  silver: 22,
  gold: 40,
  ruby: 90,
  emerald: 120,
  crystal: 180,
  airTank: 5,
  medkit: 5,
  relic: 1_000,
};

const INVENTORY_TYPES = new Set<MinerTileType>([
  'coal', 'copper', 'silver', 'gold', 'ruby', 'emerald', 'crystal',
]);

export function minerTileKey(x: number, y: number): string {
  return `${x}:${y}`;
}

function seededRandom(x: number, y: number, seed: number): number {
  let value = Math.imul(x + 97, 73_856_093)
    ^ Math.imul(y + 193, 19_349_663)
    ^ Math.imul(seed | 0, 83_492_791);
  value = Math.imul(value ^ (value >>> 13), 1_274_126_177);
  value ^= value >>> 16;
  return (value >>> 0) / 4_294_967_295;
}

export function generateMinerTile(x: number, y: number, seed: number): MinerTile | null {
  if (y < 0 || x < 0 || x >= MINER_GRID_WIDTH) return null;

  if (y === 0) {
    return Math.abs(x - CENTER_X) <= 1 ? null : { type: 'grass', hardness: 99 };
  }

  if (y === MINER_TARGET_DEPTH && x === CENTER_X) {
    return { type: 'relic', hardness: 3 };
  }

  const roll = seededRandom(x, y, seed);
  const depth = Math.min(1, y / 48);
  const dirtEnd = 0.49 - depth * 0.12;
  const stoneEnd = 0.70 - depth * 0.04;
  const coalEnd = 0.80 - depth * 0.025;
  const copperEnd = 0.875 - depth * 0.025;
  const silverEnd = 0.925 - depth * 0.012;
  const goldEnd = 0.958 - depth * 0.008;
  const rubyEnd = 0.975 - depth * 0.003;
  const emeraldEnd = 0.987 - depth * 0.002;
  const crystalEnd = 0.993;
  const airEnd = 0.997;

  if (roll < dirtEnd) return { type: 'dirt', hardness: 1 };
  if (roll < stoneEnd) return { type: 'stone', hardness: 2 };
  if (roll < coalEnd) return { type: 'coal', hardness: 1 };
  if (roll < copperEnd) return { type: 'copper', hardness: 1 };
  if (roll < silverEnd) return { type: 'silver', hardness: 2 };
  if (roll < goldEnd) return { type: 'gold', hardness: 2 };
  if (roll < rubyEnd) return { type: 'ruby', hardness: 2 };
  if (roll < emeraldEnd) return { type: 'emerald', hardness: 2 };
  if (roll < crystalEnd) return { type: 'crystal', hardness: 2 };
  if (roll < airEnd) return { type: 'airTank', hardness: 1 };
  if (roll < 0.999) return { type: 'medkit', hardness: 1 };
  return { type: 'lava', hardness: 1 };
}

export function getMinerTileAt(state: Pick<MinerState, 'seed' | 'tiles'>, x: number, y: number): MinerTile | null {
  const key = minerTileKey(x, y);
  if (Object.prototype.hasOwnProperty.call(state.tiles, key)) return state.tiles[key];
  return generateMinerTile(x, y, state.seed);
}

export function createMinerState(seed = Date.now()): MinerState {
  return {
    seed: seed >>> 0,
    x: CENTER_X,
    y: 0,
    tiles: {},
    hits: {},
    score: 0,
    oxygen: 100,
    health: 3,
    dynamite: 3,
    mined: 0,
    inventory: {
      coal: 0,
      copper: 0,
      silver: 0,
      gold: 0,
      ruby: 0,
      emerald: 0,
      crystal: 0,
    },
    status: 'ready',
    message: 'Your drill is ready. Find the ancient core at 550 metres.',
  };
}

function consumeOxygen(state: MinerState, amount: number): MinerState {
  const nextOxygen = state.oxygen - amount;
  if (nextOxygen > 0) return { ...state, oxygen: nextOxygen };

  const nextHealth = Math.max(0, state.health - 1);
  return {
    ...state,
    oxygen: 100,
    health: nextHealth,
    status: nextHealth === 0 ? 'over' : state.status,
    message: nextHealth === 0
      ? 'Oxygen depleted. The expedition is over.'
      : 'Emergency oxygen used. You lost one heart.',
  };
}

function collectTile(state: MinerState, tile: MinerTile): MinerState {
  const inventory = { ...state.inventory };
  if (INVENTORY_TYPES.has(tile.type)) {
    const type = tile.type as keyof MinerInventory;
    inventory[type] += 1;
  }

  let oxygen = state.oxygen;
  let health = state.health;
  let message = `Mined ${tile.type.toLowerCase()}.`;
  if (tile.type === 'airTank') {
    oxygen = Math.min(100, oxygen + 38);
    message = 'Oxygen canister collected. Air restored.';
  } else if (tile.type === 'medkit') {
    health = Math.min(3, health + 1);
    message = 'First-aid kit collected. One heart restored.';
  } else if (tile.type === 'lava') {
    health = Math.max(0, health - 1);
    message = 'Hot magma! You took damage.';
  } else if (tile.type === 'relic') {
    message = 'The ancient core is yours. Expedition complete!';
  } else if (tile.type === 'ruby' || tile.type === 'emerald' || tile.type === 'crystal') {
    message = `Rare find! ${tile.type.toUpperCase()} added to your haul.`;
  }

  return {
    ...state,
    inventory,
    oxygen,
    health,
    score: state.score + (TILE_VALUES[tile.type] ?? 2),
    mined: state.mined + 1,
    status: tile.type === 'relic' ? 'won' : health === 0 ? 'over' : state.status,
    message,
  };
}

function moveInto(state: MinerState, x: number, y: number): MinerState {
  const next = { ...state, x, y };
  if (next.y >= MINER_TARGET_DEPTH && getMinerTileAt(next, next.x, next.y)?.type === 'relic') {
    return { ...next, message: 'The ancient core is right here. Mine it to finish the expedition.' };
  }
  return next;
}

export function moveMiner(state: MinerState, dx: number, dy: number): MinerState {
  if (state.status !== 'playing') return state;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return state;

  const targetX = state.x + dx;
  const targetY = state.y + dy;
  if (targetX < 0 || targetX >= MINER_GRID_WIDTH || targetY < 0) {
    return { ...state, message: 'The edge of the mine is blocked.' };
  }

  const tile = getMinerTileAt(state, targetX, targetY);
  if (!tile) {
    return moveInto(state, targetX, targetY);
  }
  if (tile.type === 'grass') {
    return { ...state, message: 'The surface is solid. Keep digging below.' };
  }

  const key = minerTileKey(targetX, targetY);
  const hitCount = (state.hits[key] ?? 0) + 1;
  const oxygenSpent = consumeOxygen(state, 1.4);
  if (oxygenSpent.status === 'over') return oxygenSpent;

  if (hitCount < tile.hardness) {
    return {
      ...oxygenSpent,
      hits: { ...oxygenSpent.hits, [key]: hitCount },
      message: tile.type === 'relic' ? 'Ancient core detected. Keep striking!' : 'Crack! One more hit.',
    };
  }

  const removed = {
    ...oxygenSpent,
    tiles: { ...oxygenSpent.tiles, [key]: null },
    hits: { ...oxygenSpent.hits },
  };
  delete removed.hits[key];
  const collected = collectTile(removed, tile);
  return moveInto(collected, targetX, targetY);
}

export function useMinerDynamite(state: MinerState): MinerState {
  if (state.status !== 'playing' || state.dynamite <= 0) return state;

  let next: MinerState = {
    ...state,
    dynamite: state.dynamite - 1,
    tiles: { ...state.tiles },
    hits: { ...state.hits },
    message: 'Boom! A 3 × 3 pocket cleared.',
  };

  for (let y = state.y - 1; y <= state.y + 1; y += 1) {
    for (let x = state.x - 1; x <= state.x + 1; x += 1) {
      if (x === state.x && y === state.y) continue;
      const tile = getMinerTileAt(next, x, y);
      if (!tile || tile.type === 'grass') continue;
      const key = minerTileKey(x, y);
      next.tiles[key] = null;
      delete next.hits[key];
      next = collectTile(next, tile);
      if (next.status === 'won' || next.status === 'over') break;
    }
    if (next.status === 'won' || next.status === 'over') break;
  }

  const oxygenSpent = consumeOxygen(next, 5);
  return oxygenSpent.status === 'over'
    ? oxygenSpent
    : { ...oxygenSpent, message: oxygenSpent.message.includes('Oxygen') ? oxygenSpent.message : 'Boom! A 3 × 3 pocket cleared.' };
}
