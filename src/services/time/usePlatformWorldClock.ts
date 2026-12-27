import { useEffect, useRef, useState } from 'react';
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

type ClockSyncPoint = {
  elapsedAtSync: number;
  monotonicAtSync: number;
};

/**
 * Reads the shared UTC clock from the platform server, then advances it with
 * performance.now() between syncs. A wall-clock correction on the user's
 * device cannot make the game clock jump, and refreshes never restart the day.
 */
export function usePlatformWorldClock(): number {
  const [elapsedMs, setElapsedMs] = useState(
    () => Math.max(0, Date.now() - PLATFORM_WORLD_CLOCK_EPOCH_MS),
  );
  const syncPointRef = useRef<ClockSyncPoint | null>(null);

  useEffect(() => {
    let active = true;
    let syncing = false;

    const syncWithServer = async () => {
      if (syncing) return;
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

        // Estimate server time at response receipt using half the measured RTT.
        const estimatedServerNow = payload.serverNowMs + (responseReceivedAt - requestStartedAt) / 2;
        const nextSyncPoint = {
          elapsedAtSync: Math.max(0, estimatedServerNow - payload.epochMs),
          monotonicAtSync: responseReceivedAt,
        };
        syncPointRef.current = nextSyncPoint;
        if (active) setElapsedMs(nextSyncPoint.elapsedAtSync);
      } catch {
        // If the API is briefly unavailable, keep advancing the last server
        // snapshot. Before the first successful sync, UTC epoch is the fallback.
      } finally {
        syncing = false;
      }
    };

    const updateClock = () => {
      const syncPoint = syncPointRef.current;
      const nextElapsed = syncPoint
        ? syncPoint.elapsedAtSync + (performance.now() - syncPoint.monotonicAtSync)
        : Math.max(0, Date.now() - PLATFORM_WORLD_CLOCK_EPOCH_MS);
      setElapsedMs(nextElapsed);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void syncWithServer();
    };

    void syncWithServer();
    const tickId = window.setInterval(updateClock, 1_000);
    const syncId = window.setInterval(() => void syncWithServer(), 60_000);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(tickId);
      window.clearInterval(syncId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return elapsedMs;
}
