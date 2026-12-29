/** Motion is purely visual: the actual collection button never moves. */
export interface FrontierSpring { x: number; y: number; vx: number; vy: number }
export interface FrontierVector { x: number; y: number }
export const FRONTIER_SPRING_ZERO: FrontierSpring = { x: 0, y: 0, vx: 0, vy: 0 };

export function frontierMagnetTarget(dx: number, dy: number, radius = 180): FrontierVector {
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || distance < 0.001 || distance >= radius) return { x: 0, y: 0 };
  const strength = Math.min(1, (radius - distance) / radius);
  const displacement = Math.min(24, 24 * strength);
  return { x: dx / distance * displacement, y: dy / distance * displacement };
}

export function frontierSpringStep(state: FrontierSpring, target: FrontierVector): FrontierSpring {
  const vx = (state.vx + (target.x - state.x) * 0.17) * 0.72;
  const vy = (state.vy + (target.y - state.y) * 0.17) * 0.72;
  const x = Math.max(-24, Math.min(24, state.x + vx));
  const y = Math.max(-24, Math.min(24, state.y + vy));
  return { x, y, vx, vy };
}

export function frontierSpringSettled(state: FrontierSpring, target: FrontierVector): boolean {
  return Math.abs(state.x - target.x) + Math.abs(state.y - target.y)
    + Math.abs(state.vx) + Math.abs(state.vy) < 0.07;
}

export function frontierDirectHintAvailable(remainingMs: number, running: boolean): boolean {
  return running && remainingMs > 0 && remainingMs <= 300_000;
}

/** Prevent clustered UI from displaying multiple glowing clues at once.
 * Hidden candidates are reconsidered when a collected part disappears. */
export function frontierRemoveNearbyAnchors<T extends { x: number; y: number }>(
  candidates: readonly T[], minDistance: number,
): T[] {
  const visible: T[] = [];
  for (const candidate of candidates) {
    if (visible.every((item) => Math.hypot(candidate.x - item.x, candidate.y - item.y) >= minDistance)) {
      visible.push(candidate);
    }
  }
  return visible;
}
