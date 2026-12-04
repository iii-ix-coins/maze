# Solana wallet platform

The wallet platform owns one active Solana wallet connection per Maze account and the account-state integration. It must not depend on Maze Game Loop, simulation state, room state, or the multiplayer protocol.

## Connection implementation

- **Connection SDK:** Reown AppKit with its Solana adapter.
- **UI:** Official Reown AppKit modal and internal views.
- **Profile trigger:** The Profile account panel owns the Maze `WalletConnectButton`; it opens the official modal through AppKit's `open()` API.
- **Browser wallet discovery:** Wallet integrations exposed by the Solana adapter.
- **Remote and mobile connection:** WalletConnect through Reown's wallet network and QR/deep-link flow.
- **Supported chain:** Solana mainnet.
- **Theme:** AppKit uses its defaults, including system color-scheme behavior.
- **Existing Solana SDK:** `@solana/web3.js` remains installed and unchanged for current SPL-token and engine consumers.

The AppKit runtime is loaded on demand or during browser idle time only when an existing wallet session is detected. It is intentionally kept out of the initial route bundle. Maze does not use AppKit multi-wallet connection-list or wallet-switching APIs.

## Setup

1. Install dependencies with `npm install`.
2. Create a project at [Reown Dashboard](https://dashboard.reown.com) and copy its public Project ID.
3. Add `VITE_REOWN_PROJECT_ID` to the local environment and production build environment.
4. Add each exact serving origin to the Reown Dashboard's allowed-domain list.
5. Configure `IDENTITY_ALLOWED_ORIGINS` for the same exact production origin on the Express server.

`VITE_REOWN_PROJECT_ID` is intentionally public because Vite embeds `VITE_*` values into the browser bundle. Never put a seed phrase, private key, server secret or session secret in a `VITE_*` variable.

If the Project ID is missing, the Profile connect button remains visibly disabled and explains which build variable is missing.

## Connection is not authentication

Connecting only makes a public Solana address available to the client. It does not by itself sign a message, create a Maze account, establish a server session, or authorize an action.

The primary `Connect Wallet` action owns the whole sign-in intent: after AppKit reports a successful connection, Maze automatically starts authentication. A connected-but-anonymous wallet also uses the primary button to retry authentication; the user no longer needs a separate `Sign in to Maze` menu item. Identity Core prefers `solana:signIn` when the active provider exposes that Wallet Standard capability and validates its returned account, message and signature. The current Reown Solana provider API commonly exposes `signMessage` instead, so the bridge retains that compatible fallback. In either case the user sees only one Maze action, and only one cryptographic proof is requested by Maze. AppKit's initial wallet connection/permission step is a separate transport authorization and must not be described as a second message signature. The message signature is not a blockchain transaction; it does not transfer assets or pay a network fee. Signing capabilities are passed to Identity Core through narrow functions and are never exposed to the game engine.

A signature is accepted only for its exact challenge, wallet address, configured origin and expiry. The mainnet SIWS message uses `Chain ID: solana:mainnet`, the identifier accepted by current Solana wallet sign-in flows. The nonce is consumed atomically. The server then issues a session cookie with `HttpOnly`, `SameSite=Lax`, and (in production) `Secure` attributes.

## Account menu availability

The Profile account panel keeps one `WalletConnectButton` mounted while Identity is anonymous, authenticating or authenticated. Anonymous users see the primary Connect Wallet action. After authentication, the same control becomes a compact account-menu trigger beside the account identity. This avoids remounting the wallet runtime during the sign-in/logout state transition and keeps the unified teardown action available from Profile. The menu supports outside-click dismissal, Escape, focus restoration, and ArrowUp/ArrowDown/Home/End item navigation.

## Unified disconnect and logout

The Profile account menu exposes a single teardown action. When both the Maze session and Solana wallet are active, the action is labelled `Disconnect & log out`: it revokes the server session first and then closes the AppKit wallet connection. If server revocation fails, the wallet is deliberately left connected; if revocation succeeds but transport disconnect fails, the account stays signed out and the UI offers the remaining `Disconnect wallet` action. When only one state is active, the same action ends only that state (`Log out` for a disconnected wallet or `Disconnect wallet` for an anonymous connected wallet).

A stable disconnect made through the Reown modal or directly in the wallet is synchronized by revoking the Maze session. Switching the active Solana account while authenticated also revokes the previous account session; the newly selected wallet must explicitly sign in. Transient `connecting` and `reconnecting` states are ignored. Initial page restoration is different: the app does not infer a deliberate disconnect merely because the wallet runtime has not restored yet, so a valid server account session can still be restored.

## Modal visibility signal

The AppKit state subscription sets `data-wallet-modal="open"` on the document root while the modal is open. `MazeBackground` uses this attribute to pause its per-frame SVG camera work. Retain this signal unless the MazeBackground optimization is removed separately.

## Future wallet coverage

If device testing identifies Android wallets that are only reachable through Solana Mobile Wallet Adapter (MWA), add MWA as a separate transport adapter inside this boundary. Do not change the Maze engine to add it.

## Single-wallet policy

Maze enforces **one verified Solana wallet address = one Maze account = one user**. A wallet address can belong to only one `identity_users` record, and a Maze user can own only one row in `identity_wallets`. A different wallet authenticates as a different Maze account; it is never linked to an existing account from the client.

- The UI exposes one `Connect Wallet` action and no `Connect another wallet`, connected-wallet list, wallet switcher, or separate Reown Account view. The authenticated Maze menu offers Profile and the unified disconnect/logout action only. If a connected provider cannot sign the Maze challenge, Maze disconnects it directly before the user chooses a compatible wallet through the single Connect flow.
- `WalletConnectRuntime` uses only the active-account and active-provider hooks. It deliberately does not call `useAppKitConnections`, `useAppKitConnection`, `switchConnection`, or other AppKit multi-wallet APIs. Those APIs are feature-gated in Reown and can produce the `Multi-Wallet Not Enabled` informational alert when the project feature is disabled.
- Keep **Multiwallet Linking disabled** for the same Project ID in the Reown Dashboard. Reown's remote feature setting controls whether the SDK retains previous connections; when it is disabled, AppKit disconnects the previous connection when a different connector becomes active. The local application does not attempt to override this remote entitlement.
- When the active wallet address changes while a Maze session is authenticated, Maze revokes the old session first. The new address must complete its own explicit SIWS authentication and receives a separate Maze user ID.
- The Identity store refuses to open if legacy data contains a Maze user with multiple wallet rows. It reports the affected user IDs and does not delete or merge any wallet records automatically.
