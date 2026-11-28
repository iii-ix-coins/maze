import { describe, expect, it } from 'vitest';
import { findNewWalletConnectionOption, getWalletConnectionOptions, isDifferentWalletConnection, isWalletSignerForActiveConnection } from './wallet-connections';
import type { WalletConnection } from './WalletConnectRuntime';

const phantom = {
  connectorId: 'phantom',
  name: 'Phantom',
  icon: 'phantom.svg',
  accounts: [{ address: 'PhantomAddress1111111111111111111111111111' }],
} satisfies WalletConnection;

const solflare = {
  connectorId: 'solflare',
  name: 'Solflare',
  icon: 'solflare.svg',
  accounts: [
    { address: 'SolflareAddress111111111111111111111111111' },
    { address: 'SecondSolflareAddress111111111111111111111' },
  ],
} satisfies WalletConnection;

describe('wallet connection options', () => {
  it('creates one selectable entry for every active wallet account', () => {
    const options = getWalletConnectionOptions([phantom, solflare]);

    expect(options).toHaveLength(3);
    expect(options.map(({ walletName, address }) => [walletName, address])).toEqual([
      ['Phantom', 'PhantomAddress1111111111111111111111111111'],
      ['Solflare', 'SolflareAddress111111111111111111111111111'],
      ['Solflare', 'SecondSolflareAddress111111111111111111111'],
    ]);
  });

  it('deduplicates repeated accounts from the same connector', () => {
    const options = getWalletConnectionOptions([phantom, phantom]);
    expect(options).toHaveLength(1);
  });

  it('keeps the same address selectable through two different wallet providers', () => {
    const otherProvider = { ...phantom, connectorId: 'walletconnect', name: 'WalletConnect' };
    const options = getWalletConnectionOptions([phantom, otherProvider]);

    expect(options).toHaveLength(2);
    expect(options[0].address).toBe(options[1].address);
    expect(options[0].key).not.toBe(options[1].key);
  });

  it('finds only a wallet connection that was added after the Connect Another action', () => {
    const known = new Set(getWalletConnectionOptions([phantom]).map((option) => option.key));
    const added = findNewWalletConnectionOption([phantom, solflare], known);

    expect(added?.connectorId).toBe('solflare');
    expect(added?.address).toBe('SolflareAddress111111111111111111111111111');
  });

  it('recognizes a second provider even when it exposes the same public address', () => {
    const secondProvider = { ...phantom, connectorId: 'walletconnect', name: 'WalletConnect' };
    const known = new Set(getWalletConnectionOptions([phantom]).map((option) => option.key));

    const added = findNewWalletConnectionOption([phantom, secondProvider], known);

    expect(added?.connectorId).toBe('walletconnect');
    expect(added?.address).toBe(phantom.accounts[0].address);
  });

  it('returns null when no new wallet account was added', () => {
    const known = new Set(getWalletConnectionOptions([phantom]).map((option) => option.key));
    expect(findNewWalletConnectionOption([phantom], known)).toBeNull();
  });
});


describe('active wallet signer binding', () => {
  it('accepts a signer bound to the active connector and address', () => {
    expect(isWalletSignerForActiveConnection({
      walletAddress: 'SharedAddress111111111111111111111111111',
      signerAddress: 'SharedAddress111111111111111111111111111',
      activeConnectorId: 'solflare',
      signerConnectorId: 'solflare',
    })).toBe(true);
  });

  it('rejects a stale signer when another connector exposes the same address', () => {
    expect(isWalletSignerForActiveConnection({
      walletAddress: 'SharedAddress111111111111111111111111111',
      signerAddress: 'SharedAddress111111111111111111111111111',
      activeConnectorId: 'walletconnect',
      signerConnectorId: 'phantom',
    })).toBe(false);
  });

  it('rejects a signer bound to a different public address', () => {
    expect(isWalletSignerForActiveConnection({
      walletAddress: 'CurrentAddress111111111111111111111111111',
      signerAddress: 'PreviousAddress1111111111111111111111111',
      activeConnectorId: 'phantom',
      signerConnectorId: 'phantom',
    })).toBe(false);
  });

  it('allows address-bound compatibility providers before connector metadata is available', () => {
    expect(isWalletSignerForActiveConnection({
      walletAddress: 'CurrentAddress111111111111111111111111111',
      signerAddress: 'CurrentAddress111111111111111111111111111',
      activeConnectorId: null,
      signerConnectorId: null,
    })).toBe(true);
  });
});


describe('single-wallet Connect Another fallback', () => {
  it('opens sign-in for a newly selected wallet after the active connection is replaced', () => {
    expect(isDifferentWalletConnection(
      { address: 'PreviousWallet1111111111111111111111111', connectorId: 'phantom' },
      { address: 'NewWallet11111111111111111111111111111', connectorId: 'solflare' },
    )).toBe(true);
  });

  it('detects a provider change even when both wallets expose the same address', () => {
    expect(isDifferentWalletConnection(
      { address: 'SharedWallet111111111111111111111111111', connectorId: 'phantom' },
      { address: 'SharedWallet111111111111111111111111111', connectorId: 'solflare' },
    )).toBe(true);
  });

  it('does not treat the original active wallet as a newly connected wallet', () => {
    expect(isDifferentWalletConnection(
      { address: 'CurrentWallet11111111111111111111111111', connectorId: 'phantom' },
      { address: 'CurrentWallet11111111111111111111111111', connectorId: 'phantom' },
    )).toBe(false);
  });
});
