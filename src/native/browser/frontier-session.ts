import { FRONTIER_SLOTS, frontierClueKey, type FrontierSlotId } from './frontier-slots.js';
import { FRONTIER_RUN_MS, FRONTIER_CLUE_STAGES, frontierClueStage, frontierClueSwitchInMs, type FrontierClueStage } from '../../race-rules.js';
import { RELIC_IDS, type RelicId, type SignaturePoint } from './ui/frontier-types.js';

export type FrontierStamp = string | Date;
export interface FrontierFinding<Stamp extends FrontierStamp = string> {
  part: RelicId;
  slotId: FrontierSlotId;
  foundAt: Stamp;
  order: number;
  elapsedMs: number;
  sincePreviousMs: number;
}
export interface FrontierRace<Stamp extends FrontierStamp = string> {
  id: string;
  runNumber: number;
  bibNumber: number;
  startedAt: Stamp;
  deadlineAt: Stamp;
  slotIds: FrontierSlotId[];
  status: 'running' | 'failed' | 'completed' | 'abandoned';
  findings: FrontierFinding<Stamp>[];
  finishedAt: Stamp | null;
  elapsedMs: number | null;
  medal: 'gold' | 'silver' | 'bronze' | 'none';
}
export interface FrontierProgress<Stamp extends FrontierStamp = string> {
  signedAt: Stamp | null;
  shareSignature: boolean;
  race: FrontierRace<Stamp> | null;
}
/** Presentation receives only the revealed part and slot, never the proof. */
export type FrontierReveal = Readonly<{ part: RelicId; slotId: string }>;
type FrontierRevealProof = FrontierReveal & { token: string };
/** Key is a translation key, not arbitrary HTML or a user identity. */
export type FrontierWhisper = { part: RelicId; slotId: FrontierSlotId | null; stage: FrontierClueStage; key: string; remaining: number; switchInMs: number };

/** Trusted host transport only: the server remains the sole authority on
 * signatures, cooldowns, race eligibility, discoveries and rewards.
 * Run IDs and opaque reveal tokens must never cross an untrusted worker bridge. */
export interface FrontierTransport<Stamp extends FrontierStamp = string> {
  status(): Promise<FrontierProgress<Stamp>>;
  whisper(input: { runId: string }): Promise<unknown>;
  sign(input: { strokes: SignaturePoint[][]; shareSignature: boolean }): Promise<FrontierProgress<Stamp>>;
  start(): Promise<FrontierRace<Stamp> | null>;
  reveal(input: { runId: string; slotId: string }): Promise<{ part: RelicId; token: string } | null>;
  find(input: { runId: string; part: RelicId; slotId: string; token: string }): Promise<FrontierRace<Stamp> | null>;
  assemble(input: { runId: string }): Promise<FrontierRace<Stamp> | null>;
  abandon(input: { runId: string }): Promise<unknown>;
}
export interface FrontierSessionOptions<Stamp extends FrontierStamp = string> {
  transport: FrontierTransport<Stamp>;
  now(): number;
  /** Return an idempotent cancellation function. No global timer is installed by the model. */
  schedule(callback: () => void, delayMs: number): () => void;
  isAuthFailure(error: unknown): boolean;
}

/** Per-instance session model for the trusted host. Owner is an opaque local
 * session key, never forwarded to the transport or exposed to the UI/worker. */
export function createFrontierSession<Stamp extends FrontierStamp = string>(options: FrontierSessionOptions<Stamp>) {
  let whisper: FrontierWhisper | null = null;
  let cancelWhisperSwitch: (() => void) | null = null;
  let whisperTimerEpoch = 0;
  let whisperRequest = 0;
  const whisperListeners = new Set<() => void>();
  function subscribeWhisper(listener: () => void): () => void {
    whisperListeners.add(listener);
    return () => { whisperListeners.delete(listener); };
  }
  function currentFrontierWhisper(): FrontierWhisper | null { return whisper; }
  function setWhisper(value: FrontierWhisper | null): void {
    whisper = value;
    const timerEpoch = ++whisperTimerEpoch;
    if (cancelWhisperSwitch) { cancelWhisperSwitch(); cancelWhisperSwitch = null; }
    // The clue gets simpler by itself every twenty seconds, with no user action needed.
    if (value && value.stage !== 'clue4' && value.switchInMs > 0) {
      cancelWhisperSwitch = options.schedule(() => {
        if (timerEpoch !== whisperTimerEpoch) return;
        cancelWhisperSwitch = null;
        void refreshFrontierWhisper();
      }, value.switchInMs + 150);
    }
    whisperListeners.forEach((fn) => fn());
  }
  const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
  const isRelicId = (value: unknown): value is RelicId => RELIC_IDS.some((id) => id === value);
  /** Accepts the current server shape and the older `{ clue }` one that may still be deployed. */
  function normalizeWhisper(raw: unknown, race: FrontierRace<Stamp>): FrontierWhisper | null {
    if (!isRecord(raw) || !isRelicId(raw['part'])) { return null; }
    const given = typeof raw['key'] === 'string' ? raw['key'] : typeof raw['clue'] === 'string' ? raw['clue'] : '';
    const slot = FRONTIER_SLOTS.find((item) => item.clue === given || item.hint === given);
    const known = FRONTIER_CLUE_STAGES.find((item) => item === raw['stage']);
    const slotId = FRONTIER_SLOTS.find((item) => item.id === raw['slotId'])?.id
      ?? slot?.id ?? FRONTIER_SLOTS.find((item) => given === `near_${item.id}`)?.id;
    const since = options.now() - race.findings.reduce((latest, found) => Math.max(latest, new Date(found.foundAt).getTime()),
      new Date(race.startedAt).getTime());
    const stage = known ?? frontierClueStage(since);
    // Page clues such as "where_settings" are intentionally shared by many slots.
    // The server already supplies the correct key; trying to reverse-map it drops the hint.
    if (!given) return null;
    return {
      part: raw['part'], slotId: slotId ?? null, stage,
      key: known || !slotId ? given : frontierClueKey(slotId, stage),
      remaining: typeof raw['remaining'] === 'number' ? raw['remaining'] : 0,
      switchInMs: typeof raw['switchInMs'] === 'number' && known ? raw['switchInMs'] : frontierClueSwitchInMs(since),
    };
  }
  async function refreshFrontierWhisper(): Promise<void> {
    const race = progress.race;
    if (!race || race.status !== 'running') { setWhisper(null); return; }
    const findingsCount = race.findings.length;
    const generation = sessionGeneration;
    const request = ++whisperRequest;
    try {
      const next = await options.transport.whisper({ runId: race.id });
      if (request === whisperRequest && generation === sessionGeneration && progress.race?.id === race.id && progress.race.status === 'running' && progress.race.findings.length === findingsCount) {
        setWhisper(normalizeWhisper(next, race));
      }
    } catch { /* display the last known clue until reconnect */ }
  }


  const EMPTY_PROGRESS: FrontierProgress<Stamp> = { signedAt: null, shareSignature: true, race: null };
  let progress: FrontierProgress<Stamp> = EMPTY_PROGRESS;
  let loading = false;
  let sessionOwner = "";
  let sessionGeneration = 0;
  let progressRevision = 0;
  let reveals: FrontierRevealProof[] = [];
  const listeners = new Set<() => void>();
  const revealListeners = new Set<() => void>();
  const EMPTY_REVEALS: readonly FrontierReveal[] = Object.freeze([]);
  let visibleReveals: readonly FrontierReveal[] = EMPTY_REVEALS;
  function replaceReveals(next: FrontierRevealProof[]): void {
    // Keep an immutable stable projection for useSyncExternalStore. Proofs
    // are confined to this session and its authenticated find operation.
    reveals = next;
    visibleReveals = next.length
      ? Object.freeze(next.map(({part, slotId}) => Object.freeze({part, slotId})))
      : EMPTY_REVEALS;
    revealListeners.forEach(listener => listener());
  }
  function notify(): void { listeners.forEach((listener) => listener()); }
  function setProgress(next: FrontierProgress<Stamp>): void {
    progressRevision++;
    if (progress.race?.id !== next.race?.id) {
      if (reveals.length) replaceReveals([]);
      setWhisper(null);
    }
    if (next.race?.status !== 'running') {
      if (reveals.length) replaceReveals([]);
      setWhisper(null);
    } else {
      const remaining = reveals.filter(reveal => !next.race?.findings.some(finding => finding.part === reveal.part));
      if (remaining.length !== reveals.length) replaceReveals(remaining);
    }
    progress = next;
    notify();
  }
  /** In-memory progress belongs to the verified account, never the device. */
  function setFrontierSessionOwner(owner: string): void {
    if (owner === sessionOwner) return;
    sessionOwner = owner;
    sessionGeneration++;
    loading = false;
    setProgress(EMPTY_PROGRESS);
    if (reveals.length) replaceReveals([]);
  }
  function subscribeProgress(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }
  function subscribeReveals(listener: () => void): () => void {
    revealListeners.add(listener);
    return () => { revealListeners.delete(listener); };
  }
  function getProgress(): FrontierProgress<Stamp> { return progress; }
  function getReveals(): readonly FrontierReveal[] { return visibleReveals; }
  async function refreshFrontier(): Promise<void> {
    if (loading) return;
    loading = true;
    const revision = progressRevision;
    const generation = sessionGeneration;
    try {
      const next = await options.transport.status();
      // A delayed status reply must not replace a race just started or finished locally.
      if (generation !== sessionGeneration || revision !== progressRevision) return;
      setProgress(next);
      await refreshFrontierWhisper();
    } catch (error) {
      // Do not leak the previously signed-in racer's progress after logout.
      if (generation === sessionGeneration && options.isAuthFailure(error) && revision === progressRevision) setProgress(EMPTY_PROGRESS);
    }
    finally { if (generation === sessionGeneration) loading = false; }
  }
  async function signFrontier(strokes: SignaturePoint[][], shareSignature = false): Promise<void> {
    const generation = sessionGeneration;
    const result = await options.transport.sign({ strokes, shareSignature });
    if (generation !== sessionGeneration) throw new Error("frontier_session_changed");
    // Signing the next letter must not hide an earlier finished run while
    // start is still waiting for the server's cooldown.
    setProgress({ ...result, race: progress.race });
  }
  async function startFrontier(): Promise<void> {
    const generation = sessionGeneration;
    const race = await options.transport.start();
    if (generation !== sessionGeneration) throw new Error("frontier_session_changed");
    setProgress({ ...progress, race });
    await refreshFrontierWhisper();
  }
  async function revealFrontier(slotId: string): Promise<void> {
    const race = progress.race;
    if (!race || race.status !== 'running' || options.now() >= new Date(race.deadlineAt).getTime()) return;
    if (reveals.some((r) => r.slotId === slotId)) return;
    const generation = sessionGeneration;
    const result = await options.transport.reveal({ runId: race.id, slotId });
    if (generation !== sessionGeneration || !result || progress.race?.id !== race.id || progress.race.status !== 'running' || progress.race.findings.some(item => item.part === result.part)) return;
    replaceReveals([...reveals.filter((r) => r.slotId !== slotId), { part: result.part, token: result.token, slotId }]);
  }
  function frontierDeveloperReveal(): FrontierReveal | undefined { return visibleReveals.find((reveal) => reveal.slotId === 'developer'); }
  async function findFrontier(part: RelicId, slotId: string, expectedRunId?: string): Promise<void> {
    const race = progress.race;
    const found = reveals.find((r) => r.slotId === slotId && r.part === part);
    if (!race || !found || (expectedRunId && race.id !== expectedRunId)) throw new Error('frontier_reveal_required');
    const generation = sessionGeneration;
    const result = await options.transport.find({ runId: race.id, part, slotId, token: found.token });
    if (generation !== sessionGeneration || progress.race?.id !== race.id) throw new Error("frontier_session_changed");
    setProgress({ ...progress, race: result });
    const remaining = reveals.filter((r) => r.part !== part);
    if (remaining.length !== reveals.length) replaceReveals(remaining);
    await refreshFrontierWhisper();
  }
  async function assembleFrontier(): Promise<void> {
    const race = progress.race;
    if (!race) return;
    const generation = sessionGeneration;
    const result = await options.transport.assemble({ runId: race.id });
    if (generation !== sessionGeneration || progress.race?.id !== race.id) throw new Error("frontier_session_changed");
    setProgress({ ...progress, race: result });
  }
  async function abandonFrontier(): Promise<void> {
    const race = progress.race;
    if (!race) return;
    const generation = sessionGeneration;
    await options.transport.abandon({ runId: race.id });
    if (generation !== sessionGeneration) throw new Error("frontier_session_changed");
    if (progress.race?.id === race.id) setProgress({ ...progress, race: null });
  }
  return Object.freeze({
    subscribeProgress, subscribeReveals, subscribeWhisper,
    getProgress, getReveals, currentFrontierWhisper,
    getEmptyProgress: (): FrontierProgress<Stamp> => EMPTY_PROGRESS,
    getEmptyReveals: (): readonly FrontierReveal[] => EMPTY_REVEALS,
    setFrontierSessionOwner, refreshFrontier, refreshFrontierWhisper, signFrontier,
    startFrontier, revealFrontier, frontierDeveloperReveal, findFrontier,
    assembleFrontier, abandonFrontier,
  });
}
export const isFound = <Stamp extends FrontierStamp>(state: FrontierProgress<Stamp>, part: RelicId): boolean =>
  Boolean(state.race?.findings.some((item) => item.part === part));
export const RELIC_PLACEMENTS = FRONTIER_SLOTS;
export { FRONTIER_RUN_MS };
