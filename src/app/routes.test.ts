import { describe, expect, it } from 'vitest';
import {
  CLIENT_ROUTE_PATHS,
  GUEST_DEFAULT_ROUTE_ID,
  isGuestAllowedPath,
  SITE_ROUTES,
  SOFT_NAVIGATION_PATHS,
  canSoftNavigateBetween,
  normalizePath,
  resolveSiteRoute,
  getSiteRoutePathByNavKey,
} from './routes';

describe('shared site route manifest', () => {
  it('defines every client path exactly once', () => {
    const paths = SITE_ROUTES.flatMap((route) => route.paths);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.every((path) => path.startsWith('/'))).toBe(true);
  });

  it('resolves aliases to the same page definition', () => {
    expect(resolveSiteRoute('/explore')?.id).toBe('explore');
    expect(resolveSiteRoute('/miner')?.id).toBe('miner');
    expect(resolveSiteRoute('/miner')?.navKey).toBe('miner');
    expect(SOFT_NAVIGATION_PATHS.has('/miner')).toBe(true);
    expect(getSiteRoutePathByNavKey('miner')).toBe('/miner');
    expect(resolveSiteRoute('/explore')?.navKey).toBe('explore');
    expect(SOFT_NAVIGATION_PATHS.has('/explore')).toBe(true);
    expect(getSiteRoutePathByNavKey('explore')).toBe('/explore');
    expect(resolveSiteRoute('/coin.html')).toBeUndefined();
    expect(resolveSiteRoute('/token')).toBeUndefined();
    expect(resolveSiteRoute('/holders.html')).toBeUndefined();
    expect(resolveSiteRoute('/holders')).toBeUndefined();
    expect(CLIENT_ROUTE_PATHS.has('/holders')).toBe(false);
    expect(resolveSiteRoute('/market.html')).toBeUndefined();
    expect(resolveSiteRoute('/market')).toBeUndefined();
    expect(resolveSiteRoute('/profile')?.navKey).toBe('profile');
    expect(getSiteRoutePathByNavKey('profile')).toBe('/profile');
    expect(resolveSiteRoute('/notifications')?.id).toBe('notifications');
    expect(resolveSiteRoute('/notifications')?.navKey).toBe('notifications');
    expect(getSiteRoutePathByNavKey('notifications')).toBe('/notifications');
    expect(SOFT_NAVIGATION_PATHS.has('/notifications')).toBe(true);
  });

  it('registers Miner as a soft route in the shared SPA document', () => {
    expect(CLIENT_ROUTE_PATHS.has('/miner')).toBe(true);
    expect(resolveSiteRoute('/miner')?.page).toBe('miner');
    expect(SOFT_NAVIGATION_PATHS.has('/miner')).toBe(true);
    expect(CLIENT_ROUTE_PATHS.has('/maze')).toBe(false);
    expect(CLIENT_ROUTE_PATHS.has('/maze.html')).toBe(false);
    expect(CLIENT_ROUTE_PATHS.has('/play')).toBe(false);
    expect(SOFT_NAVIGATION_PATHS.has('/profile')).toBe(true);
  });

  it('allows all registered site routes to share same-document transitions', () => {
    expect(canSoftNavigateBetween('/', '/profile')).toBe(true);
    expect(canSoftNavigateBetween('/miner', '/')).toBe(true);
    expect(canSoftNavigateBetween('/miner', '/explore')).toBe(true);
    expect(canSoftNavigateBetween('/profile', '/miner')).toBe(true);
    expect(canSoftNavigateBetween('/profile', '/notifications')).toBe(true);
    expect(canSoftNavigateBetween('/notifications', '/explore')).toBe(true);
  });

  it('normalizes slash and index aliases consistently', () => {
    expect(normalizePath('/index.html')).toBe('/');
    expect(normalizePath('/profile/')).toBe('/profile');
  });

  it('allows guests to access only Profile, including no Miner route', () => {
    expect(GUEST_DEFAULT_ROUTE_ID).toBe('profile');
    expect(isGuestAllowedPath('/profile')).toBe(true);
    expect(isGuestAllowedPath('/profile/')).toBe(true);

    for (const path of ['/', '/explore', '/miner', '/notifications', '/not-a-route']) {
      expect(isGuestAllowedPath(path)).toBe(false);
    }
  });
});
