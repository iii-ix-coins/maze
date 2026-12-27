import { useEffect, useState } from 'react';
import { API_PATHS } from '../api/contracts';
import platformWorldClock from '../../../shared/platform-world-clock.json';

const PLATFORM_WORLD_CLOCK_EPOCH_MS = Date.parse(platformWorldClock.epochUtc);

type PlatformClockResponse = {
  ok: boolean;
  serverNowMs: number;
  epochMs: number;
  gameStartMinuteOfDay: number;
  realMillisecondsPerGameMinute: number;
};

export type PlatformWorldClockSnapshot = {
  /** Elapsed milliseconds since the immutable shared UTC epoch. */
  elapsedMs: number;
  /** performance.now() sample corresponding exactly to elapsedMs. */
  monotonicAt: number;
};

/**
 * Reads the platform UTC clock and publishes a monotonic server-time anchor.
 * Consumers derive every displayed minute from that absolute anchor on their
 * animation frame, rather than polling every second or accumulating interval
 * drift. Refreshes, tab suspension and local clock changes cannot reset time.
 */
export function usePlatformWorldClock(): PlatformWorldClockSnapshot {
  const [clock, setClock] = useState<PlatformWorldClockSnapshot>(() => ({
    elapsedMs: Math.max(0, Date.now() - PLATFORM_WORLD_CLOCK_EPOCH_MS),
    monotonicAt: performance.now(),
  }));
  useEffect(() => {
    let active = true;
    let syncing = false;

    const syncWithServer = async () => {
      if (syncing || !active) return;
      syncing = true;
      const requestStartedAt = performance.now();

      try {
        const response = await fetch(API_PATHS.platformClock, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (!response.ok) throw new Error(`Platform clock request failed (${response.status}).`);

        const payload = await response.json() as PlatformClockResponse;
        const responseReceivedAt = performance.now();
        if (
          payload?.ok !== true
          || !Number.isFinite(payload.serverNowMs)
          || !Number.isFinite(payload.epochMs)
          || payload.epochMs !== PLATFORM_WORLD_CLOCK_EPOCH_MS
          || payload.gameStartMinuteOfDay !== platformWorldClock.gameStartMinuteOfDay
          || payload.realMillisecondsPerGameMinute !== platformWorldClock.realMillisecondsPerGameMinute
        ) {
          throw new Error('Platform clock response is invalid.');
        }

        // Estimate server time at response receipt from the measured round-trip.
        const estimatedServerNow = payload.serverNowMs + (responseReceivedAt - requestStartedAt) / 2;
        if (active) {
          setClock({
            elapsedMs: Math.max(0, estimatedServerNow - payload.epochMs),
            monotonicAt: responseReceivedAt,
          });
        }
      } catch {
        // If the endpoint is briefly unavailable, the last monotonic snapshot
        // continues advancing; the next sync corrects any server-time offset.
      } finally {
        syncing = false;
      }
    };

    void syncWithServer();
    const syncId = window.setInterval(() => void syncWithServer(), 60_000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void syncWithServer();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(syncId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return clock;
}
