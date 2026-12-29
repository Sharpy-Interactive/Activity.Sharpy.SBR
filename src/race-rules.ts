/** Shared display timing and clue progression. The host owns the authoritative
 * race start, deadline, discoveries, standings and grants. */
export const FRONTIER_RUN_MS = 900_000;
export const FRONTIER_CRITICAL_MS = 60_000;
export const FRONTIER_CLUE_STEP_MS = 20_000;
export const FRONTIER_CLUE_STAGES = ['clue1', 'clue2', 'clue3', 'clue4'] as const;
export type FrontierClueStage = (typeof FRONTIER_CLUE_STAGES)[number];

export const frontierClueStage = (sinceMs: number): FrontierClueStage =>
  FRONTIER_CLUE_STAGES[Math.min(FRONTIER_CLUE_STAGES.length - 1, Math.floor(Math.max(0, sinceMs) / FRONTIER_CLUE_STEP_MS))]!;
/** Milliseconds until the clue gets simpler again; 0 once the final instruction is shown. */
export const frontierClueSwitchInMs = (sinceMs: number): number =>
  frontierClueStage(sinceMs) === 'clue4' ? 0 : FRONTIER_CLUE_STEP_MS - (Math.max(0, sinceMs) % FRONTIER_CLUE_STEP_MS);

export const FRONTIER_MEDALS = { gold: 300_000, silver: 480_000, bronze: 660_000 } as const;
export function frontierMedal(elapsedMs: number): 'gold' | 'silver' | 'bronze' | 'none' {
  if (elapsedMs <= FRONTIER_MEDALS.gold) return 'gold';
  if (elapsedMs <= FRONTIER_MEDALS.silver) return 'silver';
  if (elapsedMs <= FRONTIER_MEDALS.bronze) return 'bronze';
  return 'none';
}
