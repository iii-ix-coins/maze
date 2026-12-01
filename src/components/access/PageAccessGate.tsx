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

/** A single platform-level message shared by every signed-out destination. */
const PLATFORM_WORDMARK = 'Play. Mine. Invest. Watch. Connect.';

export function PageAccessGate({ page, status, error, onRetry }: PageAccessGateProps) {
  return (
    <section
      className="site-access-gate"
      aria-label="MAZE guest access"
      data-access-page={page}
      data-access-status={status}
    >
      <div className="site-access-panel">
        <div className="site-access-overview">
          <h1 className="site-access-manifesto" aria-label={PLATFORM_WORDMARK}>
            <span className="site-access-manifesto-line">Play.</span>
            <span className="site-access-manifesto-line">Mine.</span>
            <span className="site-access-manifesto-line">Invest.</span>
            <span className="site-access-manifesto-line">Watch.</span>
            <span className="site-access-manifesto-accent">Connect.</span>
          </h1>
        </div>

        <aside className="site-access-action" aria-label="Wallet connection">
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
