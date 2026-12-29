import { ACTIVITY_SCOPES, SENSITIVE_ACTIVITY_SCOPES, effectiveActivityScopes, parseActivityScopes, parseActivityScopeJustifications } from './activity-scopes.js';
import { defineActivityAchievement } from './achievements.js';
import { activityWorker } from './activity-worker.js';
import { parseRuntimeNetwork } from './panel-wire.js';
import { SDK_VERSION, exact, isSlug, localeText, record, utcTime } from './core.js';
const ACTIVITY_MANIFEST_PATH = 'sharpy.activity.json';
export const ACTIVITY_ACHIEVEMENT_LIMIT = 100;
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
/** Fluent local manifest builder. All inputs are validated by Activity at build(). */
export class ActivityBuilder {
    #manifest;
    constructor(id) {
        this.#manifest = {
            schemaVersion: 2, sdkVersion: SDK_VERSION, id, views: ['overview'],
            scopes: ['activity:launch:account'], availability: { kind: 'permanent' },
        };
    }
    setName(name) { this.#manifest.name = { ...name }; return this; }
    setDescription(description) { this.#manifest.description = { ...description }; return this; }
    setEntrypoint(entrypoint) { this.#manifest.entrypoint = entrypoint; return this; }
    setViews(views) { this.#manifest.views = [...views]; return this; }
    setImmersiveViews(views) { this.#manifest.immersiveViews = [...views]; return this; }
    setNetwork(network) {
        const parsed = parseRuntimeNetwork(network);
        if (!parsed)
            throw new Error('invalid_activity_network');
        this.#manifest.network = parsed;
        return this;
    }
    clearNetwork() { delete this.#manifest.network; return this; }
    setScopes(scopes) {
        const parsed = parseActivityScopes(scopes);
        if (!parsed)
            throw new Error('invalid_activity_scopes');
        this.#manifest.scopes = parsed;
        return this;
    }
    setScopeJustifications(justifications) {
        // At build(), validate the complete set jointly with scopes.
        const value = record(justifications);
        if (!value)
            throw new Error('invalid_activity_scope_justifications');
        this.#manifest.scopeJustifications = { ...justifications };
        return this;
    }
    setAchievements(definitions) {
        const parsed = parseActivityAchievements(definitions);
        if (!parsed)
            throw new Error('invalid_activity_achievements');
        this.#manifest.achievements = parsed;
        return this;
    }
    clearAchievements() { delete this.#manifest.achievements; return this; }
    clearScopeJustifications() { delete this.#manifest.scopeJustifications; return this; }
    setPermanent() { this.#manifest.availability = { kind: 'permanent' }; return this; }
    setSeasonal(startsAt, endsAt) {
        this.#manifest.availability = { kind: 'seasonal', startsAt, endsAt };
        return this;
    }
    build() { return new Activity(this.#manifest); }
}
/** Google Apps-style service object, metadata only, not host privileges. */
export class ActivitiesService {
    worker = activityWorker;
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
    newActivity(id) { return new ActivityBuilder(id); }
}
export const sharpy = Object.freeze({ activities: Object.freeze(new ActivitiesService()) });
export { ACTIVITY_WORKER_RUNTIME, activityWorker, ActivityViewBuilder, ActivityWorkerApp, parseActivityWorkerRuntime, parseActivityHostMessage, parseActivityWorkerMessage } from './activity-worker.js';
export { ACTIVITY_SCOPES, ACTIVITY_LAUNCH_SCOPES, ACHIEVEMENT_SCOPES, SENSITIVE_ACTIVITY_SCOPES, effectiveActivityScopes, parseActivityScopes, parseActivityScopeJustifications } from './activity-scopes.js';
export { isActivityAchievementIcon } from './achievements.js';
