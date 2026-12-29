import { ACTIVITY_SCOPES, SENSITIVE_ACTIVITY_SCOPES, effectiveActivityScopes, parseActivityScopes, parseActivityScopeJustifications } from './activity-scopes.js';
import { ACTIVITY_ACHIEVEMENT_LIMIT, defineActivityAchievement } from './achievements.js';
import { parseRuntimeNetwork } from './panel-wire.js';
import { SDK_VERSION, exact, isSlug, localeText, record, utcTime, LOCALES } from './core.js';
const ACTIVITY_MANIFEST_PATH = 'sharpy.activity.json';
export const ACTIVITY_ENTRYPOINT = 'dist/worker/activity.js';
export { ACTIVITY_ACHIEVEMENT_LIMIT } from './achievements.js';
export function parseActivityAchievements(input) {
    if (!Array.isArray(input) || input.length < 1 || input.length > ACTIVITY_ACHIEVEMENT_LIMIT)
        return null;
    const result = [];
    try {
        for (const raw of Array.from(input)) {
            const definition = defineActivityAchievement(raw);
            if (result.some(entry => entry.id === definition.id))
                return null;
            result.push(definition);
        }
    }
    catch {
        return null;
    }
    return Object.freeze(result);
}
/** Metadata import only; this does not authorize or load an executable. */
function parseMetadata(value) {
    if (value['sdkVersion'] !== SDK_VERSION || !isSlug(value['id']))
        return null;
    const name = localeText(value['name'], 100);
    const description = localeText(value['description'], 1000);
    const path = value['entrypoint'];
    if (!name || !description || typeof path !== 'string' || path.length > 240 ||
        !/^(?:[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(?:js|mjs)$/.test(path) ||
        /\s/.test(path) || path.split('/').length > 8)
        return null;
    function views(input, min) {
        if (!Array.isArray(input) || input.length < min || input.length > 32 ||
            !Array.from(input).every(isSlug) || new Set(input).size !== input.length)
            return null;
        return [...input];
    }
    const allowedViews = views(value['views'], 1);
    const immersiveViews = value['immersiveViews'] === undefined ? undefined : views(value['immersiveViews'], 0);
    if (!allowedViews || !allowedViews.includes('overview') || immersiveViews === null || immersiveViews?.some(view => !allowedViews.includes(view)))
        return null;
    const network = Object.hasOwn(value, 'network') ? parseRuntimeNetwork(value['network']) : undefined;
    if (network === null)
        return null;
    const raw = record(value['availability']);
    let availability;
    if (raw?.['kind'] === 'permanent' && exact(raw, ['kind']))
        availability = { kind: 'permanent' };
    else if (raw?.['kind'] === 'seasonal' && exact(raw, ['kind', 'startsAt', 'endsAt']) &&
        utcTime(raw['startsAt']) && utcTime(raw['endsAt']) && Date.parse(raw['startsAt']) < Date.parse(raw['endsAt'])) {
        availability = { kind: 'seasonal', startsAt: raw['startsAt'], endsAt: raw['endsAt'] };
    }
    else
        return null;
    return { id: value['id'], name, description, sdkVersion: SDK_VERSION,
        entrypoint: path, views: allowedViews, ...(immersiveViews ? { immersiveViews } : {}),
        availability, ...(network ? { network } : {}) };
}
const metadataKeys = ['schemaVersion', 'id', 'name', 'description', 'sdkVersion', 'entrypoint', 'views', 'availability'];
const optionalMetadataKeys = ['immersiveViews', 'network'];
function parseActivityManifest(input) {
    const value = record(input);
    if (!value || value['schemaVersion'] !== 2 ||
        !exact(value, [...metadataKeys, 'scopes'], [...optionalMetadataKeys, 'scopeJustifications', 'achievements']))
        return null;
    const metadata = parseMetadata(value);
    const scopes = parseActivityScopes(value['scopes']);
    if (!metadata || !scopes || Object.hasOwn(value, 'scopeJustifications') && value['scopeJustifications'] === undefined)
        return null;
    const justifications = parseActivityScopeJustifications(value['scopeJustifications'], scopes);
    if (!justifications)
        return null;
    const achievements = Object.hasOwn(value, 'achievements') ? parseActivityAchievements(value['achievements']) : undefined;
    if (achievements === null || (achievements && !scopes.includes('achievements:definitions:create:activity')))
        return null;
    return { schemaVersion: 2, ...metadata, scopes, ...(Object.hasOwn(value, 'scopeJustifications') ? { scopeJustifications: justifications } : {}),
        ...(achievements ? { achievements } : {}) };
}
/** Read-only metadata inspection. Host must verify previous review and exact
 * immutable record identity before calling; never use for new imports.
 * No conversion, no scopes, no renamed serialization or new authority. */
function readReviewedLegacyManifest(input) {
    const value = record(input);
    if (!value || value['schemaVersion'] !== 1 ||
        !exact(value, [...metadataKeys, 'requiresAccount'], optionalMetadataKeys) || typeof value['requiresAccount'] !== 'boolean')
        return null;
    const metadata = parseMetadata(value);
    return metadata ? { schemaVersion: 1, ...metadata, requiresAccount: value['requiresAccount'] } : null;
}
/** Pure availability calculation. Host policies and reserved IDs are separate. */
export function isActivityAvailable(manifest, account, now = Date.now()) {
    if (!effectiveActivityScopes(manifest.scopes, account ? 'account' : 'guest').length)
        return false;
    const availability = manifest.availability;
    return availability.kind === 'permanent' ||
        (Date.parse(availability.startsAt) <= now && now < Date.parse(availability.endsAt));
}
function copyNetwork(network) {
    return { images: [...network.images], media: [...network.media],
        http: network.http.map(item => ({ url: item.url, methods: [...item.methods] })) };
}
/** Immutable validated metadata. Creating an Activity never runs its entrypoint. */
export class Activity {
    #manifest;
    constructor(input) {
        const manifest = parseActivityManifest(input);
        if (!manifest)
            throw new Error('invalid_activity_manifest');
        this.#manifest = manifest;
        Object.freeze(this);
    }
    getId() { return this.#manifest.id; }
    getName(locale = 'en') { return this.#manifest.name[locale]; }
    getDescription(locale = 'en') { return this.#manifest.description[locale]; }
    getEntrypoint() { return this.#manifest.entrypoint; }
    getViews() { return [...this.#manifest.views]; }
    getImmersiveViews() { return [...(this.#manifest.immersiveViews ?? [])]; }
    getScopes() { return [...this.#manifest.scopes]; }
    getScopeJustifications() { return { ...this.#manifest.scopeJustifications }; }
    /** These definitions are frozen and only proposal metadata until reviewed. */
    getAchievements() { return [...(this.#manifest.achievements ?? [])]; }
    /** Declaration-derived upper bound only; reviewed grants are host policy. */
    getEffectiveScopes(mode) {
        return effectiveActivityScopes(this.#manifest.scopes, mode);
    }
    /** A defensive copy of the proposed allowlist; no network capability implied. */
    getNetwork() {
        const network = this.#manifest.network;
        return network ? copyNetwork(network) : { images: [], media: [], http: [] };
    }
    getAvailability() { return { ...this.#manifest.availability }; }
    isAvailable(account, now = Date.now()) {
        return isActivityAvailable(this.#manifest, account, now);
    }
    /** Exact v2 wire schema. Return a fresh copy; no class instance crosses the network. */
    toJSON() {
        const value = this.#manifest;
        return {
            ...value,
            name: { ...value.name }, description: { ...value.description },
            views: [...value.views], ...(value.immersiveViews ? { immersiveViews: [...value.immersiveViews] } : {}),
            scopes: [...value.scopes], ...(value.scopeJustifications ? { scopeJustifications: { ...value.scopeJustifications } } : {}),
            ...(value.achievements ? { achievements: value.achievements.map(definition => ({
                    ...definition, title: typeof definition.title === 'string' ? definition.title : { ...definition.title },
                    description: typeof definition.description === 'string' ? definition.description : { ...definition.description },
                    progress: { ...definition.progress },
                })) } : {}),
            availability: { ...value.availability }, ...(value.network ? { network: copyNetwork(value.network) } : {}),
        };
    }
}
function dateOnWire(input) {
    // Reject lookalikes, proxies, subclasses and overridden instance methods.
    if (!(input instanceof Date) || Object.getPrototypeOf(input) !== Date.prototype || Reflect.ownKeys(input).length) {
        throw new TypeError('invalid_activity_date');
    }
    const time = Date.prototype.getTime.call(input);
    if (!Number.isFinite(time))
        throw new TypeError('invalid_activity_date');
    const iso = Date.prototype.toISOString.call(new Date(time));
    // Existing manifest schema accepts 4-digit years, not extended ISO years.
    if (!utcTime(iso))
        throw new RangeError('invalid_activity_date');
    return iso;
}
/** Pure local compilation of four explicitly imported resource files. No
 * filesystem access, dynamic imports, network, code execution or new scopes. */
export function defineActivity(definition) {
    const input = record(definition);
    if (!input || !exact(input, ['id', 'locales', 'views', 'scopes', 'availability'], ['immersiveViews', 'scopeJustifications', 'network', 'achievements']))
        throw new TypeError('invalid_activity_definition');
    const availability = record(input['availability']);
    if (!availability)
        throw new TypeError('invalid_activity_date');
    let wireAvailability;
    if (availability['kind'] === 'permanent' && exact(availability, ['kind']))
        wireAvailability = { kind: 'permanent' };
    else if (availability['kind'] === 'seasonal' && exact(availability, ['kind', 'startsAt', 'endsAt'])) {
        wireAvailability = { kind: 'seasonal', startsAt: dateOnWire(availability['startsAt']), endsAt: dateOnWire(availability['endsAt']) };
    }
    else
        throw new TypeError('invalid_activity_date');
    const resourceMap = record(input['locales']);
    if (!resourceMap || !exact(resourceMap, LOCALES))
        throw new TypeError('invalid_activity_locales');
    const declared = Object.hasOwn(input, 'achievements');
    const configs = input['achievements'];
    const achievementConfigs = [];
    if (declared) {
        if (!Array.isArray(configs) || configs.length < 1 || configs.length > ACTIVITY_ACHIEVEMENT_LIMIT ||
            Object.getPrototypeOf(configs) !== Array.prototype || Reflect.ownKeys(configs).length !== configs.length + 1) {
            throw new TypeError('invalid_activity_achievements');
        }
        for (let index = 0; index < configs.length; index++) {
            const descriptor = Object.getOwnPropertyDescriptor(configs, String(index));
            const config = descriptor && descriptor.enumerable && 'value' in descriptor ? record(descriptor.value) : null;
            if (!config || !exact(config, ['id', 'progress'], ['icon', 'hidden']) || !isSlug(config['id']) ||
                achievementConfigs.some(value => value['id'] === config['id']))
                throw new TypeError('invalid_activity_achievements');
            achievementConfigs.push(config);
        }
    }
    const ids = achievementConfigs.map(config => config['id']);
    const names = {}, descriptions = {};
    const achievementNames = new Map(ids.map(id => [id, {}]));
    const achievementDescriptions = new Map(ids.map(id => [id, {}]));
    for (const locale of LOCALES) {
        const resource = record(resourceMap[locale]);
        if (!resource || !exact(resource, ['locale', 'name', 'description'], declared ? ['achievements'] : []) || resource['locale'] !== locale ||
            typeof resource['name'] !== 'string' || typeof resource['description'] !== 'string') {
            throw new TypeError('invalid_activity_locales');
        }
        names[locale] = resource['name'];
        descriptions[locale] = resource['description'];
        if (declared) {
            const translations = record(resource['achievements']);
            if (!translations || !exact(translations, ids))
                throw new TypeError('invalid_activity_achievement_locales');
            for (const id of ids) {
                const value = record(translations[id]);
                if (!value || !exact(value, ['title', 'description']) ||
                    typeof value['title'] !== 'string' || typeof value['description'] !== 'string') {
                    throw new TypeError('invalid_activity_achievement_locales');
                }
                achievementNames.get(id)[locale] = value['title'];
                achievementDescriptions.get(id)[locale] = value['description'];
            }
        }
    }
    // Existing wire parser remains authoritative for scope justifications,
    // network policy, locale limits, achievement icons/targets and time ordering.
    const { locales: _locales, availability: _availability, achievements: _achievements, ...metadata } = input;
    return new Activity({
        ...metadata, schemaVersion: 2, sdkVersion: SDK_VERSION, entrypoint: ACTIVITY_ENTRYPOINT, availability: wireAvailability,
        name: names, description: descriptions,
        ...(declared ? { achievements: achievementConfigs.map(config => ({
                ...config, title: achievementNames.get(config['id']), description: achievementDescriptions.get(config['id']),
            })) } : {}),
    });
}
/** Google Apps-style service object, metadata only, not host privileges. */
export class ActivitiesService {
    scopes = ACTIVITY_SCOPES;
    sensitiveScopes = SENSITIVE_ACTIVITY_SCOPES;
    getEffectiveScopes = effectiveActivityScopes;
    isAvailable = isActivityAvailable;
    getManifestPath() { return ACTIVITY_MANIFEST_PATH; }
    openManifest(input) { return new Activity(input); }
    tryOpenManifest(input) {
        try {
            return this.openManifest(input);
        }
        catch {
            return null;
        }
    }
    /** The trusted host must ensure this is an already-reviewed immutable v1 record. */
    readReviewedLegacyManifest = readReviewedLegacyManifest;
    define = defineActivity;
}
export default Object.freeze(new ActivitiesService());
export { ACTIVITY_SCOPES, ACTIVITY_LAUNCH_SCOPES, ACHIEVEMENT_SCOPES, SENSITIVE_ACTIVITY_SCOPES, effectiveActivityScopes, parseActivityScopes, parseActivityScopeJustifications } from './activity-scopes.js';
export { isActivityAchievementIcon } from './achievements.js';
