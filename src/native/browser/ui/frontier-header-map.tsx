import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FrontierRelicArt } from './frontier-relic-art.js';
import { RELIC_IDS, type FrontierTranslate, type RelicId } from './frontier-types.js';
import { frontierClueKey } from '../frontier-slots.js';
import { isFound, type FrontierProgress, type FrontierStamp, type FrontierWhisper } from '../frontier-session.js';
import { FRONTIER_CLUE_STAGES, FRONTIER_CRITICAL_MS, FRONTIER_RUN_MS } from '../../../race-rules.js';
import { formatClock as formatTime } from '../../../race-time.js';
import './frontier-quest.css';

const BODY_DOTS: Record<RelicId, { x: number; y: number }> = {
  head: { x: 120, y: 38 }, eyes: { x: 120, y: 60 }, ears: { x: 152, y: 62 }, ribcage: { x: 120, y: 128 },
  heart: { x: 108, y: 152 }, spine: { x: 120, y: 205 }, 'left_arm': { x: 50, y: 195 }, 'right_arm': { x: 190, y: 195 },
  legs: { x: 120, y: 300 },
};
function useRaceRemaining(deadline: string | Date | undefined, running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running || !deadline) return;
    const end = new Date(deadline).getTime();
    if (!Number.isFinite(end)) return;
    let timer: number | undefined;
    const tick = (): void => {
      const current = Date.now();
      setNow(current);
      if (current < end) timer = window.setTimeout(tick, Math.min(500, end-current));
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [deadline, running]);
  return Math.max(0, new Date(deadline ?? 0).getTime() - now);
}
interface MapPopoverProps {
  id: string;
  role: 'dialog';
  ariaLabel: string;
  isOpen: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement | null>;
  triggerRef: React.RefObject<HTMLElement | null>;
  className: string;
  children: React.ReactNode;
}
export interface FrontierHeaderMapProps<Stamp extends FrontierStamp> {
  state: FrontierProgress<Stamp>;
  whisper: FrontierWhisper | null;
  t: FrontierTranslate;
  theme: string;
  HeaderMenuPopover: React.ComponentType<MapPopoverProps>;
  renderPortal: (element: React.JSX.Element) => React.ReactNode;
  readDismissedRace: () => string | null;
  writeDismissedRace: (raceId: string) => void;
  refresh: () => Promise<unknown>;
  abandon: () => Promise<unknown>;
  assembleRace: () => Promise<unknown>;
  setSecretUnlocked: (enabled: boolean) => void;
  activateQuestTheme: () => void;
  myRank: () => Promise<number | null>;
  reportError: (message: string) => void;
  openLetter: () => void;
  onSettled: (raceId: string) => void;
}

export function FrontierHeaderMapView<Stamp extends FrontierStamp>(props: FrontierHeaderMapProps<Stamp>): React.JSX.Element | null {
  const { state, whisper, t, theme, HeaderMenuPopover, renderPortal, onSettled } = props;
  const race = state.race;
  const bindingsRef = useRef(props);
  bindingsRef.current = props;
  const remaining = useRaceRemaining(race?.deadlineAt, race?.status === 'running');
  const [open, setOpen] = useState(false);
  const closeMap = useCallback(() => setOpen(false), []);
  const [saving, setSaving] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [selectedPart, setSelectedPart] = useState<RelicId | null>(null);
  const [selectedClue, setSelectedClue] = useState<number | null>(null);
  // Keep the earlier clue text when an older API omits slotId at later stages.
  const [clueHistory, setClueHistory] = useState<Record<string, string>>({});
  const [showGazette, setShowGazette] = useState(false);
  // Persist the dismissal across route remounts and reloads, but only for this race.
  const [dismissedRaceId, setDismissedRaceId] = useState<string | null>(() => {
    try { return bindingsRef.current.readDismissedRace(); }
    catch { return null; }
  });
  const expiredRaceRef = useRef<string | null>(null);
  const [globalRank, setGlobalRank] = useState<number | null>(null);
  const gazetteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (gazetteTimer.current) clearTimeout(gazetteTimer.current); }, []);
  const root = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { setSelectedPart(null); setSelectedClue(null); setConfirmWithdraw(false); setClueHistory({}); }, [race?.id, race?.findings.length]);
  useEffect(() => {
    if (!race || !whisper) return;
    const historyKey = `${race.id}:${race.findings.length}:${whisper.part}:${whisper.stage}`;
    setClueHistory((prev) => prev[historyKey] === whisper.key ? prev : { ...prev, [historyKey]: whisper.key });
  }, [race?.id, race?.findings.length, whisper]);
  useEffect(() => {
    if (race?.status !== 'running' || remaining > 0) return;
    // Only one expiration refresh per run: don't poll every 500ms after timeout.
    if (expiredRaceRef.current === race.id) return;
    expiredRaceRef.current = race.id;
    void bindingsRef.current.refresh();
  }, [race?.id, race?.status, remaining]);
  const dismissRetired = (): void => {
    setDismissedRaceId(race?.id ?? null);
    if (race) {
      onSettled(race.id);
      try { bindingsRef.current.writeDismissedRace(race.id); }
      catch { /* Storage may be disabled by the browser. */ }
    }
  };
  if (!race) return null;
  const running = race.status === 'running' && remaining > 0;
  const collected = race.findings.length;
  const focusPart: RelicId | null = selectedPart ?? whisper?.part ?? null;
  const unlockedClue = whisper ? FRONTIER_CLUE_STAGES.indexOf(whisper.stage) : 0;
  const shownClue = selectedClue === null ? unlockedClue : Math.min(selectedClue, unlockedClue);
  const shownStage = FRONTIER_CLUE_STAGES[shownClue]!;
  const shownKey = whisper?.slotId ? frontierClueKey(whisper.slotId, shownStage)
    : shownClue === unlockedClue ? whisper?.key
      : clueHistory[`${race.id}:${race.findings.length}:${whisper?.part}:${shownStage}`] ?? null;
  const withdraw = async (): Promise<void> => {
    if (withdrawing || !running) return;
    setWithdrawing(true);
    try {
      await bindingsRef.current.abandon();
      setConfirmWithdraw(false);
      setOpen(false);
    } catch {
      bindingsRef.current.reportError(t('secret_quest.withdraw_failed'));
    } finally { setWithdrawing(false); }
  };
  const assemble = async (): Promise<void> => {
    if (saving || collected !== 9 || !running) return;
    setSaving(true);
    try {
      await bindingsRef.current.assembleRace();
      bindingsRef.current.setSecretUnlocked(true);
      setOpen(false);
      bindingsRef.current.activateQuestTheme();
      void bindingsRef.current.myRank().then(setGlobalRank).catch(() => undefined);
      if (gazetteTimer.current) clearTimeout(gazetteTimer.current);
      gazetteTimer.current = setTimeout(() => setShowGazette(true), 8000);
    } catch { bindingsRef.current.reportError(t('secret_quest.assemble_failed')); }
    finally { setSaving(false); }
  };
  return <div ref={root} className="frontier-header-map">
    {running && <button ref={triggerRef} className="frontier-header-trigger" type="button" onClick={() => setOpen((v) => !v)}
      aria-expanded={open} aria-haspopup="dialog" aria-label={t('secret_quest.map_title')}
      data-tooltip={t('secret_quest.map_title')} data-tooltip-pos="bottom">
      <span data-bib>№{String(race.bibNumber).padStart(2, '0')}</span>
      {running && <span className={remaining <= FRONTIER_CRITICAL_MS ? 'frontier-timer-critical' : 'frontier-timer'}>{formatTime(remaining)}</span>}
      <strong>{collected}/9</strong>
    </button>}
    {running && <HeaderMenuPopover
      id="frontier-quest-map"
      role="dialog"
      ariaLabel={t('secret_quest.map_title')}
      isOpen={open}
      onClose={closeMap}
      anchorRef={root}
      triggerRef={triggerRef}
      className={`frontier-map-popover frontier-map-popover--${theme}`}
    >
      <div className="frontier-map-scroll">
      <div className="frontier-map-heading">
        <strong>{t('secret_quest.map_title')}</strong>
        <span className="frontier-map-count">{collected} / 9</span>
      </div>
      <div className="frontier-body-map" role="img" aria-label={t('secret_quest.map_body')}>
        <svg viewBox="0 0 240 380" width="137" height="216" className="frontier-body-silhouette" aria-hidden="true">
          <defs>
            <linearGradient id="frontier-anatomy-bone" x1="0" x2=".9" y1="0" y2="1">
              <stop offset="0" stopColor="#f5e2b8" />
              <stop offset=".55" stopColor="#bd9361" />
              <stop offset="1" stopColor="#725039" />
            </linearGradient>
          </defs>
          <g className="anatomy-plate" strokeLinecap="round" strokeLinejoin="round">
            <ellipse className="anatomy-medallion" cx="120" cy="186" rx="104" ry="179" />
            <path className="anatomy-guide" d="M120 10V372M20 188H220M36 96H204M41 298H199" />
            <circle className="anatomy-ornament" cx="120" cy="12" r="4" />
            <circle className="anatomy-ornament" cx="120" cy="368" r="4" />
            {/* Skull, jaw and temporal bones form a distinct antique osteology plate. */}
            <path className="anatomy-cranium" d="M96 43C95 20 105 14 120 14C136 14 146 23 145 44
              L140 61L132 68L133 78L125 88H115L107 78L108 68L100 61Z" />
            <path className="anatomy-etch" d="M99 39Q120 30 142 39M106 48Q111 44 118 49
              M123 49Q131 44 137 48M106 58L115 59L120 56L125 59L135 58
              M111 68L115 76H125L129 68M115 76V84M120 76V86M125 76V84" />
            <ellipse className="anatomy-socket" cx="111" cy="52" rx="6" ry="4" />
            <ellipse className="anatomy-socket" cx="130" cy="52" rx="6" ry="4" />
            <path className="anatomy-etch" d="M120 52L116 62L123 62Z" />
            {/* Scapulae and clavicles give the upper body a natural shoulder line. */}
            <path className="anatomy-bone-fill" d="M113 90L107 103L93 109L75 108L65 119
              L70 126L90 119L111 111L120 104L129 111L150 119L170 126
              L175 119L165 108L147 109L133 103L127 90Z" />
            <path className="anatomy-bone-outline" d="M94 113Q79 124 85 147L103 159L109 123
              M146 113Q161 124 155 147L137 159L131 123" />
            {/* Vertebrae with interlocking processes rather than a straight tube. */}
            <path className="anatomy-spine" d="M120 103C116 119 117 132 119 148C121 165 117 184 120 202
              C122 219 117 232 120 241" />
            {Array.from({ length: 12 }, (_, i) => {
              const y = 111 + i * 10.3;
              const spread = i < 5 ? 7 : i < 9 ? 6 : 5;
              return <g key={i} className="anatomy-vertebra">
                <rect x={116} y={y} width={8} height={6.4} rx={2.8} />
                <path d={`M${116 - spread} ${y + 2.5}L116 ${y + 4}L124 ${y + 4}L${124 + spread} ${y + 2.5}`} />
              </g>;
            })}
            {/* Twelve curved rib arcs, paired and narrowing toward the waist. */}
            {Array.from({ length: 6 }, (_, i) => {
              const y = 128 + i * 12;
              const width = [38, 43, 45, 43, 37, 28][i]!;
              const tip = 120 - width;
              return <g key={i} className="anatomy-rib-pair">
                <path d={`M117 ${y}Q${120 - width * .54} ${y - 12} ${tip} ${y - 2}Q${tip - 4} ${y + 4} ${tip + 5} ${y + 9}`} />
                <path d={`M123 ${y}Q${120 + width * .54} ${y - 12} ${240 - tip} ${y - 2}Q${244 - tip} ${y + 4} ${235 - tip} ${y + 9}`} />
              </g>;
            })}
            <path className="anatomy-sternum" d="M120 119V175M115 120Q120 114 125 120M115 173L120 181L125 173" />
            {/* Pelvis has two iliac wings and an open obturator shape. */}
            <path className="anatomy-pelvis" d="M109 207Q94 203 86 214Q82 229 92 247
              L108 258L117 244L120 239L123 244L132 258L148 247
              Q158 229 154 214Q146 203 131 207L128 228L120 235L112 228Z" />
            <path className="anatomy-etch" d="M93 222Q100 238 112 243M147 222Q140 238 128 243
              M102 234L111 253M138 234L129 253M116 246L120 256L124 246" />
            {/* Arm bones and hand phalanges. */}
            <path className="anatomy-limb" d="M70 125Q64 141 57 163L46 186
              M170 125Q176 141 183 163L194 186
              M46 186L33 213L28 229M46 186L41 217L36 231
              M194 186L207 213L212 229M194 186L199 217L204 231" />
            <path className="anatomy-joint" d="M70 125H72M46 186H48M170 125H168M194 186H192" />
            <path className="anatomy-fingers" d="M29 227L19 239M34 228L27 243M39 227L36 242
              M211 227L221 239M206 228L213 243M201 227L204 242" />
            {/* Femurs, knees, tibiae, fibulae and small metatarsals. */}
            <path className="anatomy-limb" d="M107 254Q97 277 94 304L89 324
              M133 254Q143 277 146 304L151 324
              M93 326L84 356M97 326L91 359M147 326L156 356M143 326L149 359" />
            <circle className="anatomy-kneecap" cx="93" cy="325" r="6" />
            <circle className="anatomy-kneecap" cx="147" cy="325" r="6" />
            <path className="anatomy-feet" d="M83 356L74 368L88 370L95 365L91 359
              M157 356L166 368L152 370L145 365L149 359" />
          </g>
          {RELIC_IDS.map((id) => <g key={id} className="anatomy-marker"
            data-found={isFound(state, id) || undefined}
            data-searching={whisper?.part === id || undefined}
            data-selected={focusPart === id || undefined}>
            <circle className="anatomy-dot" cx={BODY_DOTS[id].x} cy={BODY_DOTS[id].y} r={6} />
            <circle className="anatomy-marker-ring" cx={BODY_DOTS[id].x} cy={BODY_DOTS[id].y} r={11} />
          </g>)}
        </svg>
      </div>
      <ul className="frontier-part-grid">
        {RELIC_IDS.map((id) => {
          const found = isFound(state, id);
          const record = race.findings.find((entry) => entry.part === id);
          return <li key={id}><button type="button" className="frontier-part-card" data-found={found || undefined}
            data-searching={whisper?.part === id || undefined} data-selected={focusPart === id || undefined}
            aria-pressed={focusPart === id} onClick={() => setSelectedPart(id)}>
            <FrontierRelicArt id={id} found={found} size={34} />
            <span className="frontier-part-name">{found ? t(`secret_quest.part_${id}`) : '???'}</span>
            {record && <span className="frontier-part-order">#{record.order}</span>}
          </button></li>;
        })}
      </ul>
      {running && focusPart && <div className="frontier-whisper" data-stage={whisper?.part === focusPart ? whisper.stage : undefined} aria-live="polite">
        {isFound(state, focusPart) ? <span className="frontier-whisper-message">{t(`secret_quest.part_${focusPart}`)}</span>
          : whisper?.part === focusPart ? <>
            <span className="frontier-whisper-navigation">
              <button type="button" className="frontier-whisper-arrow" disabled={shownClue === 0}
                aria-label={t('secret_quest.clue_previous')}
                onClick={() => setSelectedClue(Math.max(0, shownClue - 1))}>
                  <svg className="frontier-whisper-arrow-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M19 12H5M11 6l-6 6 6 6" />
                  </svg>
                </button>
              <span className="frontier-whisper-steps">
                {FRONTIER_CLUE_STAGES.map((stage, index) => <i key={stage}
                  data-on={index <= unlockedClue || undefined} data-current={index === shownClue || undefined} />)}
                <span className="frontier-whisper-stage">{t(`secret_quest.clue_stage_${shownStage}`)} · {shownClue + 1}/{unlockedClue + 1}</span>
              </span>
              <button type="button" className="frontier-whisper-arrow" disabled={shownClue >= unlockedClue}
                aria-label={t('secret_quest.clue_next')}
                onClick={() => setSelectedClue(Math.min(unlockedClue, shownClue + 1))}>
                  <svg className="frontier-whisper-arrow-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14m-6-6 6 6-6 6" />
                  </svg>
                </button>
            </span>
            <span className="frontier-whisper-message">{shownKey ? t(`secret_quest.${shownKey}`) : t('secret_quest.part_hidden')}</span></>
            : <span className="frontier-whisper-message">{t('secret_quest.part_hidden')}</span>}
      </div>}
      <p className="frontier-map-caption" role="note">{race.status === 'completed' ? t('secret_quest.contract_complete') :
        running ? collected === 9 ? t('secret_quest.ready_to_assemble') : t('secret_quest.map_hint') : t('secret_quest.run_retired')}</p>
      {running && collected === 9 && <button className="frontier-seal-button" type="button" disabled={saving || withdrawing}
        onClick={() => { void assemble(); }}>{t('secret_quest.assemble')}</button>}
      {running && <div className="frontier-withdraw">
        {confirmWithdraw ? <>
          <span>{t('secret_quest.withdraw_confirm')}</span>
          <button type="button" disabled={withdrawing} onClick={() => { void withdraw(); }}>{t('secret_quest.withdraw_yes')}</button>
          <button type="button" disabled={withdrawing} onClick={() => setConfirmWithdraw(false)}>{t('common.cancel')}</button>
        </> : <button type="button" onClick={() => setConfirmWithdraw(true)}>{t('secret_quest.withdraw')}</button>}
      </div>}
      {!running && race.status !== 'completed' && <button className="frontier-seal-button" type="button"
        onClick={props.openLetter}>
        {t('secret_quest.start_run')}
      </button>}
      </div>
    </HeaderMenuPopover>}
    {!running && race.status === 'failed' && dismissedRaceId !== race.id && renderPortal(<div className="frontier-retired" role="dialog" aria-modal="true" aria-label="RETIRED">
      <strong>RETIRED</strong><span>{t('secret_quest.run_retired')}</span>
      <button type="button" onClick={props.openLetter}>
        {t('secret_quest.start_run')}
      </button>
      <button type="button" onClick={dismissRetired}>{t('common.close')}</button>
    </div>)}
    {showGazette && race.status === 'completed' && renderPortal(<div className="frontier-contract-overlay frontier-race-result-overlay" role="presentation" onClick={() => { setShowGazette(false); onSettled(race.id); }}>
      <div className="frontier-gazette" role="dialog" aria-modal="true" aria-label="Steel Ball Run Gazette" onClick={(event) => event.stopPropagation()}>
        <h2>STEEL BALL RUN GAZETTE</h2>
        <p>{t('secret_quest.contract_complete')}</p>
        <strong>№{String(race.bibNumber).padStart(2, '0')} · {formatTime(race.elapsedMs ?? FRONTIER_RUN_MS)} · {t(`secret_quest.medal_${race.medal}`)}</strong>
        {globalRank !== null && <p>{t('secret_quest.leaderboard_your_rank')}: #{globalRank}</p>}
        <button type="button" onClick={() => { setShowGazette(false); onSettled(race.id); }}>{t('common.close')}</button>
      </div>
    </div>)}
  </div>;
}
