import achievements from '@sharpichka/sdk/achievements';
import {
  FRONTIER_ACHIEVEMENT_DEFINITIONS, FRONTIER_ACHIEVEMENT_RULES, type FrontierRuleEvidence, type FrontierAchievementId,
} from '../src/frontier-achievements.js';
import { FRONTIER_RUN_MS, frontierMedal } from '../src/race-rules.js';

export const raceAchievements = achievements.catalog(FRONTIER_ACHIEVEMENT_DEFINITIONS);
export const raceRuleCatalog = achievements.createRuleCatalog<FrontierRuleEvidence, FrontierAchievementId>(
  FRONTIER_ACHIEVEMENT_DEFINITIONS,
  FRONTIER_ACHIEVEMENT_RULES,
);

/** In-memory demonstration of the read adapter for the real portable catalog.
 * This only projects local completed demo runs. No production identity or grants. */
export function localAchievementReader(readCompletedRaceTimes: () => readonly { elapsedMs: number; completedAt: number }[]) {
  return raceAchievements.read({
    async getState(id) {
      const completed = readCompletedRaceTimes()
        .filter(run => Number.isFinite(run.elapsedMs) && run.elapsedMs >= 0 && run.elapsedMs < FRONTIER_RUN_MS &&
          Number.isFinite(run.completedAt) && Number.isFinite(new Date(run.completedAt).getTime()))
        .sort((a, b) => a.completedAt - b.completedAt);
      let progress = 0;
      let unlockedAt: string | null = null;
      for (const run of completed) {
        const medal = frontierMedal(run.elapsedMs);
        const proposed = raceRuleCatalog.evaluateOne(id, { completed: true, tier: medal });
        if (proposed.unlocked && (unlockedAt === null || proposed.progress > progress)) {
          progress = proposed.progress;
          unlockedAt = new Date(run.completedAt).toISOString();
        }
      }
      return { progress, unlocked: unlockedAt !== null, unlockedAt };
    },
  });
}
