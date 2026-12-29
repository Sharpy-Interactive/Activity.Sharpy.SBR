import { sharpy } from '@sharpichka/sdk/achievements';

const firstRace = sharpy.achievements.newAchievement('first-race')
  .title({ en: 'First finish', ru: 'Первый финиш' })
  .description({ en: 'Complete one local race', ru: 'Завершите один локальный забег' })
  .counter(1).build();
const veteran = sharpy.achievements.newAchievement('three-races')
  .title({ en: 'Experienced racer', ru: 'Опытный гонщик' })
  .description({ en: 'Complete three local races', ru: 'Завершите три локальных забега' })
  .counter(3).build();

export const raceAchievements = sharpy.achievements.catalog([firstRace,veteran] as const);

/** In-memory demonstration of a host adapter. It has no production identity
 * or grants. In production, the approved host supplies authenticated state. */
export function localAchievementReader(readCompletedRaceTimes: () => readonly { elapsedMs: number; completedAt: number }[]) {
  return raceAchievements.read({
    async getState(id) {
      const completed = readCompletedRaceTimes();
      const target = raceAchievements.getDefinition(id).progress.target;
      const progress = Math.min(target, completed.length);
      const reached = completed[target - 1];
      return { progress, unlocked: reached !== undefined, unlockedAt: reached ? new Date(reached.completedAt).toISOString() : null };
    },
  });
}
