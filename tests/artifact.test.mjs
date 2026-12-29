import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Worker } from 'node:worker_threads';
import activities from '@sharpichka/sdk/activities';
import activityWorker from '@sharpichka/sdk/activity-worker';
import manifestModule from '../demo/manifest.mjs';
const read=path=>readFile(new URL('../'+path,import.meta.url));
test('artifact inventory binds exactly the single classic SDK worker and inert descriptor',async()=>{
 const inventory=JSON.parse(await read('sharpy.activity.package.json'));
 const manifest=JSON.parse(await read('sharpy.activity.json'));
 assert.equal(inventory.entrypoint,manifest.entrypoint);assert.equal(inventory.document,'worker/document.html');assert.deepEqual(inventory.runtime,activityWorker.runtime);
 assert.deepEqual(manifestModule.network,{images:[],media:[],http:[]});assert.equal(manifestModule.id,manifest.id);assert.equal(manifest.schemaVersion,2);assert.equal(manifestModule.schemaVersion,2);assert(!('requiresAccount' in manifestModule));assert.deepEqual(manifestModule.scopes,manifest.scopes);assert.deepEqual(manifestModule.achievements,manifest.achievements);assert.equal(activities.openManifest(manifestModule).isAvailable(false),false);
 assert.deepEqual(inventory.files.map(file=>file.path),['dist/worker/activity.js','worker/document.html']);
 for(const file of inventory.files){const bytes=await read(file.path);assert.equal(file.size,bytes.length);assert.equal(file.sha256,createHash('sha256').update(bytes).digest('hex'));}
 for(const name of ['activities','activity-scopes','activity-worker','achievements','core','panel-wire','panel-scopes'])assert.deepEqual(await read('sdk/'+name+'.js'),await read('node_modules/@sharpichka/sdk/dist/'+name+'.js'));
 const worker=(await read(inventory.entrypoint)).toString();assert(!worker.includes('src/native/server/'));assert(!worker.includes('/tmp/'));assert(!worker.includes('sdk-050-activity-worker'));assert(!/\bimport\s*\(/.test(worker));
 assert(!/fetch\s*\(/.test((await read('demo/preview.mjs')).toString()));
});
test('actual bundled Worker runs local race and achievements through exact SDK protocol',async()=>{
 // A deterministic Node worker transport mock; production browser CSP is
 // separately checked in the Core browser harness, not emulated by this test.
 const thread=new Worker(new URL('./worker-thread-fixture.mjs',import.meta.url));
 let last=null;const waiters=new Set();thread.on('message',message=>{last=message;for(const waiter of waiters)waiter();});
 const wait=predicate=>new Promise((resolve,reject)=>{let timer;const check=()=>{if(last&&predicate(last)){clearTimeout(timer);waiters.delete(check);resolve(last);}};waiters.add(check);timer=setTimeout(()=>{waiters.delete(check);reject(Error('worker render timeout'));},4000);check();});
 const text=node=>node.type==='stack'||node.type==='row'?node.children.flatMap(text):node.type==='text'||node.type==='heading'?[node.text]:[];
 const has=value=>message=>message.kind==='render'&&text(message.view).some(line=>line.includes(value));
 try{
  thread.postMessage({kind:'init',context:{activityId:'frontier-race-example',view:'overview'}});await wait(has('Frontier race'));
  thread.postMessage({kind:'event',id:'start',action:'press'});await wait(has('running · 0/9'));
  for(let i=0;i<9;i++){thread.postMessage({kind:'event',id:'checkpoint-'+i,action:'press'});await wait(has(`${i+1}/9 checkpoints`));}
  await wait(has('Frontier race: 3/3'));assert(has('Steel Ball Run: 1/1')(last));assert(has('Gold medalist: 1/1')(last));assert(has('Silver medalist: 0/1')(last));assert(has('Bronze medalist: 0/1')(last));
 }finally{await thread.terminate();}
});
