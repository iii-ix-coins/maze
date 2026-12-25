import { createAppKit } from '@reown/appkit/react';
import { SolanaAdapter } from '@reown/appkit-adapter-solana/react';
import { solana } from '@reown/appkit/networks';
import { installWalletModalVisuals } from './walletModalVisuals';

/**
 * Official Reown AppKit initialization for Hollld.
 * The AppKit UI keeps Reown's default appearance and components, with two small
 * presentation preferences: the site's Nunito font and a palette-accent
 * ambient glow behind the modal. The removed site theme selector does not
 * control Reown's own default appearance mode.
 *
 * Domain handling: metadata.url always matches the actual serving origin.
 * Every host that serves the site must also be listed in the Reown Dashboard
 * allowed-domain list.
 */
const projectId = String(import.meta.env.VITE_REOWN_PROJECT_ID ?? '').trim();

export const isWalletConnectionConfigured = projectId.length > 0;

function initWalletModal() {
  const appOrigin = window.location.origin;

  const modal = createAppKit({
    adapters: [new SolanaAdapter()],
    networks: [solana],
    projectId,
    metadata: {
      name: 'Hollld',
      description: 'Hollld Miner and digital asset tools',
      url: appOrigin,
      icons: [`${appOrigin}/css/images/maze-logo-white.svg`],
    },
    features: {
      analytics: false,
      email: false,
      socials: [],
      // Hollld intentionally uses one Solana wallet per account.
      // Do not enable or consume Reown's Multiwallet Linking feature.
      // Keep Multiwallet Linking disabled for this Project ID in Reown Cloud.
    },
    // Reown's independent appearance mode remains at its default (follow system).
    // Only the base font is overridden; no site theme preference is passed through.
    themeVariables: {
      '--apkt-font-family': 'Nunito, sans-serif',
    },
  });

  const root = document.documentElement;
  modal.subscribeState((state) => {
    if (state.open) {
      root.setAttribute('data-wallet-modal', 'open');
    } else {
      root.removeAttribute('data-wallet-modal');
    }
  });

  // Narrow visual polish only: modal centering and the backdrop glow.
  installWalletModalVisuals();

  return modal;
}

/** Created once when the public Project ID is available. */
export const walletModal = isWalletConnectionConfigured ? initWalletModal() : null;
