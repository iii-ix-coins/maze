import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const read = (relative) => {
  const absolute = path.join(root, relative);
  if (!fs.existsSync(absolute)) { errors.push(`Missing required source: ${relative}`); return ''; }
  return fs.readFileSync(absolute, 'utf8');
};

const palette = read('src/styles/site-palette.css');
const siteCss = read('src/styles/site.css');
const iconCss = read('src/styles/style.css');
const iconComponent = read('src/components/media/SvgMaskIcon.tsx');
const navigation = read('src/components/navigation/SiteNavigation.tsx');
const chrome = read('src/components/layout/SiteChromeHosts.tsx');
const coinBalance = read('src/components/layout/CoinBalance.tsx');
const loader = read('src/components/layout/PageLoader.tsx');
const avatar = read('src/components/account/UserAvatar.tsx');
const profile = read('src/features/profile/ProfilePage.tsx');
const market = read('src/features/market/MarketSummary.tsx');
const index = read('index.html');
const transitions = read('src/platform/transition-coordinator.ts');

if (!palette.includes(':root') || !palette.includes('--dark-spruce: #0d2818') || !palette.includes('--radioactive-grass: #70e000ff')) {
  errors.push('The fixed baseline semantic palette is incomplete');
}
for (const source of [palette, siteCss, iconCss, chrome, index, transitions]) {
  if (/html\[data-theme|dataset\.theme|hollld-theme|SITE_THEMES|theme-toggle/.test(source)) {
    errors.push('Legacy three-theme switching or persistence code remains');
    break;
  }
}
if (chrome.includes('site-topbar') || chrome.includes('site-brand') || chrome.includes('ThemeSwitcher') || navigation.includes('<header className="header">')) {
  errors.push('The top header, brand, theme selector or header wrapper is still mounted');
}
if (siteCss.includes('#site-header') || siteCss.includes('#site-topbar') || iconCss.includes('.nav-brand-mark') || /(^|[^\w-])\.header\b/m.test(iconCss) || iconCss.includes('.brand-logo-img')) {
  errors.push('Obsolete header or brand layout styles remain');
}
if (/brand-logo-img|banner-logo/.test(iconCss)) errors.push('Legacy header brand logo styling remains');
for (const obsolete of [
  'src/app/providers/ThemeBridgeProvider.tsx',
  'src/components/navigation/ThemeSwitcher.tsx',
  'src/hooks/useSiteTheme.ts',
  'src/features/theme/theme.ts',
  'src/components/media/ThemedSvgIcon.tsx',
  'public/css/images/theme-light.svg',
  'public/css/images/theme-dark.svg',
  'public/css/images/theme-grass.svg',
]) {
  if (fs.existsSync(path.join(root, obsolete))) errors.push(`Obsolete theme feature still exists: ${obsolete}`);
}
if (transitions.includes('startThemeViewTransition') || transitions.includes('uiThemeTransition')) {
  errors.push('Theme-specific transition support remains in the content scheduler');
}
if (!chrome.includes('<CoinBalance />') || !coinBalance.includes('site-coin-balance')) {
  errors.push('Independent coin balance control is missing');
}
if (!/\.site-coin-balance\s*\{[^}]*position:\s*fixed/s.test(siteCss)) {
  errors.push('Coin balance is not positioned independently from the removed header');
}
if (!iconCss.includes('.svg-mask-icon') || !iconCss.includes('mask-image: var(--svg-mask-source)') || !iconCss.includes('background-color: currentColor')) {
  errors.push('Single-palette SVG mask styling is missing');
}
if (!iconComponent.includes('--svg-mask-source')) errors.push('SVG mask icon source contract is missing');
if (!loader.includes('<SvgMaskIcon')) errors.push('The loading mark must use SvgMaskIcon');
if (!navigation.includes('miner') || !navigation.includes('nav-miner.svg')) errors.push('Miner navigation icon is not registered');
const iconSources = navigation.match(/const NAV_ICON_SOURCES[\s\S]*?=\s*\{([\s\S]*?)\};/)?.[1] ?? '';
for (const [,url] of iconSources.matchAll(/:\s*'([^']+\.svg)'/g)) {
  const file = path.join(root, 'public', url.replace(/^\/+/, ''));
  if (!url.startsWith('/') || !fs.existsSync(file)) errors.push(`Navigation SVG is missing: ${url}`);
}
if (!avatar.includes("const DEFAULT_AVATAR_SRC = '/css/images/profile/avatar.png'")) errors.push('The bundled default profile avatar contract changed unexpectedly');
if (!profile.includes('<AvatarCropper')) errors.push('Profile avatar crop/upload flow is missing');
if (!market.includes('<SvgMaskIcon')) errors.push('The market coin mark must use the shared SVG mask component');
if (!fs.existsSync(path.join(root, 'public/css/images/profile/avatar.png'))) errors.push('The default profile avatar asset is missing');
if (!siteCss.includes('.site-bottom-nav .nav-link')) errors.push('Shared bottom navigation styling is missing');
if (errors.length) {
  console.error('[single-palette-ui] FAILED');
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}
console.log('[single-palette-ui] OK: header removed, coin balance detached, bottom navigation and single palette valid.');
