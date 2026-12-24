# Wallet platform

The wallet platform owns the active Solana wallet connection and account-state integration. It is independent of the Miner simulation, local game score and expedition state.

- The shared site header presents the token balance using the server-side token-balance API.
- The Profile account panel owns the wallet connect and sign-in controls.
- Wallet connection makes a public address available to the client; authentication still requires a verified signed challenge.
- Miner scores, collected ores and local best records are game progress only. They are not wallet assets and do not modify the token balance.

The AppKit runtime is loaded on demand so the wallet stack stays out of the initial page bundle whenever possible. Signing a login challenge is not a blockchain transaction and does not transfer assets or pay a network fee.
