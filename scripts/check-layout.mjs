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
const apiRoutes = JSON.parse(read('shared/api-routes.json'));
const routeIds = routes.routes.map((route) => route.id);
for (const id of ['home','explore','miner','notifications','profile']) {
  if (!routeIds.includes(id)) errors.push(`The shared route manifest is missing ${id}`);
}
if (routeIds.includes('maze')) errors.push('The retired Maze route is still registered');
const miner = read('src/features/miner/MinerPage.tsx');
const guestMiner = read('src/features/miner/GuestMinerWorld.tsx');
const guestMinerCss = read('src/features/miner/guest-miner-world.css');
const guestMinerLayout = read('src/features/miner/guest-miner-world-layout.ts');
const guestMinerControlsSvg = read('public/images/miner/miner controls/full-controls.svg');
const guestDrill = read('src/features/miner/guest-miner-drill.ts');
const engine = read('src/features/miner/miner-engine.ts');
const home = read('src/features/home/HomePage.tsx');
const explore = read('src/features/explore/ExplorePage.tsx');
const router = read('src/app/router.tsx');
const routePolicy = read('src/app/routes.ts');
if (!routePolicy.includes("GUEST_DEFAULT_ROUTE_ID = 'miner'")) errors.push('Guests must land on the Miner world');
if (apiRoutes.platformClock !== '/api/platform-clock') errors.push('The shared platform world-clock API route is missing');
const platformClockConfig = JSON.parse(read('shared/platform-world-clock.json'));
if (platformClockConfig.realMillisecondsPerGameMinute !== 1_500) errors.push('Platform world clock must advance one game minute every 1.5 real seconds');
if (platformClockConfig.gameStartMinuteOfDay !== 260 || !Number.isFinite(Date.parse(platformClockConfig.epochUtc))) errors.push('Platform world clock must keep a valid immutable UTC epoch and the 4:20 AM baseline');
const platformClockService = read('shared/platform-world-clock.js');
const platformClockHook = read('src/services/time/usePlatformWorldClock.ts');
const loaders = read('src/app/route-loaders.ts');
const nav = read('src/components/navigation/SiteNavigation.tsx');
const chrome = read('src/components/layout/SiteChromeHosts.tsx');
const siteCss = read('src/styles/site.css');
const guestWorldAssets = [
  'soil.svg', 'stone.svg', 'connect-wallet.svg',
  'sun.svg', 'moon.svg', 'sky-colors.svg', 'sky-model.svg',
];
for (const asset of guestWorldAssets) {
  const assetPath = path.join(root, 'public/images/world', asset);
  if (!fs.existsSync(assetPath)) {
    errors.push(`Guest Miner world asset is missing: public/images/world/${asset}`);
  } else {
    const svg = fs.readFileSync(assetPath, 'utf8');
    if (!svg.includes('<svg') || !svg.includes('viewBox=')) {
      errors.push(`Guest Miner world asset is not a valid vector SVG: public/images/world/${asset}`);
    }
  }
}
const minerControlAssets = [
  'full-controls.svg', 'fuel.svg', 'fuel-gauge.svg', 'start-stop-turn-off.svg', 'start-stop-turn-on.svg',
  'light-off.svg', 'light-on.svg', 'find-amber.svg',
  'up-down-track.svg', 'up-down-knob.svg', 'left-right-track.svg', 'left-right-knob.svg',
];
for (const asset of minerControlAssets) {
  const assetPath = path.join(root, 'public/images/miner/miner controls', asset);
  if (!fs.existsSync(assetPath)) {
    errors.push(`Guest Miner control asset is missing: public/images/miner/miner controls/${asset}`);
  } else {
    const svg = fs.readFileSync(assetPath, 'utf8');
    if (!svg.includes('<svg') || !svg.includes('viewBox=')) errors.push(`Guest Miner control asset is not a valid SVG: ${asset}`);
  }
}
const retiredWorldPngs = [
  'dark-sky.png', 'light-sky.png', 'soft-soil.png', 'hard-soil.png',
  'soft-rock.png', 'hard-rock.png', 'connect-wallet.png',
  'up-arrow.png', 'right-arrow.png', 'down-arrow.png', 'left-arrow.png',
];
for (const asset of retiredWorldPngs) {
  if (fs.existsSync(path.join(root, 'public/images/world', asset))) {
    errors.push(`Retired raster world asset must be removed: public/images/world/${asset}`);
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
if (!guestDrill.includes('GUEST_DRILL_CHASSIS_TILE_RATIO = 0.5') || !guestDrill.includes('GUEST_DRILL_SPRITE_FLOOR_SOURCE_Y') || !guestDrill.includes('GUEST_DRILL_SPRITE_ANCHORS') || !guestMiner.includes('getGuestDrillSpriteLayout')) errors.push('Guest Miner drill SVGs must use a fixed 50% chassis width and per-pose grounded track baselines');
if (guestMiner.includes('Math.sin(time / 1100)') || guestDrill.includes("mode: 'idle'")) errors.push('Guest Miner drill must not animate while idle');
if (!guestMiner.includes('getGuestDrillGroundedAnchorY(y, tileSize, spriteLayout.floorOffsetY)')) errors.push('Guest Miner drill must rest with its track baseline on the occupied tile floor');
if (!guestMinerLayout.includes('getGuestMinerTerrainMaterial') || !guestMinerLayout.includes('0.1') || !guestMiner.includes("'/images/world/soil.svg'") || !guestMiner.includes("'/images/world/stone.svg'")) {
  errors.push('Guest Miner underground must use only the 90% soil / 10% stone SVG material mix');
}
if (!guestMiner.includes('!canGuestMinerMoveUp(currentPlayer.y, SKY_ROWS)')) errors.push('Guest Miner must allow returning to the surface while blocking upward travel into the sky');
if (guestMiner.includes('directionY * travel + bob') || guestMiner.includes('getGuestDrillBob(')) errors.push('Guest Miner machine must not use vertical bob or strike travel that can lift it off the ground');
if (!guestMiner.includes('getGuestMinerWorldTime') || !guestMiner.includes('guest-miner-clock') || !guestMiner.includes('usePlatformWorldClock')) errors.push('Guest Miner must use the shared platform clock and independent HUD');
if (!platformClockService.includes('getPlatformWorldClockSnapshot') || !platformClockHook.includes('API_PATHS.platformClock') || !platformClockHook.includes("cache: 'no-store'") || !guestMiner.includes('clockDisplayRef') || !guestMiner.includes('requestAnimationFrame(animateSky)')) errors.push('Platform world time must use a no-cache server clock and animation-frame-based absolute minute boundaries');
if (!guestMiner.includes('backgroundColor: gameTime.skyColor') || guestMiner.includes('gameTime.skyGradient')) errors.push('Guest Miner sky must transition as one flat color with no dark vertical gradient');
if (!guestMiner.includes('CELESTIAL_SIZE = TILE_SIZE * 2') || !guestMiner.includes('gameTime.sunLeft') || !guestMiner.includes('gameTime.moonLeft')) errors.push('Guest Miner sun/moon must use separate continuous 2-by-2 paths across the sky');
const guestClouds = read('src/features/miner/guest-miner-clouds.ts');
if (!guestMiner.includes('guest-miner-cloud-layer') || !guestMiner.includes('cloudSpecs.map') || !guestMiner.includes('requestAnimationFrame(animateSky)')) errors.push('Guest Miner must render continuously animated platform-clock-driven clouds');
if (!guestClouds.includes('accelerationAmplitude') || !guestClouds.includes('left-to-right') || !guestClouds.includes('right-to-left')) errors.push('Guest Miner clouds must vary acceleration and enter from both edges');
for (let cloud = 1; cloud <= 22; cloud += 1) {
  const cloudAsset = path.join(root, 'public/images/world', `Cloud-${cloud}.svg`);
  if (!fs.existsSync(cloudAsset)) errors.push(`Guest Miner cloud asset is missing: public/images/world/Cloud-${cloud}.svg`);
}
if (!guestMiner.includes('INITIAL_FOCUS_COLUMN = Math.floor(INITIAL_VISIBLE_COLUMNS / 2)')) errors.push('Guest Miner must start in the first seven columns, not the world center');
if (!guestMiner.includes('useState(false)') || !guestMiner.includes('engineRunningRef.current') || !guestMiner.includes('onClick={() => setEnginePower(!engineRunning)}')) errors.push('Amber engine must start stopped and be controlled by its rotary Start/Stop switch');
if (!guestMiner.includes('lightsOn') || !guestMiner.includes('drawGuestMinerLightEffects') || !guestMiner.includes('focusAmber')) errors.push('Amber light controls and Find Amber action must be integrated');

const amberAudio = read('src/features/miner/amber-audio-controller.ts');
for (const materialSound of ['soil.ogg', 'stone.ogg', 'soil.mp3', 'stone.mp3']) {
  if (!fs.existsSync(path.join(root, 'public/audio/amber', materialSound))) errors.push(`Amber material sound is missing: public/audio/amber/${materialSound}`);
}
if (!amberAudio.includes('setDrillingMaterial(material') || !amberAudio.includes("soil: '/audio/amber/soil.ogg'") || !amberAudio.includes("stone: '/audio/amber/stone.ogg'")) errors.push('Amber soil and stone excavation sounds must be independent material loops');

if (!guestMiner.includes('beginContinuousMovement') || !guestMiner.includes('GUEST_MINER_CONTINUOUS_MOVE_INTERVAL_MS') || !guestMiner.includes('onPointerMove={handlePointerMove}')) errors.push('Guest Miner controls must support continuous held keyboard movement and drag handles');
if (guestMiner.includes('guest-miner-arrow--up') || guestMiner.includes('guest-miner-arrow--left')) errors.push('Legacy click-only directional buttons must be removed');
if (!guestMinerLayout.includes('getGuestMinerTerrainMaterial') || !guestMinerLayout.includes('hashWorldCell')) errors.push('Guest Miner terrain must use stable world-coordinate placement');
if (!guestMinerControlsSvg.includes('viewBox="6.2 0 24.913274 20"') || guestMinerControlsSvg.includes('id="g1"') || guestMinerControlsSvg.includes('id="g26"')) errors.push('The old two far-left control graphics must be cropped out of the master controller SVG');
if (!guestMinerCss.includes('left: 3.3%') || !guestMinerCss.includes('left: 28.1%')) errors.push('Engine and light controls must align with their dedicated central pads in full-controls.svg');
if (!guestMiner.includes('setWorldRows((currentRows) => Math.max(currentRows, getWorldRows(nextViewport)))')) errors.push('Resizing must only extend world rows and never discard existing terrain rows');
if (guestMiner.includes('Date.now() ^ (columns << 8) ^ rows')) errors.push('Guest Miner terrain must not re-seed itself when the viewport row count changes');
if (guestMiner.includes('guest-miner-control-console__light-indicator')) errors.push('The obsolete duplicate side light indicator must be removed');
const engineSwitchStart = guestMiner.indexOf('guest-miner-control-console__switch--engine');
const lightSwitchStart = guestMiner.indexOf('guest-miner-control-console__switch--lights');
if (engineSwitchStart < 0 || !guestMiner.slice(engineSwitchStart, engineSwitchStart + 900).includes('start-stop-turn-off.svg') || !guestMiner.slice(engineSwitchStart, engineSwitchStart + 900).includes('start-stop-turn-on.svg')) errors.push('Engine switch must exclusively use the start-stop on/off artwork');
if (lightSwitchStart < 0 || !guestMiner.slice(lightSwitchStart, lightSwitchStart + 900).includes('light-off.svg') || !guestMiner.slice(lightSwitchStart, lightSwitchStart + 900).includes('light-on.svg') || guestMiner.slice(lightSwitchStart, lightSwitchStart + 900).includes('start-stop-turn-on.svg')) errors.push('Light switch must exclusively use the light on/off artwork');
if (/\/images\/world\/[\w-]+\.png/.test(guestMiner + guestMinerCss)) errors.push('Guest Miner world rendering must use SVG assets, not PNG references');
for (const sprite of ['move-up.png','move-left.png','move-right.png','move-down.png','blow-up.png','blow-left.png','blow-right.png','blow-down.png']) {
  if (fs.existsSync(path.join(root, 'public/images/miner', sprite))) errors.push(`Legacy raster drill sprite must be removed: public/images/miner/${sprite}`);
}
if (guestMiner.includes('grass-soil-1.png')) errors.push('Guest Miner must start directly on the soil layer without grass surface');
for (const legacyAsset of ['dark-sky-1.png', 'light-sky-1.png', 'soft-soil-1.png', 'hard-soil-1.png', 'soft-rock-1.png', 'hard-rock-1.png']) {
  if (guestMiner.includes(legacyAsset)) errors.push(`Guest Miner still references a legacy multi-variant asset: ${legacyAsset}`);
}

for (const [label, source, tokens] of [
  ['Miner page', miner, ['<canvas','useMinerDynamite','miner-hud','miner-control-card','GuestMinerWorld']],
  ['Guest Miner world', guestMiner + guestMinerCss, ['/images/world/soil.svg','/images/world/stone.svg','/images/world/connect-wallet.svg','start-stop-turn-off.svg','start-stop-turn-on.svg','full-controls.svg','fuel.svg','fuel-gauge.svg','light-on.svg','light-off.svg','find-amber.svg','getGuestDrillSpriteKey','getGuestMinerWorldTime','guest-miner-clock','guest-miner-control-console','MinerDragHandle','WalletConnectButton']],
  ['Guest Miner styles', guestMinerCss, ['inset: 0','guest-miner-control-console','guest-miner-control-slider--vertical','guest-miner-control-slider--horizontal','touch-action: none','margin: 0','padding: 0','border: 0','guest-miner-effects-canvas','guest-miner-drill-sprite','image-rendering: auto']],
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
