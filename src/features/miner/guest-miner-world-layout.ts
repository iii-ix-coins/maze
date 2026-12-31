export type GuestMinerTerrainMaterial = 'soil' | 'stone';

/**
 * Stable coordinate hash for the procedural terrain. A tile's material depends
 * only on its world coordinates, never on viewport size, row count, mount time,
 * render order, or browser window dimensions. This keeps the world identical
 * when DevTools/F12 or a device resize changes the visible area.
 */
function hashWorldCell(x: number, y: number): number {
  const safeX = Math.max(0, Math.floor(Number.isFinite(x) ? x : 0));
  const safeY = Math.max(0, Math.floor(Number.isFinite(y) ? y : 0));

  let hash = 0x811c9dc5;
  hash = Math.imul(hash ^ safeX, 0x01000193);
  hash = Math.imul(hash ^ safeY, 0x01000193);
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x846ca68b);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** 90% soil / 10% stone, deterministic for every fixed world coordinate. */
export function getGuestMinerTerrainMaterial(x: number, y: number): GuestMinerTerrainMaterial {
  return hashWorldCell(x, y) / 0x1_0000_0000 < 0.1 ? 'stone' : 'soil';
}

export type GuestMinerTerrainCell = { x: number; y: number; material: GuestMinerTerrainMaterial };

/** Builds a row range without changing the material of any pre-existing cell. */
export function buildGuestMinerTerrainLayout(
  columns: number,
  firstRow: number,
  endRowExclusive: number,
): GuestMinerTerrainCell[] {
  const safeColumns = Math.max(0, Math.floor(Number.isFinite(columns) ? columns : 0));
  const safeFirstRow = Math.max(0, Math.floor(Number.isFinite(firstRow) ? firstRow : 0));
  const safeEndRow = Math.max(safeFirstRow, Math.floor(Number.isFinite(endRowExclusive) ? endRowExclusive : safeFirstRow));
  const cells: GuestMinerTerrainCell[] = [];

  for (let y = safeFirstRow; y < safeEndRow; y += 1) {
    for (let x = 0; x < safeColumns; x += 1) {
      cells.push({ x, y, material: getGuestMinerTerrainMaterial(x, y) });
    }
  }
  return cells;
}
