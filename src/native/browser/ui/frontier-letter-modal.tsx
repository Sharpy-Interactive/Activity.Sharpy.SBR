import React, { Suspense, useEffect, useRef, useState } from 'react';
import type { FrontierStamp } from '../frontier-session.js';
import type { FrontierLetterHost } from './frontier-host.js';
import type { SignaturePoint } from './frontier-types.js';
import './frontier-quest.css';
import './frontier-results.css';

export function FrontierLetterModal<Stamp extends FrontierStamp>({onClose, host}:{onClose:()=>void; host: FrontierLetterHost<Stamp>}):React.JSX.Element {
  const state=host.useProgress();
  const { t, CloseButton, LetterScene } = host;
  const hostRef = useRef(host);
  hostRef.current = host;
  const [racerName, setRacerName] = useState('');
  const [signature, setSignature] = useState<SignaturePoint[][] | null>(null);
  const [letterZoom, setLetterZoom] = useState(1);
  const overlayRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const handleZoomWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      setLetterZoom((value) => Math.min(1.7, Math.max(0.65, Math.round((value - Math.sign(event.deltaY) * 0.1) * 100) / 100)));
    };
    overlay.addEventListener('wheel', handleZoomWheel, { passive: false });
    return () => overlay.removeEventListener('wheel', handleZoomWheel);
  }, []);
  const active = useRef(true);
  const ownerId = useRef(hostRef.current.currentAccount().owner);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState(false);
  const [shareSignature, setShareSignature] = useState(() => state.shareSignature);
  const [stamping, setStamping] = useState(false);
  const reducedMotion = host.useReducedMotion();
  useEffect(() => { setShareSignature(state.shareSignature); }, [state.shareSignature]);
  useEffect(() => {
    setRacerName(hostRef.current.currentAccount().displayName);
  }, []);
  const closeRef=useRef(onClose);closeRef.current=onClose;
  useEffect(() => {
    const escape = (event: KeyboardEvent): void => { if (event.key === 'Escape') closeRef.current(); };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, []);
  const accept = async (): Promise<void> => {
    if (!signature || working) return;
    setWorking(true); setError(false);
    try {
      if (!reducedMotion) { setStamping(true); await new Promise<void>((resolve) => { window.setTimeout(resolve, 700); }); }
      if (!active.current || !ownerId.current || ownerId.current !== hostRef.current.currentAccount().owner) return;
      await hostRef.current.sign(signature, shareSignature);
      if (!active.current || ownerId.current !== hostRef.current.currentAccount().owner) return;
      await hostRef.current.start(); closeRef.current(); setSignature(null); }
    catch { setError(true); }
    finally { setWorking(false); setStamping(false); }
  };
  return <>{host.renderPortal(<div ref={overlayRef} className="frontier-contract-overlay" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) closeRef.current(); }}>
      <div style={{ position:'absolute', zIndex:2, top:'max(12px, env(safe-area-inset-top))', right:'max(12px, env(safe-area-inset-right))', borderRadius:'50%', background:'var(--md-sys-color-surface-container-high, #242424)' }}>
        <CloseButton onClick={() => closeRef.current()} />
      </div>
      <section className="frontier-contract-modal" style={{ zoom: letterZoom }} role="dialog" aria-modal="true" aria-label={t('secret_quest.contract_title')}>
        <Suspense fallback={<div role="status" aria-busy="true" className="min-h-32" />}><LetterScene t={t} renderTray={(element) => host.renderPortal(element, document.body)} racerName={racerName} signature={signature} onSignature={setSignature}
          shareSignature={shareSignature} onShareSignature={setShareSignature}
          working={working || stamping} error={error} stamped={stamping} onBrand={() => { void accept(); }} /></Suspense>
      </section>
      <div className="frontier-zoom-hint" aria-hidden="true">{t('secret_quest.contract_zoom_hint')} · {Math.round(letterZoom * 100)}%</div>
    </div>, document.body)}
  </>;
}
