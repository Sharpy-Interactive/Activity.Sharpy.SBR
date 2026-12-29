import activities from '@sharpichka/sdk/activities';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import config from '../activity.config.mjs';

const localeNames = ['en', 'ru', 'uk', 'be'];
const exact = (input, keys) => input && typeof input === 'object' && !Array.isArray(input) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(input)) &&
  Reflect.ownKeys(input).length === keys.length && keys.every(key => {
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    return descriptor?.enumerable === true && 'value' in descriptor;
  });

/** Compatibility projection for the published SDK 0.8. The author config
 * matches SDK 0.9 activities.define; this adapter can be removed on repin.
 * Strictly reject missing or extra locale keys, missing/extra achievement
 * IDs, and invalid strings before any artifact is written. */
export function generateMetadata(source) {
  if (!exact(source, ['id', 'locales', 'views', 'immersiveViews', 'availability', 'network', 'scopes', 'scopeJustifications', 'achievements'])) {
    throw Error('invalid_activity_config');
  }
  const { locales, achievements, availability, ...metadata } = source;
  if (!Array.isArray(achievements) || achievements.some(definition => !exact(definition, ['id', 'progress']))) {
    throw Error('invalid_achievement_config');
  }
  const ids = achievements.map(definition => definition.id);
  if (!exact(locales, localeNames) || ids.length !== new Set(ids).size) {
    throw Error('invalid_translation_catalog');
  }
  for (const locale of localeNames) {
    const translation = locales[locale];
    if (!exact(translation, ['locale', 'name', 'description', 'achievements']) || translation.locale !== locale ||
        !exact(translation.achievements, ids) ||
        ids.some(id => !exact(translation.achievements[id], ['title', 'description']))) {
      throw Error('invalid_translation_catalog');
    }
  }
  const localized = select => Object.fromEntries(localeNames.map(locale => [locale, select(locales[locale])]));
  const definitions = achievements.map(({ id, progress }) => ({
    id,
    title: localized(translation => translation.achievements[id].title),
    description: localized(translation => translation.achievements[id].description),
    progress,
  }));
  let wireAvailability;
  if (availability?.kind === 'permanent' && exact(availability, ['kind'])) {
    wireAvailability = { kind: 'permanent' };
  } else if (availability?.kind === 'seasonal' && exact(availability, ['kind', 'startsAt', 'endsAt']) &&
      availability.startsAt instanceof Date && Number.isFinite(availability.startsAt.getTime()) &&
      availability.endsAt instanceof Date && Number.isFinite(availability.endsAt.getTime())) {
    wireAvailability = { kind: 'seasonal', startsAt: availability.startsAt.toISOString(), endsAt: availability.endsAt.toISOString() };
  } else {
    throw Error('invalid_activity_availability');
  }
  // Preserve the established raw field order and exact review artifact format.
  const manifest = {
    schemaVersion: 2,
    id: metadata.id,
    name: localized(translation => translation.name),
    description: localized(translation => translation.description),
    sdkVersion: '1',
    entrypoint: 'dist/worker/activity.js',
    views: metadata.views,
    immersiveViews: metadata.immersiveViews,
    availability: wireAvailability,
    network: metadata.network,
    scopes: metadata.scopes,
    scopeJustifications: metadata.scopeJustifications,
    achievements: definitions,
  };
  // The actual SDK validates all wire fields, scope declarations and dates.
  // Comparing to its normalized output also prevents unreviewed locale
  // leading/trailing whitespace from being silently changed by validation.
  const checked = activities.openManifest(manifest);
  const normalized = checked.toJSON();
  for (const locale of localeNames) {
    if (normalized.name[locale] !== manifest.name[locale] || normalized.description[locale] !== manifest.description[locale] ||
        normalized.achievements.some((item, index) =>
          item.title[locale] !== definitions[index].title[locale] ||
          item.description[locale] !== definitions[index].description[locale])) {
      throw Error('invalid_translation_text');
    }
  }
  return { manifest, definitions };
}

/** Keep the existing checked-in catalog bytes unchanged on a no-op rebuild.
 * This reduces vendor churn and preserves the reviewer digest. */
const inline = (value) => '{ ' + Object.entries(value).map(([key, text]) => JSON.stringify(key) + ': ' + JSON.stringify(text)).join(', ') + ' }';
export function serializeMetadata(source) {
  const { manifest, definitions } = generateMetadata(source);
  const catalog = '[\n' + definitions.map(definition => [
    '  {',
    '    "id": ' + JSON.stringify(definition.id) + ',',
    '    "title": ' + inline(definition.title) + ',',
    '    "description": ' + inline(definition.description) + ',',
    '    "progress": ' + inline(definition.progress),
    '  }',
  ].join('\n')).join(',\n') + '\n]\n';
  return {
    'src/frontier-achievements.json': catalog,
    'sharpy.activity.json': JSON.stringify(manifest, null, 2) + '\n',
  };
}

export async function syncMetadata({ check = false } = {}) {
  const files = serializeMetadata(config);
  for (const [path, content] of Object.entries(files)) {
    const url = new URL('../' + path, import.meta.url);
    if (check) {
      if (await readFile(url, 'utf8') !== content) throw Error('generated metadata drift: ' + path + '; run npm run metadata');
    } else {
      await writeFile(url, content);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length > 3 || process.argv[2] && process.argv[2] !== '--check') throw Error('unexpected metadata build argument');
  await syncMetadata({ check: process.argv[2] === '--check' });
}
