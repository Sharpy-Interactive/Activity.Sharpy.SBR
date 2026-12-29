import { useRef } from 'react';
import type React from 'react';

export interface PointXY { x: number; y: number }

/**
 * A hand-drawn check mark: a short stroke down-right, then a longer stroke
 * up-right. Points are in box pixels with y growing downwards.
 */
export function isCheckMark(points: readonly PointXY[]): boolean {
  if (points.length < 4) return false;
  let low = 0;
  for (let i = 1; i < points.length; i++) if (points[i]!.y > points[low]!.y) low = i;
  if (low === 0 || low === points.length - 1) return false;
  const first = points[0]!;
  const vertex = points[low]!;
  const last = points.at(-1)!;
  const down = Math.hypot(vertex.x - first.x, vertex.y - first.y);
  const up = Math.hypot(last.x - vertex.x, last.y - vertex.y);
  if (down < 6 || up < 10) return false;
  if (!(first.x < vertex.x && vertex.x < last.x)) return false;
  if (!(vertex.y - first.y > 4 && vertex.y - last.y > 8)) return false;
  if (up <= down) return false;
  // Validate the entire stroke, not just its start, lowest point and end.
  // Without this a loop or a scribble that happens to end in the correct
  // places also passes as a check mark. Small hand tremors are tolerated.
  for (let i = 1; i < points.length; i++) {
    const previous = points[i - 1]!;
    const current = points[i]!;
    if (current.x < previous.x - 2) return false;
    if (i <= low && current.y < previous.y - 3) return false;
    if (i > low && current.y > previous.y + 3) return false;
  }
  return true;
}

/** Length of a polyline: used to tell a scrape with the penknife from a touch. */
export function pathLength(points: readonly PointXY[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  return sum;
}

export const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

/** Progress (0..1) of a drag of `distance` px along an axis; `sign` -1 means "against the axis". */
export function dragProgress(delta: number, distance: number, sign: 1 | -1): number {
  return clamp01((delta * sign) / Math.max(1, distance));
}

export interface DragOptions {
  axis: 'x' | 'y';
  distance: number;
  sign: 1 | -1;
  disabled?: boolean;
  onProgress: (progress: number) => void;
  /** Called on release with the final progress; the caller decides to commit or spring back. */
  onEnd: (progress: number) => void;
}

type DragHandlers = Pick<React.HTMLAttributes<HTMLElement>,
  'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'>;

/** One-axis pointer drag with capture; works for mouse, touch and pen. */
export function useAxisDrag(options: DragOptions): DragHandlers {
  const origin = useRef<number | null>(null);
  const latest = useRef(0);
  const opts = useRef(options);
  opts.current = options;
  const read = (event: React.PointerEvent): number => (opts.current.axis === 'x' ? event.clientX : event.clientY);
  const finish = (cancelled = false): void => {
    if (origin.current === null) return;
    origin.current = null;
    const progress = cancelled ? 0 : latest.current;
    latest.current = 0;
    if (cancelled) opts.current.onProgress(0);
    opts.current.onEnd(progress);
  };
  return {
    onPointerDown: (event) => {
      if (opts.current.disabled || (event.pointerType === 'mouse' && event.button !== 0)) return;
      origin.current = read(event);
      latest.current = 0;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event) => {
      if (origin.current === null) return;
      const progress = dragProgress(read(event) - origin.current, opts.current.distance, opts.current.sign);
      latest.current = progress;
      opts.current.onProgress(progress);
    },
    onPointerUp: () => finish(),
    onPointerCancel: () => finish(true),
  };
}
