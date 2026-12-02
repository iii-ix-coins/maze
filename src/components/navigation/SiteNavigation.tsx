import type { ReactNode } from 'react';
import { usePathname } from '../../app/navigation';
import { getSiteRoutePath, normalizePath, resolveSiteRoute } from '../../app/routes';
import { MAZE_VIEW_URLS } from '../../features/maze/maze-routes';
import { useIdentity } from '../../platform/identity/IdentityProvider';
import { UserAvatar } from '../account/UserAvatar';
import { ThemedSvgIcon } from '../media/ThemedSvgIcon';

type NavIconName = 'maze' | 'home' | 'explore' | 'create' | 'notifications' | 'profile';
type NavItem = {
  label: string;
  href: string;
  key: string;
  icon: NavIconName;
};

function getCurrentPageKey(): string | null {
  const path = normalizePath(window.location.pathname);
  return resolveSiteRoute(path)?.navKey ?? null;
}

function isCreateViewActive(): boolean {
  if (getCurrentPageKey() !== 'maze') return false;
  const view = new URLSearchParams(window.location.search).get('view');
  return view === null || view === 'create';
}

const NAV_ICON_SOURCES: Record<NavIconName, string> = {
  maze: '/css/images/nav/nav-maze.svg',
  home: '/css/images/nav/nav-home.svg',
  explore: '/css/images/nav/nav-explore.svg',
  create: '/css/images/nav/nav-create.svg',
  notifications: '/css/images/nav/nav-notifications.svg',
  profile: '/css/images/nav/nav-profile.svg',
};

function NavIcon({ name }: { name: NavIconName }) {
  return <ThemedSvgIcon className="nav-dock-image" src={NAV_ICON_SOURCES[name]} />;
}

function DockLink({ item, avatar, guestMode = false }: { item: NavItem; avatar?: ReactNode; guestMode?: boolean }) {
  const disabled = guestMode && item.key !== 'profile';
  const active = guestMode ? item.key === 'profile' : item.key === getCurrentPageKey();
  return (
    <a
      className={`nav-link nav-dock-link${active ? ' active' : ''}${item.key === 'profile' ? ' nav-dock-profile' : ''}${disabled ? ' nav-link--guest-disabled' : ''}`}
      href={disabled ? undefined : item.href}
      data-nav-key={item.key}
      aria-current={active ? 'page' : undefined}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : undefined}
      aria-label={item.label}
    >
      <span className="nav-dock-icon" aria-hidden="true">
        {avatar ?? <NavIcon name={item.icon} />}
      </span>
    </a>
  );
}

export function SiteNavigation() {
  const pathname = usePathname();
  const { isAuthenticated, user } = useIdentity();
  const guestMode = !isAuthenticated;
  const profileAvatar = isAuthenticated && user
    ? <UserAvatar seed={user.id} imageUrl={user.avatarUrl} label="Profile" />
    : undefined;

  return (
    <header className="header">
      <nav className="nav site-bottom-nav" aria-label="Main navigation" data-current-route={pathname}>
        <div className="nav-inner">
          <div className="nav-links">
            <DockLink item={{ label: 'Home', href: getSiteRoutePath('home'), key: 'index', icon: 'home' }} guestMode={guestMode} />
            <DockLink item={{ label: 'Explore', href: getSiteRoutePath('explore'), key: 'explore', icon: 'explore' }} guestMode={guestMode} />
            <DockLink item={{ label: 'Maze', href: getSiteRoutePath('maze-hub'), key: 'maze-hub', icon: 'maze' }} guestMode={guestMode} />
            <a
              className={`nav-link nav-dock-link${!guestMode && isCreateViewActive() ? ' active' : ''}${guestMode ? ' nav-link--guest-disabled' : ''}`}
              href={guestMode ? undefined : MAZE_VIEW_URLS.create}
              data-nav-key="maze"
              aria-disabled={guestMode || undefined}
              tabIndex={guestMode ? -1 : undefined}
              aria-current={!guestMode && isCreateViewActive() ? 'page' : undefined}
              aria-label="Create a Maze"
            >
              <span className="nav-dock-icon" aria-hidden="true"><NavIcon name="create" /></span>
            </a>
            <DockLink item={{ label: 'Notifications', href: getSiteRoutePath('notifications'), key: 'notifications', icon: 'notifications' }} guestMode={guestMode} />
            <DockLink item={{ label: 'Profile', href: getSiteRoutePath('profile'), key: 'profile', icon: 'profile' }} avatar={profileAvatar} guestMode={guestMode} />
          </div>
        </div>
      </nav>
    </header>
  );
}
