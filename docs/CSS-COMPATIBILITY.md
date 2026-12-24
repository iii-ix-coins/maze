# CSS compatibility

The active site uses one shared stylesheet entry and lazy-loaded feature styles for Home, Explore, Miner, Profile and Notifications. Shared theme tokens and navigation styles live in `src/styles`; the Miner board is rendered as pixel art on a canvas and uses a responsive feature stylesheet.

Vite runs the shared stylesheet graph through the configured PostCSS compatibility plugins. `scripts/check-css-duplicates.mjs` follows the active shared and route-specific stylesheet entry points and checks repeated selector/property declarations, keyframes and font-face definitions.
