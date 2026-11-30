import { WalletConnectButton } from '../../platform/wallet/WalletConnectButton';
import type { IdentityStatus } from '../../platform/identity/identity-types';
import './page-access-gate.css';

export type AccessPage =
  | 'home'
  | 'explore'
  | 'maze-hub'
  | 'profile'
  | 'notifications'
  | 'create'
  | 'rooms'
  | 'live'
  | 'waiting-room';

type PageAccessGateProps = {
  page: AccessPage;
  status: IdentityStatus;
  error?: string | null;
  onRetry?: () => Promise<void>;
};

type AccessFeature = {
  number: string;
  title: string;
};

type PageCopy = {
  title: string;
  eyebrow: string;
  description: string;
  features: readonly AccessFeature[];
};

/** One small, page-aware guest surface for every protected route. */
const PAGE_COPY: Record<AccessPage, PageCopy> = {
  home: {
    eyebrow: 'YOUR SOCIAL GAME SPACE',
    title: 'Home',
    description: 'Find live games, open rooms and recent race results.',
    features: [
      { number: '01', title: 'Live games' },
      { number: '02', title: 'Open rooms' },
      { number: '03', title: 'Recent races' },
      { number: '04', title: 'Network overview' },
    ],
  },
  explore: {
    eyebrow: 'DISCOVER THE COMMUNITY',
    title: 'Explore',
    description: 'Discover rooms, active races and the players behind them.',
    features: [
      { number: '01', title: 'Room discovery' },
      { number: '02', title: 'Live rooms' },
      { number: '03', title: 'Waiting rooms' },
      { number: '04', title: 'Quick search' },
    ],
  },
  'maze-hub': {
    eyebrow: 'PLAY · CREATE · CONNECT',
    title: 'Maze Hub',
    description: 'Explore Maze Coin, treasury activity and market metrics.',
    features: [
      { number: '01', title: 'Maze Treasury' },
      { number: '02', title: 'Maze Coin' },
      { number: '03', title: 'Market data' },
      { number: '04', title: 'Token activity' },
    ],
  },
  profile: {
    eyebrow: 'YOUR PLATFORM IDENTITY',
    title: 'Profile',
    description: 'Manage your profile, connections and maze history.',
    features: [
      { number: '01', title: 'Edit profile' },
      { number: '02', title: 'Social connections' },
      { number: '03', title: 'Treasury deposits' },
      { number: '04', title: 'Maze history' },
    ],
  },
  notifications: {
    eyebrow: 'YOUR PLATFORM ACTIVITY',
    title: 'Notifications',
    description: 'Stay current with treasury, room and race activity.',
    features: [
      { number: '01', title: 'Treasury' },
      { number: '02', title: 'Maze activity' },
      { number: '03', title: 'Room notices' },
      { number: '04', title: 'Race updates' },
    ],
  },
  create: {
    eyebrow: 'CREATOR STUDIO',
    title: 'Create a game',
    description: 'Build a maze, set race rules and launch your own game.',
    features: [
      { number: '01', title: 'Maze setup' },
      { number: '02', title: 'Racers' },
      { number: '03', title: 'Targets' },
      { number: '04', title: 'Launch' },
    ],
  },
  rooms: {
    eyebrow: 'PLAY TOGETHER',
    title: 'Rooms',
    description: 'Find an open session and review its settings before joining.',
    features: [
      { number: '01', title: 'Open rooms' },
      { number: '02', title: 'Room details' },
      { number: '03', title: 'Players' },
      { number: '04', title: 'Join a session' },
    ],
  },
  live: {
    eyebrow: 'LIVE COMMUNITY',
    title: 'Live races',
    description: 'Follow active races and watch players compete in real time.',
    features: [
      { number: '01', title: 'Active races' },
      { number: '02', title: 'Race progress' },
      { number: '03', title: 'Live previews' },
      { number: '04', title: 'Spectate' },
    ],
  },
  'waiting-room': {
    eyebrow: 'READY TO PLAY',
    title: 'Waiting room',
    description: 'Review the room, players and start conditions before the race.',
    features: [
      { number: '01', title: 'Room status' },
      { number: '02', title: 'Players & seats' },
      { number: '03', title: 'Host controls' },
      { number: '04', title: 'Race readiness' },
    ],
  },
};

export function PageAccessGate({ page, status, error, onRetry }: PageAccessGateProps) {
  const copy = PAGE_COPY[page];

  return (
    <section
      className="site-access-gate"
      aria-label={`${copy.title} access`}
      data-access-page={page}
      data-access-status={status}
    >
      <div className="site-access-panel">
        <div className="site-access-overview">
          <div className="site-access-heading-meta">
            <span className="site-access-kicker">MAZE / GUEST MODE</span>
            <span className="site-access-eyebrow">{copy.eyebrow}</span>
          </div>

          <h1 className="site-access-page-title">{copy.title}</h1>
          <p className="site-access-description">{copy.description}</p>

          <ul className="site-access-capabilities" aria-label={`${copy.title} features`}>
            {copy.features.map((feature) => (
              <li className="site-access-capability" key={feature.number}>
                <span className="site-access-capability-number" aria-hidden="true">
                  {feature.number}
                </span>
                <span>{feature.title}</span>
              </li>
            ))}
          </ul>
        </div>

        <aside className="site-access-action" aria-labelledby="site-access-connect-title">
          <div className="site-access-action-meta">
            <span className="site-access-status-dot" aria-hidden="true" />
            <span>MEMBER ACCESS</span>
          </div>

          <div className="site-access-action-copy">
            <h2 className="site-access-connect-title" id="site-access-connect-title">
              Connect to continue.
            </h2>
            <p>One wallet unlocks your MAZE account.</p>
          </div>

          {status === 'checking' ? (
            <div className="site-access-progress" role="status">
              <i /> Checking your session
            </div>
          ) : null}

          {status === 'anonymous' || status === 'authenticating' || status === 'error' ? (
            <div className="site-access-wallet">
              <WalletConnectButton variant="primary" />
            </div>
          ) : null}

          {status === 'authenticating' ? (
            <div className="site-access-progress" role="status">
              <i /> Waiting for wallet verification
            </div>
          ) : null}

          {status === 'error' ? (
            <div className="site-access-error" role="alert">
              <span>{error || 'Your account session could not be verified.'}</span>
              {onRetry ? (
                <button
                  className="site-access-retry"
                  type="button"
                  onClick={() => { void onRetry().catch(() => undefined); }}
                >
                  Retry session check
                </button>
              ) : null}
            </div>
          ) : null}

          {status === 'anonymous' && error ? (
            <p className="site-access-inline-error" role="alert">{error}</p>
          ) : null}
        </aside>
      </div>
    </section>
  );
}
