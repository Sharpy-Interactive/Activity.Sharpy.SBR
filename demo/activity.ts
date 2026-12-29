import { sharpy } from '@sharpichka/sdk/activities';
import { RaceSession, CHECKPOINT_COUNT } from '../src/race.js';
import { formatFrontierDuration } from '../src/race-time.js';

export function openRace(manifest: unknown) {
  return sharpy.activities.openManifest(manifest);
}

export class LocalRaceHost {
  #session = new RaceSession();
  #history: number[] = [];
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
      this.#history.push(state.elapsedMs);
      this.#saved = true;
    }
    return collected;
  }
  overview(now: number) {
    const state = this.#session.snapshot(now);
    return {...state, total: CHECKPOINT_COUNT, clock: formatFrontierDuration(state.remainingMs, false),
      leaderboard: [...this.#history].sort((a,b) => a-b).map(format => formatFrontierDuration(format)),
      history: this.#history.map(format => formatFrontierDuration(format))};
  }
}
