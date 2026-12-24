import type { ReactNode } from 'react';
import { usePathname } from '../../app/navigation';
import { getSiteRoutePath, normalizePath, resolveSiteRoute } from '../../app/routes';
import { useIdentity } from '../../platform/identity/IdentityProvider';
import { UserAvatar } from '../account/UserAvatar';
import { ThemedSvgIcon } from '../media/ThemedSvgIcon';

type NavIconName = 'home' | 'explore' | 'miner' | 'notifications' | 'profile';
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

const NAV_ICON_SOURCES: Record<NavIconName, string> = {
  home: '/css/images/nav/nav-home.svg',
  explore: '/css/images/nav/nav-explore.svg',
  miner: '/css/images/nav/nav-miner.svg',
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
    ? <UserAvatar label="Profile" shape="square" src={user.avatarUrl} />
    : undefined;
  const items: NavItem[] = [
    { label: 'Home', href: getSiteRoutePath('home'), key: 'index', icon: 'home' },
    { label: 'Explore', href: getSiteRoutePath('explore'), key: 'explore', icon: 'explore' },
    { label: 'Miner', href: getSiteRoutePath('miner'), key: 'miner', icon: 'miner' },
    { label: 'Notifications', href: getSiteRoutePath('notifications'), key: 'notifications', icon: 'notifications' },
    { label: 'Profile', href: getSiteRoutePath('profile'), key: 'profile', icon: 'profile' },
  ];

  return (
    <header className="header">
      <nav className="nav site-bottom-nav" aria-label="Main navigation" data-current-route={pathname}>
        <div className="nav-inner">
          <div className="nav-links">
            {items.map((item) => (
              <DockLink key={item.key} item={item} avatar={item.key === 'profile' ? profileAvatar : undefined} guestMode={guestMode} />
            ))}
          </div>
        </div>
      </nav>
    </header>
  );
}
