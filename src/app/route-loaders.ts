/**
 * Centralized lazy page loaders. Tracking resolved chunks lets navigation
 * animate first visits and cached routes through the same transition path.
 */
const loadedRoutePages = new Set<string>();

export function isRoutePageLoaded(page: string): boolean {
  return loadedRoutePages.has(page);
}

export function loadHomePage() {
  return import('../features/home/HomePage').then((module) => {
    loadedRoutePages.add('home');
    return { default: module.HomePage };
  });
}

export function loadExplorePage() {
  return import('../features/explore/ExplorePage').then((module) => {
    loadedRoutePages.add('explore');
    return { default: module.ExplorePage };
  });
}

export function loadMinerPage() {
  return import('../features/miner/MinerPage').then((module) => {
    loadedRoutePages.add('miner');
    return { default: module.MinerPage };
  });
}

export function loadProfilePage() {
  return import('../features/profile/ProfilePage').then((module) => {
    loadedRoutePages.add('profile');
    return { default: module.ProfilePage };
  });
}

export function loadNotificationsPage() {
  return import('../features/notifications/NotificationsPage').then((module) => {
    loadedRoutePages.add('notifications');
    return { default: module.NotificationsPage };
  });
}

/** Preload the requested route after the visitor explicitly begins sign-in. */
export async function preloadSiteRoutePage(pathname: string): Promise<void> {
  const { resolveSiteRoute } = await import('./routes');
  const route = resolveSiteRoute(pathname);
  switch (route?.page) {
    case 'home': await loadHomePage(); break;
    case 'explore': await loadExplorePage(); break;
    case 'miner': await loadMinerPage(); break;
    case 'profile': await loadProfilePage(); break;
    case 'notifications': await loadNotificationsPage(); break;
    default: break;
  }
}
