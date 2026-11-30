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
  description: string;
};

type PageCopy = {
  title: string;
  eyebrow: string;
  features: readonly AccessFeature[];
};

/**
 * The guest Access Surface is shared by every route. Keep its copy focused on
 * capabilities that are present in the corresponding authenticated feature.
 */
const PAGE_COPY: Record<AccessPage, PageCopy> = {
  home: {
    eyebrow: 'YOUR SOCIAL GAME SPACE',
    title: 'Home',
    features: [
      { number: '01', title: 'Live games', description: 'Follow races that are happening now.' },
      { number: '02', title: 'Open rooms', description: 'Find sessions with seats available for new players.' },
      { number: '03', title: 'Just finished', description: 'See recent winners and race summaries.' },
      { number: '04', title: 'Network overview', description: 'Check online players, live races and open rooms.' },
    ],
  },
  explore: {
    eyebrow: 'DISCOVER THE COMMUNITY',
    title: 'Explore',
    features: [
      { number: '01', title: 'Room discovery', description: 'Browse live, waiting and recently ended rooms.' },
      { number: '02', title: 'Live rooms', description: 'Find races that are already in progress.' },
      { number: '03', title: 'Waiting rooms', description: 'Find sessions that still have open seats.' },
      { number: '04', title: 'Quick search', description: 'Search by room code, host or maze size.' },
    ],
  },
  'maze-hub': {
    eyebrow: 'PLAY · CREATE · CONNECT',
    title: 'Maze Hub',
    features: [
      { number: '01', title: 'Maze Treasury', description: 'Explore treasury balances and activity as the service becomes available.' },
      { number: '02', title: 'Maze Coin', description: 'Explore the platform token and its market summary.' },
      { number: '03', title: 'Market data', description: 'Review market cap, liquidity and 24-hour volume.' },
      { number: '04', title: 'Token activity', description: 'See organic score and net-buyer metrics.' },
    ],
  },
  profile: {
    eyebrow: 'YOUR PLATFORM IDENTITY',
    title: 'Profile',
    features: [
      { number: '01', title: 'Edit profile', description: 'Manage your username and avatar image.' },
      { number: '02', title: 'Social connections', description: 'Explore Followings and Flowers activity.' },
      { number: '03', title: 'Treasury deposits', description: 'Review your deposit history when available.' },
      { number: '04', title: 'Maze history', description: 'Find mazes you have created or joined.' },
    ],
  },
  notifications: {
    eyebrow: 'YOUR PLATFORM ACTIVITY',
    title: 'Notifications',
    features: [
      { number: '01', title: 'Treasury', description: 'Follow deposit and balance-related updates.' },
      { number: '02', title: 'Maze activity', description: 'Keep up with room, race and game updates.' },
      { number: '03', title: 'Room notices', description: 'Stay informed about room and player activity.' },
      { number: '04', title: 'Race updates', description: 'Follow live races and completed-session notices.' },
    ],
  },
  create: {
    eyebrow: 'CREATOR STUDIO',
    title: 'Create a game',
    features: [
      { number: '01', title: 'Maze setup', description: 'Choose a level and maze dimensions.' },
      { number: '02', title: 'Racers', description: 'Set the number of participants in your race.' },
      { number: '03', title: 'Targets', description: 'Choose how many targets players must collect.' },
      { number: '04', title: 'Launch', description: 'Review your setup and hold to launch the game.' },
    ],
  },
  rooms: {
    eyebrow: 'PLAY TOGETHER',
    title: 'Rooms',
    features: [
      { number: '01', title: 'Open rooms', description: 'Browse sessions ready for new players.' },
      { number: '02', title: 'Room details', description: 'Review the maze, available seats and settings.' },
      { number: '03', title: 'Players', description: 'See who has joined each session.' },
      { number: '04', title: 'Join a session', description: 'Find an available place in a room.' },
    ],
  },
  live: {
    eyebrow: 'LIVE COMMUNITY',
    title: 'Live races',
    features: [
      { number: '01', title: 'Active races', description: 'Browse competitions currently in progress.' },
      { number: '02', title: 'Race progress', description: 'Follow racers and collected targets.' },
      { number: '03', title: 'Live previews', description: 'See live previews of active mazes.' },
      { number: '04', title: 'Spectate', description: 'Watch a race without taking a player seat.' },
    ],
  },
  'waiting-room': {
    eyebrow: 'READY TO PLAY',
    title: 'Waiting room',
    features: [
      { number: '01', title: 'Room status', description: 'Review the current session and its settings.' },
      { number: '02', title: 'Players & seats', description: 'See joined players and available places.' },
      { number: '03', title: 'Host controls', description: 'Follow the room host and start conditions.' },
      { number: '04', title: 'Race readiness', description: 'Get ready for the next session.' },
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
          <div className="site-access-feature-grid" aria-label={`${copy.title} overview`}>
            {copy.features.map((feature, index) => (
              <article
                className={`site-access-feature-card site-access-feature-card--${index + 1}`}
                key={feature.number}
              >
                <div className="site-access-feature-meta">
                  <span className="site-access-feature-number" aria-hidden="true">{feature.number}</span>
                  {index === 0 ? (
                    <span className="site-access-feature-eyebrow">{copy.eyebrow}</span>
                  ) : null}
                </div>
                {index === 0 ? <h1>{copy.title}</h1> : null}
                <h2>{feature.title}</h2>
                <p>{feature.description}</p>
              </article>
            ))}
          </div>
        </div>

        <div className="site-access-action" aria-labelledby="site-access-connect-title">
          <h2 className="site-access-connect-title" id="site-access-connect-title">
            Connect Wallet
          </h2>

          {status === 'anonymous' || status === 'authenticating' || status === 'error' ? (
            <div className="site-access-wallet">
              <WalletConnectButton variant="primary" />
            </div>
          ) : null}

          {status === 'checking' ? (
            <div className="site-access-progress" role="status">
              <i /> Restoring your session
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
        </div>
      </div>
    </section>
  );
}
