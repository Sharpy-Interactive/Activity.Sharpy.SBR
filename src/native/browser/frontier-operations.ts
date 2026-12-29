import type { FrontierProgress, FrontierRace, FrontierStamp, FrontierTransport } from './frontier-session.js';
import type { RelicId, SignaturePoint } from './ui/frontier-types.js';

/**
 * Stable operation namespace of the existing native activity, not the
 * separately published local Worker example. This declaration is NOT a
 * permission grant. Only an explicitly trusted host can bind its authority.
 */
export const FRONTIER_NATIVE_ACTIVITY_ID = 'sbr';

type RunInput = { runId: string };
type RevealInput = RunInput & { slotId: string };
type FindInput = RevealInput & { part: RelicId; token: string };
type SignInput = { strokes: SignaturePoint[][]; shareSignature: boolean };

/** Read-only results used by the native activity, without panel authority. */
export interface FrontierActivityLeaderboardEntry {
  rank: number;
  username: string;
  displayName: string;
  avatarUrl: string;
  bibNumber: number;
  elapsedMs: number;
  medal: string;
  signature: SignaturePoint[][] | null;
}
export interface FrontierActivityRank { rank: number | null; racers: number }

/**
 * App-owned operation names and payload types. Host adapters preserve the
 * existing authenticated wire contract; no user ID, public endpoint URL,
 * token store, or permission implementation is supplied by the app.
 * Whisper remains unknown because the session handles reviewed legacy clues.
 */
export type FrontierNativeOperations<Stamp extends FrontierStamp = string> = {
  status: { input: undefined; output: FrontierProgress<Stamp> };
  whisper: { input: RunInput; output: unknown };
  sign: { input: SignInput; output: FrontierProgress<Stamp> };
  start: { input: undefined; output: FrontierRace<Stamp> | null };
  reveal: { input: RevealInput; output: { part: RelicId; token: string } | null };
  find: { input: FindInput; output: FrontierRace<Stamp> | null };
  assemble: { input: RunInput; output: FrontierRace<Stamp> | null };
  abandon: { input: RunInput; output: unknown };
  leaderboard: { input: undefined; output: FrontierActivityLeaderboardEntry[] };
  rank: { input: undefined; output: FrontierActivityRank };
  history: { input: undefined; output: (FrontierRace<Stamp> | null)[] };
};

type OperationName = keyof FrontierNativeOperations;

/**
 * Minimal structural interface to a host-bound typed operation client.
 * The current npm SDK worker cannot invoke these operations. The trusted
 * native host supplies its bound client; this module exposes no dispatcher.
 */
export interface FrontierNativeOperationClient<Stamp extends FrontierStamp = string> {
  getNamespace(): string;
  invoke<K extends OperationName>(
    operation: K,
    input: FrontierNativeOperations<Stamp>[K]['input'],
  ): Promise<FrontierNativeOperations<Stamp>[K]['output']>;
}

/** Composition from the activity's own operation contract to its domain API. */
export function createFrontierNativeOperations<Stamp extends FrontierStamp>(client: FrontierNativeOperationClient<Stamp>) {
  // Wiring safeguard only; the host still authorizes each operation.
  if (client.getNamespace() !== FRONTIER_NATIVE_ACTIVITY_ID) throw new Error('frontier_native_operation_namespace_mismatch');
  const transport: FrontierTransport<Stamp> = Object.freeze({
    status: () => client.invoke('status', undefined),
    whisper: (input: RunInput) => client.invoke('whisper', input),
    sign: (input: SignInput) => client.invoke('sign', input),
    start: () => client.invoke('start', undefined),
    reveal: (input: RevealInput) => client.invoke('reveal', input),
    find: (input: FindInput) => client.invoke('find', input),
    assemble: (input: RunInput) => client.invoke('assemble', input),
    abandon: (input: RunInput) => client.invoke('abandon', input),
  });
  return Object.freeze({
    transport,
    leaderboard: () => client.invoke('leaderboard', undefined),
    rank: () => client.invoke('rank', undefined),
    history: () => client.invoke('history', undefined),
  });
}
