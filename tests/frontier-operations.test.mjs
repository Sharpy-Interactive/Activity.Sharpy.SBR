import test from 'node:test';
import assert from 'node:assert/strict';
import activityOperations from '@sharpichka/sdk/activity-operations';
import { FRONTIER_NATIVE_ACTIVITY_ID, createFrontierNativeOperations } from '../dist/src/native/browser/frontier-operations.js';
import { createFrontierSession } from '../dist/src/native/browser/frontier-session.js';

const clock = Date.parse('2026-03-01T10:00:00Z');
const iso = ms => new Date(ms).toISOString();
const run = { id: 'existing-run', runNumber: 1, bibNumber: 7, startedAt: iso(clock),
  deadlineAt: iso(clock+900000), slotIds: ['developer'], status: 'running', findings: [],
  finishedAt: null, elapsedMs: null, medal: 'none' };
const progress={ signedAt: iso(clock), shareSignature: false, race: run };

test('app contract maps real session and result operations through a bound host client, without user identity or URL', async () => {
  const calls=[];
  const outputs={
    status: progress, whisper: null, sign: {...progress,race:null}, start:run, reveal:{part:'heart',token:'opaque-proof'},
    find:{...run,findings:[{part:'heart',slotId:'developer',foundAt:iso(clock),order:1,elapsedMs:0,sincePreviousMs:0}]},
    assemble:{...run,status:'completed',medal:'gold'}, abandon:{withdrawn:true},
    leaderboard:[],rank:{rank:null,racers:0},history:[run]
  };
  const handlers=Object.fromEntries(Object.keys(outputs).map(key=>[key,async input=>{calls.push([key,input]);return outputs[key];}]));
  const ops=createFrontierNativeOperations(activityOperations.bind(FRONTIER_NATIVE_ACTIVITY_ID, handlers));
  assert.equal(FRONTIER_NATIVE_ACTIVITY_ID,'sbr');
  assert(Object.isFrozen(ops) && Object.isFrozen(ops.transport));
  const session=createFrontierSession({transport:ops.transport,now:()=>clock,schedule:()=>()=>{},isAuthFailure:()=>false});
  session.setFrontierSessionOwner('private-owner-key');
  await session.refreshFrontier();
  await session.signFrontier([],true);
  await session.startFrontier();
  await session.revealFrontier('developer');
  assert.deepEqual(session.getReveals(),[{part:'heart',slotId:'developer'}]);
  await session.findFrontier('heart','developer',run.id);
  await session.assembleFrontier();
  await session.abandonFrontier();
  assert.deepEqual(await ops.leaderboard(),[]);
  assert.deepEqual(await ops.rank(),{rank:null,racers:0});
  assert.deepEqual(await ops.history(),[run]);
  assert.deepEqual(calls,[
    ['status',undefined],['whisper',{runId:run.id}],['sign',{strokes:[],shareSignature:true}],
    ['start',undefined],['whisper',{runId:run.id}],
    ['reveal',{runId:run.id,slotId:'developer'}],
    ['find',{runId:run.id,part:'heart',slotId:'developer',token:'opaque-proof'}],['whisper',{runId:run.id}],
    ['assemble',{runId:run.id}],['abandon',{runId:run.id}],
    ['leaderboard',undefined],['rank',undefined],['history',undefined]
  ]);
  assert(!JSON.stringify(calls).includes('private-owner-key'));
});

test('host errors remain authoritative without client-side fallback or success synthesis', async () => {
  const denial=Error('denied-by-host');
  const ops=createFrontierNativeOperations(activityOperations.bind(FRONTIER_NATIVE_ACTIVITY_ID,{start:async()=>{throw denial;},leaderboard:async()=>{throw denial;}}));
  await assert.rejects(ops.transport.start(), error=>error===denial);
  await assert.rejects(ops.leaderboard(),error=>error===denial);
});

test('a different namespace is rejected before any operation can be sent', () => {
  let invoked=false;
  assert.throws(()=>createFrontierNativeOperations(activityOperations.bind('other',{start:async()=>{invoked=true;}})),/namespace_mismatch/);
  assert.equal(invoked,false);
});
