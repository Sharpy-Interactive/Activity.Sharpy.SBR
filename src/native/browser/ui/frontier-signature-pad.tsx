import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { SignaturePoint } from './frontier-types.js';
import './frontier-signature-pad.css';

import { PAD_WIDTH, PAD_HEIGHT, buildSignatureSegments } from './frontier-signature-geometry.js';

const MAX_STROKES = 16;
const MAX_POINTS_PER_STROKE = 600;
const MAX_POINTS_TOTAL = 2000;
const MAX_TIME_MS = 300_000;
const MIN_INK_PX = 30;
export type InkTool = 'quill' | 'knife';

/** Fountain pen with a translucent ink reservoir; fill follows the actual drawing budget. */
export function FountainPenArt({ inkPercent }: { inkPercent: number }): React.JSX.Element {
  const fill = Math.max(0, Math.min(100, inkPercent));
  return <svg width="58" height="58" viewBox="0 0 64 64" aria-hidden="true" fill="none">
    <rect x="24" y="4" width="16" height="9" rx="3" fill="var(--frontier-ink)" stroke="var(--frontier-paper-line)" strokeWidth="1.5"/>
    <path d="M25 12H39V43H25Z" fill="var(--frontier-paper-light)" stroke="var(--frontier-ink-soft)" strokeWidth="2"/>
    <rect x="28" y="17" width="8" height="22" rx="2" fill="var(--frontier-paper-mid)" stroke="var(--frontier-paper-line)" strokeWidth="0.8"/>
    <rect x="28.5" y={17.5 + (21 * (100 - fill) / 100)} width="7" height={21 * fill / 100} rx="0.8" fill="var(--frontier-ink)"/>
    <path d="M29 18V37" stroke="var(--frontier-paper-light)" strokeWidth="1" opacity=".65"/>
    <path d="M25 42H39L37 46H27Z" fill="var(--frontier-paper-border)" stroke="var(--frontier-ink-soft)" strokeWidth="1.4"/>
    <path d="M27 46H37L32 59Z" fill="var(--frontier-gold, #b48a50)" stroke="var(--frontier-ink-soft)" strokeWidth="1.5"/>
    <path d="M32 49V58" stroke="var(--frontier-ink-soft)" strokeWidth="1.2"/>
    <circle cx="32" cy="52" r="1.3" fill="var(--frontier-ink)"/>
    <path d="M38 7H43V26" stroke="var(--frontier-paper-line)" strokeWidth="2" strokeLinecap="round"/>
  </svg>;
}
/** A folding penknife: in 1890 dry iron-gall ink was scraped off the paper with its blade. */
export function PenknifeArt(): React.JSX.Element {
  return <svg width="58" height="58" viewBox="0 0 64 64" aria-hidden="true" fill="none">
    <path d="M34 6L56 14Q58 15 56 17L30 36Z" fill="var(--frontier-paper-light)" stroke="var(--frontier-ink-soft)" strokeWidth="2" strokeLinejoin="round"/>
    <path d="M36 11L52 16" stroke="var(--frontier-paper-line)" strokeWidth="1.2" strokeLinecap="round"/>
    <path d="M10 44L32 30L40 42L18 56Q11 58 9 52Z" fill="var(--frontier-leather)" stroke="var(--frontier-ink)" strokeWidth="2" strokeLinejoin="round"/>
    <path d="M15 47L31 37M18 52L33 42" stroke="var(--frontier-gold)" strokeWidth="1.4" strokeLinecap="round" opacity=".7"/>
    <circle cx="33.5" cy="33" r="2.4" fill="var(--frontier-gold)" stroke="var(--frontier-ink)" strokeWidth="1.2"/>
  </svg>;
}

const totalPoints = (strokes: readonly SignaturePoint[][]): number => strokes.reduce((n, line) => n + line.length, 0);
const inkLength = (strokes: readonly SignaturePoint[][]): number => strokes.reduce((acc, line) => acc + line.slice(1).reduce(
  (sum, curr, i) => sum + Math.hypot((curr.x - line[i]!.x) * PAD_WIDTH, (curr.y - line[i]!.y) * PAD_HEIGHT), 0), 0);

export interface SignaturePadProps {
  /** The tool in hand: chosen from the tray in the corner of the screen. */
  tool: InkTool;
  /** Localized labels supplied by the host. */
  labels: {signature: string; hint: string; clear: string};
  onChange: (strokes: SignaturePoint[][] | null) => void;
  /** Remaining ink (0..100), shown next to the tools. */
  onInkChange?: (percent: number) => void;
}

export function SignaturePad({ tool, labels, onChange, onInkChange }: SignaturePadProps): React.JSX.Element {
  const hintId = useId();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<SignaturePoint[][]>([]);
  const drawing = useRef(false);
  const started = useRef(0);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const [usedInkPoints, setUsedInkPoints] = useState(0);
  const inkPercent = Math.max(0, Math.round((1 - usedInkPoints / MAX_POINTS_TOTAL) * 100));
  useEffect(() => { onInkChange?.(inkPercent); }, [inkPercent, onInkChange]);
  const [hover, setHover] = useState(false);
  const [cursorPosition, setCursorPosition] = useState({ x: 0, y: 0 });

  const redraw = useCallback((): void => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(PAD_WIDTH * dpr)) {
      canvas.width = Math.round(PAD_WIDTH * dpr);
      canvas.height = Math.round(PAD_HEIGHT * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, PAD_WIDTH, PAD_HEIGHT);
    ctx.strokeStyle = getComputedStyle(canvas).getPropertyValue('--frontier-ink').trim() || '#29170f';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const line of strokes.current) {
      for (const segment of buildSignatureSegments(line)) {
        ctx.lineWidth = segment.width;
        ctx.stroke(new Path2D(segment.d));
      }
    }
  }, []);
  useEffect(() => { redraw(); }, [redraw]);

  const report = (): void => {
    const lines = strokes.current;
    setUsedInkPoints(totalPoints(lines));
    onChange(inkLength(lines) >= MIN_INK_PX ? lines.map((line) => [...line]) : null);
  };
  const coords = (event: React.PointerEvent<HTMLCanvasElement>): SignaturePoint => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
      t: Math.min(MAX_TIME_MS, Math.max(0, Math.round(performance.now() - started.current))),
    };
  };
  const eraseAt = (point: SignaturePoint): void => {
    const radius = 12;
    const next: SignaturePoint[][] = [];
    for (const stroke of strokes.current) {
      let segment: SignaturePoint[] = [];
      for (const p of stroke) {
        const inside = Math.hypot((p.x - point.x) * PAD_WIDTH, (p.y - point.y) * PAD_HEIGHT) <= radius;
        if (inside) {
          if (segment.length >= 2) next.push(segment);
          segment = [];
        } else {
          segment.push(p);
        }
      }
      if (segment.length >= 2) next.push(segment);
    }
    strokes.current = next.slice(0, MAX_STROKES);
    redraw();
    report();
  };
  const start = (event: React.PointerEvent<HTMLCanvasElement>): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (!started.current) started.current = performance.now();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = coords(event);
    pointer.current = { x: point.x, y: point.y };
    if (tool === 'knife') { drawing.current = true; eraseAt(point); return; }
    if (strokes.current.length < MAX_STROKES && totalPoints(strokes.current) < MAX_POINTS_TOTAL) {
      drawing.current = true;
      strokes.current.push([point]);
    }
  };
  const updateCursorPosition = (event: React.PointerEvent<HTMLCanvasElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect();
    // Scale viewport coordinates into the canvas's CSS coordinate space.
    // The parchment modal can be zoomed, so raw clientX/Y offsets drift.
    setCursorPosition({
      x: (event.clientX - rect.left) * event.currentTarget.clientWidth / rect.width,
      y: (event.clientY - rect.top) * event.currentTarget.clientHeight / rect.height,
    });
  };
  const move = (event: React.PointerEvent<HTMLCanvasElement>): void => {
    updateCursorPosition(event);
    if (!drawing.current) return;
    const now = coords(event);
    const last = pointer.current;
    pointer.current = { x: now.x, y: now.y };
    if (tool === 'knife') {
      const distance = last ? Math.hypot((now.x - last.x) * PAD_WIDTH, (now.y - last.y) * PAD_HEIGHT) : 0;
      const samples = Math.min(32, Math.max(1, Math.ceil(distance / 8)));
      for (let i = 1; i <= samples; i++) {
        const fraction = i / samples;
        eraseAt({ ...now,
          x: last ? last.x + (now.x - last.x) * fraction : now.x,
          y: last ? last.y + (now.y - last.y) * fraction : now.y });
      }
      return;
    }
    const line = strokes.current.at(-1);
    if (!line || line.length >= MAX_POINTS_PER_STROKE || totalPoints(strokes.current) >= MAX_POINTS_TOTAL) return;
    const previous = line.at(-1);
    if (!previous || Math.hypot((now.x - previous.x) * PAD_WIDTH, (now.y - previous.y) * PAD_HEIGHT) < 1) return;
    line.push(now);
    redraw();
    report();
  };
  const finish = (): void => {
    drawing.current = false;
    pointer.current = null;
    strokes.current = strokes.current.filter((line) => line.length >= 2);
    redraw();
    report();
  };
  const clear = (): void => {
    drawing.current = false;
    strokes.current = [];
    setUsedInkPoints(0);
    redraw();
    onChange(null);
  };
  return <div className="frontier-signature-workspace">
    <div className="frontier-ink-area" data-active-tool={tool}>
      <canvas ref={canvasRef} width={PAD_WIDTH} height={PAD_HEIGHT} className="frontier-signature"
        role="img" aria-label={labels.signature} aria-describedby={hintId}
        onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}
        onPointerEnter={(event) => { updateCursorPosition(event); setHover(true); }} onPointerLeave={() => setHover(false)} />
      {hover && <span aria-hidden="true" className="frontier-held-tool"
        style={{ left: cursorPosition.x, top: cursorPosition.y }}>
        {tool === 'quill' ? <FountainPenArt inkPercent={inkPercent} /> : <PenknifeArt />}
      </span>}
    </div>
    <div className="frontier-ink-footer">
      <span id={hintId} className="frontier-ink-hint">{labels.hint}</span>
      <button type="button" className="frontier-ink-clear" onClick={clear}>{labels.clear}</button>
    </div>
  </div>;
}
