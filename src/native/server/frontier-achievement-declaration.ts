/** Metadata for the trusted first-party SBR adapter. Not the example Worker,
 * not admission or consent evidence, and never an alternative storage key. */
export const FRONTIER_ACHIEVEMENT_DECLARATION = Object.freeze({
    storageKey: 'frontier_race',
    definition: Object.freeze({
        id: 'frontier-race',
        title: Object.freeze({ en: 'Frontier race', ru: 'Забег SBR', uk: 'Забіг SBR', be: 'Забег SBR' }),
        description: Object.freeze({ en: 'Complete a Frontier race.', ru: 'Завершить забег SBR.', uk: 'Завершити забіг SBR.', be: 'Завяршыць забег SBR.' }),
        // Existing medal rank: 0 none, 1 bronze, 2 silver, 3 gold.
        progress: Object.freeze({ kind: 'counter', target: 3 }),
    }),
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
