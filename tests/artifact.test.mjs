import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import manifestModule from '../demo/manifest.mjs';
const read=path=>readFile(new URL('../'+path,import.meta.url));
test('artifact inventory binds every static file, exact SDK modules and validated manifest',async()=>{
 const inventory=JSON.parse(await read('sharpy.activity.package.json'));
 const manifest=JSON.parse(await read('sharpy.activity.json'));
 assert.equal(inventory.entrypoint,manifest.entrypoint);
 assert.equal(inventory.document,'demo/index.html');
 assert.deepEqual(manifestModule.network,{images:[],media:[],http:[]});
 assert.equal(manifestModule.id,manifest.id);
 assert.equal(inventory.files.length,14);
 const distinct=new Set();
 for(const file of inventory.files){assert(!distinct.has(file.path));distinct.add(file.path);const bytes=await read(file.path);assert.equal(file.size,bytes.length);assert.equal(file.sha256,createHash('sha256').update(bytes).digest('hex'));if(file.path.startsWith('sdk/'))assert.deepEqual(bytes,await read('node_modules/@sharpichka/sdk/dist/'+file.path.slice(4)));}
 assert(!/fetch\s*\(/.test((await read('demo/preview.mjs')).toString()));
});
