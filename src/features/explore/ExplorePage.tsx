import { useMemo, useState, type CSSProperties } from 'react';
import { MegaMenu } from '../../components/layout/MegaMenu';
import './explore-page.css';

type MineralKind = 'all' | 'metals' | 'gems' | 'supplies';
type Mineral = { name: string; kind: Exclude<MineralKind, 'all'>; rarity: string; value: number; color: string; symbol: string; note: string };

const MINERALS: Mineral[] = [
  { name: 'Coal', kind: 'metals', rarity: 'COMMON', value: 8, color: '#66737c', symbol: '◆', note: 'A dependable early find. Easy to mine and useful for building your score.' },
  { name: 'Copper', kind: 'metals', rarity: 'COMMON', value: 14, color: '#d58b54', symbol: '◆', note: 'Warm copper veins start appearing just below the topsoil.' },
  { name: 'Silver', kind: 'metals', rarity: 'UNCOMMON', value: 22, color: '#d4dfe3', symbol: '✦', note: 'Harder rock, brighter reward. Bring a little patience.' },
  { name: 'Gold', kind: 'metals', rarity: 'RARE', value: 40, color: '#f2c65f', symbol: '✦', note: 'A valuable seam hidden in the deeper layers.' },
  { name: 'Ruby', kind: 'gems', rarity: 'RARE', value: 90, color: '#e76e83', symbol: '◆', note: 'A vivid gemstone. Two solid pickaxe strikes will free it.' },
  { name: 'Emerald', kind: 'gems', rarity: 'VERY RARE', value: 120, color: '#4fd18b', symbol: '◆', note: 'A deep-green crystal with a substantial score reward.' },
  { name: 'Crystal', kind: 'gems', rarity: 'EPIC', value: 180, color: '#91d8ff', symbol: '✧', note: 'One of the rarest finds in the mine. Worth the extra effort.' },
  { name: 'Oxygen Tank', kind: 'supplies', rarity: 'SUPPLY', value: 38, color: '#54c4e6', symbol: '↥', note: 'Restores oxygen. Never pass one up when your air is running low.' },
  { name: 'First-aid Kit', kind: 'supplies', rarity: 'SUPPLY', value: 1, color: '#ed7979', symbol: '+', note: 'Restores one heart, up to your three-heart maximum.' },
];

const STRATA = [
  { depth: '0–80 m', name: 'The Topsoil', color: '#9b7147', description: 'Soft earth and the first scattered veins. A good place to learn your pickaxe.' },
  { depth: '80–220 m', name: 'Copper Hollow', color: '#b5794d', description: 'The rock gets denser, but copper and silver begin to show up more often.' },
  { depth: '220–400 m', name: 'The Iron Veins', color: '#82919b', description: 'Harder layers hide gold and the first flashes of precious gemstones.' },
  { depth: '400–550 m', name: 'The Forgotten Deep', color: '#74b7a0', description: 'Rare crystals, dangerous magma and the ancient core. Keep your oxygen close.' },
];

export function ExplorePage() {
  const [filter, setFilter] = useState<MineralKind>('all');
  const [query, setQuery] = useState('');
  const visibleMinerals = useMemo(() => MINERALS.filter((mineral) => {
    const matchesKind = filter === 'all' || mineral.kind === filter;
    const matchesQuery = !query.trim() || `${mineral.name} ${mineral.rarity} ${mineral.note}`.toLowerCase().includes(query.trim().toLowerCase());
    return matchesKind && matchesQuery;
  }), [filter, query]);

  return (
    <section className="route-view explore-page" aria-label="Mineral atlas">
      <header className="explore-heading">
        <div><span>FIELD GUIDE / 01</span><h1>THE MINERAL ATLAS</h1><p>Know what lies beneath. Learn the value of every find before your next descent.</p></div>
        <a href="/miner">BACK TO THE MINE <b>↗</b></a>
      </header>

      <section className="explore-strata" aria-label="Underground layers">
        <div className="explore-section-title"><h2>LAYERS OF THE EARTH</h2><span>550 METRE MISSION</span></div>
        <div className="explore-strata-list">
          {STRATA.map((stratum, index) => (
            <article key={stratum.name} className="explore-stratum">
              <div className="explore-stratum-depth" style={{ borderColor: stratum.color }}><span>{String(index + 1).padStart(2, '0')}</span><strong>{stratum.depth}</strong></div>
              <div className="explore-stratum-copy"><h3>{stratum.name}</h3><p>{stratum.description}</p></div>
              <i style={{ background: stratum.color }} />
            </article>
          ))}
        </div>
      </section>

      <section className="explore-minerals" aria-label="Mineral catalogue">
        <div className="explore-section-title"><h2>WHAT YOU CAN FIND</h2><span>{visibleMinerals.length} DISCOVERIES</span></div>
        <MegaMenu
          label="Mineral categories"
          activeId={filter}
          onSelect={(id) => setFilter(id as MineralKind)}
          items={[
            { id: 'all', label: 'All finds' },
            { id: 'metals', label: 'Metals' },
            { id: 'gems', label: 'Gems' },
            { id: 'supplies', label: 'Supplies' },
          ]}
        />
        <label className="explore-mineral-search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search minerals or supplies…" /></label>
        {visibleMinerals.length ? (
          <div className="explore-mineral-grid">
            {visibleMinerals.map((mineral) => (
              <article className="explore-mineral-card" key={mineral.name}>
                <div className="explore-mineral-visual" style={{ '--mineral-color': mineral.color } as CSSProperties}><span>{mineral.symbol}</span><i /><i /><i /></div>
                <div className="explore-mineral-copy"><div><h3>{mineral.name}</h3><span>{mineral.rarity}</span></div><p>{mineral.note}</p><strong>{mineral.kind === 'supplies' ? `+${mineral.value} ${mineral.name === 'Oxygen Tank' ? 'OXYGEN' : 'HEART'}` : `${mineral.value} PTS`}</strong></div>
              </article>
            ))}
          </div>
        ) : <p className="explore-empty">No discoveries match that search.</p>}
      </section>
    </section>
  );
}
