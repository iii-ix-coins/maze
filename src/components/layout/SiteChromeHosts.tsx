import { memo } from 'react';
import { SiteNavigation } from '../navigation/SiteNavigation';
import { CoinBalance } from './CoinBalance';
import { useIdentity } from '../../platform/identity/IdentityProvider';

/** Persistent navigation and the independent wallet balance host. */
export const SiteChromeHosts = memo(function SiteChromeHosts() {
  const { isAuthenticated } = useIdentity();

  return (
    <>
      {isAuthenticated ? <CoinBalance /> : null}
      {isAuthenticated ? (
        <div id="site-dock-host">
          <SiteNavigation />
        </div>
      ) : null}
    </>
  );
});
