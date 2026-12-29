import { sharpy } from '@sharpichka/sdk/activities';
import { RaceSession, CHECKPOINT_COUNT } from '../src/race.js';
import { formatClock, formatFrontierDuration } from '../src/race-time.js';

export function openRace(manifest: unknown) {
  return sharpy.activities.openManifest(manifest);
}

export class LocalRaceHost {
  #session = new RaceSession();
  #history: { elapsedMs: number; completedAt: number }[] = [];
  #saved = false;

  signContract(now: number): void {
    this.#session = new RaceSession();
    this.#session.start(now);
    this.#saved = false;
  }
  collect(checkpoint: number, now: number): boolean {
    const collected = this.#session.collect(checkpoint, now);
    const state = this.#session.snapshot(now);
    if (state.status === 'completed' && !this.#saved) {
      this.#history.push({elapsedMs: state.elapsedMs, completedAt: now});
      this.#saved = true;
    }
    return collected;
  }
  readCompletedRaceTimes() { return this.#history.map(run => ({...run})); }
  overview(now: number) {
    const state = this.#session.snapshot(now);
    return {...state, total: CHECKPOINT_COUNT, clock: formatClock(state.remainingMs),
      leaderboard: this.#history.map(run=>run.elapsedMs).sort((a,b) => a-b).map(format => formatFrontierDuration(format)),
      history: this.#history.map(run => formatFrontierDuration(run.elapsedMs))};
  }
}
