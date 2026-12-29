import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { FrontierTranslate, SignaturePoint } from './frontier-types.js';
import { FountainPenArt, PenknifeArt, SignaturePad, type InkTool } from './frontier-signature-pad.js';
import { FrontierCheckBox } from './frontier-letter-check.js';
import { useAxisDrag, type PointXY } from './frontier-letter-gestures.js';
import './frontier-letter.css';
import './frontier-results.css';

/** Where the letter is in its life: sealed envelope -> in the hands -> back in the envelope -> branded. */
export type LetterStage = 'sealed' | 'flap' | 'inside' | 'out' | 'reading' | 'returning' | 'closing' | 'closed';

/** Drag length (px) of each gesture and the progress at which a release commits it. */
const FLAP_DRAG_PX = 120;
const PULL_DRAG_PX = 150;
const FOLD_DRAG_PX = 130;
const COMMIT_AT = 0.6;
const SEAL_CRACK_MS = 520;
const RETURN_MS = 760;

function BrandStampArt(): React.JSX.Element {
  return <svg width="58" height="58" viewBox="0 0 64 64" aria-hidden="true" fill="none">
    <rect x="25" y="3" width="14" height="22" rx="6" fill="var(--frontier-leather)" stroke="var(--frontier-ink)" strokeWidth="2" />
    <path d="M22 25H42V31H22Z" fill="var(--frontier-gold)" stroke="var(--frontier-ink)" strokeWidth="2" />
    <circle cx="32" cy="47" r="14" fill="var(--frontier-wax)" stroke="var(--frontier-ink)" strokeWidth="2" />
    <text x="32" y="51" textAnchor="middle" fontSize="11" fontWeight="900" fontFamily="Georgia, serif" fill="var(--frontier-gold)">D4C</text>
  </svg>;
}

interface SceneProps {
  t: FrontierTranslate;
  renderTray: (element: React.JSX.Element) => React.ReactNode;
  racerName: string;
  signature: SignaturePoint[][] | null;
  onSignature: (strokes: SignaturePoint[][] | null) => void;
  shareSignature: boolean;
  onShareSignature: (share: boolean) => void;
  working: boolean;
  error: boolean;
  /** Presses the brand: signs the contract and starts the race. */
  onBrand: () => void;
  /** The wax brand is on the envelope (shown at the exact centre of its front). */
  stamped?: boolean;
}

/** The race letter as a small game: every step is a real gesture, not a button. */
export function FrontierLetterScene({ racerName, signature, onSignature, shareSignature, onShareSignature, working, error, onBrand, stamped, t, renderTray }: SceneProps): React.JSX.Element {
  const [stage, setStage] = useState<LetterStage>('sealed');
  const [sealBroken, setSealBroken] = useState(false);
  const [flap, setFlap] = useState(0);
  const [pull, setPull] = useState(0);
  const [fold, setFold] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [tool, setTool] = useState<InkTool | 'stamp'>('quill');
  const [ink, setInk] = useState(100);
  const [checkHover, setCheckHover] = useState<PointXY | null>(null);
  const [stampPos, setStampPos] = useState<PointXY | null>(null);
  const [pressing, setPressing] = useState(false);
  const stampPending = useRef(false);
  const timers = useRef<number[]>([]);
  /** A drag ends with a click on the same element; that click must not count as a tap. */
  const dragged = useRef(false);
  const later = useCallback((fn: () => void, ms: number): void => { timers.current.push(window.setTimeout(fn, ms)); }, []);
  useEffect(() => () => { timers.current.forEach((id) => window.clearTimeout(id)); }, []);

  const breakSeal = (): void => {
    if (stage !== 'sealed') return;
    setSealBroken(true);
    later(() => setStage('flap'), SEAL_CRACK_MS);
  };
  const flapDrag = useAxisDrag({
    axis: 'y', distance: FLAP_DRAG_PX, sign: stage === 'closing' ? 1 : -1,
    disabled: stage !== 'flap' && stage !== 'closing',
    onProgress: (p) => { setDragging(true); setFlap(stage === 'closing' ? 1 - p : p); },
    onEnd: (p) => {
      setDragging(false);
      const commit = p >= COMMIT_AT;
      if (stage === 'flap') { setFlap(commit ? 1 : 0); if (commit) setStage('inside'); }
      else { setFlap(commit ? 0 : 1); if (commit) { setStage('closed'); setTool('stamp'); } }
    },
  });
  const sheetDrag = useAxisDrag({
    axis: 'y', distance: PULL_DRAG_PX, sign: -1, disabled: stage !== 'inside',
    onProgress: (p) => { setDragging(true); setPull(p); },
    onEnd: (p) => {
      setDragging(false);
      if (p > 0.05) { dragged.current = true; later(() => { dragged.current = false; }, 0); }
      const commit = p >= COMMIT_AT; setPull(commit ? 1 : 0); if (commit) setStage('out');
    },
  });
  const foldDrag = useAxisDrag({
    axis: 'y', distance: FOLD_DRAG_PX, sign: 1, disabled: stage !== 'reading' || !signature,
    onProgress: (p) => { setDragging(true); setFold(p); },
    onEnd: (p) => {
      setDragging(false);
      if (p < COMMIT_AT) { setFold(0); return; }
      // The letter goes back into the envelope: the scene swaps to the envelope with the letter held above it,
      // then lets it slide down into the pocket.
      setStage('returning'); setFold(0); setPull(1); setFlap(1);
      later(() => setPull(0), 60);
      later(() => setStage('closing'), RETURN_MS);
    },
  });
  const takeLetter = (): void => { if (stage === 'out' && !dragged.current) { setStage('reading'); setTool('quill'); setPull(0); } };
  const stampNow = (): void => {
    // Pointer and keyboard events may arrive before React flushes setPressing.
    // Reserve the stamp synchronously so one press cannot sign/start twice.
    if (stage !== 'closed' || working || stampPending.current) return;
    stampPending.current = true;
    setPressing(true);
    later(() => {
      setPressing(false);
      stampPending.current = false;
      onBrand();
    }, 170);
  };
  /** Enter/Space on the element itself; keys bubbling from a child button (the seal) stay with the child. */
  const key = (action: () => void) => (event: React.KeyboardEvent): void => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); action(); }
  };
  const hint: Record<LetterStage, string> = {
    sealed: 'letter_hint_seal', flap: 'letter_hint_flap', inside: 'letter_hint_pull', out: 'letter_hint_take',
    reading: signature ? 'letter_hint_fold' : 'letter_hint_sign', returning: 'letter_hint_fold',
    closing: 'letter_hint_close', closed: 'letter_hint_stamp',
  };
  const envelopeMode = stage !== 'reading';
  const inkText = t('secret_quest.contract_ink_remaining', { percent: ink });

  const tools: Array<{ id: InkTool | 'stamp'; label: string; art: React.JSX.Element }> = stage === 'reading'
    ? [{ id: 'quill', label: t('secret_quest.contract_tool_pen'), art: <FountainPenArt inkPercent={ink} /> },
       { id: 'knife', label: t('secret_quest.contract_tool_eraser'), art: <PenknifeArt /> }]
    : stage === 'closed' ? [{ id: 'stamp', label: t('secret_quest.letter_tool_stamp'), art: <BrandStampArt /> }] : [];

  return <div className="frontier-scene" data-stage={stage} data-dragging={dragging || undefined}>
    {envelopeMode ? <div className="frontier-envelope-stage" data-closed={stage === 'closed' || undefined}
      data-pressing={pressing || undefined}
      role={stage === 'closed' ? 'button' : undefined} tabIndex={stage === 'closed' ? 0 : undefined}
      aria-label={stage === 'closed' ? t('secret_quest.letter_tool_stamp') : undefined}
      onKeyDown={stage === 'closed' ? key(stampNow) : undefined}
      onPointerMove={(event) => {
        if (stage !== 'closed') return;
        const rect = event.currentTarget.getBoundingClientRect();
        setStampPos({ x: (event.clientX - rect.left) * event.currentTarget.clientWidth / rect.width,
          y: (event.clientY - rect.top) * event.currentTarget.clientHeight / rect.height });
      }}
      onPointerLeave={() => setStampPos(null)}
      onPointerDown={() => { if (stage === 'closed' && tool === 'stamp') stampNow(); }}>
      <div className="frontier-env-back" aria-hidden="true" />
      <div className="frontier-sheet" style={{ '--pull': pull } as React.CSSProperties}
        data-grab={stage === 'inside' || stage === 'out' || undefined}
        role={stage === 'inside' || stage === 'out' ? 'button' : undefined}
        tabIndex={stage === 'inside' || stage === 'out' ? 0 : undefined}
        aria-label={t('secret_quest.letter_paper_label')}
        onKeyDown={key(() => { if (stage === 'inside') { setPull(1); setStage('out'); } else takeLetter(); })}
        onClick={takeLetter}
        {...sheetDrag}>
        <span className="frontier-sheet-title">{t('secret_quest.contract_paper_heading')}</span>
        <i /><i /><i /><i />
      </div>
      <div className="frontier-env-front" aria-hidden="true" />
      {stamped && <div className="frontier-brand-mark" aria-hidden="true"><span className="frontier-wax-blob" /><span className="frontier-wax-emboss">D4C</span></div>}
      <div className="frontier-env-lid" aria-hidden="true" style={{ '--flap': flap } as React.CSSProperties} />
      <div className="frontier-env-flap" style={{ '--flap': flap } as React.CSSProperties}
        data-open={flap >= 0.5 || undefined} data-grab={stage === 'flap' || stage === 'closing' || undefined}
        role={stage === 'flap' || stage === 'closing' ? 'button' : undefined}
        tabIndex={stage === 'flap' || stage === 'closing' ? 0 : undefined}
        aria-label={t('secret_quest.letter_flap_label')}
        onKeyDown={key(() => {
          if (stage === 'flap') { setFlap(1); setStage('inside'); }
          else if (stage === 'closing') { setFlap(0); setStage('closed'); setTool('stamp'); }
        })}
        {...flapDrag}>
        <button type="button" className="frontier-seal" data-broken={sealBroken || undefined}
          aria-label={t('secret_quest.letter_seal_label')} disabled={stage !== 'sealed'}
          onClick={breakSeal}>
          <span className="frontier-seal-half" data-side="left" /><span className="frontier-seal-half" data-side="right" />
          <b aria-hidden="true">SBR</b>
        </button>
      </div>
      {stage === 'closed' && tool === 'stamp' && stampPos && <span className="frontier-held-stamp" aria-hidden="true"
        data-pressing={pressing || undefined} style={{ left: stampPos.x, top: stampPos.y }}><BrandStampArt /></span>}
    </div> : <div className="frontier-parchment frontier-reading"
      style={{ '--fold': fold } as React.CSSProperties}>
      <div className="frontier-paper-heading">{t('secret_quest.contract_paper_heading')}</div>
      <h2>{t('secret_quest.contract_paper_title')}</h2>
      <p className="frontier-letter-text">{t('secret_quest.contract_letter')}</p>
      <div className="frontier-signatory">
        <span className="frontier-signatory-label">{t('secret_quest.contract_racer_name')}</span>
        <span className="frontier-handwritten-name" aria-label={racerName}>{racerName || '—'}</span>
      </div>
      <label className="frontier-sign-label">{t('secret_quest.contract_signature')}</label>
      <SignaturePad labels={{signature:t('secret_quest.contract_signature'),hint:t('secret_quest.contract_signature_hint'),clear:t('secret_quest.contract_clear')}} tool={tool === 'knife' ? 'knife' : 'quill'} onChange={onSignature} onInkChange={setInk} />
      <div className="frontier-share-signature">
        <span className="frontier-check-wrap">
          <FrontierCheckBox t={t} checked={shareSignature} tool={tool === 'knife' ? 'knife' : 'quill'}
            onChange={onShareSignature} onHover={setCheckHover} />
          {checkHover && <span className="frontier-check-cursor" aria-hidden="true" data-tool={tool}
            style={{ left: checkHover.x, top: checkHover.y }}>
            {tool === 'knife' ? <PenknifeArt /> : <FountainPenArt inkPercent={ink} />}</span>}
        </span>
        <span>{t('secret_quest.contract_share_signature')}</span>
      </div>
      {error && <p role="alert">{t('secret_quest.contract_failed')}</p>}
      <div className="frontier-fold-handle" data-ready={signature ? true : undefined} role="button"
        tabIndex={signature ? 0 : -1} aria-disabled={!signature} aria-label={t('secret_quest.letter_fold_label')}
        onKeyDown={key(() => {
          if (!signature) return;
          setStage('returning'); setPull(1); setFlap(1);
          later(() => setPull(0), 60);
          later(() => setStage('closing'), RETURN_MS);
        })}
        {...foldDrag}>
        <span aria-hidden="true" className="frontier-fold-grip" />
        <span>{t(`secret_quest.${hint[stage]}`)}</span>
      </div>
    </div>}
    {envelopeMode && <p className="frontier-scene-hint" role="status">{t(`secret_quest.${hint[stage]}`)}</p>}
    {tools.length > 0 && renderTray(<div className="frontier-tray" role="toolbar" aria-label={t('secret_quest.letter_tray_label')}>
      {stage === 'reading' && <span className="frontier-ink-gauge" role="status" aria-label={inkText}
        data-tooltip={inkText} data-tooltip-pos="left">{ink}%</span>}
      {tools.map((item) => <button key={item.id} type="button" className="frontier-tray-tool"
        aria-pressed={tool === item.id} aria-label={item.label} data-tooltip={item.label} data-tooltip-pos="left"
        onClick={() => setTool(item.id)}>{item.art}</button>)}
    </div>)}
  </div>;
}
