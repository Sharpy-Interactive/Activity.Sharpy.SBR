import { ACHIEVEMENT_SCOPES, isAchievementScope } from './activity-scopes.js';
import { boundedText, exact, isSlug, LOCALES, record, utcTime } from './core.js';
/** Inert relative image asset names from a reviewed package, not arbitrary URLs. */
export function isActivityAchievementIcon(input) {
    return typeof input === 'string' && input.length <= 240 && input.split('/').length <= 8 &&
        /^(?:[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(?:png|jpe?g|webp)$/i.test(input) &&
        !/\s/.test(input);
}
export class AchievementCapabilityError extends Error {
    capability;
    constructor(capability) {
        super('achievement_capability_unavailable');
        this.capability = capability;
        this.name = 'AchievementCapabilityError';
    }
}
function text(value, maximum) {
    const valid = (item) => boundedText(item, maximum, 1) && item.trim().length > 0 && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(item);
    if (valid(value))
        return value.trim();
    const localized = record(value);
    if (!localized || !exact(localized, ['en'], LOCALES.filter(locale => locale !== 'en')) ||
        !Object.values(localized).every(valid))
        throw new TypeError('invalid_achievement_text');
    const result = { en: localized['en'].trim() };
    for (const locale of LOCALES) {
        if (locale !== 'en' && valid(localized[locale]))
            result[locale] = localized[locale].trim();
    }
    return Object.freeze(result);
}
export function localizeAchievementText(value, locale) {
    return typeof value === 'string' ? value : value[locale] ?? value.en;
}
function progressDefinition(value) {
    const item = record(value);
    if (!item || !exact(item, ['kind', 'target']))
        throw new TypeError('invalid_achievement_progress');
    const kind = item['kind'];
    const target = item['target'];
    if ((kind !== 'counter' && kind !== 'threshold') || typeof target !== 'number' ||
        !Number.isFinite(target) || target <= 0 || target > Number.MAX_SAFE_INTEGER ||
        (kind === 'counter' && !Number.isSafeInteger(target)))
        throw new RangeError('invalid_achievement_target');
    return Object.freeze({ kind, target });
}
export function defineAchievement(definition) {
    const item = record(definition);
    if (!item || !exact(item, ['id', 'title', 'description', 'progress'], ['icon', 'hidden']) || !isSlug(item['id']) ||
        (Object.hasOwn(item, 'icon') && !isSlug(item['icon']) && !isActivityAchievementIcon(item['icon'])) ||
        (Object.hasOwn(item, 'hidden') && typeof item['hidden'] !== 'boolean'))
        throw new TypeError('invalid_achievement_definition');
    return Object.freeze({
        id: definition.id,
        title: text(item['title'], 120),
        description: text(item['description'], 1000),
        progress: progressDefinition(item['progress']),
        ...(definition.icon !== undefined ? { icon: definition.icon } : {}),
        ...(definition.hidden !== undefined ? { hidden: definition.hidden } : {}),
    });
}
export function defineActivityAchievement(definition) {
    const validated = defineAchievement(definition);
    const canonicalText = (value) => typeof value === 'string'
        ? value === value.trim() : Object.values(value).every(item => item === item.trim());
    if (!canonicalText(definition.title) || !canonicalText(definition.description))
        throw new TypeError('invalid_achievement_text');
    if (validated.icon !== undefined && !isActivityAchievementIcon(validated.icon))
        throw new TypeError('invalid_activity_achievement_icon');
    return validated;
}
export class AchievementBuilder {
    id;
    name;
    details;
    rule;
    asset;
    concealed;
    constructor(id) {
        this.id = id;
        if (!isSlug(id))
            throw new TypeError('invalid_achievement_id');
    }
    title(value) { this.name = text(value, 120); return this; }
    description(value) { this.details = text(value, 1000); return this; }
    counter(target) { this.rule = progressDefinition({ kind: 'counter', target }); return this; }
    threshold(target) { this.rule = progressDefinition({ kind: 'threshold', target }); return this; }
    icon(value) {
        if (!isSlug(value) && !isActivityAchievementIcon(value))
            throw new TypeError('invalid_achievement_icon');
        this.asset = value;
        return this;
    }
    hidden(value = true) { this.concealed = value; return this; }
    build() {
        if (this.name === undefined || this.details === undefined || this.rule === undefined)
            throw new TypeError('incomplete_achievement_definition');
        return defineAchievement({ id: this.id, title: this.name, description: this.details, progress: this.rule,
            ...(this.asset === undefined ? {} : { icon: this.asset }),
            ...(this.concealed === undefined ? {} : { hidden: this.concealed }),
        });
    }
}
function checkedProgress(value, rule) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 ||
        value > rule.target ||
        (rule.kind === 'counter' && !Number.isSafeInteger(value)))
        throw new RangeError('invalid_achievement_progress');
    return value;
}
function checkedState(value, rule) {
    const data = record(value);
    if (!data || !exact(data, ['progress', 'unlocked', 'unlockedAt']) || typeof data['unlocked'] !== 'boolean' ||
        (data['unlocked'] ? !utcTime(data['unlockedAt']) : data['unlockedAt'] !== null))
        throw new TypeError('invalid_achievement_state');
    return Object.freeze({ progress: checkedProgress(data['progress'], rule), unlocked: data['unlocked'],
        unlockedAt: data['unlockedAt'] });
}
function checkedOperationId(value) {
    if (typeof value !== 'string' || value.length < 1 || value.length > 128 ||
        !/^[a-zA-Z0-9._:-]+$/.test(value))
        throw new TypeError('invalid_achievement_operation_id');
    return value;
}
export function createAchievementCatalog(definitions) {
    if (!Array.isArray(definitions) || definitions.length > 10000)
        throw new RangeError('invalid_achievement_catalog');
    const entries = new Map();
    for (const item of definitions) {
        const definition = defineAchievement(item);
        if (entries.has(definition.id))
            throw new TypeError('duplicate_achievement_id');
        entries.set(definition.id, definition);
    }
    const list = Object.freeze([...entries.values()]);
    function getDefinition(id) {
        const definition = entries.get(id);
        if (!definition)
            throw new RangeError('unknown_achievement_id');
        return definition;
    }
    function read(adapter) {
        if (typeof adapter?.getState !== 'function')
            throw new TypeError('achievement_read_adapter_required');
        async function getAchievement(id) {
            const definition = getDefinition(id);
            const state = checkedState(await adapter.getState(id), definition.progress);
            return Object.freeze({ definition, state });
        }
        return Object.freeze({
            getAchievement,
            async getProgress(id) { return (await getAchievement(id)).state.progress; },
            async isUnlocked(id) { return (await getAchievement(id)).state.unlocked; },
        });
    }
    return Object.freeze({ getDefinition, list: () => list, read });
}
export const ACTIVITY_ACHIEVEMENT_LIMIT = 100;
/** Bind reviewed declarative definitions to local implementation functions.
 * No generated-only metadata requirement or repository code execution in API.
 * Purity and evidence validity are the reviewed caller's responsibilities. */
export function createRuleCatalog(metadata, rules) {
    if (!Array.isArray(metadata) || metadata.length < 1 || metadata.length > ACTIVITY_ACHIEVEMENT_LIMIT) {
        throw new RangeError('invalid_activity_achievement_catalog');
    }
    const entries = new Map();
    const ruleMap = record(rules);
    if (!ruleMap)
        throw new TypeError('invalid_achievement_rules');
    const definitions = Object.freeze(Array.from(metadata).map(item => defineActivityAchievement(item)));
    const ids = definitions.map(definition => definition.id);
    if (new Set(ids).size !== ids.length)
        throw new TypeError('duplicate_achievement_id');
    if (!exact(ruleMap, ids) || !Object.values(ruleMap).every(value => typeof value === 'function')) {
        throw new TypeError('invalid_achievement_rules');
    }
    for (const definition of definitions) {
        entries.set(definition.id, Object.freeze({ definition, calculate: rules[definition.id] }));
    }
    function evaluateOne(id, evidence) {
        const entry = entries.get(id);
        if (!entry)
            throw new RangeError('unknown_achievement_id');
        const calculate = entry.calculate;
        const proposed = calculate(evidence);
        const explicit = typeof proposed === 'object' && proposed !== null ? record(proposed) : null;
        if (typeof proposed === 'object' &&
            (!explicit || !exact(explicit, ['progress', 'unlocked']) || typeof explicit['unlocked'] !== 'boolean')) {
            throw new TypeError('invalid_achievement_condition_result');
        }
        const progress = checkedProgress(explicit ? explicit['progress'] :
            proposed === true ? entry.definition.progress.target : proposed === false ? 0 : proposed, entry.definition.progress);
        const completed = progress === entry.definition.progress.target;
        return Object.freeze({ id, progress, completed, unlocked: explicit ? explicit['unlocked'] : completed });
    }
    return Object.freeze({
        listDefinitions: () => definitions,
        evaluateOne,
        evaluate: (evidence) => Object.freeze(definitions.map(({ id }) => evaluateOne(id, evidence))),
    });
}
function checkedId(value) {
    if (!isSlug(value))
        throw new TypeError('invalid_achievement_id');
    return value;
}
function checkedRevision(value) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
        throw new RangeError('invalid_achievement_revision');
    return value;
}
function checkedReference(value) {
    if (typeof value !== 'string' || value.length < 1 || value.length > 512 || !/^[a-zA-Z0-9._:-]+$/.test(value)) {
        throw new TypeError('invalid_achievement_reference');
    }
    return value;
}
function checkedSubject(value) {
    const subject = record(value);
    if (subject?.['kind'] === 'self' && exact(subject, ['kind']))
        return Object.freeze({ kind: 'self' });
    if (subject?.['kind'] === 'authorized' && exact(subject, ['kind', 'reference'])) {
        return Object.freeze({ kind: 'authorized', reference: checkedReference(subject['reference']) });
    }
    throw new TypeError('invalid_achievement_subject');
}
function checkedEvidence(value) {
    const evidence = record(value);
    if (!evidence || !exact(evidence, ['receipt']))
        throw new TypeError('invalid_achievement_evidence');
    return Object.freeze({ receipt: checkedReference(evidence['receipt']) });
}
function checkedScopedDefinition(value, id) {
    const item = record(value);
    if (!item || !exact(item, ['definition', 'revision'])) {
        throw new TypeError('invalid_achievement_definition_state');
    }
    const definition = defineActivityAchievement(item['definition']);
    if (id !== undefined && definition.id !== id)
        throw new TypeError('invalid_achievement_definition_id');
    return Object.freeze({ definition, revision: checkedRevision(item['revision']) });
}
function checkedScopedProgress(value, increment = false) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER ||
        (increment && value <= 0))
        throw new RangeError('invalid_achievement_progress');
    return value;
}
function checkedScopedState(value) {
    // Host enforces the stored definition's counter/threshold rule and target.
    // Never return definition metadata or arbitrary identity fields through a progress API.
    const item = record(value);
    if (!item || !exact(item, ['progress', 'unlocked', 'unlockedAt']) || typeof item['unlocked'] !== 'boolean' ||
        (item['unlocked'] ? !utcTime(item['unlockedAt']) : item['unlockedAt'] !== null))
        throw new TypeError('invalid_achievement_state');
    return Object.freeze({ progress: checkedScopedProgress(item['progress']), unlocked: item['unlocked'], unlockedAt: item['unlockedAt'] });
}
/** Server-facing client. Binding an adapter does not authorize or persist
 * anything. Imported workers must never receive this trusted adapter.
 * Every write is idempotent by operationId. Updated metadata comes only
 * from new reviewed repository versions, resolved by the host using the
 * stable activity namespace and definition ID. No edit/archive/delete RPC. */
export function connectScopedAchievementHost(adapter) {
    if (typeof adapter?.effectiveScopes !== 'function')
        throw new TypeError('achievement_scoped_adapter_required');
    function authorize(scope) {
        const scopes = adapter.effectiveScopes();
        if (!Array.isArray(scopes) || !Array.from(scopes).every(isAchievementScope) ||
            new Set(scopes).size !== scopes.length || !scopes.includes(scope))
            throw new AchievementCapabilityError(scope);
    }
    function missing(scope) { throw new AchievementCapabilityError(scope); }
    function progressScope(subject, write) {
        return write ? subject.kind === 'self' ? 'achievements:progress:write:self' : 'achievements:progress:write:authorized'
            : subject.kind === 'self' ? 'achievements:progress:read:self' : 'achievements:progress:read:authorized';
    }
    async function getDefinition(id) {
        const scope = 'achievements:definitions:read:activity';
        authorize(scope);
        const checked = checkedId(id);
        return checkedScopedDefinition(await (adapter.getDefinition ? adapter.getDefinition(checked) : missing(scope)), checked);
    }
    async function listDefinitions(limit = 50, cursor = null) {
        const scope = 'achievements:definitions:read:activity';
        authorize(scope);
        if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
            throw new RangeError('invalid_achievement_limit');
        const page = record(await (adapter.listDefinitions ? adapter.listDefinitions(limit, cursor === null ? null : checkedReference(cursor)) : missing(scope)));
        if (!page || !exact(page, ['items', 'nextCursor']) || !Array.isArray(page['items']) || page['items'].length > limit) {
            throw new TypeError('invalid_achievement_page');
        }
        const items = Array.from(page['items']).map(item => checkedScopedDefinition(item));
        if (new Set(items.map(item => item.definition.id)).size !== items.length)
            throw new TypeError('duplicate_achievement_id');
        return Object.freeze({ items: Object.freeze(items), nextCursor: page['nextCursor'] === null ? null : checkedReference(page['nextCursor']) });
    }
    async function createDefinition(definition, operationId) {
        const scope = 'achievements:definitions:create:activity';
        authorize(scope);
        const checked = defineActivityAchievement(definition);
        return checkedScopedDefinition(await (adapter.createDefinition ? adapter.createDefinition(checked, checkedOperationId(operationId)) : missing(scope)), checked.id);
    }
    async function getState(id, subject = { kind: 'self' }) {
        const target = checkedSubject(subject), scope = progressScope(target, false);
        authorize(scope);
        return checkedScopedState(await (adapter.getState ? adapter.getState(checkedId(id), target) : missing(scope)));
    }
    async function setProgress(id, subject, value, operationId) {
        const target = checkedSubject(subject), scope = progressScope(target, true);
        authorize(scope);
        return checkedScopedState(await (adapter.setProgress ? adapter.setProgress(checkedId(id), target, checkedScopedProgress(value), checkedOperationId(operationId)) : missing(scope)));
    }
    async function increment(id, subject, amount, operationId) {
        const target = checkedSubject(subject), scope = progressScope(target, true);
        authorize(scope);
        return checkedScopedState(await (adapter.increment ? adapter.increment(checkedId(id), target, checkedScopedProgress(amount, true), checkedOperationId(operationId)) : missing(scope)));
    }
    async function changeAward(scope, method, id, subject, evidence, operationId) {
        const target = checkedSubject(subject);
        authorize(scope);
        // Award authority does not imply access to another person's progress.
        if (target.kind === 'authorized')
            authorize('achievements:progress:write:authorized');
        const action = adapter[method];
        if (!action)
            return missing(scope);
        const state = checkedScopedState(await action.call(adapter, checkedId(id), target, checkedEvidence(evidence), checkedOperationId(operationId)));
        if (state.unlocked !== (method !== 'revoke'))
            throw new TypeError('invalid_achievement_award_result');
        return state;
    }
    return Object.freeze({ getDefinition, listDefinitions, createDefinition, getState,
        setProgress, increment,
        unlock: (id, subject, evidence, operationId) => changeAward('achievements:unlock', 'unlock', id, subject, evidence, operationId),
        grant: (id, subject, evidence, operationId) => changeAward('achievements:grant', 'grant', id, subject, evidence, operationId),
        revoke: (id, subject, evidence, operationId) => changeAward('achievements:revoke', 'revoke', id, subject, evidence, operationId),
    });
}
const achievements = Object.freeze({
    define: defineAchievement,
    newAchievement: (id) => new AchievementBuilder(id),
    catalog: createAchievementCatalog,
    createRuleCatalog,
    localize: localizeAchievementText,
    scopes: ACHIEVEMENT_SCOPES,
    connectHost: connectScopedAchievementHost,
});
export { ACHIEVEMENT_SCOPES } from './activity-scopes.js';
export default achievements;
