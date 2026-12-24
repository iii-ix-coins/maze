# Page access

The normal site routes are gated in `src/app/router.tsx` before the page component is mounted. Guests are redirected to Profile and do not start feature runtimes such as Miner. `IdentityProvider` restores the current account session independently of the wallet transport state.
