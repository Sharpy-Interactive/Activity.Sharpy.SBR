import activities from '@sharpichka/sdk/activities';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import config from '../activity.config.mjs';

/** The public SDK is the single author-config and locale validator. Preserve
 * only the historical JSON key order for byte-stable reviewer artifacts.
 * No SDK semantics, translation mapping or Date handling are duplicated. */
export function generateMetadata(source) {
  const validated = activities.define(source).toJSON();
  const orderedText = text => Object.fromEntries(
    ['en', 'ru', 'uk', 'be'].map(locale => [locale, text[locale]]),
  );
  const manifest = {
    ...validated,
    name: orderedText(validated.name),
    description: orderedText(validated.description),
  };
  return { manifest, definitions: validated.achievements ?? [] };
}

/** Keep the existing checked-in catalog bytes unchanged on a no-op rebuild.
 * This reduces vendor churn and preserves the reviewer digest. */
const inline = (value) => '{ ' + Object.entries(value).map(([key, text]) => JSON.stringify(key) + ': ' + JSON.stringify(text)).join(', ') + ' }';
export function serializeMetadata(source) {
  const { manifest, definitions } = generateMetadata(source);
  const catalog = '[\n' + definitions.map(definition => [
    '  {',
    Object.entries(definition).map(([key, value]) => '    ' + JSON.stringify(key) + ': ' +
      (value && typeof value === 'object' && !Array.isArray(value) ? inline(value) : JSON.stringify(value))).join(',\n'),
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
