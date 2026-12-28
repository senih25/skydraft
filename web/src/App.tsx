import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dataset, Route, WindowKey } from './types';
import {
  C9_ID,
  buildScoutBrief,
  draftProbability,
  formatPercent,
  opponentTeams,
  teamById,
  teamRating,
} from './lib/data';
import { BrandMark, TeamMark } from './components/Brand';
import {
  IconCommand,
  IconDraft,
  IconMacro,
  IconMethod,
  IconScout,
  IconSpark,
  IconChevron,
} from './components/Icons';
import { ProbabilityBar } from './components/Charts';
import { CommandCenter } from './pages/CommandCenter';
import { DraftRoom } from './pages/DraftRoom';
import { ScoutReport } from './pages/ScoutReport';
import { MacroLab } from './pages/MacroLab';
import { Methodology } from './pages/Methodology';

const NAV: { route: Route; label: string; icon: typeof IconCommand; hint: string }[] = [
  { route: 'command', label: 'Command Center', icon: IconCommand, hint: 'Scout brief' },
  { route: 'draft', label: 'Draft Room', icon: IconDraft, hint: 'Fearless organizer' },
  { route: 'scout', label: 'Scout Report', icon: IconScout, hint: 'Tendencies & counters' },
  { route: 'macro', label: 'Macro Lab', icon: IconMacro, hint: 'Objective fingerprint' },
  { route: 'method', label: 'Methodology', icon: IconMethod, hint: 'Data, model & tools' },
];

const PAGE_META: Record<Route, { kicker: string; title: string }> = {
  command: { kicker: 'Match preparation', title: 'Command Center' },
  draft: { kicker: 'Series room', title: 'Fearless Draft Room' },
  scout: { kicker: 'Opponent dossier', title: 'Scout Report' },
  macro: { kicker: 'Map & objective context', title: 'Macro Lab' },
  method: { kicker: 'How it works', title: 'Methodology & Data' },
};

function parseHash(): Route {
  const h = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  return (NAV.find((n) => n.route === h)?.route ?? 'command') as Route;
}

export function App() {
  const [data, setData] = useState<Dataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [route, setRoute] = useState<Route>(parseHash);
  const [opponentId, setOpponentId] = useState<string>('54198');
  const [windowKey, setWindowKey] = useState<WindowKey>('2026');

  useEffect(() => {
    let alive = true;
    fetch('./data/dataset.json', { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<Dataset>;
      })
      .then((d) => {
        if (!alive) return;
        setData(d);
        const opps = opponentTeams(d, C9_ID);
        const preferred = opps.find((t) => t.name === 'LYON') ?? opps[0];
        if (preferred) setOpponentId(preferred.id);
      })
      .catch((e) => {
        if (alive) setError(String(e));
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((next: Route) => {
    window.location.hash = `#/${next}`;
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const c9 = useMemo(() => (data ? teamById(data, C9_ID) : undefined), [data]);
  const opp = useMemo(() => (data ? teamById(data, opponentId) : undefined), [data, opponentId]);
  const oppHas2026 = useMemo(
    () => (data ? data.games.some((g) => g.date >= '2026-01-01' && (g.blue === opponentId || g.red === opponentId)) : true),
    [data, opponentId],
  );
  useEffect(() => {
    if (data && windowKey === '2026' && !oppHas2026) setWindowKey('all');
  }, [data, windowKey, oppHas2026]);

  if (error) {
    return (
      <div className="boot-screen">
        <BrandMark size={44} />
        <h1>SkyDraft could not load its dataset</h1>
        <p>
          The page expected <code>./data/dataset.json</code>. Run <code>python -m skydraft.server</code> from the
          project root, or rebuild the public demo bundle.
        </p>
        <pre>{error}</pre>
      </div>
    );
  }
  if (!data || !c9 || !opp) {
    return (
      <div className="boot-screen">
        <BrandMark size={44} />
        <h1>Loading the draft room</h1>
        <p>Reading aggregated GRID match data and the draft-impact model.</p>
        <div className="boot-loader" />
      </div>
    );
  }

  const meta = PAGE_META[route];
  const opps = opponentTeams(data, C9_ID);
  const prior = draftProbability(data.model, c9.id, opp.id, []);
  const c9Prior = c9.id === opp.id ? 0.5 : prior.pBlue;
  const brief = buildScoutBrief(data, c9.id, opp.id, windowKey);
  const activeWindowLabel = windowKey === '2026' ? '2026 season' : 'All 2025-2026 games';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => navigate('command')} aria-label="SkyDraft home">
          <BrandMark size={38} />
          <span className="brand-text">
            <span className="brand-name">
              SKY<span>DRAFT</span>
            </span>
            <span className="brand-sub">Fearless draft command</span>
          </span>
        </button>

        <nav className="side-nav" aria-label="Primary">
          {NAV.map((item, idx) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <button
                key={item.route}
                className={`nav-item${active ? ' is-active' : ''}`}
                onClick={() => navigate(item.route)}
                aria-current={active ? 'page' : undefined}
              >
                <span className="nav-index">{String(idx + 1).padStart(2, '0')}</span>
                <Icon size={18} />
                <span className="nav-copy">
                  <span className="nav-label">{item.label}</span>
                  <span className="nav-hint">{item.hint}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="side-match">
          <div className="side-match-head">
            <span className="micro-label">Pre-draft lean</span>
            <span className="mono tiny">ELO + MODEL</span>
          </div>
          <div className="side-match-teams">
            <div className="side-team">
              <TeamMark name={c9.name} abbr={c9.abbr} size={32} />
              <div>
                <strong>C9 Kia</strong>
                <span className="mono tiny">{Math.round(teamRating(data.model, c9.id))} Elo</span>
              </div>
            </div>
            <span className="vs">VS</span>
            <div className="side-team is-right">
              <div className="align-right">
                <strong>{opp.abbr.length > 5 ? opp.name : opp.abbr}</strong>
                <span className="mono tiny">{Math.round(teamRating(data.model, opp.id))} Elo</span>
              </div>
              <TeamMark name={opp.name} abbr={opp.abbr} size={32} />
            </div>
          </div>
          <ProbabilityBar leftPct={c9Prior} height={8} />
          <div className="side-prob-row">
            <span className="mono strong">{formatPercent(c9Prior, 1)}</span>
            <span className="muted tiny">model prior</span>
            <span className="mono strong">{formatPercent(1 - c9Prior, 1)}</span>
          </div>
          <button className="btn btn-ghost btn-sm side-cta" onClick={() => navigate('draft')}>
            Open Draft Room
          </button>
        </div>

        <div className="side-foot">
          {data.meta.synthetic ? (
            <span className="pill pill-amber">Synthetic demo dataset</span>
          ) : (
            <span className="pill pill-green">Official GRID data</span>
          )}
          <span className="side-foot-note">
            {data.meta.counts.games.toLocaleString('en-US')} games · {data.meta.counts.series.toLocaleString('en-US')} series
            <br />
            {data.meta.counts.dateStart} → {data.meta.counts.dateEnd}
          </span>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <div className="topbar-title">
            <span className="topbar-kicker">{meta.kicker}</span>
            <h1>{meta.title}</h1>
          </div>

          <div className="topbar-controls">
            <label className="picker">
              <span className="micro-label">Preparing for</span>
              <span className="picker-control">
                <TeamMark name={opp.name} abbr={opp.abbr} size={24} />
                <select
                  value={opponentId}
                  onChange={(e) => setOpponentId(e.target.value)}
                  aria-label="Select opponent"
                >
                  {opps.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.games} games)
                    </option>
                  ))}
                </select>
                <IconChevron size={15} />
              </span>
            </label>

            <div className="segmented" role="group" aria-label="Data window">
              <button
                className={windowKey === '2026' ? 'is-active' : ''}
                onClick={() => setWindowKey('2026')}
                disabled={!oppHas2026}
                title={oppHas2026 ? 'Only games played in the 2026 season' : `${opp?.name ?? 'This opponent'} has no games in the 2026 window; showing all 2025-2026 games`}
              >
                2026
              </button>
              <button
                className={windowKey === 'all' ? 'is-active' : ''}
                onClick={() => setWindowKey('all')}
                title="All 2025-2026 GRID games"
              >
                All
              </button>
            </div>

            <div className={`data-pill${data.meta.synthetic ? ' is-demo' : ''}`}>
              <span className="dot" />
              <span>
                {data.meta.synthetic ? 'Synthetic demo' : 'GRID official'}
                <em>{activeWindowLabel}</em>
              </span>
            </div>
          </div>
        </header>

        {data.meta.synthetic && (
          <div className="demo-banner">
            <IconSpark size={15} />
            <span>
              <strong>Public demo mode:</strong> every number on this page comes from a synthetic dataset built to
              mirror the real schema. It is illustrative, not real match data. The video and scouting report show the
              full GRID-powered build.
            </span>
          </div>
        )}

        <main className="page" key={`${route}-${opp.id}`}>
          {route === 'command' && (
            <CommandCenter
              data={data}
              c9={c9}
              opp={opp}
              windowKey={windowKey}
              brief={brief}
              navigate={navigate}
            />
          )}
          {route === 'draft' && <DraftRoom data={data} c9={c9} opp={opp} windowKey={windowKey} navigate={navigate} />}
          {route === 'scout' && <ScoutReport data={data} c9={c9} opp={opp} windowKey={windowKey} navigate={navigate} />}
          {route === 'macro' && <MacroLab data={data} c9={c9} opp={opp} windowKey={windowKey} navigate={navigate} />}
          {route === 'method' && <Methodology data={data} c9={c9} opp={opp} windowKey={windowKey} />}
        </main>

        <footer className="app-footer">
          <span>
            SkyDraft · built for Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 · Category 2 (LoL)
          </span>
          <span className="footer-right">
            {data.meta.synthetic
              ? 'Synthetic demo data · schema-identical to the local GRID build'
              : data.meta.licenseNotice}
          </span>
        </footer>
      </div>
    </div>
  );
}
