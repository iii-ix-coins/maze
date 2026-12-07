# Identity platform

Identity is the single React-level source of truth for Maze account authentication. It is intentionally separate from Reown's wallet connection state and from the Maze simulation / multiplayer runtime.

## Runtime boundaries

- `IdentityProvider.tsx` performs one session restore request when the React application mounts. It does not poll and does not load the wallet SDK.
- `identity-client.ts` owns the typed same-origin HTTP contract.
- `WalletConnectRuntime.tsx` exposes narrow `signIn(SIWSInput)` and/or `signMessage(Uint8Array)` capabilities to the Profile wallet control. `signIn` is preferred when the active provider exposes Wallet Standard `solana:signIn`; `signMessage` is the compatibility fallback. The AppKit runtime remains lazy-loaded.
- `WalletConnectButton.tsx` starts authentication only after an explicit connect/sign-in action. A connected address alone is never treated as an authenticated account. It also owns the single user-facing account teardown action.
- `ProfilePage.tsx` reads and updates the account through `useIdentity()`. Profile edits include social links and a single replaceable avatar. The image is cropped in the browser to a square 512 × 512 JPEG before upload; the server validates the output, stores one generated file key per account, and only then removes the previous file.
- `shared/identity/identity-routes.js` issues short-lived SIWS challenges, verifies Ed25519 signatures on the server, and manages HttpOnly sessions.
- `shared/identity/identity-store.js` persists users, one-to-one wallet identities, challenges and sessions in a dedicated SQLite database. A unique index enforces one wallet per user; the non-null wallet address primary key enforces one user per wallet. Database triggers make wallet ownership immutable and reject any session whose wallet address does not belong to that same user. Legacy accounts without exactly one valid wallet are rejected during the preflight without deleting or merging records. Server handlers expose reusable `requireSession` middleware and `getSessionUser(req)` for future same-origin HTTP and WebSocket handshake authorization.

## Authentication flow

1. User clicks the single Maze `Connect Wallet` action. Reown opens its normal Solana connection flow.
2. As soon as AppKit reports the selected wallet as connected and its signing capability is ready, Maze automatically continues authentication; the user does not need to find or click a separate `Sign in to Maze` item.
3. Server issues a five-minute SIWS-formatted challenge bound to the exact configured origin and wallet address.
4. If the active connected adapter exposes Wallet Standard `solana:signIn`, Maze prefers it and validates the returned account, exact signed message and 64-byte Ed25519 signature. The current Reown provider surface commonly exposes only `signMessage`; in that case Maze requests one raw-message signature over the exact server challenge. Neither path creates or sends a blockchain transaction. The existing AppKit wallet connection approval remains a distinct connection permission, not a second cryptographic message signature. Because AppKit supplies this provider only after connection, this bridge does not yet invoke native `solana:signIn` before connection and therefore does not combine the initial transport authorization and the proof request into one Wallet Standard call.
5. Server verifies the 64-byte Ed25519 signature against the public key extracted from the challenged wallet address. The optional address and signed-message proof from Wallet Standard must exactly match the server's stored challenge.
6. A transaction atomically consumes the one-time nonce, creates or retrieves the user, and stores a hash of a random session token.
7. Server sets an HttpOnly, SameSite=Lax cookie. The raw session token is never returned to JavaScript or stored in LocalStorage.
8. IdentityProvider stores the returned public account state in memory and sends the user to `/profile` after successful explicit login.

Session restoration on refresh does not navigate. It only restores the current account state.

## Security and operational notes

- `IDENTITY_ALLOWED_ORIGINS` must contain the exact comma-separated browser origins that may authenticate. In production, configure the production site origin only. `VITE_APP_URL` is also accepted as a single configured origin.
- Development mode automatically permits localhost origins on ports 5173 and 5000. These development origins are not automatically enabled in production.
- Production uses a `__Host-maze_session` cookie (`Secure`, `HttpOnly`, `Path=/`, no `Domain`, `SameSite=Lax`). Set `AUTH_COOKIE_SECURE=true` for HTTPS staging when `NODE_ENV` is not `production`.
- Mutating auth routes require an exact allow-listed `Origin`; cross-site Fetch Metadata is rejected. Configure `TRUST_PROXY=true` only behind a trusted reverse proxy so IP-based rate limits use the real client address.
- Challenges expire after five minutes by default. Session lifetime is 30 days by default. Both values can be adjusted with the `IDENTITY_*` environment variables. The mainnet SIWS message uses the wallet-compatible `solana:mainnet` chain identifier.
- Username policy is intentionally conservative: 3–20 lowercase ASCII letters, numbers or underscores; it is unique case-insensitively. Every account starts with the bundled default avatar at `/css/images/profile/avatar.png`. An account may have at most one uploaded profile image; uploading a replacement requires an explicit confirmation, crops to 512 × 512 JPEG, and atomically switches the active file key. Resetting the image restores the bundled default.
- Accepted source images are JPEG, PNG, WebP, GIF, AVIF and BMP, with a maximum original file size of 5 MiB. SVG is rejected. Animated images (including GIF) are cropped from their first displayed frame and stored as a still JPEG. The browser offers a normal gallery/file picker and a camera capture input where the device/browser supports it. The Profile header, edit preview, account navigation and wallet account menu all render the image in square frames with `object-fit: cover`; no circular mask is applied to user-uploaded avatars.
- Uploaded profile images are stored outside the database in `shared/data/profile-media` by default (or `PROFILE_MEDIA_DIR`). They are served through an authenticated same-origin route; the database stores only a generated file key. For Railway, mount a Persistent Volume at `/data` and set `PROFILE_MEDIA_DIR=/data/profile-media`; otherwise uploaded images on the container filesystem may be lost during redeploy/replacement. The directory is private runtime data and is excluded from Git.
- The Identity database defaults to `shared/data/identity.sqlite3`, which is ignored by Git. Keep this file on persistent storage and back it up. SQLite/WAL is suitable for the current single-host Express deployment. Before running multiple application instances on independent disks, move this store and the session/challenge tables to a shared transactional database such as PostgreSQL.
- The Profile account menu presents one teardown action instead of separate `Logout` and `Disconnect wallet` choices. When both the account session and wallet transport are active, `Disconnect & log out` first revokes the server session and then disconnects the Solana transport. If server logout fails, the wallet remains connected so the operation can be retried safely. If logout succeeds but the transport disconnect fails, the account remains signed out and the menu exposes the remaining wallet-only `Disconnect wallet` action. If only one of the two states is active, the same menu action ends only that remaining state (`Log out` or `Disconnect wallet`).
- A stable wallet disconnect performed from the Reown modal or the wallet itself also revokes the Maze session. A wallet account change while a Maze session is authenticated revokes the previous account session; the new account must explicitly sign in. Transient AppKit `connecting` and `reconnecting` states do not trigger logout. On initial page restoration, the absence of an already-restored wallet is not interpreted as an explicit disconnect, so an existing server session can still be restored independently.
- Authentication does not yet protect Create Game, Room Join or WebSocket messages. Those actions must not be advertised as account-protected until the Maze WebSocket server independently validates the same server session through the shared Identity store. Keep the WebSocket handshake same-origin so the host-only `__Host-` cookie is sent; do not weaken the cookie by adding a broad Domain attribute. Client-only guards are not authorization.

## API routes

All paths are declared in `shared/api-routes.json`:

- `POST /api/auth/challenge`
- `POST /api/auth/verify`
- `GET /api/auth/session`
- `POST /api/auth/logout`
- `PATCH /api/auth/profile`
- `PUT /api/profile-avatar` (authenticated, raw cropped JPEG; maximum 5 MiB)
- `DELETE /api/profile-avatar` (restore the default avatar)
- `GET /api/profile-avatar/:userId/:fileKey` (authenticated avatar delivery)

## Validation

After installing the repository dependencies, run:

```sh
npm run check:layout
npm run test:identity
npm run typecheck
npm run build:all
npm run test:all
```

Also test the full login flow with at least one injected browser wallet and one WalletConnect mobile wallet. Confirm signature rejection, wallet account replacement, session restoration, logout and profile update. The automated code checks cannot substitute for real wallet-provider testing.


## One wallet per account

Identity has a strict one-to-one relationship between Maze users and Solana wallet addresses. A new wallet address that successfully signs a fresh SIWS challenge creates its own Maze user. There is no wallet-linking endpoint and no supported path to attach a second wallet to an existing user. When the SQLite store first opens, it performs a legacy-data preflight and installs the unique `identity_wallets(user_id)` index; if existing rows violate the rule, the store refuses to open with an actionable error instead of silently merging or deleting user data.
