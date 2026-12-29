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
const completionTier = (evidence) => evidence.completed === true && isFrontierAchievementTier(evidence.tier) ? evidence.tier : null;
const medalRule = (expected) => (evidence) => {
    const tier = completionTier(evidence);
    const unlocked = tier !== null && (expected === null || tier === expected);
    return { progress: unlocked ? 1 : 0, unlocked };
};
export const FRONTIER_ACHIEVEMENT_RULES = Object.freeze({
    'frontier-race': (evidence) => {
        const tier = completionTier(evidence);
        return { progress: tier === null ? 0 : FRONTIER_MEDAL_RANK[tier], unlocked: tier !== null };
    },
    'frontier-completed': medalRule(null),
    'frontier-bronze': medalRule('bronze'),
    'frontier-silver': medalRule('silver'),
    'frontier-gold': medalRule('gold'),
});
/** Compatibility for hosts that vendor this pure source: exactly the same
 * condition functions as SDK createRuleCatalog, without a runtime npm import. */
export const evaluateFrontierRule = (id, evidence) => FRONTIER_ACHIEVEMENT_RULES[id](evidence);
/** Finish always counts; a medal awards only that exact medal, not lower ones. */
export function frontierPortableAchievementIds(tier, evaluate = evaluateFrontierRule) {
    return ['frontier-completed', 'frontier-bronze', 'frontier-silver', 'frontier-gold']
        .filter(id => {
        const proposed = evaluate(id, { completed: true, tier });
        return proposed.unlocked === true && proposed.progress === 1;
    });
}
