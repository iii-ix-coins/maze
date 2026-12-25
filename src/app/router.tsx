import { lazy, Suspense, useEffect } from 'react';

import { NotFoundPage } from '../components/layout/NotFoundPage';
import { RouteScrollbar } from '../components/layout/RouteScrollbar';
import { PageAccessGate } from '../components/access/PageAccessGate';
import { useIdentity } from '../platform/identity/IdentityProvider';
import { replaceTo, usePathname } from './navigation';
import { loadExplorePage, loadHomePage, loadMinerPage, loadNotificationsPage, loadProfilePage } from './route-loaders';
import { GUEST_DEFAULT_ROUTE_ID, getSiteRoutePath, isGuestAllowedPath, resolveSiteRoute } from './routes';

const HomePage = lazy(loadHomePage);
const ExplorePage = lazy(loadExplorePage);
const MinerPage = lazy(loadMinerPage);
const ProfilePage = lazy(loadProfilePage);
const NotificationsPage = lazy(loadNotificationsPage);

const PAGE_COMPONENTS = {
  home: HomePage,
  explore: ExplorePage,
  miner: MinerPage,
  profile: ProfilePage,
  notifications: NotificationsPage,
};

/** Every route writes into the same content surface and the same scroll owner. */
export function AppRouter() {
  const pathname = usePathname();
  const { status, isAuthenticated, error, refreshSession } = useIdentity();
  const requestedRoute = resolveSiteRoute(pathname);
  const route = isAuthenticated
    ? requestedRoute
    : resolveSiteRoute(getSiteRoutePath(GUEST_DEFAULT_ROUTE_ID));
  const isGuestMinerView = !isAuthenticated && route?.id === GUEST_DEFAULT_ROUTE_ID;
  const isAccessView = !isAuthenticated && !isGuestMinerView;

  // Miner is the guest destination. Wait until session restoration has
  // resolved before redirecting, so a valid returning session is never bounced.
  useEffect(() => {
    const identityResolved = status === 'anonymous' || status === 'error';
    if (!isAuthenticated && identityResolved && !isGuestAllowedPath(pathname)) {
      replaceTo(getSiteRoutePath(GUEST_DEFAULT_ROUTE_ID));
    }
  }, [isAuthenticated, pathname, status]);

  const Page = route
    ? PAGE_COMPONENTS[route.page as keyof typeof PAGE_COMPONENTS]
    : undefined;

  return (
    <div
      className={`route-page${isAuthenticated && route?.id === 'profile' ? ' route-page--authenticated-profile' : ''}${isGuestMinerView ? ' route-page--guest-miner' : ''}`}
      data-route-page={isAuthenticated ? pathname : getSiteRoutePath(GUEST_DEFAULT_ROUTE_ID)}
      data-route-kind="site"
    >
      <main
        className={`feature-page-shell${isAccessView ? ' feature-page-shell--access' : ''}${isGuestMinerView ? ' feature-page-shell--guest-miner' : ''}`}
        aria-label={isAuthenticated && route ? `${route.title} content` : isGuestMinerView ? 'Miner world' : 'Guest access'}
      >
        {isAccessView ? (
          <section className="route-view route-view--access">
            <PageAccessGate
              page="profile"
              status={status}
              error={error}
              onRetry={refreshSession}
            />
          </section>
        ) : !route ? (
          <NotFoundPage />
        ) : (
          <Suspense fallback={null}>
            {Page ? <Page key={pathname} /> : <NotFoundPage />}
          </Suspense>
        )}
      </main>

      {!isAccessView && !isGuestMinerView && <RouteScrollbar contentSelector=":scope > .feature-page-shell" />}
    </div>
  );
}
