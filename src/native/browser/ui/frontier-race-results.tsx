import React from 'react';
import type { FrontierTranslate, RelicId, SignaturePoint } from './frontier-types.js';
import { FrontierRelicArt } from './frontier-relic-art.js';
import { MiniSignature } from './frontier-mini-signature.js';
import './frontier-results.css';

// Shared, pinned generic race formatting; the native host keeps its data/grants.
import { formatFrontierDuration } from '../../../race-time.js';
const formatMedal = (t: FrontierTranslate, medal: string): string => t(`secret_quest.medal_${medal}`);
const formatBib = (bib: number): string => `№${String(bib).padStart(2, '0')}`;

export interface FrontierLeaderboardEntry {
  rank: number;
  bibNumber: number;
  displayName?: string | null;
  username: string;
  signature?: SignaturePoint[][] | null;
  elapsedMs: number;
  medal: string;
}
interface FrontierRank { rank: number | null; racers: number }
export interface FrontierRaceRun {
  id: string;
  status: string;
  runNumber: number;
  bibNumber: number;
  elapsedMs: number | null;
  medal: string;
  findings: Array<{ part: string; order: number; elapsedMs: number; sincePreviousMs: number }>;
}
interface HistoryDisclosureProps {
  className: string;
  bodyClassName: string;
  title: React.ReactNode;
  children: React.ReactNode;
}
export function FrontierLeaderboardView({ entries, rank, t }: {
  entries: readonly FrontierLeaderboardEntry[];
  rank: FrontierRank | null;
  t: FrontierTranslate;
}): React.JSX.Element {
  return <section className="frontier-leaderboard">
    <h3>{t('secret_quest.leaderboard_title')}</h3>
    {entries.length === 0 ? <p>{t('secret_quest.leaderboard_empty')}</p> :
      <ol className="frontier-ranking">
        {entries.map((racer) => <li key={racer.rank} className={`frontier-ranking-row frontier-medal-${racer.medal}`}>
          <strong className="frontier-rank-number">#{racer.rank}</strong>
          <span className="frontier-rank-bib">{formatBib(racer.bibNumber)}</span>
          <span className="frontier-rank-name">{racer.displayName || racer.username}</span>
          {racer.signature && racer.signature.length > 0 && <MiniSignature strokes={racer.signature} label={t('secret_quest.contract_signature')} />}
          <span className="frontier-rank-time">{formatFrontierDuration(racer.elapsedMs)}</span>
          <span className="frontier-rank-medal">{formatMedal(t, racer.medal)}</span>
        </li>)}
      </ol>}
    {rank && <p className="frontier-own-rank">{t('secret_quest.leaderboard_your_rank')}: {rank.rank ? `#${rank.rank}` : '—'} / {rank.racers}</p>}
  </section>;
}

export function FrontierRaceHistoryView({ runs, hideEmpty = false, windowAction, Disclosure, t }: {
  runs: readonly FrontierRaceRun[];
  hideEmpty?: boolean;
  windowAction?: React.ReactNode;
  Disclosure: React.ComponentType<HistoryDisclosureProps>;
  t: FrontierTranslate;
}): React.JSX.Element | null {
  if (hideEmpty && runs.length === 0) return null;
  const completed = runs.filter((run) => run.status === 'completed' && run.elapsedMs !== null);
  const best = [...completed].sort((a, b) => (a.elapsedMs ?? Infinity) - (b.elapsedMs ?? Infinity))[0];
  const fastest = [...runs.flatMap((run) => run.findings)].sort((a, b) => a.sincePreviousMs - b.sincePreviousMs)[0];
  const statusLabel = (run: (typeof runs)[number]): string =>
    run.status === 'completed' ? formatMedal(t, run.medal) : t(`secret_quest.run_status_${run.status}`);
  return <section className="frontier-race-history">
    <header className="sharpy-profile-panel__heading"><h3>{t('secret_quest.history_title')}</h3>{windowAction}</header>
    {runs.length === 0 ? <p>{t('secret_quest.history_empty')}</p> : <>
      {best && <div className="frontier-race-record">
        <strong>{t('secret_quest.history_best')}: {formatFrontierDuration(best.elapsedMs ?? 0)} — {formatMedal(t, best.medal)}</strong>
        {fastest && <span>{t('secret_quest.history_fastest')}: {t(`secret_quest.part_${fastest.part}`)} · {formatFrontierDuration(fastest.sincePreviousMs)}</span>}
      </div>}
      <div className="frontier-race-archive">
        {runs.map((run) => <Disclosure
          key={run.id}
          className={`frontier-run-record frontier-run-${run.status}`}
          bodyClassName="frontier-run-body"
          title={<span className="frontier-run-summary">
            <span>#{run.runNumber} · {formatBib(run.bibNumber)}</span>
            <span className="frontier-run-status">{statusLabel(run)}</span>
            <time>{run.elapsedMs === null ? '—' : formatFrontierDuration(run.elapsedMs)}</time>
          </span>}
        >
          <ol className="frontier-run-timeline">
            {[...run.findings].sort((a, b) => a.order - b.order).map((entry) => <li key={entry.part}>
              <FrontierRelicArt id={entry.part as RelicId} size={26} />
              <span className="frontier-run-part">{entry.order}. {t(`secret_quest.part_${entry.part}`)}</span>
              <time>{t('secret_quest.history_found_at', { time: formatFrontierDuration(entry.elapsedMs, false) })} (+{formatFrontierDuration(entry.sincePreviousMs, false)})</time>
            </li>)}
          </ol>
        </Disclosure>)}
      </div>
    </>}
  </section>;
}
