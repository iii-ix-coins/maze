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
  const route = resolveSiteRoute(pathname);
  const isAccessView = !isAuthenticated;

  // Profile is the only guest destination. Wait until session restoration has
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
      className={`route-page${isAuthenticated && route?.id === 'profile' ? ' route-page--authenticated-profile' : ''}`}
      data-route-page={isAuthenticated ? pathname : getSiteRoutePath(GUEST_DEFAULT_ROUTE_ID)}
      data-route-kind="site"
    >
      <main
        className={`feature-page-shell${isAccessView ? ' feature-page-shell--access' : ''}`}
        aria-label={isAuthenticated && route ? `${route.title} content` : 'Profile access'}
      >
        {!isAuthenticated ? (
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

      {!isAccessView && <RouteScrollbar contentSelector=":scope > .feature-page-shell" />}
    </div>
  );
}
