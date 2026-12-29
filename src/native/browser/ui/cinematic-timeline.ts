/**
 * Frontier D4C intro: pure storyboard + audio analysis (testable without DOM).
 * The intro follows the complete 6.478 s recording and the original manga-style Love Train reveal.
 * Word cues are calibrated against playback, not inferred from music-volume peaks.
 */

export type CinematicSource = 'user' | 'quest' | 'load' | 'sync';

export function isCinematicSource(v: unknown): v is CinematicSource {
  return v === 'user' || v === 'quest' || v === 'load' || v === 'sync';
}

/** Only explicit activations play the cinematic (never page load or host sync). */
export function shouldPlayCinematic(enabled: boolean, source: CinematicSource): boolean {
  return enabled && (source === 'user' || source === 'quest');
}

/** Manga ink burst → anime wipe → title with straight Love Train beams → exit. */
export type CinematicPhase = 'burst' | 'wipe' | 'title' | 'exit' | 'end';

export const INTRO_DURATION = 6.478;
/** Audio fade-out after the intro when the clip is longer (ms). */
export const AUDIO_FADE_MS = 350;

/** Title lines: all words are in the DOM from the start (no layout shift). */
export const TITLE_LINES = [['DIRTY', 'DEEDS'], ['DONE', 'DIRT'], ['CHEAP']] as const;
export const TITLE_WORDS = ['DIRTY', 'DEEDS', 'DONE', 'DIRT', 'CHEAP'] as const;

export interface CinematicTimeline {
  duration: number;
  /** Phase start times in seconds. */
  phases: Record<CinematicPhase, number>;
  /** Word hit times (seconds), one per TITLE_WORDS entry. */
  hits: number[];
}

/** The storyboard timing table (seconds). */
export const STORYBOARD = {
  phases: { burst: 0, wipe: 0.9, title: 1.55, exit: 5.78, end: INTRO_DURATION },
  hits: [1.8, 2.16, 2.52, 2.88, 3.24],
} as const;

/** RMS energy per hop of mono samples. */
export function energyEnvelope(samples: Float32Array, hop: number): Float32Array {
  const n = Math.floor(samples.length / hop);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = i * hop; j < (i + 1) * hop; j++) {
      const v = samples[j] ?? 0;
      sum += v * v;
    }
    out[i] = Math.sqrt(sum / hop);
  }
  return out;
}

/** Onsets: positive energy jumps above mean + k·std, at least `minGap` s apart. Returns [time, strength]. */
export function detectOnsets(env: Float32Array, hopSec: number, k = 1.5, minGap = 0.12): Array<[number, number]> {
  const flux: number[] = [];
  for (let i = 1; i < env.length; i++) flux.push(Math.max(0, (env[i] ?? 0) - (env[i - 1] ?? 0)));
  if (flux.length === 0) return [];
  const mean = flux.reduce((a, b) => a + b, 0) / flux.length;
  const std = Math.sqrt(flux.reduce((a, b) => a + (b - mean) ** 2, 0) / flux.length);
  const thr = mean + k * std;
  const out: Array<[number, number]> = [];
  flux.forEach((f, i) => {
    if (f <= thr || f < (flux[i - 1] ?? 0) || f < (flux[i + 1] ?? 0)) return;
    const t = (i + 1) * hopSec;
    const last = out[out.length - 1];
    if (last && t - last[0] < minGap) {
      if (f > last[1]) out[out.length - 1] = [t, f];
      return;
    }
    out.push([t, f]);
  });
  return out;
}

/** Deterministic word cues. Musical onsets aren't reliable vocal boundaries. */
export function buildTimeline(_onsets: ReadonlyArray<readonly [number, number]> = []): CinematicTimeline {
  return { duration: INTRO_DURATION, phases: { ...STORYBOARD.phases }, hits: [...STORYBOARD.hits] };
}

/** Phase active at time `t`. */
export function phaseAt(tl: CinematicTimeline, t: number): CinematicPhase {
  const order: CinematicPhase[] = ['end', 'exit', 'title', 'wipe', 'burst'];
  return order.find((p) => t >= tl.phases[p]) ?? 'burst';
}

/** Number of title words revealed by time `t`. */
export function wordsShown(tl: CinematicTimeline, t: number): number {
  return tl.hits.filter((h) => t >= h).length;
}

export type CinematicState = 'idle' | 'prompt' | 'playing' | 'card' | 'done';

/** Controller transitions (pure). */
export function nextCinematicState(
  state: CinematicState,
  event: 'start' | 'blocked' | 'resume' | 'skip' | 'end',
  reducedMotion = false,
): CinematicState {
  switch (event) {
    case 'start': return state === 'idle' || state === 'done' ? (reducedMotion ? 'card' : 'playing') : state;
    case 'blocked': return state === 'playing' ? 'prompt' : state;
    case 'resume': return state === 'prompt' ? 'playing' : state;
    case 'skip':
    case 'end': return state === 'idle' ? state : 'done';
  }
}
