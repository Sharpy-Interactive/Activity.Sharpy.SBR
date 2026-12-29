import { frontierAchievementDefinition, frontierPortableAchievementIds, isFrontierAchievementTier, type FrontierRuleEvaluator } from '../../frontier-achievements.js';

export const FRONTIER_EVENT_KEY = 'steel_ball_run';
export const FRONTIER_EVENT_TITLE = 'Steel Ball Run';
export const FRONTIER_EVENT_DESCRIPTION = 'Гонка за девятью частями реликвии.';

const EVENT_KEYS = Object.freeze({
  'frontier-completed': 'frontier_completed',
  'frontier-bronze': 'frontier_bronze',
  'frontier-silver': 'frontier_silver',
  'frontier-gold': 'frontier_gold',
} as const);
/** Existing legacy achievement collectibles, with their original Russian
 * catalog strings. Generic SDK metadata uses portable IDs and locale data. */
export const FRONTIER_REWARDS = Object.entries(EVENT_KEYS).map(([id, key]) => {
  const { title, description } = frontierAchievementDefinition(id as keyof typeof EVENT_KEYS);
  return [key, title.ru, description.ru] as const;
});
export const FRONTIER_RELICS = [
  ['heart', 'Сердце'], ['left_arm', 'Левая рука'], ['right_arm', 'Правая рука'],
  ['eyes', 'Глаза'], ['ears', 'Уши'], ['spine', 'Позвоночник'],
  ['ribcage', 'Грудная клетка'], ['legs', 'Ноги'], ['head', 'Голова'],
] as const;
export function frontierRelicKey(part:string):string|null {
  return FRONTIER_RELICS.some(([key])=>key===part)?'frontier_relic_'+part:null;
}
export function frontierCompletionKeys(medal:string, evaluate?: FrontierRuleEvaluator):string[] {
  // Legacy reconciliation of a completed row grants completion even if its old
  // medal was absent/invalid; it never grants an invalid medal.
  return frontierPortableAchievementIds(isFrontierAchievementTier(medal) ? medal : 'none', evaluate)
    .filter((id): id is keyof typeof EVENT_KEYS => Object.hasOwn(EVENT_KEYS, id))
    .map(id => EVENT_KEYS[id]);
}
