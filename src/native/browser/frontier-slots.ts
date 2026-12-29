/**
 * MAIN-host anchor pool. Nine concealment types come from Steel Ball Run:
 *
 * - `cloth`     D4C: the folded dimension. Peel the layer or look through it with the X-ray.
 * - `spin`      Golden Spin (Gyro): circle the anomaly 1.5 times to open the golden spiral.
 * - `tusk`      Tusk Act 1-4: four quick taps, each deeper than the last.
 * - `mandom`    Mandom: the anomaly exists only in a six-second rewind window.
 * - `monsters`  Scary Monsters: follow the three dinosaur tracks in order.
 * - `telegraph` Telegraph: hold, then release inside the ring (Morse-like stamp).
 * - `ball`      Steel Ball: flick the ball across the anomaly with a fast swipe.
 * - `love`      Love Train: stay still next to it, the corpse pulls towards luck.
 * - `ticket`    Ticket to Ride: tear the corner ticket by dragging it away.
 *
 * Every concealment is an additive overlay: it never wraps, moves or blocks the real
 * control, and every type has a keyboard alternative. Each race picks one slot of
 * each type, so the nine parts never collapse into one kind of puzzle.
 */
export const FRONTIER_CONCEALMENTS = [
  'cloth', 'spin', 'tusk', 'mandom', 'monsters', 'telegraph', 'ball', 'love', 'ticket',
] as const;
export type FrontierConcealment = (typeof FRONTIER_CONCEALMENTS)[number];

/** Where the hotspot sits relative to the host element. It never covers its centre. */
export type FrontierAnchorSide = 'side' | 'corner' | 'below';

export const FRONTIER_SLOTS = [
  { id: 'developer', concealment: 'cloth', anchor: 'side', selector: '[data-setting-id="setting-about-developer"]', clue: 'clue_developer', hint: 'hint_developer' },
  { id: 'version', concealment: 'cloth', anchor: 'side', selector: '[data-setting-id="setting-about-version"]', clue: 'clue_version', hint: 'hint_version' },
  { id: 'player_cover', concealment: 'tusk', anchor: 'corner', selector: '[data-tour="player-cover"]', clue: 'clue_player_cover', hint: 'hint_player_cover' },
  { id: 'player_card', concealment: 'tusk', anchor: 'corner', selector: '[data-tour="player-card"]', clue: 'clue_player', hint: 'hint_player_card' },
  { id: 'queue', concealment: 'monsters', anchor: 'side', selector: '[data-tour="queue-list"]', clue: 'clue_queue', hint: 'hint_queue' },
  { id: 'queue_track', concealment: 'monsters', anchor: 'side', selector: '[data-tour="queue-panel-header"]', clue: 'clue_queue_track', hint: 'hint_queue_track' },
  { id: 'controls', concealment: 'ball', anchor: 'below', selector: '[data-tour="player-controls"]', clue: 'clue_controls', hint: 'hint_controls' },
  { id: 'appearance', concealment: 'ball', anchor: 'side', selector: '[data-setting-id="setting-appearance-theme"]', clue: 'clue_appearance', hint: 'hint_appearance' },
  { id: 'notifications', concealment: 'telegraph', anchor: 'side', selector: '[data-setting-id="setting-notify-ignored"]', clue: 'clue_notifications', hint: 'hint_notifications' },
  { id: 'motion', concealment: 'telegraph', anchor: 'side', selector: '[data-setting-id="setting-appearance-motion"]', clue: 'clue_motion', hint: 'hint_motion' },
  { id: 'sidebar', concealment: 'mandom', anchor: 'below', selector: '[data-setting-id="setting-interface"]', clue: 'clue_sidebar', hint: 'hint_sidebar' },
  { id: 'profile_menu', concealment: 'mandom', anchor: 'below', selector: '[data-setting-id="setting-widget-layout"]', clue: 'clue_profile_menu', hint: 'hint_profile_menu' },
  { id: 'backup', concealment: 'ticket', anchor: 'side', selector: '[data-setting-id="setting-data-backup"]', clue: 'clue_backup', hint: 'hint_backup' },
  { id: 'storage', concealment: 'ticket', anchor: 'side', selector: '[data-setting-id="setting-data-storage"]', clue: 'clue_storage', hint: 'hint_storage' },
  { id: 'order_input', concealment: 'spin', anchor: 'side', selector: '[data-tour="order-input"]', clue: 'clue_queue_order', hint: 'hint_order_input' },
  { id: 'search_input', concealment: 'spin', anchor: 'side', selector: '[data-tour="search-input"]', clue: 'clue_search_input', hint: 'hint_search_input' },
  { id: 'rules', concealment: 'love', anchor: 'side', selector: '[data-setting-id="setting-orders-intake"]', clue: 'clue_rules', hint: 'hint_rules' },
  { id: 'language', concealment: 'love', anchor: 'side', selector: '[data-setting-id="setting-appearance-language"]', clue: 'clue_language', hint: 'hint_language' },
] as const satisfies ReadonlyArray<{
  id: string; concealment: FrontierConcealment; anchor: FrontierAnchorSide;
  selector: string; clue: string; hint: string;
}>;

export type FrontierSlotId = (typeof FRONTIER_SLOTS)[number]['id'];
export const FRONTIER_SLOT_IDS = FRONTIER_SLOTS.map(({ id }) => id);

export const FRONTIER_RUN_MS = 900_000;
export const FRONTIER_CRITICAL_MS = 60_000;
export const FRONTIER_MEDALS = { gold: 300_000, silver: 480_000, bronze: 660_000 } as const;

/**
 * The clue of the part being sought gets simpler every twenty seconds since it became current
 * (race start, or the previous find):
 * clue1 poetic riddle, clue2 which page, clue3 which element, clue4 how to open it.
 */
export const FRONTIER_CLUE_STEP_MS = 20_000;
export const FRONTIER_CLUE_STAGES = ['clue1', 'clue2', 'clue3', 'clue4'] as const;
export type FrontierClueStage = (typeof FRONTIER_CLUE_STAGES)[number];
export type FrontierPage = 'settings' | 'player' | 'queue';

export const frontierClueStage = (sinceMs: number): FrontierClueStage =>
  FRONTIER_CLUE_STAGES[Math.min(FRONTIER_CLUE_STAGES.length - 1, Math.floor(Math.max(0, sinceMs) / FRONTIER_CLUE_STEP_MS))]!;
/** Milliseconds until the clue gets simpler again; 0 once the final instruction is shown. */
export const frontierClueSwitchInMs = (sinceMs: number): number =>
  frontierClueStage(sinceMs) === 'clue4' ? 0 : FRONTIER_CLUE_STEP_MS - (Math.max(0, sinceMs) % FRONTIER_CLUE_STEP_MS);

const PAGE_BY_SLOT: Readonly<Record<FrontierSlotId, FrontierPage>> = {
  developer: 'settings', version: 'settings', appearance: 'settings', notifications: 'settings', motion: 'settings',
  sidebar: 'settings', 'profile_menu': 'settings', backup: 'settings', storage: 'settings', rules: 'settings', language: 'settings',
  'player_cover': 'player', 'player_card': 'player', controls: 'player',
  queue: 'queue', 'queue_track': 'queue', 'order_input': 'queue', 'search_input': 'queue',
};
/** Translation key (inside `secret_quest.`) of a slot's clue at the given stage. */
export function frontierClueKey(slotId: FrontierSlotId, stage: FrontierClueStage): string {
  const slot = FRONTIER_SLOTS.find((item) => item.id === slotId)!;
  if (stage === 'clue1') { return slot.clue; }
  if (stage === 'clue2') { return `where_${PAGE_BY_SLOT[slotId]}`; }
  if (stage === 'clue3') { return `near_${slotId}`; }
  return slot.hint;
}

export function frontierMedal(elapsedMs: number): 'gold' | 'silver' | 'bronze' | 'none' {
  if (elapsedMs <= FRONTIER_MEDALS.gold) return 'gold';
  if (elapsedMs <= FRONTIER_MEDALS.silver) return 'silver';
  if (elapsedMs <= FRONTIER_MEDALS.bronze) return 'bronze';
  return 'none';
}
