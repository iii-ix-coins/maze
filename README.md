# Hollld — integrated Miner experience

Hollld is a single-root Vite + React site with a shared Express backend, account and wallet services, token information, and an integrated pixel-art Miner game. The former Maze game pages, engine, multiplayer service and game-specific persistence have been removed.

## Run locally

```bash
npm install
npm run build:all
npm start
```

For frontend development while the Express server is running in another terminal:

```bash
npm run dev:site
```

The Vite development server is available at `http://localhost:5173/`; the integrated app server uses the configured `PORT` (5000 by default).

## Main routes

- `/` — Home and Miner introduction.
- `/explore` — mineral and underground strata guide.
- `/miner` — playable Miner expedition.
- `/notifications` — account notifications.
- `/profile` — profile, wallet and local Miner best depth.

The old `/maze`, `/maze.html` and `/play` game paths are not registered.

## Miner gameplay

The Miner game is a browser-side pixel-art expedition. Move with WASD or the arrow keys, break dirt and ore, gather rare materials, manage oxygen and health, use limited dynamite and aim for the ancient core at 550 metres. The best depth and score are stored locally in the current browser. They do not change the connected wallet or site token balance.

## Project structure

- `src/app` — shared route manifest integration, routing, navigation and page loading.
- `src/features/miner` — Miner game rules, deterministic underground generation, canvas rendering and responsive controls.
- `src/features/home` and `src/features/explore` — the integrated landing page and mineral atlas.
- `src/platform/identity` and `src/platform/wallet` — account sessions, verified wallet sign-in and wallet lifecycle.
- `shared/identity`, `shared/platform` and `shared/services` — shared server-side contracts and services.
- `database/migrations` — platform identity, social, media, treasury, chain and market foundation. No Maze game schema remains.

## Validation

```bash
npm run check:layout
npm run check:css:duplicates
npm run check:svg-theme
npm run typecheck
npm run build:all
npm run test:all
```

The game records are local to the browser. No multiplayer server, replay archive or game-specific backend endpoint is required to play.
