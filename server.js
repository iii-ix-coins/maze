'use strict';

const express = require('express');
const {
    InvalidSolanaAddressError,
    SolanaTokenBalanceService
} = require('./shared/services/SolanaTokenBalanceService');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

require('dotenv').config();



const {
    getPriceStateJson
} = require('./shared/state/priceState');


const {
    getJupiterMarketState,
    getJupiterMarketStateJson
} = require(
    './shared/state/jupiterMarketState'
);

const JupiterMarketReadService =
    require(
        './shared/services/JupiterMarketReadService'
    );

const jupiterMarketReadService =
    new JupiterMarketReadService();

function sanitizeJupiterMarketState(state) {
    if (!state || typeof state !== 'object') {
        return state;
    }

    const result = { ...state };
    if (result.data && typeof result.data === 'object') {
        result.data = { ...result.data };
        delete result.data.raw;
    }
    return result;
}


const app =
    express();



const PORT =
    Number(
        process.env.PORT
    ) || 5000;

const HOST =
    process.env.HOST ||
    '0.0.0.0';

app.disable(
    'x-powered-by'
);

app.use(
    express.json({
        limit: '16kb'
    })
);

// Lightweight native gzip for sizeable JSON/text API responses (no extra runtime dependency).
app.use((req, res, next) => {
    if (!/\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) return next();
    res.vary('Accept-Encoding');
    const send = res.send;
    res.send = function compressedSend(body) {
        const type = String(res.getHeader('Content-Type') || '');
        const size = Buffer.isBuffer(body) ? body.length : typeof body === 'string' ? Buffer.byteLength(body) : 0;
        if (size < 1024 || (!type.includes('json') && !type.startsWith('text/')) || res.getHeader('Content-Encoding')) {
            return send.call(this, body);
        }
        const source = Buffer.isBuffer(body) ? body : Buffer.from(body);
        const compressed = zlib.gzipSync(source, { level: zlib.constants.Z_BEST_SPEED });
        res.setHeader('Content-Encoding', 'gzip');
        res.removeHeader('Content-Length');
        return send.call(this, compressed);
    };
    next();
});

const PUBLIC_DIR = path.join(__dirname, 'public');
const SITE_DIST_DIR = path.join(__dirname, 'dist', 'site');
const SITE_DIST_INDEX = path.join(SITE_DIST_DIR, 'index.html');
const LEGACY_SITE_INDEX = path.join(__dirname, 'legacy', 'home.html');
const SITE_ROUTE_CONFIG = require('./shared/site-routes.json').routes;
const API_PATHS = require('./shared/api-routes.json');
const { getPlatformWorldClockSnapshot } = require('./shared/platform-world-clock');
const { createIdentityHandlers } = require('./shared/identity/identity-routes');
const identityHandlers = createIdentityHandlers();
const { createSnapshot, injectIdentityBootstrap } = require('./shared/identity/identity-bootstrap');

// The built index.html is read once per file change. Each response only splices
// the visitor's public session snapshot into it, so no per-request disk read.
const siteDocumentCache = { mtimeMs: -1, html: '' };
function readSiteDocument() {
    const { mtimeMs } = fs.statSync(SITE_DIST_INDEX);
    if (mtimeMs !== siteDocumentCache.mtimeMs) {
        siteDocumentCache.html = fs.readFileSync(SITE_DIST_INDEX, 'utf8');
        siteDocumentCache.mtimeMs = mtimeMs;
    }
    return siteDocumentCache.html;
}

/**
 * Serve the shared React document with the identity snapshot embedded, so the
 * first client render already knows whether the visitor is signed in. Any
 * failure falls back to the plain document; the client then restores the
 * session through /api/auth/session exactly as before.
 */
function sendSiteDocument(req, res, fallbackFile) {
    if (!fs.existsSync(SITE_DIST_INDEX)) return res.sendFile(fallbackFile);
    try {
        const snapshot = createSnapshot(identityHandlers.readSessionSnapshot(req, res));
        const html = injectIdentityBootstrap(readSiteDocument(), snapshot);
        res.setHeader('Cache-Control', 'no-store');
        res.vary('Cookie');
        return res.type('html').send(html);
    } catch (error) {
        console.error('[Web] Could not embed the identity bootstrap:', error?.message || error);
        return res.sendFile(SITE_DIST_INDEX);
    }
}

let solanaTokenBalanceService = null;
const tokenBalanceRateBuckets = new Map();
const TOKEN_BALANCE_RATE_WINDOW_MS = 60_000;
const TOKEN_BALANCE_RATE_LIMIT = 30;

function allowTokenBalanceRequest(req) {
    const key = String(req.ip || req.socket?.remoteAddress || 'unknown');
    const now = Date.now();
    const current = tokenBalanceRateBuckets.get(key);
    const bucket = !current || now - current.startedAt >= TOKEN_BALANCE_RATE_WINDOW_MS
        ? { startedAt: now, count: 0 }
        : current;

    bucket.count += 1;
    tokenBalanceRateBuckets.set(key, bucket);

    if (tokenBalanceRateBuckets.size > 5000) {
        for (const [entryKey, entry] of tokenBalanceRateBuckets) {
            if (now - entry.startedAt >= TOKEN_BALANCE_RATE_WINDOW_MS) tokenBalanceRateBuckets.delete(entryKey);
        }
    }

    return bucket.count <= TOKEN_BALANCE_RATE_LIMIT;
}

if (String(process.env.TRUST_PROXY || '').toLowerCase() === 'true') {
    // Enable only when the app is behind a trusted reverse proxy.
    app.set('trust proxy', 1);
}

// Wallet authentication is isolated from game, room and market request paths.
app.post(API_PATHS.authChallenge, identityHandlers.requireTrustedOrigin, identityHandlers.issueChallenge);
app.post(API_PATHS.authVerify, identityHandlers.requireTrustedOrigin, identityHandlers.verifyChallenge);
app.get(API_PATHS.authSession, identityHandlers.readSession);
app.post(API_PATHS.authLogout, identityHandlers.requireTrustedOrigin, identityHandlers.logout);
app.patch(API_PATHS.authProfile, ...identityHandlers.updateProfile);
app.put(API_PATHS.profileAvatar, identityHandlers.requireTrustedOrigin, identityHandlers.requireSession, express.raw({ type: 'image/jpeg', limit: '5mb' }), identityHandlers.uploadAvatar);
app.delete(API_PATHS.profileAvatar, ...identityHandlers.removeAvatar);
app.get(`${API_PATHS.profileAvatar}/:userId/:fileKey`, ...identityHandlers.readAvatar);
app.get(`${API_PATHS.publicProfile}/:userId`, ...identityHandlers.readPublicProfile);
app.post(`${API_PATHS.publicProfile}/:userId/follow`, ...identityHandlers.followProfile);
app.delete(`${API_PATHS.publicProfile}/:userId/follow`, ...identityHandlers.unfollowProfile);
const SPA_ROUTE_PATHS = SITE_ROUTE_CONFIG
    .filter((route) => route.server === 'spa')
    .flatMap((route) => route.paths);
function getConfiguredDocumentPaths(serverRole) {
    const route = SITE_ROUTE_CONFIG.find((entry) => entry.server === serverRole);
    if (!route?.paths?.length) {
        throw new Error(`Missing site route manifest entry for server role: ${serverRole}`);
    }
    return route.paths;
}
const HOME_DOCUMENT_PATH = getConfiguredDocumentPaths('root')[0];

// Image files are always served from the current deployment. Do not allow
// browser, shared-proxy, CDN or service-edge HTTP caches to retain image bytes.
const IMAGE_FILE_EXTENSION = /\.(?:svg|png|jpe?g|gif|webp|avif|ico|bmp|tiff?)$/i;

function isImageAssetPath(filePath) {
    return IMAGE_FILE_EXTENSION.test(String(filePath || '').split('?')[0]);
}

function setNoImageCacheHeaders(res) {
    res.setHeader(
        'Cache-Control',
        'private, no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0, s-maxage=0'
    );
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
    res.removeHeader('ETag');
    res.removeHeader('Last-Modified');
}

// Covers every image URL, including Vite /assets, public SVGs, and profile avatars.
app.use((req, res, next) => {
    const imageRoute = isImageAssetPath(req.path)
        || req.path.startsWith(`${API_PATHS.profileAvatar}/`);
    if (imageRoute) setNoImageCacheHeaders(res);
    next();
});

// Editable public images use stable URLs but are never stored or conditionally reused.
app.use(
    '/images',
    express.static(path.join(PUBLIC_DIR, 'images'), {
        index: false,
        maxAge: 0,
        etag: false,
        lastModified: false,
        setHeaders(res) {
            setNoImageCacheHeaders(res);
        }
    })
);


// Other public assets retain their existing cache policy.
// `index: false` prevents Express from serving a legacy HTML document at `/`.
app.use(
    express.static(PUBLIC_DIR, {
        index: false,
        maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0,
        etag: true,
        setHeaders(res, servedPath) {
            if (isImageAssetPath(servedPath)) setNoImageCacheHeaders(res);
        }
    })
);

// Vite's fingerprinted production assets live here. The public directory is
// intentionally mounted first so unchanged legacy paths continue to resolve.
app.use(
    express.static(SITE_DIST_DIR, {
        index: false,
        maxAge: process.env.NODE_ENV === 'production' ? '1y' : 0,
        immutable: process.env.NODE_ENV === 'production',
        etag: true,
        setHeaders(res, servedPath) {
            if (isImageAssetPath(servedPath)) setNoImageCacheHeaders(res);
        }
    })
);

/*
 * --------------------------------------------------
 * Health
 * --------------------------------------------------
 */

app.get(
    API_PATHS.health,
    (req, res) => {
        return res.json({
            ok: true,
            service: 'web'
        });
    }
);

/*
 * --------------------------------------------------
 * Shared platform world clock
 * --------------------------------------------------
 * Every visitor derives the same accelerated world time from this immutable
 * UTC epoch and the server's UTC clock. No per-session timer or browser-local
 * timezone is used, so reloads, new users and server restarts do not reset it.
 */
app.get(
    API_PATHS.platformClock,
    (req, res) => {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.setHeader('Surrogate-Control', 'no-store');

        return res.json(getPlatformWorldClockSnapshot());
    }
);

/*
 * --------------------------------------------------
 * Public configuration
 * --------------------------------------------------
 */

app.get(
    API_PATHS.config,
    (req, res) => {

        return res.json({
            mintAddress:
                process.env.MINT_ADDRESS ||
                ''
        });
    }
);

app.get(
    API_PATHS.tokenBalance,
    async (req, res) => {
        if (!allowTokenBalanceRequest(req)) {
            res.setHeader('Retry-After', '60');
            return res.status(429).json({
                ok: false,
                error: 'Too many token balance requests. Please retry shortly.'
            });
        }

        const ownerAddress = String(req.query.owner || '').trim();
        const mintAddress = String(
            process.env.MINT_ADDRESS ||
            process.env.JUPITER_MARKET_MINT ||
            process.env.TOKEN_MINT ||
            ''
        ).trim();

        if (!ownerAddress) {
            return res.status(400).json({ ok: false, error: 'Wallet owner address is required.' });
        }
        if (!mintAddress) {
            return res.status(503).json({ ok: false, error: 'The platform token mint is not configured.' });
        }

        try {
            if (!solanaTokenBalanceService) {
                solanaTokenBalanceService = new SolanaTokenBalanceService({
                    rpcUrl: process.env.SOLANA_RPC_URL,
                    commitment: 'confirmed',
                    cacheTtlMs: 10_000
                });
            }

            const balance = await solanaTokenBalanceService.getTokenBalance(ownerAddress, mintAddress);
            res.setHeader('Cache-Control', 'private, max-age=8');
            return res.json({
                ok: true,
                ...balance,
                symbol: String(process.env.TOKEN_SYMBOL || 'COIN').trim() || 'COIN'
            });
        } catch (error) {
            if (error instanceof InvalidSolanaAddressError) {
                return res.status(400).json({ ok: false, error: error.message });
            }

            console.error('[Web] Solana token balance lookup failed:', error?.message || error);
            return res.status(503).json({
                ok: false,
                error: 'Token balance is temporarily unavailable. Please try again.'
            });
        }
    }
);

app.get(
    API_PATHS.coinAge,
    (req, res) => {

        return res.json({
            launchDate:
                process.env.COIN_LAUNCH_DATE ||
                ''
        });
    }
);

/*
 * --------------------------------------------------
 * Price API
 * --------------------------------------------------
 */

app.get(
    API_PATHS.livePrice,
    (req, res) => {

        const jsonStr =
            getPriceStateJson();

        if (jsonStr) {

            res.setHeader(
                'Content-Type',
                'application/json'
            );
            res.setHeader(
                'Cache-Control',
                'no-store'
            );

            return res.send(
                jsonStr
            );
        }

        return res.status(503).json({
            error:
                'Price engine is warming up. Please wait...'
        });
    }
);

/*
 * --------------------------------------------------
 * Jupiter Market Data API
 * --------------------------------------------------
 */

app.get(
    API_PATHS.jupiterMarket,
    (req, res) => {

        try {

            const state =
                getJupiterMarketState();

            if (!state) {

                return res.status(503).json({
                    ok: false,
                    error:
                        'Jupiter market data is warming up.'
                });
            }

            res.setHeader(
                'Cache-Control',
                'no-store'
            );

            return res.json(
                sanitizeJupiterMarketState(state)
            );

        } catch (error) {

            console.error(
                '[Web] Jupiter market API failed:',
                error?.message || error
            );

            return res.status(503).json({
                ok: false,
                error:
                    'Jupiter market data is temporarily unavailable.'
            });
        }
    }
);

app.get(
    API_PATHS.jupiterMarketRaw,
    (req, res) => {
        if (process.env.NODE_ENV === 'production') {
            return res.status(404).json({
                ok: false,
                error: 'Not found'
            });
        }

        const json = getJupiterMarketStateJson();

        if (!json) {
            return res.status(503).json({
                ok: false,
                error: 'Jupiter market data is warming up.'
            });
        }

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        return res.send(json);
    }
);

app.get(
    API_PATHS.jupiterMarketHistory,
    (req, res) => {

        try {

            const mintAddress =
                String(
                    req.query.mint ||
                    process.env.JUPITER_MARKET_MINT ||
                    process.env.MINT_ADDRESS ||
                    ''
                ).trim();

            if (!mintAddress) {
                return res.status(400).json({
                    ok: false,

                    error:
                        'Mint address is required.'
                });
            }

            const data =
                jupiterMarketReadService
                    .getHistory(
                        mintAddress,
                        req.query.limit
                    );

            if (data === null) {
                return res.status(503).json({
                    ok: false,

                    error:
                        'Jupiter market history is not available yet.'
                });
            }

            res.setHeader(
                'Cache-Control',
                'no-store'
            );

            return res.json({
                ok: true,

                source:
                    'jupiter-market',

                mintAddress,

                items:
                    data
            });

        } catch (error) {

            console.error(
                '[Web] Jupiter market history failed:',
                error?.message || error
            );

            return res.status(503).json({
                ok: false,

                error:
                    'Jupiter market history is temporarily unavailable.'
            });
        }
    }
);



/*
 * --------------------------------------------------
 * Frontend
 * --------------------------------------------------
 */

// Client routes resolve to the shared Vite document on direct visits and refreshes.
app.get(SPA_ROUTE_PATHS, (req, res, next) => {
    if (fs.existsSync(SITE_DIST_INDEX)) return sendSiteDocument(req, res, SITE_DIST_INDEX);
    return next();
});


app.get(
    HOME_DOCUMENT_PATH,
    (req, res) => {
        // Use the single root Vite/React build when present. If it has not been built yet,
        // fall back to the untouched legacy Home document so deployment is reversible.
        return sendSiteDocument(req, res, LEGACY_SITE_INDEX);
    }
);

app.get(
    '/legacy',
    (req, res) => res.sendFile(LEGACY_SITE_INDEX)
);

/*
 * --------------------------------------------------
 * 404
 * --------------------------------------------------
 */

app.use(
    (req, res) => {

        return res.status(404).json({
            error:
                'Not found'
        });
    }
);

/*
 * --------------------------------------------------
 * Error handler
 * --------------------------------------------------
 */

app.use(
    (error, req, res, next) => {

        console.error(
            '[Web] Unhandled request error:',
            error?.message ||
            error
        );

        if (
            res.headersSent
        ) {
            return next(error);
        }

        return res.status(500).json({
            error:
                'Internal server error.'
        });
    }
);

/*
 * --------------------------------------------------
 * Server
 * --------------------------------------------------
 */

const server =
    app.listen(
        PORT,
        HOST,
        () => {

            console.log(
                `🌐 Website is running on http://${HOST}:${PORT}`
            );
        }
    );

function shutdown(signal) {

    console.log(
        `[Web] Received ${signal}. Shutting down HTTP server...`
    );

    try {
        jupiterMarketReadService.close();
    } catch (error) {
        console.warn(
            '[Web] Failed to close Jupiter Market read service:',
            error?.message || error
        );
    }


    server.close(
        () => {
            // Wait for in-flight HTTP handlers before closing the SQLite connection.
            try {
                identityHandlers.close();
            } catch (error) {
                console.warn(
                    '[Web] Failed to close identity database:',
                    error?.message || error
                );
            }

            console.log(
                '[Web] HTTP server stopped.'
            );

            process.exit(0);
        }
    );

    setTimeout(
        () => {

            console.error(
                '[Web] Forced shutdown.'
            );

            process.exit(1);

        },
        10000
    ).unref();
}

process.on(
    'SIGINT',
    () => shutdown('SIGINT')
);

process.on(
    'SIGTERM',
    () => shutdown('SIGTERM')
);
