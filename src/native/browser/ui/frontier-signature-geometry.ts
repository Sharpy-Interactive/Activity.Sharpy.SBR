import type { SignaturePoint } from './frontier-types.js';

export const PAD_WIDTH = 720;
export const PAD_HEIGHT = 190;
const MIN_WIDTH = 1.2;
const MAX_WIDTH = 4.8;
const EASING = 0.22;

/** Fast pen movement gives a thin line, slow movement a thick one. */
export function strokeWidthAt(speedPxPerMs: number): number {
  const speed = Number.isFinite(speedPxPerMs) ? Math.max(0, speedPxPerMs) : 0;
  return Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, MAX_WIDTH - speed * 2.2));
}

export interface SignatureSegment { d: string; width: number }

/** Quadratic-curve smoothed segments with eased widths, in the logical 720x190 space. */
export function buildSignatureSegments(line: readonly SignaturePoint[]): SignatureSegment[] {
  const pts = line.map((p) => ({ x: p.x * PAD_WIDTH, y: p.y * PAD_HEIGHT, t: p.t }));
  const result: SignatureSegment[] = [];
  if (pts.length < 2) return result;
  const f = (n: number): string => n.toFixed(2);
  let width = 0;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1]!;
    const cur = pts[i]!;
    const speed = Math.hypot(cur.x - prev.x, cur.y - prev.y) / Math.max(1, cur.t - prev.t);
    const target = strokeWidthAt(speed);
    width = i === 1 ? target : width + (target - width) * EASING;
    const next = pts[i + 1];
    const start = i === 1 ? prev : { x: (prev.x + cur.x) / 2, y: (prev.y + cur.y) / 2 };
    const end = next ? { x: (cur.x + next.x) / 2, y: (cur.y + next.y) / 2 } : cur;
    result.push({ d: `M${f(start.x)} ${f(start.y)}Q${f(cur.x)} ${f(cur.y)} ${f(end.x)} ${f(end.y)}`, width });
  }
  return result;
}

