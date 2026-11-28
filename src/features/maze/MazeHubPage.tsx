import { useState } from 'react';
import './maze-hub.css';
import { MegaMenu } from '../../components/layout/MegaMenu';
import { MarketSummary } from '../market/MarketSummary';

type MazeHubSection = 'treasury' | 'coin';

/** Maze Hub exposes its product areas through the shared Site Mega Menu. */
export function MazeHubPage() {
  const [section, setSection] = useState<MazeHubSection>('treasury');

  return (
    <section className="route-view maze-hub-page" aria-label="Maze Hub">
      <MegaMenu
        label="Maze Hub sections"
        activeId={section}
        onSelect={(id) => setSection(id as MazeHubSection)}
        items={[
          { id: 'treasury', label: 'Maze Treasury' },
          { id: 'coin', label: 'Maze Coin' },
        ]}
      />

      {section === 'coin' ? (
        <MarketSummary showTitle={false} compact />
      ) : (
        <section className="maze-hub-placeholder" aria-label="Maze Treasury">
          <h2>Maze Treasury</h2>
          <p>Treasury balances and activity will appear here when the Treasury service is connected.</p>
        </section>
      )}
    </section>
  );
}
