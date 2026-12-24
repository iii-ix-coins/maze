import { useEffect, useRef } from 'react';
import { useAppKit, useAppKitAccount, useAppKitProvider, useAppKitState, useDisconnect } from '@reown/appkit/react';
import './appkit'; // Initialize the single AppKit instance before using its hooks.
import type { WalletSignIn, WalletSignInInput, WalletSignInOutput } from '../identity/identity-types';

export type WalletOpenOptions = Parameters<ReturnType<typeof useAppKit>['open']>[0];
export type WalletOpenFn = (options?: WalletOpenOptions) => unknown;
export type WalletDisconnectFn = () => unknown;
export type WalletSignMessageFn = (message: Uint8Array) => Promise<Uint8Array>;
export type WalletSignInFn = WalletSignIn;
export type WalletSigningStatus = 'checking' | 'ready' | 'unsupported';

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
  /** Latest and only active Solana account, pushed to the persistent nav button. */
  onSnapshot: (snapshot: WalletSnapshot) => void;
  /** Hands the stable `open` function to the button (null on unmount). */
  onReady: (open: WalletOpenFn | null) => void;
  /** AppKit modal visibility, used to cancel abandoned explicit Connect intents. */
  onModalOpenChange: (isOpen: boolean) => void;
  /** Exposes Reown's namespace-scoped disconnect action to the lazy-loaded nav button. */
  onDisconnectReady: (disconnect: WalletDisconnectFn | null) => void;
  /** Gives Identity Core a signer bound to the one currently active wallet address. */
  onSignInReady: (signIn: WalletSignInFn | null, address: string | null) => void;
  /** Compatibility signing capability for providers without solana:signIn. */
  onSignMessageReady: (signMessage: WalletSignMessageFn | null, address: string | null) => void;
  /** Distinguishes a provider that is still initializing from an unsupported wallet. */
  onSigningStatusChange: (status: WalletSigningStatus) => void;
};

/**
 * Single-wallet bridge between AppKit and Hollld Identity.
 * It deliberately does not subscribe to Reown's multi-wallet connection list
 * and does not expose wallet-switching operations.
 */
export function WalletRuntime({
  onSnapshot,
  onReady,
  onModalOpenChange,
  onDisconnectReady,
  onSignInReady,
  onSignMessageReady,
  onSigningStatusChange,
}: WalletRuntimeProps) {
  const { open } = useAppKit();
  const { open: isModalOpen } = useAppKitState();
  const { disconnect } = useDisconnect();
  const { address, isConnected, status } = useAppKitAccount({ namespace: 'solana' });
  const { walletProvider } = useAppKitProvider<AppKitSolanaWalletProvider>('solana');

  const openRef = useRef(open);
  const disconnectRef = useRef(disconnect);
  const walletProviderRef = useRef(walletProvider);
  const accountAddressRef = useRef(address ?? null);
  openRef.current = open;
  disconnectRef.current = disconnect;
  walletProviderRef.current = walletProvider;
  accountAddressRef.current = address ?? null;

  useEffect(() => {
    onReady((options) => openRef.current(options));
    return () => onReady(null);
  }, [onReady]);

  useEffect(() => {
    onModalOpenChange(isModalOpen);
  }, [isModalOpen, onModalOpenChange]);

  useEffect(() => {
    onDisconnectReady(() => disconnectRef.current({ namespace: 'solana' }));
    return () => onDisconnectReady(null);
  }, [onDisconnectReady]);

  useEffect(() => {
    onSigningStatusChange('checking');

    const signerProvider = walletProvider;
    const signerAddress = address ?? null;
    const isSignerStillActive = () => walletProviderRef.current === signerProvider
      && accountAddressRef.current === signerAddress;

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

    onSignInReady(signIn, address ?? null);
    onSignMessageReady(signMessage, address ?? null);
    onSigningStatusChange(signIn || signMessage ? 'ready' : walletProvider ? 'unsupported' : 'checking');

    return () => {
      onSignInReady(null, null);
      onSignMessageReady(null, null);
      onSigningStatusChange('checking');
    };
  }, [walletProvider, address, onSignInReady, onSignMessageReady, onSigningStatusChange]);

  useEffect(() => {
    onSnapshot({ address, isConnected, status });
  }, [address, isConnected, status, onSnapshot]);

  return null;
}
