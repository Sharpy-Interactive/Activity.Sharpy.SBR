import metadata from './frontier-achievements.json' with { type: 'json' };
/** Pure shared condition logic, never an entitlement or a grant. */
export const FRONTIER_MEDAL_RANK = Object.freeze({ none: 0, bronze: 1, silver: 2, gold: 3 });
export function isFrontierAchievementTier(value) {
    return typeof value === 'string' && Object.hasOwn(FRONTIER_MEDAL_RANK, value);
}
export function frontierAchievementTierFromRank(rank) {
    return rank === 0 ? 'none' : rank === 1 ? 'bronze' : rank === 2 ? 'silver' : rank === 3 ? 'gold' : null;
}
/** The editable declarations live in JSON. The artifact test compares exactly
 * with the reviewed manifest; SDK manifest/catalog validation checks shape. */
export const FRONTIER_ACHIEVEMENT_DEFINITIONS = Object.freeze(metadata.map(item => Object.freeze({
    id: item.id,
    title: Object.freeze(item.title),
    description: Object.freeze(item.description),
    progress: Object.freeze({ kind: item.progress.kind, target: item.progress.target }),
})));
export function frontierAchievementDefinition(id) {
    const definition = FRONTIER_ACHIEVEMENT_DEFINITIONS.find(item => item.id === id);
    if (!definition)
        throw new Error('frontier_achievement_definition_missing');
    return definition;
}
/** Finish always counts; a medal awards only that exact medal, not lower ones. */
export function frontierPortableAchievementIds(tier) {
    return tier === 'none' ? ['frontier-completed'] : ['frontier-completed', `frontier-${tier}`];
}
