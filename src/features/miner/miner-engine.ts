export const MINER_GRID_WIDTH = 25;
export const MINER_VIEW_ROWS = 15;
export const MINER_TILE_SIZE = 40;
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
  | 'amethyst'
  | 'sapphire'
  | 'uranium'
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
export type MinerInventory = Record<
  'coal' | 'copper' | 'silver' | 'gold' | 'ruby' | 'emerald' | 'amethyst' | 'sapphire' | 'uranium' | 'crystal',
  number
>;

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
  xp: number;
  level: number;
  combo: number;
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
  amethyst: 150,
  sapphire: 185,
  uranium: 220,
  crystal: 260,
  airTank: 5,
  medkit: 5,
  relic: 1_000,
};

const INVENTORY_TYPES = new Set<MinerTileType>([
  'coal', 'copper', 'silver', 'gold', 'ruby', 'emerald', 'amethyst', 'sapphire', 'uranium', 'crystal',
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

export function getMinerZone(y: number): { name: string; subtitle: string; accent: string } {
  if (y < 7) return { name: 'Verdant crust', subtitle: 'THE SURFACE', accent: '#a4e56f' };
  if (y < 17) return { name: 'Ironwood strata', subtitle: 'SEDIMENT LAYER', accent: '#e4a46f' };
  if (y < 29) return { name: 'Obsidian belt', subtitle: 'PRESSURE ZONE', accent: '#9b9cff' };
  if (y < 43) return { name: 'Magma veins', subtitle: 'THERMAL FRONT', accent: '#ff925e' };
  if (y < MINER_TARGET_DEPTH) return { name: 'Luminous hollow', subtitle: 'CRYSTAL CAVERN', accent: '#72e6e2' };
  return { name: 'The ancient core', subtitle: 'MISSION TARGET', accent: '#f5d477' };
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
  const emeraldEnd = 0.985 - depth * 0.002;
  const amethystEnd = 0.989 - depth * 0.001;
  const sapphireEnd = 0.992 - depth * 0.0005;
  const uraniumEnd = 0.994;
  const crystalEnd = 0.996;
  const airEnd = 0.998;

  if (roll < dirtEnd) return { type: 'dirt', hardness: 1 };
  if (roll < stoneEnd) return { type: 'stone', hardness: 2 };
  if (roll < coalEnd) return { type: 'coal', hardness: 1 };
  if (roll < copperEnd) return { type: 'copper', hardness: 1 };
  if (roll < silverEnd) return { type: 'silver', hardness: 2 };
  if (roll < goldEnd) return { type: 'gold', hardness: 2 };
  if (roll < rubyEnd) return { type: 'ruby', hardness: 2 };
  if (roll < emeraldEnd) return { type: 'emerald', hardness: 2 };
  if (roll < amethystEnd) return { type: 'amethyst', hardness: 2 };
  if (roll < sapphireEnd) return { type: 'sapphire', hardness: 2 };
  if (roll < uraniumEnd) return { type: 'uranium', hardness: 2 };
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
    xp: 0,
    level: 1,
    combo: 0,
    inventory: {
      coal: 0,
      copper: 0,
      silver: 0,
      gold: 0,
      ruby: 0,
      emerald: 0,
      amethyst: 0,
      sapphire: 0,
      uranium: 0,
      crystal: 0,
    },
    status: 'ready',
    message: 'Your drill is calibrated. The signal is coming from 550 metres below.',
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
      : 'Emergency reserve engaged. One heart was consumed.',
  };
}

function collectTile(state: MinerState, tile: MinerTile): MinerState {
  const inventory = { ...state.inventory };
  const isOre = INVENTORY_TYPES.has(tile.type);
  if (isOre) {
    const type = tile.type as keyof MinerInventory;
    inventory[type] += 1;
  }

  let oxygen = state.oxygen;
  let health = state.health;
  let message = `Recovered ${tile.type.toLowerCase()}.`;
  let combo = isOre ? state.combo + 1 : 0;

  if (tile.type === 'airTank') {
    oxygen = Math.min(100, oxygen + 38);
    message = 'Oxygen capsule recovered · reserve replenished.';
  } else if (tile.type === 'medkit') {
    health = Math.min(3, health + 1);
    message = 'Medical kit recovered · integrity restored.';
  } else if (tile.type === 'lava') {
    health = Math.max(0, health - 1);
    combo = 0;
    message = 'Thermal breach · suit integrity reduced.';
  } else if (tile.type === 'relic') {
    message = 'The ancient core is secured. Expedition complete!';
  } else if (isOre && combo >= 2) {
    message = `${tile.type.toUpperCase()} recovered · ${combo}× extraction streak.`;
  }

  const multiplier = 1 + Math.min(2, Math.floor(combo / 3) * 0.25);
  const baseValue = TILE_VALUES[tile.type] ?? 2;
  const xpEarned = Math.max(1, tile.hardness * 7 + (isOre ? Math.ceil(baseValue / 18) : 0));
  let xp = state.xp + xpEarned;
  let level = state.level;
  while (xp >= level * 100) {
    xp -= level * 100;
    level += 1;
  }

  if (level > state.level) message = `DRILL UPGRADE · level ${level} unlocked.`;

  return {
    ...state,
    inventory,
    oxygen,
    health,
    combo,
    xp,
    level,
    score: state.score + Math.round(baseValue * multiplier),
    mined: state.mined + 1,
    status: tile.type === 'relic' ? 'won' : health === 0 ? 'over' : state.status,
    message,
  };
}

function moveInto(state: MinerState, x: number, y: number): MinerState {
  const next = { ...state, x, y };
  if (next.y >= MINER_TARGET_DEPTH && getMinerTileAt(next, next.x, next.y)?.type === 'relic') {
    return { ...next, message: 'Ancient core detected. Drill through the final shell.' };
  }
  return next;
}

export function moveMiner(state: MinerState, dx: number, dy: number): MinerState {
  if (state.status !== 'playing') return state;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return state;

  const targetX = state.x + dx;
  const targetY = state.y + dy;
  if (targetX < 0 || targetX >= MINER_GRID_WIDTH || targetY < 0) {
    return { ...state, message: 'Excavation boundary reached.' };
  }

  const tile = getMinerTileAt(state, targetX, targetY);
  if (!tile) {
    const oxygenSpent = consumeOxygen(state, 0.45);
    return oxygenSpent.status === 'over' ? oxygenSpent : moveInto(oxygenSpent, targetX, targetY);
  }
  if (tile.type === 'grass') {
    return { ...state, message: 'Surface shield detected. Continue below.' };
  }

  const key = minerTileKey(targetX, targetY);
  const hitCount = (state.hits[key] ?? 0) + 1;
  const oxygenSpent = consumeOxygen(state, 1.4);
  if (oxygenSpent.status === 'over') return oxygenSpent;

  const effectiveHardness = Math.max(1, tile.hardness - Math.floor((state.level - 1) / 3));
  if (hitCount < effectiveHardness) {
    return {
      ...oxygenSpent,
      hits: { ...oxygenSpent.hits, [key]: hitCount },
      message: tile.type === 'relic' ? 'Ancient core detected · stabilising outer shell.' : 'Impact registered · fracture spreading.',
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
    message: 'Shockwave deployed · nearby material cleared.',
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
    : { ...oxygenSpent, message: 'Shockwave deployed · 3 × 3 extraction zone cleared.' };
}
