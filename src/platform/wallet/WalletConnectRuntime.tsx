import { useEffect, useRef } from 'react';
import { useAppKit, useAppKitAccount, useAppKitConnection, useAppKitConnections, useAppKitProvider, useAppKitState, useDisconnect } from '@reown/appkit/react';
import './appkit'; // Initialize the single AppKit instance before using its hooks.
import type { WalletSignIn, WalletSignInInput, WalletSignInOutput } from '../identity/identity-types';

export type WalletOpenOptions = Parameters<ReturnType<typeof useAppKit>['open']>[0];
export type WalletOpenFn = (options?: WalletOpenOptions) => unknown;
export type WalletDisconnectFn = () => unknown;
export type WalletSignMessageFn = (message: Uint8Array) => Promise<Uint8Array>;
export type WalletSignInFn = WalletSignIn;
export type WalletSigningStatus = 'checking' | 'ready' | 'unsupported';

/** Narrow public shape used by the Maze wallet UI; sourced from Reown's connection hooks. */
export type WalletConnection = {
  connectorId: string;
  name?: string;
  icon?: string;
  accounts: Array<{ address: string; type?: string; publicKey?: string; caipAddress?: string }>;
};

export type WalletConnectionsSnapshot = {
  connections: WalletConnection[];
  recentConnections: WalletConnection[];
  activeConnectorId: string | null;
  multiWalletEnabled: boolean;
};

export type WalletSwitchConnectionFn = (input: { connection: WalletConnection; address?: string }) => Promise<void>;

type AppKitSolanaWalletProvider = {
  signMessage?: (message: Uint8Array) => Promise<Uint8Array>;
  /** Present only when the active AppKit provider forwards Wallet Standard solana:signIn. */
  signIn?: (input: WalletSignInInput) => Promise<WalletSignInOutput>;
};

export type WalletSnapshot = {
  address: string | undefined;
  isConnected: boolean;
  status: string | undefined;
};

export type WalletRuntimeProps = {
  /** Latest Solana account state, pushed to the persistent nav button. */
  onSnapshot: (snapshot: WalletSnapshot) => void;
  /** Hands the stable `open` function to the button (null on unmount). */
  onReady: (open: WalletOpenFn | null) => void;
  /** AppKit modal visibility, used to cancel abandoned explicit Connect intents. */
  onModalOpenChange: (isOpen: boolean) => void;
  /** Exposes Reown's namespace-scoped disconnect action to the lazy-loaded nav button. */
  onDisconnectReady: (disconnect: WalletDisconnectFn | null) => void;
  /** Publishes every active/recent Solana connection and the active connector identity. */
  onConnections: (snapshot: WalletConnectionsSnapshot) => void;
  /** Exposes Reown's native active-wallet switch operation. */
  onSwitchConnectionReady: (switchConnection: WalletSwitchConnectionFn | null) => void;
  /** Gives Identity Core the preferred Wallet Standard one-request signIn capability and its active address. */
  onSignInReady: (signIn: WalletSignInFn | null, address: string | null, connectorId: string | null) => void;
  /** Compatibility signing capability for providers without solana:signIn, bound to the active address. */
  onSignMessageReady: (signMessage: WalletSignMessageFn | null, address: string | null, connectorId: string | null) => void;
  /** Distinguishes a provider that is still initializing from an unsupported wallet. */
  onSigningStatusChange: (status: WalletSigningStatus) => void;
};

/**
 * Bridge between AppKit hooks and Maze's persistent navigation button.
 * The button remains Maze-owned; the modal and its internal screens use the
 * unmodified, official Reown AppKit UI.
 */
export function WalletRuntime({ onSnapshot, onReady, onModalOpenChange, onDisconnectReady, onConnections, onSwitchConnectionReady, onSignInReady, onSignMessageReady, onSigningStatusChange }: WalletRuntimeProps) {
  const { open } = useAppKit();
  const { open: isModalOpen, multiWallet } = useAppKitState();
  const { disconnect } = useDisconnect();
  const { address, isConnected, status } = useAppKitAccount({ namespace: 'solana' });
  const { connections, recentConnections } = useAppKitConnections('solana');
  const { connection: activeConnection, switchConnection } = useAppKitConnection({ namespace: 'solana' });
  const { walletProvider } = useAppKitProvider<AppKitSolanaWalletProvider>('solana');

  const openRef = useRef(open);
  const disconnectRef = useRef(disconnect);
  const switchConnectionRef = useRef(switchConnection);
  const walletProviderRef = useRef(walletProvider);
  const accountAddressRef = useRef(address ?? null);
  const activeConnectionRef = useRef(activeConnection);
  walletProviderRef.current = walletProvider;
  accountAddressRef.current = address ?? null;
  activeConnectionRef.current = activeConnection;
  useEffect(() => {
    openRef.current = open;
  });

  useEffect(() => {
    onReady((options) => openRef.current(options));
    return () => onReady(null);
  }, [onReady]);

  useEffect(() => {
    onModalOpenChange(isModalOpen);
  }, [isModalOpen, onModalOpenChange]);

  useEffect(() => {
    disconnectRef.current = disconnect;
  }, [disconnect]);

  useEffect(() => {
    switchConnectionRef.current = switchConnection;
  }, [switchConnection]);

  useEffect(() => {
    onConnections({
      connections: connections as WalletConnection[],
      recentConnections: recentConnections as WalletConnection[],
      activeConnectorId: activeConnection?.connectorId ?? null,
      multiWalletEnabled: multiWallet === true,
    });
  }, [connections, recentConnections, activeConnection?.connectorId, multiWallet, onConnections]);

  useEffect(() => {
    const switchActiveConnection: WalletSwitchConnectionFn = (input) =>
      switchConnectionRef.current({ connection: input.connection as Parameters<typeof switchConnection>[0]['connection'], address: input.address });
    onSwitchConnectionReady(switchActiveConnection);
    return () => onSwitchConnectionReady(null);
  }, [onSwitchConnectionReady]);

  useEffect(() => {
    onDisconnectReady(() => disconnectRef.current({ namespace: 'solana' }));
    return () => onDisconnectReady(null);
  }, [onDisconnectReady]);

  useEffect(() => {
    onSigningStatusChange('checking');

    const signerProvider = walletProvider;
    const signerAddress = address ?? null;
    const connectorId = activeConnection?.connectorId ?? null;
    const isSignerStillActive = () => walletProviderRef.current === signerProvider
      && accountAddressRef.current === signerAddress
      && (activeConnectionRef.current?.connectorId ?? null) === connectorId;

    const signIn: WalletSignInFn | null = typeof signerProvider?.signIn === 'function'
      ? async (input) => {
          if (!isSignerStillActive() || typeof signerProvider.signIn !== 'function') {
            throw new Error('The active Solana wallet changed before sign-in could be completed.');
          }
          return signerProvider.signIn.call(signerProvider, input);
        }
      : null;

    const signMessage: WalletSignMessageFn | null = typeof signerProvider?.signMessage === 'function'
      ? async (message) => {
          if (!isSignerStillActive() || typeof signerProvider.signMessage !== 'function') {
            throw new Error('The active Solana wallet changed before message signing could be completed.');
          }
          const signature = await signerProvider.signMessage.call(signerProvider, message);
          if (!(signature instanceof Uint8Array)) {
            throw new Error('The connected wallet returned an unsupported signature format.');
          }
          return signature;
        }
      : null;
    onSignInReady(signIn, address ?? null, connectorId);
    onSignMessageReady(signMessage, address ?? null, connectorId);
    onSigningStatusChange(signIn || signMessage ? 'ready' : walletProvider ? 'unsupported' : 'checking');

    return () => {
      onSignInReady(null, null, null);
      onSignMessageReady(null, null, null);
      onSigningStatusChange('checking');
    };
  }, [walletProvider, address, activeConnection?.connectorId, onSignInReady, onSignMessageReady, onSigningStatusChange]);

  useEffect(() => {
    onSnapshot({ address, isConnected, status });
  }, [address, isConnected, status, onSnapshot]);

  return null;
}
