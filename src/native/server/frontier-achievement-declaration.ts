import {
  FRONTIER_ACHIEVEMENT_DEFINITIONS, frontierAchievementDefinition, FRONTIER_MEDAL_RANK,
  isFrontierAchievementTier, frontierAchievementTierFromRank, evaluateFrontierRule,
  type FrontierAchievementTier, type FrontierRuleEvaluator,
} from '../../frontier-achievements.js';
import { frontierCompletionKeys } from './frontier-collectible-rules.js';

/** Trusted first-party adapter metadata. Not admission or consent evidence;
 * never an alternative storage key, and never an executable grant. */
export const FRONTIER_ACHIEVEMENT_DECLARATION = Object.freeze({
  storageKey: 'frontier_race',
  definition: frontierAchievementDefinition('frontier-race'),
  definitions: FRONTIER_ACHIEVEMENT_DEFINITIONS,
  scopes: Object.freeze([
    'activity:launch:account',
    'achievements:definitions:read:activity',
    'achievements:definitions:create:activity',
    'achievements:progress:read:self',
    'achievements:progress:write:self',
    'achievements:unlock',
  ] as const),
  scopeJustifications: Object.freeze({
    'achievements:definitions:create:activity': 'Describe the existing Frontier race achievement in reviewed activity metadata; keep its original storage key.',
    'achievements:progress:write:self': 'Record only the authenticated racer’s strictly improved medal rank from a server-verified completed race.',
    'achievements:unlock': 'Mark the authenticated racer’s first server-verified complete race, including a finish without a medal.',
  }),
} as const);

export interface FrontierCompletionEvidence {
  status: unknown;
  medal: unknown;
  findingsCount: unknown;
  finishedAt: unknown;
}
export interface FrontierCompletionDecision {
  readonly global: Readonly<{
    storageKey: 'frontier_race';
    tier: FrontierAchievementTier;
    progress: number;
    unlocked: true;
    shouldUpgrade: boolean;
    notificationKey: string;
    notificationTitle: string;
    achievedAt: Date;
  }>;
  readonly collectibleKeys: readonly string[];
}
/**
 * Only the trusted host passes the completed race after its successful atomic
 * transition. The caller must enforce owner, deadline, reveal and discovery
 * authority before calling this pure helper. A proposal is not permission:
 * the host must compare-and-set the current row and notify only its winner.
 */
export function evaluateFrontierCompletion(
  evidence: FrontierCompletionEvidence,
  currentTier: unknown,
  evaluate: FrontierRuleEvaluator = evaluateFrontierRule,
): FrontierCompletionDecision | null {
  const { status, medal, findingsCount, finishedAt } = evidence;
  if (status !== 'completed' || findingsCount !== 9 || !isFrontierAchievementTier(medal) ||
      !(finishedAt instanceof Date) || !Number.isFinite(finishedAt.getTime()) ||
      (currentTier !== null && !isFrontierAchievementTier(currentTier))) return null;
  // A trusted host may supply the generic SDK's validated catalog evaluator.
  // Its proposal must still represent this exact server-verified medal tier.
  const proposal = evaluate('frontier-race', { completed: true, tier: medal });
  if (proposal.unlocked !== true || frontierAchievementTierFromRank(proposal.progress) !== medal) return null;
  const progress = proposal.progress;
  const collectibleKeys = frontierCompletionKeys(medal, evaluate);
  // A miswired catalog must fail closed instead of changing legacy entitlement.
  // Both projections are derived from the same pure rule map.
  const legacyKeys = frontierCompletionKeys(medal);
  if (collectibleKeys.length !== legacyKeys.length || collectibleKeys.some((key, index) => key !== legacyKeys[index])) return null;
  return Object.freeze({
    global: Object.freeze({
      storageKey: 'frontier_race',
      tier: medal,
      progress,
      unlocked: true,
      // First finish unlocks even when progress is zero. An equal/lower medal
      // does not change achievedAt/bestRunId or emit notification.
      shouldUpgrade: currentTier === null || progress > FRONTIER_MEDAL_RANK[currentTier],
      notificationKey: `frontier_race_${medal}`,
      notificationTitle: `Frontier · ${medal}`,
      achievedAt: new Date(finishedAt.getTime()),
    }),
    collectibleKeys: Object.freeze(collectibleKeys),
  });
}
