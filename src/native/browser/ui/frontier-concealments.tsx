import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { FrontierConcealment } from '../frontier-slots.js';

/**
 * Steel Ball Run concealments. Every one is a small additive hotspot beside the real control:
 * it never wraps, moves or covers the host element, and each opens through `onOpen`.
 * Keyboard users always have a plain path (Enter / Space / Arrow), pointer users get the gesture.
 */
export interface ConcealmentProps {
  /** Already translated instruction: becomes the tooltip and the accessible name. */
  label: string;
  reduced: boolean;
  onOpen: () => void;
}

interface ShellProps extends ConcealmentProps {
  kind: FrontierConcealment;
  glyph: string;
  progress?: number;
  stage?: string | undefined;
  children?: React.ReactNode;
  handlers?: React.ButtonHTMLAttributes<HTMLButtonElement>;
  buttonRef?: React.Ref<HTMLButtonElement>;
}

const isActivationKey = (key: string): boolean => key === 'Enter' || key === ' ';
const nowMs = (): number => performance.now();

function Shell({ kind, glyph, label, progress = 0, stage, children, handlers, buttonRef }: ShellProps): React.JSX.Element {
  return <button ref={buttonRef} type="button" className={`frontier-hotspot frontier-hotspot--${kind}`}
    aria-label={label} data-tooltip={label} data-tooltip-pos="top"
    data-stage={stage} style={{ '--progress': progress } as React.CSSProperties} {...handlers}>
    <span className="frontier-hotspot-ring" aria-hidden="true" />
    <span className="frontier-hotspot-glyph" aria-hidden="true">{glyph}</span>
    {children}
  </button>;
}

/** Golden Spin: circle the hotspot one and a half times. */
export function SpinConcealment({ label, reduced, onOpen }: ConcealmentProps): React.JSX.Element {
  const ref = useRef<HTMLButtonElement>(null);
  const spin = useRef({ active: false, last: 0, sum: 0 });
  const [progress, setProgress] = useState(0);
  const angle = (event: React.PointerEvent): number => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return 0;
    return Math.atan2(event.clientY - (box.top + box.height / 2), event.clientX - (box.left + box.width / 2));
  };
  const stop = (): void => { spin.current.active = false; spin.current.sum = 0; setProgress(0); };
  return <Shell kind="spin" buttonRef={ref} glyph="◎" label={label} reduced={reduced} onOpen={onOpen} progress={progress}
      handlers={{
        onPointerDown: (event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          spin.current = { active: true, last: angle(event), sum: 0 };
        },
        onPointerMove: (event) => {
          if (!spin.current.active) return;
          const next = angle(event);
          let delta = next - spin.current.last;
          if (delta > Math.PI) delta -= Math.PI * 2;
          if (delta < -Math.PI) delta += Math.PI * 2;
          spin.current.last = next;
          spin.current.sum += delta;
          const value = Math.min(1, Math.abs(spin.current.sum) / (Math.PI * 3));
          setProgress(value);
          if (value >= 1) { stop(); onOpen(); }
        },
        onPointerUp: stop, onPointerCancel: stop,
        onKeyDown: (event) => { if (isActivationKey(event.key)) { event.preventDefault(); onOpen(); } },
      }} />;
}

/** Tusk Act 1 → 4: four quick taps, the gap between taps may not exceed 1.3 s. */
export function TuskConcealment({ label, reduced, onOpen }: ConcealmentProps): React.JSX.Element {
  const [act, setAct] = useState(0);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);
  const tap = (): void => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    const next = act + 1;
    if (next >= 4) { setAct(0); onOpen(); return; }
    setAct(next);
    timer.current = window.setTimeout(() => setAct(0), 1300);
  };
  return <Shell kind="tusk" glyph="✦" label={label} reduced={reduced} onOpen={onOpen} stage={String(act)}
    progress={act / 4} handlers={{ onClick: tap }}>
    <span className="frontier-tusk-nails" aria-hidden="true">
      {[1, 2, 3, 4].map((n) => <i key={n} data-lit={act >= n || undefined} />)}
    </span>
  </Shell>;
}

/** Mandom: the anomaly exists only in the first 1.2 s of every 6 s rewind loop. Focus holds it open. */
export function MandomConcealment({ label, reduced, onOpen }: ConcealmentProps): React.JSX.Element {
  const [phase, setPhase] = useState(0);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (reduced) return;
    const timer = window.setInterval(() => setPhase((Date.now() % 6000) / 6000), 100);
    return () => window.clearInterval(timer);
  }, [reduced]);
  const visible = reduced || focused || phase < 0.2;
  return <Shell kind="mandom" glyph="⌛" label={label} reduced={reduced} onOpen={onOpen} progress={phase}
    stage={visible ? 'visible' : 'hidden'}
    handlers={{
      onClick: () => { if (visible) onOpen(); },
      onFocus: () => setFocused(true), onBlur: () => setFocused(false),
    }} />;
}

/** Scary Monsters: three dinosaur tracks, touch them in order. A wrong print resets the trail. */
export function MonstersConcealment({ label, reduced, onOpen }: ConcealmentProps): React.JSX.Element {
  const [step, setStep] = useState(0);
  const touch = useCallback((index: number): void => {
    if (index !== step) { setStep(0); return; }
    if (index === 2) { setStep(0); onOpen(); return; }
    setStep(index + 1);
  }, [step, onOpen]);
  return <span className="frontier-hotspot frontier-hotspot--monsters" role="group" aria-label={label}
    data-tooltip={label} data-tooltip-pos="top" data-stage={String(step)}>
    {[0, 1, 2].map((index) => <button key={index} type="button" className="frontier-print"
      data-lit={step > index || undefined} aria-label={label}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') touch(index); }}
      onClick={() => touch(index)}>
      <span aria-hidden="true">{reduced ? '◆' : '❖'}</span>
    </button>)}
  </span>;
}

/** Telegraph: hold until the ring closes (0.9 s), release to send the stamp. */
export function TelegraphConcealment({ label, reduced, onOpen }: ConcealmentProps): React.JSX.Element {
  const [progress, setProgress] = useState(0);
  const start = useRef<number | null>(null);
  const frame = useRef(0);
  const value = useRef(0);
  const loop = useCallback((): void => {
    if (start.current === null) return;
    value.current = Math.min(1, (nowMs() - start.current) / 900);
    setProgress(value.current);
    frame.current = requestAnimationFrame(loop);
  }, []);
  const begin = (): void => {
    if (start.current !== null) return;
    start.current = nowMs();
    frame.current = requestAnimationFrame(loop);
  };
  const end = (): void => {
    if (start.current === null) return;
    cancelAnimationFrame(frame.current);
    start.current = null;
    const done = value.current >= 1;
    value.current = 0;
    setProgress(0);
    if (done) onOpen();
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return <Shell kind="telegraph" glyph="•—" label={label} reduced={reduced} onOpen={onOpen} progress={progress}
    handlers={{
      onPointerDown: (event) => { event.currentTarget.setPointerCapture(event.pointerId); begin(); },
      onPointerUp: end, onPointerCancel: end,
      onKeyDown: (event) => { if (isActivationKey(event.key) && !event.repeat) { event.preventDefault(); begin(); } },
      onKeyUp: (event) => { if (isActivationKey(event.key)) end(); },
    }} />;
}

/** Steel Ball: one fast flick (≥70 px in under 0.28 s) across the hotspot. */
export function BallConcealment({ label, reduced, onOpen }: ConcealmentProps): React.JSX.Element {
  const trail = useRef<{ x: number; y: number; t: number } | null>(null);
  const [rolling, setRolling] = useState(false);
  return <Shell kind="ball" glyph="●" label={label} reduced={reduced} onOpen={onOpen} stage={rolling ? 'rolling' : undefined}
    handlers={{
      onPointerDown: (event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        trail.current = { x: event.clientX, y: event.clientY, t: nowMs() };
        setRolling(true);
      },
      onPointerMove: (event) => {
        const from = trail.current;
        if (!from) return;
        const dt = nowMs() - from.t;
        if (dt > 280) { trail.current = { x: event.clientX, y: event.clientY, t: nowMs() }; return; }
        if (Math.hypot(event.clientX - from.x, event.clientY - from.y) >= 70) {
          trail.current = null; setRolling(false); onOpen();
        }
      },
      onPointerUp: () => { trail.current = null; setRolling(false); },
      onPointerCancel: () => { trail.current = null; setRolling(false); },
      onKeyDown: (event) => { if (isActivationKey(event.key)) { event.preventDefault(); onOpen(); } },
    }} />;
}

/** Love Train: stay still on the hotspot for 1.5 s; any real movement breaks the luck. */
export function LoveConcealment({ label, reduced, onOpen }: ConcealmentProps): React.JSX.Element {
  const [progress, setProgress] = useState(0);
  const start = useRef<number | null>(null);
  const anchor = useRef({ x: 0, y: 0 });
  const frame = useRef(0);
  const cancel = useCallback((): void => {
    cancelAnimationFrame(frame.current);
    start.current = null;
    setProgress(0);
  }, []);
  const loop = useCallback((): void => {
    if (start.current === null) return;
    const value = Math.min(1, (nowMs() - start.current) / 1500);
    setProgress(value);
    if (value >= 1) { cancel(); onOpen(); return; }
    frame.current = requestAnimationFrame(loop);
  }, [cancel, onOpen]);
  const begin = useCallback((x: number, y: number): void => {
    anchor.current = { x, y };
    if (start.current !== null) return;
    start.current = nowMs();
    frame.current = requestAnimationFrame(loop);
  }, [loop]);
  useEffect(() => cancel, [cancel]);
  return <Shell kind="love" glyph="♥" label={label} reduced={reduced} onOpen={onOpen} progress={progress}
    handlers={{
      onPointerEnter: (event) => begin(event.clientX, event.clientY),
      onPointerMove: (event) => {
        if (Math.hypot(event.clientX - anchor.current.x, event.clientY - anchor.current.y) > 6) {
          cancel(); begin(event.clientX, event.clientY);
        }
      },
      onPointerLeave: cancel,
      onFocus: () => begin(0, 0), onBlur: cancel,
    }} />;
}

/** Ticket to Ride: tear the corner ticket off by dragging it 48 px sideways. */
export function TicketConcealment({ label, reduced, onOpen }: ConcealmentProps): React.JSX.Element {
  const [drag, setDrag] = useState(0);
  const originX = useRef<number | null>(null);
  const release = (): void => {
    const torn = drag >= 48;
    originX.current = null;
    setDrag(0);
    if (torn) onOpen();
  };
  return <Shell kind="ticket" glyph="✂" label={label} reduced={reduced} onOpen={onOpen} progress={Math.min(1, drag / 48)}
    handlers={{
      onPointerDown: (event) => { event.currentTarget.setPointerCapture(event.pointerId); originX.current = event.clientX; },
      onPointerMove: (event) => {
        if (originX.current === null) return;
        setDrag(Math.max(0, Math.min(90, event.clientX - originX.current)));
      },
      onPointerUp: release, onPointerCancel: release,
      onKeyDown: (event) => {
        if (isActivationKey(event.key) || event.key === 'ArrowRight') { event.preventDefault(); onOpen(); }
      },
    }}>
    <span className="frontier-ticket-stub" aria-hidden="true"
      style={{ transform: reduced ? undefined : `translateX(${drag}px) rotate(${drag * 0.12}deg)` }} />
  </Shell>;
}
