import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import activities from '@sharpichka/sdk/activities';
import config from '../activity.config.mjs';
import { generateMetadata, serializeMetadata, syncMetadata } from '../scripts/metadata.mjs';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('authors maintain only one locale resource per language and stable config IDs', async () => {
  const { manifest, definitions } = generateMetadata(config);
  const old = JSON.parse(await read('src/frontier-achievements.json'));
  assert.deepEqual(definitions, old);
  assert.deepEqual(manifest, JSON.parse(await read('sharpy.activity.json')));
  assert.deepEqual(manifest, activities.define(config).toJSON());
  assert.deepEqual(definitions.map(({id,progress}) => [id, progress.kind, progress.target]), [
    ['frontier-race','counter',3], ['frontier-completed','counter',1], ['frontier-bronze','counter',1],
    ['frontier-silver','counter',1], ['frontier-gold','counter',1],
  ]);
  assert.equal(manifest.entrypoint,'dist/worker/activity.js');
  assert.equal('entrypoint' in config,false);
  for (const locale of ['en','ru','uk','be']) {
    assert.equal(config.locales[locale].locale, locale);
    assert.deepEqual(Object.keys(config.locales[locale].achievements), definitions.map(item=>item.id));
    for (const definition of definitions) assert.equal(definition.title[locale],config.locales[locale].achievements[definition.id].title);
  }
  await syncMetadata({check:true});
});

test('missing locale or reused/misassigned locale, missing/unknown IDs, malformed translated text all fail closed', () => {
  for (const change of [
    draft=>delete draft.locales.be,
    draft=>{draft.locales.be=draft.locales.en;},
    draft=>{draft.locales.be.locale='en';},
    draft=>{draft.locales.it=draft.locales.en;},
    draft=>delete draft.locales.uk.achievements['frontier-race'],
    draft=>{draft.locales.ru.achievements.unknown={title:'Unknown',description:'Unknown'};},
    draft=>{draft.locales.en.achievements['frontier-gold'].title='';},
    draft=>{draft.locales.uk.description='a'.repeat(1001);},
    draft=>{draft.achievements[0].title='inline translation forbidden';},
    draft=>{draft.entrypoint='unreviewed.js';},
  ]) {
    const draft=structuredClone(config); change(draft);
    assert.throws(()=>serializeMetadata(draft));
  }
});

test('deterministic regeneration changes only intended translation fields and uses Date authorship for seasonal UTC',async()=>{
  const draft=structuredClone(config);
  draft.locales.uk.achievements['frontier-race'].title='Тест перегонів';
  const modified=serializeMetadata(draft);
  for (const [file, text] of Object.entries(modified)) assert.notEqual(text,await read(file));
  assert.deepEqual(serializeMetadata(draft),modified);
  assert.equal(generateMetadata(draft).definitions[0].title.uk,'Тест перегонів');
  assert.equal(generateMetadata(draft).definitions[0].title.ru,config.locales.ru.achievements['frontier-race'].title);
  draft.locales.ru.name='  Нормализованное название  ';
  assert.equal(generateMetadata(draft).manifest.name.ru,activities.define(draft).getName('ru'));
  assert.equal(generateMetadata(draft).manifest.name.ru,'Нормализованное название');
  draft.availability={kind:'seasonal',startsAt:new Date('2027-01-01T00:00:00Z'),endsAt:new Date('2027-01-08T00:00:00Z')};
  assert.deepEqual(generateMetadata(draft).manifest.availability,{kind:'seasonal',startsAt:'2027-01-01T00:00:00.000Z',endsAt:'2027-01-08T00:00:00.000Z'});
  draft.availability.startsAt='2027-01-01T00:00:00Z';
  assert.throws(()=>generateMetadata(draft),/invalid_activity_date/);
});

test('metadata --check rejects a hand-edited artifact without silently rewriting it', async () => {
  const { mkdtemp, mkdir, writeFile, cp, symlink, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { spawnSync } = await import('node:child_process');
  const root = await mkdtemp(join(tmpdir(), 'sbr-metadata-drift-'));
  const rootSource = fileURLToPath(new URL('../', import.meta.url));
  try {
    await mkdir(join(root, 'scripts'));
    await mkdir(join(root, 'src'));
    await cp(join(rootSource, 'scripts/metadata.mjs'), join(root, 'scripts/metadata.mjs'));
    await cp(join(rootSource, 'activity.config.mjs'), join(root, 'activity.config.mjs'));
    await cp(join(rootSource, 'locales'), join(root, 'locales'), { recursive: true });
    await symlink(join(rootSource, 'node_modules'), join(root, 'node_modules'), 'junction');
    const inconsistent = (await read('src/frontier-achievements.json')).replace('Bronze medalist', 'Manual edit');
    await writeFile(join(root, 'src/frontier-achievements.json'), inconsistent);
    await writeFile(join(root, 'sharpy.activity.json'), await read('sharpy.activity.json'));
    const check = () => spawnSync(process.execPath, [join(root,'scripts/metadata.mjs'),'--check'], {encoding:'utf8'});
    const failed = check();
    assert.notEqual(failed.status,0);
    assert.match(failed.stderr,/generated metadata drift: src\/frontier-achievements.json/);
    assert.equal(await readFile(join(root,'src/frontier-achievements.json'),'utf8'),inconsistent);
    assert.equal(spawnSync(process.execPath,[join(root,'scripts/metadata.mjs')],{encoding:'utf8'}).status,0);
    assert.equal(check().status,0);
    assert.equal(await readFile(join(root,'src/frontier-achievements.json'),'utf8'),await read('src/frontier-achievements.json'));
  } finally { await rm(root,{recursive:true,force:true}); }
});
