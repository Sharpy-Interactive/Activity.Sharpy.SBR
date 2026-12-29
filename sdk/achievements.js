import { boundedText, exact, isSlug, LOCALES, record, utcTime } from './core.js';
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
        (Object.hasOwn(item, 'icon') && !isSlug(item['icon'])) ||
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
        if (!isSlug(value))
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
function checkedProgress(value, rule, increment = false) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 ||
        (increment && value <= 0) || value > rule.target ||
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
    function connectHost(adapter) {
        const reader = read(adapter);
        async function setProgress(id, value, operationId) {
            const definition = getDefinition(id);
            if (typeof adapter.setProgress !== 'function')
                throw new AchievementCapabilityError('setProgress');
            return checkedState(await adapter.setProgress(id, checkedProgress(value, definition.progress), checkedOperationId(operationId)), definition.progress);
        }
        async function increment(id, amount, operationId) {
            const definition = getDefinition(id);
            if (typeof adapter.increment !== 'function')
                throw new AchievementCapabilityError('increment');
            return checkedState(await adapter.increment(id, checkedProgress(amount, definition.progress, true), checkedOperationId(operationId)), definition.progress);
        }
        async function unlock(id, operationId) {
            const definition = getDefinition(id);
            if (typeof adapter.unlock !== 'function')
                throw new AchievementCapabilityError('unlock');
            return checkedState(await adapter.unlock(id, checkedOperationId(operationId)), definition.progress);
        }
        return Object.freeze({ ...reader, setProgress, increment, unlock });
    }
    return Object.freeze({ getDefinition, list: () => list, read, connectHost });
}
export const achievements = Object.freeze({
    define: defineAchievement,
    newAchievement: (id) => new AchievementBuilder(id),
    catalog: createAchievementCatalog,
    localize: localizeAchievementText,
});
export const sharpy = Object.freeze({ achievements });
