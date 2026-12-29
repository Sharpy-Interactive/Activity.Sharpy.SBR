import achievements from '@sharpichka/sdk/achievements';
import { FRONTIER_ACHIEVEMENT_DEFINITIONS, FRONTIER_MEDAL_RANK, frontierPortableAchievementIds, } from '../src/frontier-achievements.js';
import { FRONTIER_RUN_MS, frontierMedal } from '../src/race-rules.js';
export const raceAchievements = achievements.catalog(FRONTIER_ACHIEVEMENT_DEFINITIONS);
/** In-memory demonstration of the read adapter for the real portable catalog.
 * This only projects local completed demo runs. No production identity or grants. */
export function localAchievementReader(readCompletedRaceTimes) {
    return raceAchievements.read({
        async getState(id) {
            const completed = readCompletedRaceTimes()
                .filter(run => Number.isFinite(run.elapsedMs) && run.elapsedMs >= 0 && run.elapsedMs < FRONTIER_RUN_MS &&
                Number.isFinite(run.completedAt) && Number.isFinite(new Date(run.completedAt).getTime()))
                .sort((a, b) => a.completedAt - b.completedAt);
            let progress = 0;
            let unlockedAt = null;
            for (const run of completed) {
                const medal = frontierMedal(run.elapsedMs);
                const reached = id === 'frontier-race' ? FRONTIER_MEDAL_RANK[medal] : frontierPortableAchievementIds(medal).includes(id) ? 1 : 0;
                const unlock = id === 'frontier-race' || reached > 0;
                if (unlock && (unlockedAt === null || reached > progress)) {
                    progress = reached;
                    unlockedAt = new Date(run.completedAt).toISOString();
                }
            }
            return { progress, unlocked: unlockedAt !== null, unlockedAt };
        },
    });
}
