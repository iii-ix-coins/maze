import '../../styles/home-style.css';
import './maze-hub.css';
import { HomeHeroSlider } from '../../components/home/HomeHeroSlider';
import { PageMenuFrame } from '../../components/layout/PageMenuFrame';
import { MAZE_VIEW_URLS } from './maze-routes';
import { MarketSummary } from '../market/MarketSummary';

/** The former Home landing content lives here; the root Home route is now the game feed. */
export function MazeHubPage() {
  return (
    <section className="route-view maze-hub-page" aria-label="Maze Hub">
      <PageMenuFrame
        className="maze-hub-title"
        eyebrow="PLAY · CREATE · COMPETE"
        title="Maze Hub"
        description="Your starting point for creating a race, exploring the game and checking the Maze market."
        actions={(
          <>
            <a className="site-page-menu-action" href={MAZE_VIEW_URLS.create}>Create</a>
            <a className="site-page-menu-action" href={MAZE_VIEW_URLS.rooms}>Rooms</a>
            <a className="site-page-menu-action" href={MAZE_VIEW_URLS.live}>Live</a>
          </>
        )}
      />
      <section className="maze-hub-market" aria-label="Maze market summary">
        <MarketSummary showTitle={false} compact />
      </section>
      <div id="site-brand-header" className="site-brand-header-host maze-hub-hero-host">
        <HomeHeroSlider />
      </div>
    </section>
  );
}
