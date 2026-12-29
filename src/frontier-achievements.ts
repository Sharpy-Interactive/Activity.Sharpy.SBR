import metadata from './frontier-achievements.json' with { type: 'json' };

/** Pure shared condition logic, never an entitlement or a grant. */
export const FRONTIER_MEDAL_RANK = Object.freeze({ none: 0, bronze: 1, silver: 2, gold: 3 } as const);
export type FrontierAchievementTier = keyof typeof FRONTIER_MEDAL_RANK;
export function isFrontierAchievementTier(value: unknown): value is FrontierAchievementTier {
  return typeof value === 'string' && Object.hasOwn(FRONTIER_MEDAL_RANK, value);
}
export function frontierAchievementTierFromRank(rank: unknown): FrontierAchievementTier | null {
  return rank === 0 ? 'none' : rank === 1 ? 'bronze' : rank === 2 ? 'silver' : rank === 3 ? 'gold' : null;
}

export type FrontierAchievementId = 'frontier-race' | 'frontier-completed' | 'frontier-bronze' | 'frontier-silver' | 'frontier-gold';
type FrontierText = Readonly<{ en: string; ru: string; uk: string; be: string }>;
interface FrontierDefinition<Id extends FrontierAchievementId = FrontierAchievementId> {
  readonly id: Id;
  readonly title: FrontierText;
  readonly description: FrontierText;
  readonly progress: Readonly<{ kind: 'counter'; target: number }>;
}
/** The editable declarations live in JSON. The artifact test compares exactly
 * with the reviewed manifest; SDK manifest/catalog validation checks shape. */
export const FRONTIER_ACHIEVEMENT_DEFINITIONS: readonly FrontierDefinition[] = Object.freeze(
  metadata.map(item => Object.freeze({
    id: item.id as FrontierAchievementId,
    title: Object.freeze(item.title),
    description: Object.freeze(item.description),
    progress: Object.freeze({ kind: item.progress.kind as 'counter', target: item.progress.target }),
  })),
);
export function frontierAchievementDefinition<Id extends FrontierAchievementId>(id: Id): FrontierDefinition<Id> {
  const definition = FRONTIER_ACHIEVEMENT_DEFINITIONS.find(item => item.id === id);
  if (!definition) throw new Error('frontier_achievement_definition_missing');
  return definition as FrontierDefinition<Id>;
}

/** Finish always counts; a medal awards only that exact medal, not lower ones. */
export function frontierPortableAchievementIds(tier: FrontierAchievementTier): readonly FrontierAchievementId[] {
  return tier === 'none' ? ['frontier-completed'] : ['frontier-completed', `frontier-${tier}`];
}
