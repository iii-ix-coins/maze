import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const read = (file) => {
  const target = path.join(root, file);
  if (!fs.existsSync(target)) { errors.push(`Missing required file: ${file}`); return ''; }
  return fs.readFileSync(target, 'utf8');
};
const routes = JSON.parse(read('shared/site-routes.json'));
const routeIds = routes.routes.map((route) => route.id);
for (const id of ['home','explore','miner','notifications','profile']) {
  if (!routeIds.includes(id)) errors.push(`The shared route manifest is missing ${id}`);
}
if (routeIds.includes('maze')) errors.push('The retired Maze route is still registered');
const miner = read('src/features/miner/MinerPage.tsx');
const guestMiner = read('src/features/miner/GuestMinerWorld.tsx');
const guestMinerCss = read('src/features/miner/guest-miner-world.css');
const guestDrill = read('src/features/miner/guest-miner-drill.ts');
const engine = read('src/features/miner/miner-engine.ts');
const home = read('src/features/home/HomePage.tsx');
const explore = read('src/features/explore/ExplorePage.tsx');
const router = read('src/app/router.tsx');
const routePolicy = read('src/app/routes.ts');
if (!routePolicy.includes("GUEST_DEFAULT_ROUTE_ID = 'miner'")) errors.push('Guests must land on the Miner world');
const loaders = read('src/app/route-loaders.ts');
const nav = read('src/components/navigation/SiteNavigation.tsx');
const chrome = read('src/components/layout/SiteChromeHosts.tsx');
const siteCss = read('src/styles/site.css');
const guestWorldAssets = [
  'dark-sky.png', 'light-sky.png', 'soft-soil.png',
  'hard-soil.png', 'soft-rock.png', 'hard-rock.png',
  'connect-wallet.png', 'up-arrow.png', 'right-arrow.png', 'down-arrow.png', 'left-arrow.png',
];
for (const asset of guestWorldAssets) {
  if (!fs.existsSync(path.join(root, 'public/images/world', asset))) {
    errors.push(`Guest Miner world asset is missing: public/images/world/${asset}`);
  }
}
if (guestMiner.includes('drill-vehicle-atlas.png') || guestMiner.includes('GUEST_DRILL_ATLAS') || guestMiner.includes('miner-pickaxe-renderer')) errors.push('Guest Miner must not use the retired drill atlas or pickaxe rendering system');
if (fs.existsSync(path.join(root, 'public/images/world/drill-vehicle-atlas.png'))) errors.push('Retired drill vehicle atlas asset must be removed');
for (const sprite of ['move-up.svg','move-left.svg','move-right.svg','move-down.svg','blow-up.svg','blow-left.svg','blow-right.svg','blow-down.svg']) {
  const spritePath = path.join(root, 'public/images/miner', sprite);
  if (!fs.existsSync(spritePath)) errors.push(`Guest Miner directional drill sprite is missing: public/images/miner/${sprite}`);
  else {
    const svg = fs.readFileSync(spritePath, 'utf8');
    if (!svg.includes('<svg') || !svg.includes('viewBox=') || /<image\b/i.test(svg)) {
      errors.push(`Guest Miner drill sprite must be a self-contained vector SVG: public/images/miner/${sprite}`);
    }
  }
}
if (!fs.existsSync(path.join(root, 'public/images/miner/2d-draill.svg'))) errors.push('The editable master drill design 2d-draill.svg is missing');
if (!guestDrill.includes('/images/miner/${key}.svg') || !guestMiner.includes('getGuestDrillSpriteKey')) errors.push('Guest Miner must load its eight authored directional move/blow SVGs');
if (!guestDrill.includes('getGuestDrillScreenPlacement') || !guestMiner.includes('guest-miner-drill-sprite') || !guestMiner.includes('renderDrillFrameRef.current?.(performance.now())')) errors.push('Guest Miner SVG sprites must render in stage-space at final screen dimensions');
if (guestMiner.includes('ctx.drawImage(sprite')) errors.push('Guest Miner must not rasterize drill SVGs into the zoomed world canvas');
if (!guestDrill.includes('GUEST_DRILL_CHASSIS_TILE_RATIO = 0.5') || !guestDrill.includes('GUEST_DRILL_CHASSIS_FLOOR_SOURCE_Y') || !guestMiner.includes('getGuestDrillSpriteLayout')) errors.push('Guest Miner drill SVGs must use a fixed 50% chassis width and grounded track baseline');
if (guestMiner.includes('Math.sin(time / 1100)') || guestDrill.includes("mode: 'idle'")) errors.push('Guest Miner drill must not animate while idle');
if (!guestMiner.includes('getGuestDrillGroundedAnchorY(y, tileSize, floorOffsetY)')) errors.push('Guest Miner drill must rest with its track baseline on the occupied tile floor');
for (const sprite of ['move-up.png','move-left.png','move-right.png','move-down.png','blow-up.png','blow-left.png','blow-right.png','blow-down.png']) {
  if (fs.existsSync(path.join(root, 'public/images/miner', sprite))) errors.push(`Legacy raster drill sprite must be removed: public/images/miner/${sprite}`);
}
if (guestMiner.includes('grass-soil-1.png')) errors.push('Guest Miner must start directly on the soil layer without grass surface');
for (const legacyAsset of ['dark-sky-1.png', 'light-sky-1.png', 'soft-soil-1.png', 'hard-soil-1.png', 'soft-rock-1.png', 'hard-rock-1.png']) {
  if (guestMiner.includes(legacyAsset)) errors.push(`Guest Miner still references a legacy multi-variant asset: ${legacyAsset}`);
}

for (const [label, source, tokens] of [
  ['Miner page', miner, ['<canvas','useMinerDynamite','miner-hud','miner-control-card','GuestMinerWorld']],
  ['Guest Miner world', guestMiner + guestMinerCss, ['light-sky.png','dark-sky.png','soft-soil.png','hard-soil.png','soft-rock.png','hard-rock.png','getGuestDrillSpriteKey','connect-wallet.png','up-arrow.png','WalletConnectButton']],
  ['Guest Miner styles', guestMinerCss, ['inset: 0','width: 96px','height: 96px','background: transparent','opacity: .6','margin: 0','padding: 0','border: 0','guest-miner-effects-canvas','guest-miner-drill-sprite','image-rendering: auto']],
  ['Guest Miner camera gestures', guestMiner, ['WORLD_COLUMNS = 27','MIN_VISIBLE_COLUMNS = 21','MAX_VISIBLE_COLUMNS = 3','INITIAL_VISIBLE_COLUMNS = 7','WheelEvent','onPointerDown','onPointerMove','onPointerUp',"kind: 'pinch'"]],
  ['Miner engine', engine, ['MINER_TARGET_DEPTH','moveMiner','useMinerDynamite','oxygen','inventory']],
  ['Home page', home, ['ENTER THE MINE','/miner','hollld-miner-best:v1']],
  ['Explore page', explore, ['Mineral','explore-strata','mineral']],
  ['Router', router, ['miner: MinerPage','loadMinerPage']],
  ['Route loader', loaders, ['loadMinerPage','MinerPage']],
  ['Navigation', nav, ['miner','nav-miner.svg']],
  ['Site chrome', chrome, ['<SiteNavigation />','<CoinBalance />','site-dock-host']],
]) {
  for (const token of tokens) if (!source.includes(token)) errors.push(`${label} is missing expected integration token: ${token}`);
}
if (!siteCss.includes('repeat(5, minmax(0, 1fr))')) errors.push('The shared navigation dock must use five route columns');
if (!read('public/css/images/nav/nav-miner.svg').includes('<svg')) errors.push('The Miner navigation icon is missing or invalid');
const app = read('src/app/App.tsx');
if (/waitForMazeEngine|isMazePage|MazeFrame/.test(app + router + loaders)) errors.push('Retired Maze route boot integration remains in the active router');
const forbidden = ['src/features/maze','shared/maze','engines/maze-server','tests/maze','public/maze-assets','legacy/maze.html'];
for (const pathName of forbidden) if (fs.existsSync(path.join(root,pathName))) errors.push(`Retired Maze source directory/file still exists: ${pathName}`);
if (errors.length) {
  console.error('[layout] FAILED');
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}
console.log('[layout] OK: shared site frame, five-route navigation and Miner game integration are present; legacy Maze code is absent.');
