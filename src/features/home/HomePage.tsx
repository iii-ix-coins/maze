import { useEffect, useState } from 'react';
import './home-page.css';

type LocalBest = { depth: number; score: number };

function readLocalBest(): LocalBest {
  try {
    const parsed = JSON.parse(window.localStorage.getItem('hollld-miner-best:v1') || '{}') as Partial<LocalBest>;
    return {
      depth: Math.max(0, Number(parsed.depth) || 0),
      score: Math.max(0, Number(parsed.score) || 0),
    };
  } catch {
    return { depth: 0, score: 0 };
  }
}

export function HomePage() {
  const [best, setBest] = useState<LocalBest>(() => readLocalBest());

  useEffect(() => {
    const sync = () => setBest(readLocalBest());
    window.addEventListener('storage', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);

  return (
    <section className="route-view home-page" aria-label="Hollld home">
      <div className="home-miner-hero">
        <div className="home-miner-copy">
          <span className="home-miner-kicker"><i /> A NEW UNDERGROUND ADVENTURE</span>
          <h1>GO DEEPER.<br /><em>FIND MORE.</em></h1>
          <p>Every block hides a secret. Break through layers of earth, collect rare gems, manage your oxygen and uncover what lies 550 metres below.</p>
          <div className="home-miner-actions">
            <a className="home-miner-cta" href="/miner">ENTER THE MINE <span>↘</span></a>
            <a className="home-miner-secondary" href="/explore">EXPLORE THE STRATA <span>↗</span></a>
          </div>
        </div>
        <div className="home-miner-art" aria-hidden="true">
          <div className="home-miner-sun" />
          <div className="home-miner-mountain home-miner-mountain--back" />
          <div className="home-miner-mountain home-miner-mountain--front" />
          <div className="home-miner-ground">
            <i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i />
          </div>
          <div className="home-miner-character">
            <span className="home-miner-pickaxe" />
            <span className="home-miner-hat" />
            <span className="home-miner-head" />
            <span className="home-miner-body" />
            <span className="home-miner-legs" />
          </div>
          <span className="home-miner-art-label">DEPTH: UNKNOWN</span>
          <span className="home-miner-gem home-miner-gem--one">◆</span>
          <span className="home-miner-gem home-miner-gem--two">◆</span>
          <span className="home-miner-gem home-miner-gem--three">◆</span>
        </div>
      </div>

      <div className="home-miner-info-grid">
        <article className="home-miner-info-card home-miner-info-card--record">
          <span>YOUR DEEPEST DESCENT</span>
          <strong>{best.depth.toLocaleString()}<small>m</small></strong>
          <p>{best.depth ? 'Your best expedition is saved on this device.' : 'Your first expedition is waiting.'}</p>
        </article>
        <article className="home-miner-info-card">
          <span>MINING SCORE</span>
          <strong>{best.score.toLocaleString()}</strong>
          <p>Earn points for every useful find.</p>
        </article>
        <article className="home-miner-info-card">
          <span>THE MISSION</span>
          <strong>550<small>m</small></strong>
          <p>Find the ancient core hidden deep underground.</p>
        </article>
      </div>

      <section className="home-miner-howto">
        <div><span>01</span><strong>Dig</strong><p>Choose a direction and break through the blocks.</p></div>
        <div><span>02</span><strong>Collect</strong><p>Trade your finds for score and watch for supplies.</p></div>
        <div><span>03</span><strong>Survive</strong><p>Manage oxygen, avoid magma and reach the core.</p></div>
      </section>
    </section>
  );
}
