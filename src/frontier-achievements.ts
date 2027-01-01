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
export interface FrontierDefinition<Id extends FrontierAchievementId = FrontierAchievementId> {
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

/** TypeScript conditions corresponding exactly to the five JSON declarations.
 * The caller supplies verified completion evidence, never authority or an award. */
export interface FrontierRuleEvidence {
  readonly completed: boolean;
  readonly tier: FrontierAchievementTier | null;
}
export interface FrontierRuleProposal {
  readonly progress: number;
  readonly unlocked: boolean;
}
export type FrontierRuleEvaluator = (id: FrontierAchievementId, evidence: Readonly<FrontierRuleEvidence>) => FrontierRuleProposal;

const completionTier = (evidence: Readonly<FrontierRuleEvidence>): FrontierAchievementTier | null =>
  evidence.completed === true && isFrontierAchievementTier(evidence.tier) ? evidence.tier : null;
const medalRule = (expected: FrontierAchievementTier | null) => (evidence: Readonly<FrontierRuleEvidence>): FrontierRuleProposal => {
  const tier = completionTier(evidence);
  const unlocked = tier !== null && (expected === null || tier === expected);
  return { progress: unlocked ? 1 : 0, unlocked };
};
export const FRONTIER_ACHIEVEMENT_RULES = Object.freeze({
  'frontier-race': (evidence: Readonly<FrontierRuleEvidence>): FrontierRuleProposal => {
    const tier = completionTier(evidence);
    return { progress: tier === null ? 0 : FRONTIER_MEDAL_RANK[tier], unlocked: tier !== null };
  },
  'frontier-completed': medalRule(null),
  'frontier-bronze': medalRule('bronze'),
  'frontier-silver': medalRule('silver'),
  'frontier-gold': medalRule('gold'),
} satisfies Readonly<Record<FrontierAchievementId, (evidence: Readonly<FrontierRuleEvidence>) => FrontierRuleProposal>>);

/** Compatibility for hosts that vendor this pure source: exactly the same
 * condition functions as SDK createRuleCatalog, without a runtime npm import. */
export const evaluateFrontierRule: FrontierRuleEvaluator = (id, evidence) => FRONTIER_ACHIEVEMENT_RULES[id](evidence);

/** Finish always counts; a medal awards only that exact medal, not lower ones. */
export function frontierPortableAchievementIds(
  tier: FrontierAchievementTier, evaluate: FrontierRuleEvaluator = evaluateFrontierRule,
): readonly FrontierAchievementId[] {
  return (['frontier-completed', 'frontier-bronze', 'frontier-silver', 'frontier-gold'] as const)
    .filter(id => {
      const proposed = evaluate(id, { completed: true, tier });
      return proposed.unlocked === true && proposed.progress === 1;
    });
}
