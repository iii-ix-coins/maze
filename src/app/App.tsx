import { useEffect } from 'react';
import { AppProviders } from './providers/AppProviders';
import { AppRouter } from './router';
import { AppErrorBoundary } from './error-boundary';
import { initNavigation, usePathname } from './navigation';
import { GUEST_DEFAULT_ROUTE_ID, getSiteRoutePath, resolveSiteRoute, SITE_DEFAULT_TITLE } from './routes';
import { PageLoadingProvider } from '../components/layout/PageLoadingProvider';
import { SiteChromeHosts } from '../components/layout/SiteChromeHosts';
import { useIdentity } from '../platform/identity/IdentityProvider';

/** One React tree owns the persistent background, site shell, routes and page loader. */
export function App() {
  return (
    <AppErrorBoundary>
      <AppProviders>
        <AppContent />
      </AppProviders>
    </AppErrorBoundary>
  );
}

function AppContent() {
  const pathname = usePathname();
  const { status, isAuthenticated } = useIdentity();
  const requestedRoute = resolveSiteRoute(pathname);
  const route = isAuthenticated
    ? requestedRoute
    : resolveSiteRoute(getSiteRoutePath(GUEST_DEFAULT_ROUTE_ID));
  const isMazePage = route?.id === 'maze';

  useEffect(() => initNavigation(), []);
  useEffect(() => {
    document.title = route?.title ?? SITE_DEFAULT_TITLE;
  }, [route?.title]);

  return (
    <PageLoadingProvider waitForMazeEngine={isMazePage} identityStatus={status}>
      <SiteChromeHosts />
      <AppRouter />
    </PageLoadingProvider>
  );
}
