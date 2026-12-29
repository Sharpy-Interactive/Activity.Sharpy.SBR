/** Local demonstration race only; no production locations, tokens or grants. */
import { FRONTIER_RUN_MS, FRONTIER_CLUE_STEP_MS, FRONTIER_CLUE_STAGES, frontierClueStage } from './race-rules.js';
export const RACE_DURATION_MS = FRONTIER_RUN_MS;
export const CLUE_STAGE_MS = FRONTIER_CLUE_STEP_MS;
export const CHECKPOINT_COUNT = 9;
export type RaceStatus = 'ready' | 'running' | 'completed' | 'expired';
export interface RaceSnapshot {
  status: RaceStatus;
  startedAt: number | null;
  deadline: number | null;
  found: readonly number[];
  remainingMs: number;
  elapsedMs: number;
  clueStage: number;
}

export class RaceSession {
  #startedAt: number | null = null;
  #lastFoundAt = 0;
  #finishedAt: number | null = null;
  #found = new Set<number>();

  start(now: number): void {
    if (!Number.isFinite(now) || this.#startedAt !== null) throw new Error('invalid_race_start');
    this.#startedAt = now;
    this.#lastFoundAt = now;
  }

  collect(checkpoint: number, now: number): boolean {
    const state = this.snapshot(now);
    if (state.status !== 'running' || !Number.isInteger(checkpoint) || checkpoint < 0 ||
        checkpoint >= CHECKPOINT_COUNT || this.#found.has(checkpoint) || now < this.#lastFoundAt) return false;
    this.#found.add(checkpoint);
    this.#lastFoundAt = now;
    if (this.#found.size === CHECKPOINT_COUNT) this.#finishedAt = now;
    return true;
  }

  snapshot(now: number): RaceSnapshot {
    if (!Number.isFinite(now)) throw new Error('invalid_clock');
    const startedAt = this.#startedAt;
    const deadline = startedAt === null ? null : startedAt + RACE_DURATION_MS;
    const safeNow = Math.max(startedAt ?? now, now);
    const status = startedAt === null ? 'ready' : this.#finishedAt !== null ? 'completed' :
      safeNow >= startedAt + RACE_DURATION_MS ? 'expired' : 'running';
    const elapsedMs = startedAt === null ? 0 : Math.min(RACE_DURATION_MS, (this.#finishedAt ?? safeNow) - startedAt);
    return {
      status, startedAt, deadline, found: [...this.#found],
      elapsedMs, remainingMs: Math.max(0, RACE_DURATION_MS - elapsedMs),
      clueStage: FRONTIER_CLUE_STAGES.indexOf(frontierClueStage(safeNow - this.#lastFoundAt)) + 1,
    };
  }
}
