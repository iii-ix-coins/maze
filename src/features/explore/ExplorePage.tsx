import { useMemo, useState, type FormEvent } from 'react';
import { PageMenuFrame } from '../../components/layout/PageMenuFrame';
import { useGameFeedSnapshot } from '../home/use-game-feed-snapshot';
import { MAZE_DOCUMENT_URL, MAZE_VIEW_URLS } from '../maze/maze-routes';
import type { GameRoomSummary } from '../home/game-feed-api';
import './explore-page.css';

function ExploreIcon({ type }: { type: 'live' | 'rooms' }) {
  if (type === 'live') {
    return (
      <svg className="theme-svg-inline" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <circle cx="24" cy="24" r="18" />
        <path d="m21 15 12 9-12 9V15Z" />
        <path d="M8 8 12 12M40 8 36 12" />
      </svg>
    );
  }

  return (
    <svg className="theme-svg-inline" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M7 13.5 24 5l17 8.5v21L24 43 7 34.5v-21Z" />
      <path d="m7.5 14 16.5 9 16.5-9M24 23v19" />
      <path d="m16 9 17 9" />
    </svg>
  );
}

const EXPLORE_DESTINATIONS = [
  {
    id: 'live',
    title: 'Live Races',
    description: 'Watch active Maze races and jump into the live action.',
    href: MAZE_VIEW_URLS.live,
    action: 'Explore live races',
  },
  {
    id: 'rooms',
    title: 'Rooms',
    description: 'Find available rooms, join a game, or check who is waiting.',
    href: MAZE_VIEW_URLS.rooms,
    action: 'Explore rooms',
  },
] as const;

function ExploreRoomResult({ room }: { room: GameRoomSummary }) {
  const live = room.phase === 'playing';
  const href = live
    ? MAZE_VIEW_URLS.live
    : `${MAZE_DOCUMENT_URL}?room=${encodeURIComponent(room.code)}`;

  return (
    <a className="explore-room-result" href={href}>
      <span className={`explore-room-result__status${live ? ' is-live' : ''}`}>
        {live ? 'LIVE' : room.phase === 'preparing' ? 'PREPARING' : 'OPEN'}
      </span>
      <span className="explore-room-result__copy">
        <strong>{room.code}</strong>
        <span>{room.host} · {room.size} × {room.size} maze · {room.count}/{room.capacity} players</span>
      </span>
      <span className="explore-room-result__action">{live ? 'Watch' : 'Join'} <span aria-hidden="true">↗</span></span>
    </a>
  );
}

export function ExplorePage() {
  const [query, setQuery] = useState('');
  const { snapshot, loading, error, refresh } = useGameFeedSnapshot();
  const filteredRooms = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return [];
    return (snapshot?.rooms ?? []).filter((room) => {
      const searchableText = [
        room.code,
        room.host,
        room.phase,
        String(room.size),
        String(room.goals),
        room.leader?.name ?? '',
      ].join(' ').toLocaleLowerCase();
      return searchableText.includes(normalizedQuery);
    });
  }, [query, snapshot]);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  return (
    <section className="route-view explore-page" aria-label="Explore Maze">
      <PageMenuFrame
        eyebrow="Discover"
        title="Explore"
        description="Find live races and rooms across Maze."
        actions={(
          <button
            className="site-page-menu-action"
            type="button"
            onClick={refresh}
            disabled={loading}
            aria-label="Refresh Explore results"
          >
            Refresh
          </button>
        )}
      />

      <form className="explore-search" role="search" aria-label="Search Explore" onSubmit={handleSearchSubmit}>
        <label className="explore-search-field">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="10.8" cy="10.8" r="6.8" />
            <path d="m16 16 5 5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by room code, host or maze size"
            aria-label="Search by room code, host or maze size"
          />
        </label>
        {query ? (
          <button className="site-page-menu-action explore-search-clear" type="button" onClick={() => setQuery('')}>
            Clear
          </button>
        ) : null}
      </form>

      {query.trim() ? (
        <section className="explore-search-results" aria-label="Matching rooms" aria-live="polite">
          <div className="explore-search-results__heading">
            <h2>Matching rooms</h2>
            <span>{filteredRooms.length}</span>
          </div>
          {loading && !snapshot ? <p className="explore-search-message" role="status">Loading rooms and live races…</p> : null}
          {error ? <p className="explore-search-message is-error" role="status">{error}</p> : null}
          {filteredRooms.length ? (
            <div className="explore-room-results">
              {filteredRooms.map((room) => <ExploreRoomResult key={room.id} room={room} />)}
            </div>
          ) : !loading ? (
            <p className="explore-search-message" role="status">No rooms match “{query.trim()}”. Try a room code, host name or maze size.</p>
          ) : null}
        </section>
      ) : null}

      <section className="explore-destinations" aria-label="Explore Maze destinations">
        {EXPLORE_DESTINATIONS.map((destination) => (
          <a
            className="explore-destination-card"
            href={destination.href}
            key={destination.id}
          >
            <span className={`explore-destination-icon explore-destination-icon--${destination.id}`}>
              <ExploreIcon type={destination.id} />
            </span>
            <span className="explore-destination-copy">
              <strong>{destination.title}</strong>
              <span>{destination.description}</span>
            </span>
            <span className="explore-destination-action">
              {destination.action}
              <span aria-hidden="true">↗</span>
            </span>
          </a>
        ))}
      </section>
    </section>
  );
}
