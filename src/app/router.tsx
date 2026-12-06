import { lazy, Suspense, useEffect, useState } from 'react';

import { NotFoundPage } from '../components/layout/NotFoundPage';
import { RouteScrollbar } from '../components/layout/RouteScrollbar';
import { PageAccessGate } from '../components/access/PageAccessGate';
import { useIdentity } from '../platform/identity/IdentityProvider';
import { MazeFrame } from '../features/maze/MazeFrame';

import { replaceTo, usePathname } from './navigation';
import { loadExplorePage, loadHomePage, loadMazeHubPage, loadMazePage, loadNotificationsPage, loadProfilePage } from './route-loaders';
import { GUEST_DEFAULT_ROUTE_ID, getSiteRoutePath, isGuestAllowedPath, resolveSiteRoute } from './routes';

const HomePage = lazy(loadHomePage);
const ExplorePage = lazy(loadExplorePage);
const MazeHubPage = lazy(loadMazeHubPage);
const ProfilePage = lazy(loadProfilePage);
const NotificationsPage = lazy(loadNotificationsPage);
const MazePage = lazy(loadMazePage);

const PAGE_COMPONENTS = {
  home: HomePage,
  'maze-hub': MazeHubPage,
  explore: ExplorePage,
  profile: ProfilePage,
  notifications: NotificationsPage,
};

/** Every route writes into the same content surface and the same scroll owner. */
export function AppRouter() {
  const pathname = usePathname();
  const { status, isAuthenticated, error, refreshSession } = useIdentity();
  const route = resolveSiteRoute(pathname);
  const isAccessView = !isAuthenticated;
  const isMazePage = route?.id === 'maze';
  const [hasMountedMaze, setHasMountedMaze] = useState(isMazePage && isAuthenticated);

  // Profile is the only guest destination. Wait until session restoration has
  // resolved before redirecting, so a valid returning session is never bounced.
  // replaceState keeps restricted URLs out of the signed-out Back history.
  useEffect(() => {
    const identityResolved = status === 'anonymous' || status === 'error';
    if (!isAuthenticated && identityResolved && !isGuestAllowedPath(pathname)) {
      replaceTo(getSiteRoutePath(GUEST_DEFAULT_ROUTE_ID));
    }
  }, [isAuthenticated, pathname, status]);

  // Keep the Engine's DOM contract mounted after first authenticated activation.
  // It is parked inside the shared scroll surface on every other route.
  useEffect(() => {
    if (isMazePage && isAuthenticated) setHasMountedMaze(true);
  }, [isMazePage, isAuthenticated]);

  const Page = route && !isMazePage
    ? PAGE_COMPONENTS[route.page as keyof typeof PAGE_COMPONENTS]
    : undefined;

  return (
    <div
      className={`route-page${isAuthenticated && route?.id === 'profile' ? ' route-page--authenticated-profile' : ''}`}
      data-route-page={isAuthenticated ? pathname : getSiteRoutePath(GUEST_DEFAULT_ROUTE_ID)}
      data-route-kind={isAuthenticated && isMazePage ? 'maze' : 'site'}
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
        ) : !isMazePage ? (
          <Suspense fallback={null}>
            {Page ? <Page key={pathname} /> : <NotFoundPage />}
          </Suspense>
        ) : null}

        <MazeFrame active={isMazePage && isAuthenticated}>
          <Suspense fallback={null}>
            {hasMountedMaze ? (
              <MazePage active={isMazePage && isAuthenticated} authenticated={isAuthenticated} />
            ) : null}
          </Suspense>
        </MazeFrame>
      </main>

      {!isAccessView && (
        <RouteScrollbar contentSelector=":scope > .feature-page-shell" />
      )}
    </div>
  );
}
