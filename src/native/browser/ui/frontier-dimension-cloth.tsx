import React, { useEffect, useRef, useState } from 'react';
import { FrontierRelicArt } from './frontier-relic-art.js';
import type { RelicId } from './frontier-types.js';
import type { ConcealmentProps } from './frontier-concealments.js';

/** Distance (px) from the cloth at which the X-ray starts to show the organ. */
const XRAY_RANGE_PX = 150;
/** Drag length (px) that fully peels the top layer. */
const PEEL_PX = 56;

interface ClothProps extends ConcealmentProps {
  part: RelicId;
}

/**
 * D4C: the folded dimension. A small cloth patch sits beside the real control.
 * - X-Ray: a sharp radial `mask-image` lets the organ outline show through exactly under the
 *   pointer when it comes close (no blur).
 * - Peel: dragging folds the corner back by animating a `clip-path` polygon, not a transform.
 * Enter / Space opens it for keyboard users.
 */
export function ClothConcealment({ part, label, reduced, onOpen }: ClothProps): React.JSX.Element {
  const ref = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [near, setNear] = useState(false);
  const [peel, setPeel] = useState(0);
  useEffect(() => {
    const move = (event: PointerEvent): void => {
      const el = ref.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      const distance = Math.hypot(event.clientX - (box.left + box.width / 2), event.clientY - (box.top + box.height / 2));
      const isNear = distance < XRAY_RANGE_PX;
      setNear((value) => (value === isNear ? value : isNear));
      if (isNear) {
        el.style.setProperty('--xray-x', `${event.clientX - box.left}px`);
        el.style.setProperty('--xray-y', `${event.clientY - box.top}px`);
      }
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);
  const release = (): void => { drag.current = null; setPeel(0); };
  return <button ref={ref} type="button" className="frontier-hotspot frontier-hotspot--cloth"
    aria-label={label} data-tooltip={label} data-tooltip-pos="top"
    data-near={near || reduced || undefined}
    style={{ '--peel': peel } as React.CSSProperties}
    onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, y: event.clientY }; }}
    onPointerMove={(event) => {
      if (!drag.current) return;
      const value = Math.min(1, Math.hypot(event.clientX - drag.current.x, event.clientY - drag.current.y) / PEEL_PX);
      setPeel(value);
      if (value >= 1) { release(); onOpen(); }
    }}
    onPointerUp={release} onPointerCancel={release}
    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(); } }}>
    <span className="frontier-cloth-xray" aria-hidden="true"><FrontierRelicArt id={part} size={44} /></span>
    <span className="frontier-cloth-layer" aria-hidden="true" />
    <span className="frontier-cloth-flap" aria-hidden="true" />
  </button>;
}
