import { useMemo, useState, type FormEvent } from 'react';
import { MegaMenu } from '../../components/layout/MegaMenu';
import { useGameFeedSnapshot } from '../home/use-game-feed-snapshot';
import { MAZE_DOCUMENT_URL, MAZE_VIEW_URLS } from '../maze/maze-routes';
import type { FinishedGameSummary, GameRoomSummary } from '../home/game-feed-api';
import './explore-page.css';

type ExploreSection = 'live' | 'waiting' | 'ended';

function ExploreRoomResult({ room }: { room: GameRoomSummary }) {
  const live = room.phase === 'playing';
  const href = live
    ? MAZE_VIEW_URLS.live
    : `${MAZE_DOCUMENT_URL}?room=${encodeURIComponent(room.code)}`;

  return (
    <a className="explore-room-result" href={href}>
      <span className={`explore-room-result__status${live ? ' is-live' : ''}`}>
        {live ? 'LIVE' : room.phase === 'preparing' ? 'PREPARING' : 'WAITING'}
      </span>
      <span className="explore-room-result__copy">
        <strong>{room.code}</strong>
        <span>{room.host} · {room.size} × {room.size} maze · {room.count}/{room.capacity} players</span>
      </span>
      <span className="explore-room-result__action">{live ? 'Watch' : 'Join'} <span aria-hidden="true">↗</span></span>
    </a>
  );
}

function ExploreEndedResult({ game }: { game: FinishedGameSummary }) {
  return (
    <article className="explore-room-result explore-room-result--ended">
      <span className="explore-room-result__status">ENDED</span>
      <span className="explore-room-result__copy">
        <strong>{game.code} · {game.winner} won</strong>
        <span>{game.size} × {game.size} maze · {game.racers} racers · {Math.floor(game.durationMs / 60_000)}m {Math.floor((game.durationMs % 60_000) / 1000)}s</span>
      </span>
      <span className="explore-room-result__action">Finished</span>
    </article>
  );
}

function matchesQuery(query: string, values: Array<string | number | undefined>) {
  if (!query) return true;
  return values.join(' ').toLocaleLowerCase().includes(query);
}

export function ExplorePage() {
  const [query, setQuery] = useState('');
  const [section, setSection] = useState<ExploreSection>('live');
  const { snapshot, loading, error } = useGameFeedSnapshot();
  const normalizedQuery = query.trim().toLocaleLowerCase();

  const visibleRooms = useMemo(() => {
    const rooms = snapshot?.rooms ?? [];
    const selected = section === 'live'
      ? rooms.filter((room) => room.phase === 'playing')
      : section === 'waiting'
        ? rooms.filter((room) => room.phase === 'waiting' || room.phase === 'preparing')
        : [];

    return selected.filter((room) => matchesQuery(normalizedQuery, [
      room.code,
      room.host,
      room.phase,
      room.size,
      room.goals,
      room.leader?.name,
    ]));
  }, [section, snapshot, normalizedQuery]);

  const visibleEnded = useMemo(() => (snapshot?.recent ?? []).filter((game) => matchesQuery(normalizedQuery, [
    game.code,
    game.winner,
    game.size,
    game.goals,
    game.racers,
  ])), [snapshot, normalizedQuery]);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  const resultCount = section === 'ended' ? visibleEnded.length : visibleRooms.length;
  const sectionLabel = section === 'live' ? 'Live rooms' : section === 'waiting' ? 'Waiting rooms' : 'Ended rooms';

  return (
    <section className="route-view explore-page" aria-label="Explore Maze">
      <MegaMenu
        label="Explore room categories"
        activeId={section}
        onSelect={(id) => setSection(id as ExploreSection)}
        items={[
          { id: 'live', label: 'Live rooms' },
          { id: 'waiting', label: 'Waiting rooms' },
          { id: 'ended', label: 'Ended rooms' },
        ]}
      />

      <form className="explore-search" role="search" aria-label="Search Explore" onSubmit={handleSearchSubmit}>
        <label className="explore-search-field">
          <svg className="theme-svg-inline" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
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
          <button className="explore-search-clear" type="button" onClick={() => setQuery('')} aria-label="Clear search">
            Clear
          </button>
        ) : null}
      </form>

      {error ? <p className="explore-search-message is-error" role="status">{error}{snapshot ? ' Showing the last available results.' : ''}</p> : null}
      {loading && !snapshot ? <p className="explore-search-message" role="status">Loading rooms and races…</p> : null}

      <section className="explore-search-results" aria-label={sectionLabel} aria-live="polite">
        <div className="explore-search-results__heading">
          <h2>{sectionLabel}</h2>
          <span>{resultCount}</span>
        </div>

        {section === 'ended' ? (
          visibleEnded.length ? (
            <div className="explore-room-results">
              {visibleEnded.map((game) => <ExploreEndedResult key={`${game.id}:${game.finishedAt}`} game={game} />)}
            </div>
          ) : (
            <p className="explore-search-message">{normalizedQuery ? `No ended rooms match “${query.trim()}”.` : 'No ended race summaries are available yet.'}</p>
          )
        ) : visibleRooms.length ? (
          <div className="explore-room-results">
            {visibleRooms.map((room) => <ExploreRoomResult key={room.id} room={room} />)}
          </div>
        ) : (
          <p className="explore-search-message">
            {normalizedQuery
              ? `No ${sectionLabel.toLocaleLowerCase()} match “${query.trim()}”.`
              : section === 'live' ? 'No live rooms are running right now.' : 'No rooms are waiting for players right now.'}
          </p>
        )}
      </section>
    </section>
  );
}
