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
const themeTokens = read('src/styles/theme-tokens.css');
const siteCss = read('src/styles/site.css');
const iconCss = read('src/styles/style.css');
const iconComponent = read('src/components/media/ThemedSvgIcon.tsx');
const navigation = read('src/components/navigation/SiteNavigation.tsx');
const themeSwitcher = read('src/components/navigation/ThemeSwitcher.tsx');
const brand = read('src/components/layout/SiteChromeHosts.tsx');
const loader = read('src/components/layout/PageLoader.tsx');
const avatar = read('src/components/account/UserAvatar.tsx');
const profile = read('src/features/profile/ProfilePage.tsx');
const market = read('src/features/market/MarketSummary.tsx');
for (const theme of ['light','dark','grass']) {
  const block = themeTokens.match(new RegExp(String.raw`html\[data-theme=["']${theme}["']\]\s*\{([\s\S]*?)\n\s*\}`, 'm'))?.[1] ?? '';
  for (const token of ['--svg-icon-primary','--svg-icon-secondary','--svg-icon-accent','--svg-icon-on-accent']) {
    if (!block.includes(token)) errors.push(`Theme ${theme} does not define ${token}`);
  }
}
if (!iconCss.includes('.themed-svg-icon') || !iconCss.includes('mask-image: var(--themed-svg-source)') || !iconCss.includes('background-color: currentColor')) errors.push('Theme-aware SVG mask styling is missing');
if (!iconComponent.includes('--themed-svg-source')) errors.push('ThemedSvgIcon source contract is missing');
if (!themeSwitcher.includes('theme-toggle--header') || !themeSwitcher.includes('data-select-theme={item}')) errors.push('ThemeSwitcher is missing its accessible header controls');
if (!brand.includes('<ThemedSvgIcon') || !loader.includes('<ThemedSvgIcon')) errors.push('Brand and loader marks must use ThemedSvgIcon');
if (!navigation.includes('miner') || !navigation.includes('nav-miner.svg')) errors.push('Miner navigation icon is not registered');
const iconSources = navigation.match(/const NAV_ICON_SOURCES[\s\S]*?=\s*\{([\s\S]*?)\};/)?.[1] ?? '';
for (const [,url] of iconSources.matchAll(/:\s*'([^']+\.svg)'/g)) {
  const file = path.join(root,'public',url.replace(/^\/+/,''));
  if (!url.startsWith('/') || !fs.existsSync(file)) errors.push(`Navigation SVG is missing: ${url}`);
}
if (!avatar.includes("const DEFAULT_AVATAR_SRC = '/css/images/profile/avatar.png'")) errors.push('The bundled default profile avatar contract changed unexpectedly');
if (!profile.includes('<AvatarCropper')) errors.push('Profile avatar crop/upload flow is missing');
if (!market.includes('<ThemedSvgIcon')) errors.push('The market coin mark must use the shared theme-aware SVG component');
if (!fs.existsSync(path.join(root,'public/css/images/profile/avatar.png'))) errors.push('The default profile avatar asset is missing');
if (!siteCss.includes('.site-bottom-nav .nav-link')) errors.push('Shared bottom navigation styling is missing');
if (errors.length) {
  console.error('[svg-theme] FAILED');
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}
console.log('[svg-theme] OK: shared theme tokens, navigation icons, Miner mark and account visuals are valid.');
