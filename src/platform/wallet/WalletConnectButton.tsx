import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnimationEvent as ReactAnimationEvent,
  ComponentType,
} from 'react';
import { getSiteRoutePath } from '../../app/routes';
import { useIdentity } from '../identity/IdentityProvider';
import { UserAvatar } from '../../components/account/UserAvatar';
import { runWalletSessionTeardown, WalletSessionTeardownError } from './wallet-session-teardown';
import type {
  WalletDisconnectFn,
  WalletOpenFn,
  WalletOpenOptions,
  WalletRuntimeProps,
  WalletSignInFn,
  WalletSignMessageFn,
  WalletSigningStatus,
  WalletSnapshot,
  WalletConnection,
  WalletConnectionsSnapshot,
  WalletSwitchConnectionFn,
} from './WalletConnectRuntime'; // type-only: does not pull the AppKit bundle
import { findNewWalletConnectionOption, formatWalletAddress, getWalletConnectionOptions, isDifferentWalletConnection, isWalletSignerForActiveConnection } from './wallet-connections';
import type { WalletConnectionOption } from './wallet-connections';

/** Read here (not from ./appkit) so the heavy SDK stays out of the main bundle. */
const isConfigured = String(import.meta.env.VITE_REOWN_PROJECT_ID ?? '').trim().length > 0;

/** Max time a click waits for AppKit to finish restoring a previous session. */
const RECONNECT_GRACE_MS = 3000;
/** Fallback delay where requestIdleCallback is missing (Safari). */
const IDLE_FALLBACK_MS = 1500;
/** Safety fallback in case the browser does not dispatch animationend. */
const WALLET_MENU_EXIT_FALLBACK_MS = 250;
/** Give AppKit a short window to publish the active provider after connection. */
const SIGNING_PROVIDER_TIMEOUT_MS = 5000;
/** localStorage prefixes AppKit / WalletConnect use for persisted wallet sessions. */
const SESSION_KEY_PREFIXES = ['@appkit/', 'wc@2:'];

type LoadState = 'idle' | 'loading' | 'ready' | 'error';
type PendingOpenIntent = 'connect-login' | 'wallet-menu' | 'connect-another';
type PendingWalletSelection = { key: string; address: string; connectorId: string };
type RuntimeComponent = ComponentType<WalletRuntimeProps>;

const DISCONNECTED: WalletSnapshot = { address: undefined, isConnected: false, status: undefined };

function shortenAddress(address: string | undefined): string {
  if (!address) return 'Wallet Connected';
  return address.length <= 14 ? address : `${address.slice(0, 5)}…${address.slice(-5)}`;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function hasStoredWalletSession(): boolean {
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && SESSION_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) return true;
    }
  } catch {
    // Storage can be unavailable in privacy-restricted contexts.
  }
  return false;
}

function scheduleIdle(task: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(task, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(task, IDLE_FALLBACK_MS);
  return () => window.clearTimeout(id);
}

type WalletConnectButtonProps = { compactAuthenticated?: boolean; variant?: 'navigation' | 'primary' };

export function WalletConnectButton({ compactAuthenticated = false, variant = 'navigation' }: WalletConnectButtonProps = {}) {
  const { status: identityStatus, isAuthenticated, user, error: identityError, login, logout } = useIdentity();
  const [Runtime, setRuntime] = useState<{ Component: RuntimeComponent } | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('idle');
  const [snapshot, setSnapshot] = useState<WalletSnapshot>(DISCONNECTED);
  const [walletConnections, setWalletConnections] = useState<WalletConnection[]>([]);
  const [activeConnectorId, setActiveConnectorId] = useState<string | null>(null);
  const [walletSwitchPendingKey, setWalletSwitchPendingKey] = useState<string | null>(null);
  const [addingWallet, setAddingWallet] = useState(false);
  const [openReady, setOpenReady] = useState(false);
  const [pendingOpen, setPendingOpen] = useState(false);
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const [walletMenuClosing, setWalletMenuClosing] = useState(false);
  const walletMenuOpenRef = useRef(false);
  const walletMenuClosingRef = useRef(false);
  const [disconnectReady, setDisconnectReady] = useState(false);
  const [endSessionPending, setEndSessionPending] = useState(false);
  const [loginPending, setLoginPending] = useState(false);
  const [signInReady, setSignInReady] = useState(false);
  const [signMessageReady, setSignMessageReady] = useState(false);
  const [signInAddress, setSignInAddress] = useState<string | null>(null);
  const [signInConnectorId, setSignInConnectorId] = useState<string | null>(null);
  const [signMessageAddress, setSignMessageAddress] = useState<string | null>(null);
  const [signMessageConnectorId, setSignMessageConnectorId] = useState<string | null>(null);
  const [signingStatus, setSigningStatus] = useState<WalletSigningStatus>('checking');
  const [actionError, setActionError] = useState<string | null>(null);



  const walletRootRef = useRef<HTMLDivElement>(null);
  const walletMenuRef = useRef<HTMLDivElement>(null);
  const walletButtonRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<WalletOpenFn | null>(null);
  const disconnectRef = useRef<WalletDisconnectFn | null>(null);
  const switchConnectionRef = useRef<WalletSwitchConnectionFn | null>(null);
  const signInRef = useRef<WalletSignInFn | null>(null);
  const signMessageRef = useRef<WalletSignMessageFn | null>(null);
  const signInAddressRef = useRef<string | null>(null);
  const signInConnectorIdRef = useRef<string | null>(null);
  const signMessageAddressRef = useRef<string | null>(null);
  const signMessageConnectorIdRef = useRef<string | null>(null);
  const snapshotRef = useRef<WalletSnapshot>(DISCONNECTED);
  const walletConnectionsRef = useRef<WalletConnection[]>([]);
  const activeConnectorIdRef = useRef<string | null>(null);
  const pendingWalletSelectionRef = useRef<PendingWalletSelection | null>(null);
  const connectAnotherStartKeysRef = useRef<Set<string> | null>(null);
  const connectAnotherStartIdentityRef = useRef<{ address: string | null; connectorId: string | null } | null>(null);
  const connectAnotherInFlightRef = useRef(false);
  const connectAnotherCancelTimerRef = useRef<number | null>(null);
  const loadingRef = useRef(false);
  const mountedRef = useRef(true);
  const [loginRequested, setLoginRequested] = useState(false);
  const [disconnectRecoveryRequired, setDisconnectRecoveryRequired] = useState(false);
  const connectModalExpectedRef = useRef(false);
  const connectModalOpenedRef = useRef(false);
  const connectModalCancelTimerRef = useRef<number | null>(null);
  const signerWaitTimerRef = useRef<number | null>(null);
  const pendingOpenIntentRef = useRef<PendingOpenIntent | null>(null);
  const loginAttemptRef = useRef(false);
  const endSessionInFlightRef = useRef(false);
  const walletSyncLogoutInFlightRef = useRef(false);
  const endSessionHadAccountRef = useRef(false);
  const observedConnectedWalletRef = useRef<string | null>(null);
  const pendingWalletDisconnectRef = useRef(false);
  const walletMenuCloseTimerRef = useRef<number | null>(null);
  const walletSwitchTimeoutRef = useRef<number | null>(null);

  const isConnecting = snapshot.status === 'connecting' || snapshot.status === 'reconnecting';
  const isLoading = pendingOpen && !openReady && loadState !== 'error';
  const isBusy = isConnecting || isLoading || loginRequested || loginPending || endSessionPending
    || addingWallet || walletSwitchPendingKey !== null;

  // ============================================================
  // WALLET MENU — Unified open / close / animation lifecycle
  // ============================================================

  const clearWalletMenuCloseTimer = useCallback(() => {
    if (walletMenuCloseTimerRef.current !== null) {
      window.clearTimeout(walletMenuCloseTimerRef.current);
      walletMenuCloseTimerRef.current = null;
    }
  }, []);

  const finishWalletMenuClose = useCallback(() => {
    clearWalletMenuCloseTimer();
    walletMenuOpenRef.current = false;
    walletMenuClosingRef.current = false;
    setWalletMenuOpen(false);
    setWalletMenuClosing(false);
  }, [clearWalletMenuCloseTimer]);

  const openWalletMenu = useCallback(() => {
    clearWalletMenuCloseTimer();
    walletMenuOpenRef.current = true;
    walletMenuClosingRef.current = false;
    setWalletMenuClosing(false);
    setWalletMenuOpen(true);
  }, [clearWalletMenuCloseTimer]);

  const closeWalletMenu = useCallback(() => {
    if (!walletMenuOpenRef.current || walletMenuClosingRef.current) return;

    walletMenuClosingRef.current = true;
    setWalletMenuClosing(true);
    clearWalletMenuCloseTimer();

    // animationend is the primary completion path. This timer is a safety net
    // for reduced-motion styles, interrupted animations, or CSS being unavailable.
    walletMenuCloseTimerRef.current = window.setTimeout(
      finishWalletMenuClose,
      WALLET_MENU_EXIT_FALLBACK_MS,
    );
  }, [clearWalletMenuCloseTimer, finishWalletMenuClose]);

  const toggleWalletMenu = useCallback(() => {
    if (walletMenuOpenRef.current && !walletMenuClosingRef.current) {
      closeWalletMenu();
    } else {
      openWalletMenu();
    }
  }, [closeWalletMenu, openWalletMenu]);

  /** Remove the menu from the DOM only after its exit animation completes. */
  const handleWalletMenuAnimationEnd = useCallback(
    (event: ReactAnimationEvent<HTMLDivElement>) => {
      // Ignore animation events bubbling from menu children or entrance animations.
      if (event.target !== event.currentTarget) return;
      if (event.animationName !== 'site-wallet-menu-out') return;
      if (!walletMenuClosingRef.current) return;

      finishWalletMenuClose();
    },
    [finishWalletMenuClose],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      clearWalletMenuCloseTimer();
      if (connectModalCancelTimerRef.current !== null) {
        window.clearTimeout(connectModalCancelTimerRef.current);
        connectModalCancelTimerRef.current = null;
      }
      if (signerWaitTimerRef.current !== null) {
        window.clearTimeout(signerWaitTimerRef.current);
        signerWaitTimerRef.current = null;
      }
      if (connectAnotherCancelTimerRef.current !== null) {
        window.clearTimeout(connectAnotherCancelTimerRef.current);
        connectAnotherCancelTimerRef.current = null;
      }
      if (walletSwitchTimeoutRef.current !== null) {
        window.clearTimeout(walletSwitchTimeoutRef.current);
        walletSwitchTimeoutRef.current = null;
      }
    };
  }, [clearWalletMenuCloseTimer]);

  /** Loads the AppKit runtime once; a failed load can be retried. */
  const loadRuntime = useCallback(() => {
    if (!isConfigured || loadingRef.current) return;
    loadingRef.current = true;
    setLoadState('loading');
    import('./WalletConnectRuntime')
      .then((module) => {
        if (!mountedRef.current) return;
        setRuntime({ Component: module.WalletRuntime });
        setLoadState('ready');
      })
      .catch((error: unknown) => {
        console.error('[wallet] failed to load the wallet runtime', error);
        loadingRef.current = false;
        if (!mountedRef.current) return;
        setLoadState('error');
        setPendingOpen(false);
        pendingOpenIntentRef.current = null;
        connectAnotherInFlightRef.current = false;
        connectAnotherStartKeysRef.current = null;
        connectAnotherStartIdentityRef.current = null;
        if (connectAnotherCancelTimerRef.current !== null) {
          window.clearTimeout(connectAnotherCancelTimerRef.current);
          connectAnotherCancelTimerRef.current = null;
        }
        setAddingWallet(false);
        setLoginRequested(false);
        setActionError(getErrorMessage(error, 'Wallet connection could not be loaded.'));
      });
  }, []);

  const walletOptions = useMemo(
    () => getWalletConnectionOptions(walletConnections),
    [walletConnections],
  );

  const clearConnectAnotherTimer = useCallback(() => {
    if (connectAnotherCancelTimerRef.current !== null) {
      window.clearTimeout(connectAnotherCancelTimerRef.current);
      connectAnotherCancelTimerRef.current = null;
    }
  }, []);

  const clearWalletSwitchTimeout = useCallback(() => {
    if (walletSwitchTimeoutRef.current !== null) {
      window.clearTimeout(walletSwitchTimeoutRef.current);
      walletSwitchTimeoutRef.current = null;
    }
  }, []);

  const cancelConnectAnother = useCallback(() => {
    clearConnectAnotherTimer();
    connectAnotherInFlightRef.current = false;
    connectAnotherStartKeysRef.current = null;
    connectAnotherStartIdentityRef.current = null;
    if (pendingOpenIntentRef.current === 'connect-another') {
      pendingOpenIntentRef.current = null;
    }
    setAddingWallet(false);
  }, [clearConnectAnotherTimer]);

  const completePendingWalletSelection = useCallback((address: string | undefined, connectorId: string | null) => {
    const pending = pendingWalletSelectionRef.current;
    if (!pending || !address || pending.address !== address) return;
    if (pending.connectorId && connectorId && pending.connectorId !== connectorId) return;

    pendingWalletSelectionRef.current = null;
    setWalletSwitchPendingKey(null);
    clearWalletSwitchTimeout();
    setLoginRequested(true);
  }, [clearWalletSwitchTimeout]);

  const handleConnections = useCallback((next: WalletConnectionsSnapshot) => {
    const nextConnections = next.connections ?? [];
    const previousActiveConnectorId = activeConnectorIdRef.current;
    walletConnectionsRef.current = nextConnections;
    activeConnectorIdRef.current = next.activeConnectorId ?? null;
    setWalletConnections(nextConnections);
    setActiveConnectorId(next.activeConnectorId ?? null);

    completePendingWalletSelection(snapshotRef.current.address, next.activeConnectorId ?? null);

    const initialKeys = connectAnotherStartKeysRef.current;
    if (!connectAnotherInFlightRef.current || !initialKeys) return;

    // If the first Reown connection snapshot arrives after the user clicked
    // Connect another wallet, classify the already-active wallet as existing
    // rather than treating it as the newly added connection.
    const currentAddress = snapshotRef.current.isConnected ? snapshotRef.current.address : undefined;
    if (currentAddress) {
      for (const option of getWalletConnectionOptions(nextConnections)) {
        const isCurrentConnection = previousActiveConnectorId
          ? option.connectorId === previousActiveConnectorId
          : option.address === currentAddress;
        if (option.address === currentAddress && isCurrentConnection) initialKeys.add(option.key);
      }
    }

    const addedWallet = findNewWalletConnectionOption(nextConnections, initialKeys);
    if (!addedWallet) return;

    if (activeConnectorIdRef.current === addedWallet.connectorId) {
      if (snapshotRef.current.address === addedWallet.address) {
        cancelConnectAnother();
        setLoginRequested(true);
      }
      // AppKit has already made the replacement wallet active. When its account
      // snapshot is still catching up, let handleSnapshot compare against the
      // saved baseline and continue sign-in; do not call switchConnection on
      // the only connection in a single-wallet project.
      return;
    }

    cancelConnectAnother();
    const switchConnection = switchConnectionRef.current;
    if (!switchConnection) {
      setActionError('Wallet switching is not ready yet. Please choose the wallet again.');
      return;
    }

    pendingWalletSelectionRef.current = {
      key: addedWallet.key,
      address: addedWallet.address,
      connectorId: addedWallet.connectorId,
    };
    setWalletSwitchPendingKey(addedWallet.key);
    clearWalletSwitchTimeout();
    walletSwitchTimeoutRef.current = window.setTimeout(() => {
      walletSwitchTimeoutRef.current = null;
      if (!pendingWalletSelectionRef.current) return;
      pendingWalletSelectionRef.current = null;
      setWalletSwitchPendingKey(null);
      setActionError('The selected wallet did not become active. Please try connecting it again.');
    }, 8000);

    void switchConnection({ connection: addedWallet.connection, address: addedWallet.address }).catch((error: unknown) => {
      pendingWalletSelectionRef.current = null;
      setWalletSwitchPendingKey(null);
      clearWalletSwitchTimeout();
      setActionError(getErrorMessage(error, 'Could not switch to the newly connected wallet.'));
    });
  }, [cancelConnectAnother, clearWalletSwitchTimeout, completePendingWalletSelection]);

  const handleSwitchConnectionReady = useCallback((switchConnection: WalletSwitchConnectionFn | null) => {
    switchConnectionRef.current = switchConnection;
  }, []);

  const handleSnapshot = useCallback((next: WalletSnapshot) => {
    const previous = snapshotRef.current;
    if (previous.address === next.address && previous.isConnected === next.isConnected && previous.status === next.status) return;
    snapshotRef.current = next;
    setSnapshot(next);
    window.dispatchEvent(new CustomEvent('maze:wallet-snapshot', { detail: next }));
    completePendingWalletSelection(next.address, activeConnectorIdRef.current);

    // Without Reown Multiwallet Linking, AppKit may replace the active
    // connection instead of retaining two connections simultaneously. Compare
    // against the identity captured when the user opened Connect Another so a
    // disconnect/reconnect edge does not lose the explicit sign-in intent.
    const connectAnotherBaseline = connectAnotherStartIdentityRef.current;
    if (connectAnotherInFlightRef.current && next.isConnected && next.address
      && connectAnotherBaseline
      && isDifferentWalletConnection(connectAnotherBaseline, {
        address: next.address,
        connectorId: activeConnectorIdRef.current,
      })) {
      cancelConnectAnother();
      setLoginRequested(true);
    }

    // Record connection edges synchronously with the provider event. This avoids
    // missing a fast connect/disconnect pair before React commits the next effect.
    if (next.isConnected && next.address) {
      observedConnectedWalletRef.current = next.address;
      pendingWalletDisconnectRef.current = false;
      connectModalExpectedRef.current = false;
      connectModalOpenedRef.current = false;
      if (connectModalCancelTimerRef.current !== null) {
        window.clearTimeout(connectModalCancelTimerRef.current);
        connectModalCancelTimerRef.current = null;
      }
    } else if (previous.isConnected) {
      // A temporary disconnect edge can occur during AppKit reconnect/account
      // restoration. Record it for reconciliation, but do not cancel an explicit
      // login intent until the wallet reaches a stable disconnected state.
      observedConnectedWalletRef.current = null;
      pendingWalletDisconnectRef.current = true;
    }

    const isTransientWalletState = next.status === 'connecting' || next.status === 'reconnecting';
    if (!next.isConnected && !isTransientWalletState) {
      setLoginRequested(false);
      if (previous.isConnected) setDisconnectRecoveryRequired(false);

      closeWalletMenu();

      setActionError(null);
      loginAttemptRef.current = false;
    }
  }, [cancelConnectAnother, closeWalletMenu, completePendingWalletSelection]);

  const handleReady = useCallback((open: WalletOpenFn | null) => {
    openRef.current = open;
    setOpenReady(open !== null);
  }, []);

  /**
   * A pending sign-in intent belongs to the Connect flow the user explicitly
   * opened. If they dismiss that modal without connecting, cancel the intent
   * so a later external wallet connection cannot trigger a surprise signature.
   */
  const handleModalOpenChange = useCallback((isOpen: boolean) => {
    if (isOpen) {
      clearConnectAnotherTimer();
      // A quick reopen must supersede the cancellation grace timer from the
      // previous modal close, otherwise that stale timer could cancel this login.
      if (connectModalCancelTimerRef.current !== null) {
        window.clearTimeout(connectModalCancelTimerRef.current);
        connectModalCancelTimerRef.current = null;
      }
      if (connectModalExpectedRef.current) connectModalOpenedRef.current = true;
      return;
    }

    if (connectAnotherInFlightRef.current) {
      clearConnectAnotherTimer();
      // The currently connected wallet remains active while the Connect modal is
      // open, so the normal disconnected-session cancellation check is not enough.
      connectAnotherCancelTimerRef.current = window.setTimeout(() => {
        connectAnotherCancelTimerRef.current = null;
        if (connectAnotherInFlightRef.current) cancelConnectAnother();
      }, 700);
    }

    if (!connectModalExpectedRef.current || !connectModalOpenedRef.current) return;

    connectModalExpectedRef.current = false;
    connectModalOpenedRef.current = false;

    if (connectModalCancelTimerRef.current !== null) {
      window.clearTimeout(connectModalCancelTimerRef.current);
    }

    // Give the account subscription a short turn to publish a just-completed
    // connection before deciding that the user cancelled the Connect modal.
    connectModalCancelTimerRef.current = window.setTimeout(() => {
      connectModalCancelTimerRef.current = null;
      const current = snapshotRef.current;
      if (current.isConnected || current.status === 'connecting' || current.status === 'reconnecting') return;
      setLoginRequested(false);
      setPendingOpen(false);
      pendingOpenIntentRef.current = null;
    }, 120);
  }, [cancelConnectAnother, clearConnectAnotherTimer]);

  const handleDisconnectReady = useCallback((disconnect: WalletDisconnectFn | null) => {
    disconnectRef.current = disconnect;
    setDisconnectReady(disconnect !== null);
  }, []);

  const handleSignInReady = useCallback((signIn: WalletSignInFn | null, address: string | null, connectorId: string | null) => {
    signInRef.current = signIn;
    signInAddressRef.current = signIn ? address : null;
    signInConnectorIdRef.current = signIn ? connectorId : null;
    setSignInAddress(signIn ? address : null);
    setSignInConnectorId(signIn ? connectorId : null);
    setSignInReady(signIn !== null);
  }, []);

  const handleSignMessageReady = useCallback((signMessage: WalletSignMessageFn | null, address: string | null, connectorId: string | null) => {
    signMessageRef.current = signMessage;
    signMessageAddressRef.current = signMessage ? address : null;
    signMessageConnectorIdRef.current = signMessage ? connectorId : null;
    setSignMessageAddress(signMessage ? address : null);
    setSignMessageConnectorId(signMessage ? connectorId : null);
    setSignMessageReady(signMessage !== null);
  }, []);

  const handleSigningStatusChange = useCallback((nextStatus: WalletSigningStatus) => {
    setSigningStatus(nextStatus);
  }, []);

  const performLogin = useCallback(async () => {
    const address = snapshotRef.current.address;
    const activeConnectorId = activeConnectorIdRef.current;
    const signIn = isWalletSignerForActiveConnection({
      walletAddress: address,
      signerAddress: signInAddressRef.current,
      activeConnectorId,
      signerConnectorId: signInConnectorIdRef.current,
    }) ? signInRef.current : null;
    const signMessage = isWalletSignerForActiveConnection({
      walletAddress: address,
      signerAddress: signMessageAddressRef.current,
      activeConnectorId,
      signerConnectorId: signMessageConnectorIdRef.current,
    }) ? signMessageRef.current : null;
    if (!snapshotRef.current.isConnected || !address || (!signIn && !signMessage) || loginAttemptRef.current) return;

    loginAttemptRef.current = true;
    closeWalletMenu();
    setActionError(null);
    setLoginPending(true);
    try {
      await login({
        walletAddress: address,
        signIn: signIn ?? undefined,
        signMessage: signIn ? undefined : signMessage ?? undefined,
        isWalletConnected: () => snapshotRef.current.isConnected && snapshotRef.current.address === address,
      });
      closeWalletMenu();
      setActionError(null);
    } catch (error) {
      setActionError(getErrorMessage(error, 'Wallet sign-in was not completed.'));
      setLoginRequested(false);
      loginAttemptRef.current = false;
    } finally {
      setLoginPending(false);
    }
  }, [login, closeWalletMenu]);

  const handleSelectConnectedWallet = useCallback((option: WalletConnectionOption) => {
    if (isBusy) return;
    setActionError(null);

    const isAlreadyActive = snapshotRef.current.isConnected
      && snapshotRef.current.address === option.address
      && (!activeConnectorIdRef.current || activeConnectorIdRef.current === option.connectorId);

    if (isAlreadyActive) {
      if (signingStatus === 'unsupported') {
        pendingOpenIntentRef.current = 'wallet-menu';
        setPendingOpen(true);
        loadRuntime();
        return;
      }
      setLoginRequested(true);
      return;
    }

    const switchConnection = switchConnectionRef.current;
    if (!switchConnection) {
      setActionError('Wallet manager is still loading. Please try again.');
      loadRuntime();
      return;
    }

    pendingWalletSelectionRef.current = {
      key: option.key,
      address: option.address,
      connectorId: option.connectorId,
    };
    setWalletSwitchPendingKey(option.key);
    setActionError(null);
    clearWalletSwitchTimeout();
    walletSwitchTimeoutRef.current = window.setTimeout(() => {
      walletSwitchTimeoutRef.current = null;
      if (!pendingWalletSelectionRef.current) return;
      pendingWalletSelectionRef.current = null;
      setWalletSwitchPendingKey(null);
      setActionError('The selected wallet did not become active. Please try again.');
    }, 8000);

    void switchConnection({ connection: option.connection, address: option.address }).catch((error: unknown) => {
      pendingWalletSelectionRef.current = null;
      setWalletSwitchPendingKey(null);
      clearWalletSwitchTimeout();
      setActionError(getErrorMessage(error, 'Could not switch to the selected wallet.'));
    });
  }, [clearWalletSwitchTimeout, isBusy, loadRuntime, signingStatus, walletSwitchPendingKey]);

  const handleConnectAnotherWallet = useCallback(() => {
    if (isBusy || addingWallet || walletSwitchPendingKey !== null) return;
    setActionError(null);

    const knownKeys = new Set(getWalletConnectionOptions(walletConnectionsRef.current).map((option) => option.key));
    if (snapshotRef.current.address && activeConnectorIdRef.current) {
      knownKeys.add(`${activeConnectorIdRef.current}:${snapshotRef.current.address}`);
    }

    // Save the active wallet before opening the same official Connect flow used
    // by the first wallet button. Pro/Enterprise projects may add another live
    // connection; single-wallet projects replace the active wallet and continue
    // the same Maze sign-in flow after the replacement is published.
    connectAnotherStartKeysRef.current = knownKeys;
    connectAnotherStartIdentityRef.current = {
      address: snapshotRef.current.address ?? null,
      connectorId: activeConnectorIdRef.current,
    };
    connectAnotherInFlightRef.current = true;
    setAddingWallet(true);
    pendingOpenIntentRef.current = 'connect-another';
    setPendingOpen(true);
    loadRuntime();
  }, [addingWallet, isBusy, loadRuntime, walletSwitchPendingKey]);

  /**
   * Ends the Maze account session and the active wallet connection as one user action.
   * Revoke the server session first; if that fails, keep the wallet connected so the
   * user is not left in an ambiguous half-signed-out state.
   */
  const handleEndSession = useCallback(async () => {
    if (endSessionInFlightRef.current) return;

    const shouldLogout = isAuthenticated;
    const shouldDisconnect = snapshotRef.current.isConnected;
    if (!shouldLogout && !shouldDisconnect) return;

    endSessionInFlightRef.current = true;
    endSessionHadAccountRef.current = shouldLogout;
    setEndSessionPending(true);
    setActionError(null);
    closeWalletMenu();
    walletButtonRef.current?.focus();

    try {
      await runWalletSessionTeardown({
        hasAuthenticatedSession: shouldLogout,
        isWalletConnected: () => shouldDisconnect && snapshotRef.current.isConnected,
        logout,
        disconnect: disconnectRef.current
          ? () => disconnectRef.current?.()
          : undefined,
      });
      if (shouldLogout) loginAttemptRef.current = false;
      setDisconnectRecoveryRequired(false);
      closeWalletMenu();
      setActionError(null);
    } catch (endError) {
      console.error('[wallet] failed to complete the account disconnect action', endError);

      if (endError instanceof WalletSessionTeardownError && endError.sessionRevoked) {
        loginAttemptRef.current = false;

        if (snapshotRef.current.isConnected) {
          setDisconnectRecoveryRequired(true);
          setActionError(
            'Your Maze session is closed, but the wallet is still connected. Click the wallet button to retry disconnecting it.'
          );
        } else {
          setDisconnectRecoveryRequired(false);
          setActionError(null);
          closeWalletMenu();
        }
      } else {
        setActionError(
          getErrorMessage(endError, 'Could not finish signing out. Please try again.')
        );

        if (isAuthenticated) openWalletMenu();
      }
    } finally {
      endSessionInFlightRef.current = false;
      setEndSessionPending(false);
    }
  }, [isAuthenticated, logout, closeWalletMenu, openWalletMenu]);

  /**
   * A disconnect made the Reown modal or in the wallet itself is also an
   * explicit disconnect intent. Keep the Maze session in sync with that action.
   */
  const logoutAfterWalletChange = useCallback(async (reason: 'disconnected' | 'account-changed') => {
    if (!isAuthenticated || endSessionInFlightRef.current || walletSyncLogoutInFlightRef.current) return;

    walletSyncLogoutInFlightRef.current = true;
    endSessionInFlightRef.current = true;
    endSessionHadAccountRef.current = true;
    setEndSessionPending(true);
    setActionError(null);
    closeWalletMenu();

    try {
      await logout();
      loginAttemptRef.current = false;
      closeWalletMenu();
    } catch (syncError) {
      const detail = getErrorMessage(syncError, 'Please try signing out again.');
      setActionError(reason === 'disconnected'
        ? `The wallet is disconnected, but the Maze session could not be closed. ${detail}`
        : `The active wallet changed, but the previous Maze session could not be closed. ${detail}`);
      if (reason === 'account-changed') setLoginRequested(false);
      // With no connected wallet, the authenticated account menu is the only
      // place that can expose a retryable Log out action. For account mismatch,
      // keep the feedback on the main button because the old account menu is
      // intentionally hidden until the wallet identity is reconciled.
      if (reason === 'disconnected' && !snapshotRef.current.isConnected) {
        openWalletMenu();
      }
    } finally {
      walletSyncLogoutInFlightRef.current = false;
      endSessionInFlightRef.current = false;
      setEndSessionPending(false);
    }
  }, [isAuthenticated, logout, closeWalletMenu, openWalletMenu]);

  // Returning users: restore the wallet session on idle; AppKit remains out of the initial bundle.
  useEffect(() => {
    if (!isConfigured || !hasStoredWalletSession()) return undefined;
    return scheduleIdle(loadRuntime);
  }, [loadRuntime]);

  // Keep an authenticated Maze account bound to the wallet that proved ownership.
  // A stable external disconnect or account switch revokes that account session.
  // AppKit's reconnecting/connecting states are transient and must never log users out.
  useEffect(() => {
    if (snapshot.isConnected && snapshot.address) {
      observedConnectedWalletRef.current = snapshot.address;
      pendingWalletDisconnectRef.current = false;

      if (isAuthenticated && user?.walletAddress !== snapshot.address) {
        void logoutAfterWalletChange('account-changed');
      }
      return;
    }

    if (snapshot.status === 'connecting' || snapshot.status === 'reconnecting') return;

    if (observedConnectedWalletRef.current) {
      observedConnectedWalletRef.current = null;
      pendingWalletDisconnectRef.current = true;
    }

    if (!pendingWalletDisconnectRef.current) return;
    if (identityStatus === 'checking' || identityStatus === 'authenticating') return;

    pendingWalletDisconnectRef.current = false;
    if (isAuthenticated) {
      void logoutAfterWalletChange('disconnected');
    }
  }, [
    snapshot.isConnected,
    snapshot.address,
    snapshot.status,
    identityStatus,
    isAuthenticated,
    user?.walletAddress,
    logoutAfterWalletChange,
  ]);

  // Move focus into the account menu after it opens; the trigger remains its
  // return point for Escape and explicit teardown actions.
  useEffect(() => {
    if (!walletMenuOpen || walletMenuClosing) return;
    const firstItem = walletMenuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)');
    firstItem?.focus();
  }, [walletMenuOpen, walletMenuClosing]);

  // Close on outside click or Escape and provide the expected menu arrow-key model.
  // Keep the menu mounted until its exit animation finishes.
  useEffect(() => {
    if (!walletMenuOpen || walletMenuClosing) return undefined;

    const handlePointerDown = (event: PointerEvent) => {
      if (!walletRootRef.current?.contains(event.target as Node)) {
        closeWalletMenu();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeWalletMenu();
        walletButtonRef.current?.focus();
        return;
      }

      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const items = Array.from(
        walletMenuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [],
      );
      if (!items.length) return;

      event.preventDefault();
      const currentIndex = items.indexOf(document.activeElement as HTMLElement);
      let nextIndex = currentIndex;
      if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = items.length - 1;
      else if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1 + items.length) % items.length;
      else if (event.key === 'ArrowUp') nextIndex = (currentIndex <= 0 ? items.length : currentIndex) - 1;
      items[nextIndex]?.focus();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    walletMenuOpen,
    walletMenuClosing,
    closeWalletMenu,
  ]);

  // Only an explicit user action can request a signature. Restoring a persisted
  // AppKit wallet connection on page load never triggers a surprise SIWS prompt.
  // After the user starts Connect, continue automatically once the same wallet is
  // stably connected, Identity restoration is complete, and a signer is available.
  const signerMatchesActiveWallet = Boolean(
    (signInReady && isWalletSignerForActiveConnection({
      walletAddress: snapshot.address,
      signerAddress: signInAddress,
      activeConnectorId,
      signerConnectorId: signInConnectorId,
    }))
    || (signMessageReady && isWalletSignerForActiveConnection({
      walletAddress: snapshot.address,
      signerAddress: signMessageAddress,
      activeConnectorId,
      signerConnectorId: signMessageConnectorId,
    }))
  );
  const authenticatorReady = signerMatchesActiveWallet;

  // A provider can appear a moment after the account snapshot. Wait briefly,
  // but never leave the primary button locked forever for an unsupported wallet.
  useEffect(() => {
    if (!loginRequested || !snapshot.isConnected || signingStatus !== 'checking') return undefined;
    if (identityStatus === 'checking' || identityStatus === 'authenticating' || endSessionPending) return undefined;

    if (signerWaitTimerRef.current !== null) {
      window.clearTimeout(signerWaitTimerRef.current);
    }
    signerWaitTimerRef.current = window.setTimeout(() => {
      signerWaitTimerRef.current = null;
      if (!mountedRef.current || !snapshotRef.current.isConnected) return;
      const activeAddress = snapshotRef.current.address;
      const hasActiveSigner = Boolean(
        (signInRef.current && isWalletSignerForActiveConnection({
          walletAddress: activeAddress,
          signerAddress: signInAddressRef.current,
          activeConnectorId: activeConnectorIdRef.current,
          signerConnectorId: signInConnectorIdRef.current,
        }))
        || (signMessageRef.current && isWalletSignerForActiveConnection({
          walletAddress: activeAddress,
          signerAddress: signMessageAddressRef.current,
          activeConnectorId: activeConnectorIdRef.current,
          signerConnectorId: signMessageConnectorIdRef.current,
        }))
      );
      if (hasActiveSigner) return;
      setLoginRequested(false);
      setSigningStatus('unsupported');
      setActionError('The wallet signing provider is not ready. Reopen the wallet or choose a compatible Solana wallet.');
    }, SIGNING_PROVIDER_TIMEOUT_MS);

    return () => {
      if (signerWaitTimerRef.current !== null) {
        window.clearTimeout(signerWaitTimerRef.current);
        signerWaitTimerRef.current = null;
      }
    };
  }, [loginRequested, snapshot.isConnected, snapshot.address, signingStatus, identityStatus, endSessionPending]);

  useEffect(() => {
    if (!loginRequested) return;
    if (!snapshot.isConnected || !snapshot.address) return;
    if (snapshot.status === 'connecting' || snapshot.status === 'reconnecting') return;
    if (identityStatus === 'checking' || identityStatus === 'authenticating') return;
    if (endSessionPending || endSessionInFlightRef.current || loginAttemptRef.current) return;
    if (signingStatus === 'checking' || !signerMatchesActiveWallet) return;

    if (isAuthenticated) {
      // A restored session for this same wallet is already authenticated. If it
      // belongs to another wallet, the reconciliation effect above revokes it;
      // preserve this explicit intent and sign in after that logout completes.
      if (user?.walletAddress === snapshot.address) setLoginRequested(false);
      return;
    }

    if (signingStatus === 'unsupported' || !authenticatorReady) {
      setLoginRequested(false);
      setActionError('This wallet does not support a compatible Solana sign-in method. Reopen the wallet and choose another wallet.');
      return;
    }

    if (identityStatus !== 'anonymous' && identityStatus !== 'error') return;

    setLoginRequested(false);
    void performLogin();
  }, [
    loginRequested,
    snapshot.isConnected,
    snapshot.address,
    snapshot.status,
    authenticatorReady,
    signerMatchesActiveWallet,
    signInAddress,
    signInConnectorId,
    signMessageAddress,
    signMessageConnectorId,
    signingStatus,
    identityStatus,
    endSessionPending,
    isAuthenticated,
    user?.walletAddress,
    performLogin,
  ]);

  // A click that arrived before the runtime was ready opens the official AppKit modal.
  useEffect(() => {
    if (!pendingOpen || !openReady) return undefined;

    const fire = () => {
      setPendingOpen(false);
      const intent = pendingOpenIntentRef.current;
      pendingOpenIntentRef.current = null;
      const isAlreadyConnected = snapshotRef.current.isConnected;
      const forceConnectView = intent === 'connect-login' || intent === 'connect-another';

      // If this was the primary Connect & sign-in action and AppKit restored
      // the wallet while the modal was being prepared, skip the unnecessary
      // Account modal. The explicit login intent effect will sign in directly.
      if (intent === 'connect-login' && isAlreadyConnected) return;

      const isConnectFlow = forceConnectView || !isAlreadyConnected;
      const options: WalletOpenOptions = isConnectFlow
        ? { view: 'Connect', namespace: 'solana' }
        : { view: 'Account' };
      if (isConnectFlow) {
        if (connectModalCancelTimerRef.current !== null) {
          window.clearTimeout(connectModalCancelTimerRef.current);
          connectModalCancelTimerRef.current = null;
        }
        connectModalExpectedRef.current = true;
        connectModalOpenedRef.current = false;
      }
      // Defer the first AppKit render until after the click event has completed.
      window.setTimeout(() => {
        try {
          void Promise.resolve(openRef.current?.(options)).catch((error: unknown) => {
            console.error('[wallet] failed to open the wallet modal', error);
            if (isConnectFlow) {
              connectModalExpectedRef.current = false;
              connectModalOpenedRef.current = false;
              pendingOpenIntentRef.current = null;
              cancelConnectAnother();
              setLoginRequested(false);
              setActionError(getErrorMessage(error, 'Wallet connection could not be opened.'));
            }
          });
        } catch (error) {
          console.error('[wallet] failed to open the wallet modal', error);
          if (isConnectFlow) {
            connectModalExpectedRef.current = false;
            connectModalOpenedRef.current = false;
            pendingOpenIntentRef.current = null;
            cancelConnectAnother();
            setLoginRequested(false);
            setActionError(getErrorMessage(error, 'Wallet connection could not be opened.'));
          }
        }
      }, 0);
    };

    if (snapshot.status !== 'reconnecting') {
      fire();
      return undefined;
    }
    const timer = window.setTimeout(fire, RECONNECT_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [cancelConnectAnother, pendingOpen, openReady, snapshot.status]);

  if (!isConfigured && !isAuthenticated && !snapshot.isConnected) {
    return (
      <button
        className={`nav-wallet-button${variant === 'primary' ? ' is-primary' : ''}`}
        type="button"
        data-nav-action="connect-wallet"
        disabled
        title="Set VITE_REOWN_PROJECT_ID in the build environment to enable wallet connections."
        aria-label="Wallet connection is not configured"
      >
        <span>Connect Wallet</span>
      </button>
    );
  }

  const { address, isConnected, status } = snapshot;
  const walletIdentityMismatch = Boolean(isAuthenticated && isConnected && user?.walletAddress !== address);
  const showAuthenticatedAccount = isAuthenticated && !walletIdentityMismatch;
  const displayName = user?.username || shortenAddress(user?.walletAddress || address);
  const accountSeed = user?.id || address || user?.walletAddress || 'maze-user';

  return (
    <>
      <div className={`nav-wallet-wrap${variant === 'primary' ? ' nav-wallet-wrap--access' : ''}`} ref={walletRootRef}>
        {variant === 'primary' && !isAuthenticated && walletOptions.length > 0 ? (
          <div className="site-access-wallet-options" role="group" aria-label="Connected Solana wallets">
            {walletOptions.map((option, index) => {
              const isActiveWallet = snapshot.isConnected
                && snapshot.address === option.address
                && (!activeConnectorId || activeConnectorId === option.connectorId);
              const isSwitchingThisWallet = walletSwitchPendingKey === option.key;
              const addressLabel = formatWalletAddress(option.address);
              const walletLabel = `${option.walletName} · ${addressLabel}`;

              return (
                <button
                  key={option.key}
                  ref={index === 0 ? walletButtonRef : undefined}
                  className={`nav-wallet-button is-primary is-connected site-access-wallet-choice${isActiveWallet ? ' is-active-wallet' : ''}`}
                  type="button"
                  data-nav-action="connect-wallet"
                  data-wallet-address={option.address}
                  data-wallet-connector={option.connectorId}
                  aria-current={isActiveWallet ? 'true' : undefined}
                  aria-busy={isBusy || isSwitchingThisWallet}
                  disabled={isBusy || addingWallet || walletSwitchPendingKey !== null}
                  aria-label={`Sign in with ${option.walletName}, ${option.address}`}
                  title={isActiveWallet ? `${walletLabel} · currently active` : walletLabel}
                  onPointerEnter={loadRuntime}
                  onFocus={loadRuntime}
                  onTouchStart={loadRuntime}
                  onClick={() => handleSelectConnectedWallet(option)}
                >
                  <span className="nav-wallet-indicator" aria-hidden="true" />
                  <span className="nav-wallet-address">
                    {isSwitchingThisWallet ? 'Switching wallet…' : loginPending && isActiveWallet ? 'Signing in…' : addressLabel}
                  </span>
                  {isActiveWallet ? <span className="site-access-wallet-current">Current</span> : null}
                </button>
              );
            })}
          </div>
        ) : (
        <button
          ref={walletButtonRef}
          className={`nav-wallet-button${variant === 'primary' ? ' is-primary' : ''}${isConnected || isAuthenticated ? ' is-connected' : ''}${showAuthenticatedAccount ? ' is-authenticated' : ''}${showAuthenticatedAccount && compactAuthenticated ? ' is-compact-account' : ''}`}
          type="button"
          data-nav-action="connect-wallet"
          data-wallet-status={status ?? 'disconnected'}
          data-wallet-load={loadState}
          data-identity-status={identityStatus}
          aria-busy={isBusy}
          disabled={isBusy}
          aria-haspopup={showAuthenticatedAccount ? 'menu' : undefined}
          aria-expanded={showAuthenticatedAccount ? walletMenuOpen && !walletMenuClosing : undefined}
          aria-controls={showAuthenticatedAccount && (walletMenuOpen || walletMenuClosing) ? 'nav-wallet-menu' : undefined}
          aria-describedby={!showAuthenticatedAccount && actionError ? 'nav-wallet-feedback' : undefined}
          aria-label={disconnectRecoveryRequired
            ? 'Retry wallet disconnect'
            : showAuthenticatedAccount
              ? `Maze account ${displayName}. Open account menu`
              : isConnected && signingStatus === 'unsupported'
                ? 'Open wallet to choose a compatible signing provider'
                : isConnected
                  ? `Connected wallet ${address ?? ''}. Click to sign in to Maze`
                : 'Connect Solana wallet'}
          title={actionError || (showAuthenticatedAccount && compactAuthenticated
            ? `Account options for ${displayName}`
            : disconnectRecoveryRequired
            ? 'The Maze session is closed. Click to retry wallet disconnect.'
            : loadState === 'error'
              ? 'Wallet failed to load. Click to retry.'
              : isConnected && !showAuthenticatedAccount && signingStatus === 'unsupported'
                ? 'This wallet cannot sign in. Click to reopen the wallet panel.'
                : isConnected && !showAuthenticatedAccount
                  ? 'Wallet connected. Click to sign in to Maze.'
                : undefined)}
          onPointerEnter={loadRuntime}
          onFocus={loadRuntime}
          onTouchStart={loadRuntime}
          onClick={() => {
            setActionError(null);

            if (disconnectRecoveryRequired) {
              void handleEndSession();
              return;
            }

            if (showAuthenticatedAccount) {
              toggleWalletMenu();
              return;
            }

            // An account switch must revoke the old account session first. Keep
            // the explicit login request armed so the new wallet signs in only
            // after that server-side logout succeeds.
            if (walletIdentityMismatch) {
              setLoginRequested(true);
              void logoutAfterWalletChange('account-changed');
              return;
            }

            // If the connected wallet cannot sign, let the user reopen Reown's
            // wallet panel to disconnect it and select a compatible provider.
            if (isConnected && signingStatus === 'unsupported') {
              pendingOpenIntentRef.current = 'wallet-menu';
              setPendingOpen(true);
              loadRuntime();
              return;
            }

            // Already-connected wallets go straight to the single Maze sign-in
            // request. A disconnected wallet opens Connect, then the effect above
            // continues automatically once AppKit publishes the stable account.
            setLoginRequested(true);
            if (isConnected) return;

            pendingOpenIntentRef.current = 'connect-login';
            setPendingOpen(true);
            loadRuntime();
          }}
        >
          {showAuthenticatedAccount && user ? (
            endSessionPending ? (
              <span className="nav-wallet-address">Signing out…</span>
            ) : compactAuthenticated ? (
              <svg className="nav-wallet-account-menu-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="5" cy="12" r="1.7" />
                <circle cx="12" cy="12" r="1.7" />
                <circle cx="19" cy="12" r="1.7" />
              </svg>
            ) : (
              <>
                <UserAvatar seed={accountSeed} imageUrl={user.avatarUrl} />
                <span className="nav-wallet-address">{displayName}</span>
              </>
            )
          ) : isConnected ? (
            <>
              <span className="nav-wallet-indicator" aria-hidden="true" />
              <span className="nav-wallet-address">
                {loginPending ? 'Signing in…' : loginRequested ? 'Preparing sign-in…' : endSessionPending ? 'Signing out…' : disconnectRecoveryRequired ? 'Retry disconnect' : signingStatus === 'unsupported' ? 'Choose wallet' : shortenAddress(address)}
              </span>
            </>
          ) : (
            <span>{isConnecting ? 'Connecting…' : isLoading ? 'Loading wallet…' : loginRequested ? 'Waiting for wallet…' : 'Connect Wallet'}</span>
          )}
        </button>
        )}

        {variant === 'primary' && !isAuthenticated && (snapshot.isConnected || walletOptions.length > 0) ? (
          <button
            className="nav-wallet-button is-primary site-access-wallet-add"
            type="button"
            data-nav-action="connect-another-wallet"
            disabled={isBusy || addingWallet || walletSwitchPendingKey !== null || !isConfigured}
            aria-busy={addingWallet}
            onPointerEnter={loadRuntime}
            onFocus={loadRuntime}
            onTouchStart={loadRuntime}
            onClick={handleConnectAnotherWallet}
          >
            <span>{addingWallet || (pendingOpen && pendingOpenIntentRef.current === 'connect-another') ? 'Opening wallet selection…' : 'Connect another wallet'}</span>
          </button>
        ) : null}

        {!showAuthenticatedAccount && (actionError || identityError) ? (
          <div id="nav-wallet-feedback" className="nav-wallet-feedback" role="alert">
            {actionError || identityError}
          </div>
        ) : null}

        {((showAuthenticatedAccount && walletMenuOpen) || walletMenuClosing) ? (
          <div
            ref={walletMenuRef}
            className={`nav-wallet-menu${walletMenuClosing ? ' is-closing' : ''}`}
            id="nav-wallet-menu"
            role="menu"
            aria-label="Account options"
            aria-busy={endSessionPending || loginPending}
            aria-hidden={walletMenuClosing ? true : undefined}
            inert={walletMenuClosing}
            onAnimationEnd={handleWalletMenuAnimationEnd}
          >
            {(isAuthenticated || walletMenuClosing) ? (
              <a
                className="nav-wallet-menu-item"
                href={getSiteRoutePath('profile')}
                role="menuitem"
                tabIndex={walletMenuClosing ? -1 : undefined}
                onClick={closeWalletMenu}
              >
                <span className="nav-wallet-menu-icon" aria-hidden="true">
                  <svg className="theme-svg-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="8" r="3.2" />
                    <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
                  </svg>
                </span>
                <span className="nav-wallet-menu-label">Profile</span>
              </a>
            ) : null}

            <button
              className="nav-wallet-menu-item"
              type="button"
              role="menuitem"
              disabled={walletMenuClosing || !isConfigured || (!openReady && loadState === 'loading')}
              tabIndex={walletMenuClosing ? -1 : undefined}
              onClick={() => {
                closeWalletMenu();
                pendingOpenIntentRef.current = 'wallet-menu';
                setPendingOpen(true);
                loadRuntime();
              }}
            >
              <span className="nav-wallet-menu-icon" aria-hidden="true">
                <svg className="theme-svg-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="6" width="18" height="14" rx="2" />
                  <path d="M3 9h18M16 14h2" />
                </svg>
              </span>
              <span className="nav-wallet-menu-label">Wallet</span>
            </button>

            {(isConnected || isAuthenticated || walletMenuClosing) ? (
              <button
                className="nav-wallet-menu-item"
                type="button"
                role="menuitem"
                disabled={walletMenuClosing || endSessionPending || loginPending || (isConnected && !disconnectReady)}
                tabIndex={walletMenuClosing ? -1 : undefined}
                onClick={() => { void handleEndSession(); }}
              >
                <span className="nav-wallet-menu-icon" aria-hidden="true">
                  <svg className="theme-svg-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2.8v8.7" />
                    <path d="M7.2 5.8a8 8 0 1 0 9.6 0" />
                    {isAuthenticated ? <path d="M15.5 15.5 19 19m0-3.5V19h-3.5" /> : null}
                  </svg>
                </span>
                <span className="nav-wallet-menu-label" aria-live="polite">
                  {endSessionPending
                    ? (endSessionHadAccountRef.current
                      ? (snapshot.isConnected ? 'Disconnecting & signing out…' : 'Signing out…')
                      : 'Disconnecting…')
                    : isAuthenticated && isConnected
                      ? 'Disconnect & log out'
                      : isConnected
                        ? 'Disconnect wallet'
                        : 'Log out'}
                </span>
              </button>
            ) : null}

            {actionError || identityError ? (
              <span className="nav-wallet-menu-error" role="alert">{actionError || identityError}</span>
            ) : null}
          </div>
        ) : null}
      </div>
      {Runtime ? (
        <Runtime.Component
          onSnapshot={handleSnapshot}
          onReady={handleReady}
          onModalOpenChange={handleModalOpenChange}
          onDisconnectReady={handleDisconnectReady}
          onConnections={handleConnections}
          onSwitchConnectionReady={handleSwitchConnectionReady}
          onSignInReady={handleSignInReady}
          onSignMessageReady={handleSignMessageReady}
          onSigningStatusChange={handleSigningStatusChange}
        />
      ) : null}
    </>
  );
}
