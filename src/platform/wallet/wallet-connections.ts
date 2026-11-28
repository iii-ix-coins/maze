import type { WalletConnection } from './WalletConnectRuntime';

export type WalletConnectionOption = {
  key: string;
  connectorId: string;
  address: string;
  walletName: string;
  icon?: string;
  connection: WalletConnection;
};

/**
 * Flatten Reown's active Solana connections into one actionable entry per
 * wallet account. Connector identity is part of the key so two providers that
 * expose the same address remain independently selectable.
 */
export function getWalletConnectionOptions(
  connections: readonly WalletConnection[],
): WalletConnectionOption[] {
  const options: WalletConnectionOption[] = [];
  const seen = new Set<string>();

  for (const connection of connections) {
    const connectorId = String(connection.connectorId ?? '').trim();
    if (!connectorId) continue;

    for (const account of connection.accounts ?? []) {
      const address = String(account.address ?? '').trim();
      if (!address) continue;
      const key = `${connectorId}:${address}`;
      if (seen.has(key)) continue;
      seen.add(key);
      options.push({
        key,
        connectorId,
        address,
        walletName: connection.name?.trim() || 'Solana wallet',
        icon: connection.icon,
        connection,
      });
    }
  }

  return options;
}

export function findNewWalletConnectionOption(
  connections: readonly WalletConnection[],
  knownKeys: ReadonlySet<string>,
): WalletConnectionOption | null {
  return getWalletConnectionOptions(connections).find((option) => !knownKeys.has(option.key)) ?? null;
}

export function formatWalletAddress(address: string): string {
  return address.length <= 14 ? address : `${address.slice(0, 5)}…${address.slice(-5)}`;
}

/** Prevents a signer from a previously active connector from being reused after
 * switching to another connector that exposes the same public address. */
export function isWalletSignerForActiveConnection(input: {
  walletAddress: string | undefined;
  signerAddress: string | null;
  activeConnectorId: string | null;
  signerConnectorId: string | null;
}): boolean {
  if (!input.walletAddress || input.signerAddress !== input.walletAddress) return false;
  return !input.activeConnectorId || input.signerConnectorId === input.activeConnectorId;
}


/**
 * Detects an explicitly requested wallet replacement/addition against the
 * active wallet captured before opening AppKit's Connect view. A connector
 * change counts even when two wallets expose the same public address.
 */
export function isDifferentWalletConnection(
  baseline: { address: string | null; connectorId: string | null },
  next: { address: string | null | undefined; connectorId: string | null },
): boolean {
  const nextAddress = next.address?.trim() ?? '';
  if (!nextAddress) return false;

  const baselineAddress = baseline.address?.trim() ?? '';
  if (!baselineAddress) return true;
  if (baselineAddress !== nextAddress) return true;

  return Boolean(
    baseline.connectorId
      && next.connectorId
      && baseline.connectorId !== next.connectorId,
  );
}
