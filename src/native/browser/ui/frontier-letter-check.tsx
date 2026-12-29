import React, { useRef, useState } from 'react';
import { isCheckMark, pathLength, type PointXY } from './frontier-letter-gestures.js';
import type { FrontierTranslate } from './frontier-types.js';
import type { InkTool } from './frontier-signature-pad.js';

/** The ink box is 44x44; the drawn mark is stored in this box space. */
const BOX = 44;
/** Scrape length (px) with the penknife that removes the mark. */
const SCRAPE_PX = 26;
const TICK_PATH = 'M9 24 L18 34 L36 9';

interface CheckProps {
  t: FrontierTranslate;
  checked: boolean;
  tool: InkTool;
  /** A real hand-drawn mark (or its scraping) changes the answer. */
  onChange: (checked: boolean) => void;
  /** Cursor position inside the box while hovered, for the held tool. */
  onHover: (position: PointXY | null) => void;
}

const toPath = (points: readonly PointXY[]): string =>
  points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

/**
 * The consent box is answered with the pen: a check mark must be drawn in it
 * (its shape is verified) and the penknife scrapes it off again. Space/Enter
 * toggles it for keyboard users.
 */
export function FrontierCheckBox({ checked, tool, onChange, onHover, t }: CheckProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const points = useRef<PointXY[]>([]);
  const drawing = useRef(false);
  const [mark, setMark] = useState<string | null>(null);
  const [rejected, setRejected] = useState(false);
  const [live, setLive] = useState('');

  const local = (event: React.PointerEvent): PointXY => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: (event.clientX - rect.left) * BOX / rect.width, y: (event.clientY - rect.top) * BOX / rect.height };
  };
  const label = t('secret_quest.letter_check_label');
  return <div ref={ref} className="frontier-check" role="checkbox" aria-checked={checked} tabIndex={0}
    aria-label={label} data-tooltip={t('secret_quest.letter_check_hint')} data-tooltip-pos="top"
    data-checked={checked || undefined} data-rejected={rejected || undefined}
    onKeyDown={(event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      setMark(null);
      onChange(!checked);
    }}
    onPointerEnter={(event) => onHover(local(event))}
    onPointerLeave={() => onHover(null)}
    onPointerDown={(event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drawing.current = true;
      setRejected(false);
      points.current = [local(event)];
    }}
    onPointerMove={(event) => {
      const point = local(event);
      onHover(point);
      if (!drawing.current) return;
      points.current.push(point);
      if (tool === 'quill' && !checked) setMark(toPath(points.current));
      if (tool === 'knife' && checked && pathLength(points.current) >= SCRAPE_PX) {
        drawing.current = false;
        setMark(null);
        onChange(false);
        setLive(t('secret_quest.letter_check_scraped'));
      }
    }}
    onPointerUp={() => {
      if (!drawing.current) return;
      drawing.current = false;
      if (tool !== 'quill' || checked) return;
      if (isCheckMark(points.current)) {
        onChange(true);
        setLive(t('secret_quest.letter_check_done'));
      } else {
        // A wrong shape fades away: the ink dries up, the box stays empty.
        setRejected(true);
        window.setTimeout(() => { setMark(null); setRejected(false); }, 420);
      }
    }}
    onPointerCancel={() => { drawing.current = false; setMark(null); }}>
    <svg viewBox={`0 0 ${BOX} ${BOX}`} aria-hidden="true">
      <path className="frontier-check-ink" data-drawn={Boolean(mark) || undefined} d={mark ?? (checked ? TICK_PATH : '')} />
    </svg>
    <span className="frontier-visually-hidden" role="status">{live}</span>
  </div>;
}
