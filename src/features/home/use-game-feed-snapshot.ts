import { useCallback, useEffect, useState } from 'react';
import { fetchGameFeedSnapshot, type GameFeedSnapshot } from './game-feed-api';

const REFRESH_INTERVAL_MS = 10_000;
const REQUEST_TIMEOUT_MS = 9_000;

type GameFeedState = {
  snapshot: GameFeedSnapshot | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
};

/** Shared read-only room/feed polling for Home and Explore. */
export function useGameFeedSnapshot(): GameFeedState {
  const [snapshot, setSnapshot] = useState<GameFeedSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const refresh = useCallback(() => setRefreshVersion((value) => value + 1), []);

  useEffect(() => {
    let disposed = false;
    let inFlight = false;
    let controller: AbortController | null = null;

    const load = async () => {
      if (disposed || inFlight || document.hidden) return;
      inFlight = true;
      controller = new AbortController();
      let timedOut = false;
      const timeout = window.setTimeout(() => {
        timedOut = true;
        controller?.abort();
      }, REQUEST_TIMEOUT_MS);

      try {
        const next = await fetchGameFeedSnapshot(controller.signal);
        if (disposed) return;
        setSnapshot(next);
        setError(null);
        setLoading(false);
      } catch (cause) {
        if (disposed) return;
        if (cause instanceof DOMException && cause.name === 'AbortError' && !timedOut) return;
        setError(timedOut
          ? 'The Maze server did not respond in time.'
          : cause instanceof Error
            ? cause.message
            : 'Game feed is temporarily unavailable.');
        setLoading(false);
      } finally {
        window.clearTimeout(timeout);
        inFlight = false;
      }
    };

    void load();
    const interval = window.setInterval(() => void load(), REFRESH_INTERVAL_MS);
    const onVisibility = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      disposed = true;
      controller?.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshVersion]);

  return { snapshot, loading, error, refresh };
}
