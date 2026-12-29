import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrontierSession, isFound, FRONTIER_RUN_MS } from '../dist/src/native/browser/frontier-session.js';

const start = Date.parse('2026-03-01T10:00:00Z');
const iso = value => new Date(value).toISOString();
const empty = () => ({signedAt:null,shareSignature:true,race:null});
const race = (id='run-a', extra={}) => ({id,runNumber:1,bibNumber:7,startedAt:iso(start),deadlineAt:iso(start+FRONTIER_RUN_MS),
  slotIds:['developer'],status:'running',findings:[],finishedAt:null,elapsedMs:null,medal:'none',...extra});
const signed = (run=null) => ({signedAt:iso(start),shareSignature:false,race:run});
const deferred = () => { let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject}; };
function fixture(overrides={}) {
  let now=start;let status=signed(race());const calls=[];const timers=[];
  const transport={
    status:async()=>status,
    whisper:async()=>({part:'heart',key:'clue_developer',stage:'clue1',slotId:'developer',remaining:9,switchInMs:20000}),
    sign:async(input)=>{calls.push(['sign',input]);return signed();},
    start:async()=>race(),
    reveal:async(input)=>{calls.push(['reveal',input]);return {part:'heart',token:'opaque-test-token'};},
    find:async(input)=>{calls.push(['find',input]);return race('run-a',{findings:[{part:'heart',slotId:'developer',foundAt:iso(now),order:1,elapsedMs:1000,sincePreviousMs:1000}]});},
    assemble:async(input)=>{calls.push(['assemble',input]);return race('run-a',{status:'completed',medal:'gold',finishedAt:iso(now),elapsedMs:1200});},
    abandon:async(input)=>{calls.push(['abandon',input]);return {withdrawn:true};},
    ...overrides,
  };
  const session=createFrontierSession({transport,now:()=>now,isAuthFailure:error=>error?.code==='UNAUTHORIZED',
    schedule(callback,delay){const timer={callback,delay,cancelled:false};timers.push(timer);return()=>{timer.cancelled=true;};}});
  session.setFrontierSessionOwner('opaque-local-owner');
  return {session,calls,timers,setNow:value=>{now=value;},setStatus:value=>{status=value;}};
}
test('per-instance stable snapshots and subscriptions, owner switch cancels timer and clears local state',async()=>{
  const a=fixture(),b=fixture();let notified=0;
  const unsubscribe=a.session.subscribeProgress(()=>notified++);
  await a.session.refreshFrontier();await a.session.revealFrontier('developer');
  assert.equal(notified,1);assert.equal(a.session.getReveals().length,1);assert.equal(b.session.getProgress().race,null);
  assert.equal(a.session.currentFrontierWhisper().key,'clue_developer');
  assert.equal(a.timers[0].delay,20150);
  a.session.setFrontierSessionOwner('another');
  assert.deepEqual(a.session.getProgress(),empty());assert.deepEqual(a.session.getReveals(),[]);
  assert.equal(a.session.currentFrontierWhisper(),null);assert(a.timers[0].cancelled);
  a.timers[0].callback();await Promise.resolve();assert.equal(a.session.currentFrontierWhisper(),null);
  unsubscribe();await a.session.refreshFrontier();assert.equal(notified,2);
});
test('deduplicates resume, ignores delayed old account status and permits new account immediately',async()=>{
  const old=deferred();let count=0;
  const f=fixture({status:()=>++count===1?old.promise:Promise.resolve(empty())});
  const first=f.session.refreshFrontier();await f.session.refreshFrontier();assert.equal(count,1);
  f.session.setFrontierSessionOwner('next');await f.session.refreshFrontier();old.resolve(signed(race()));await first;
  assert.equal(count,2);assert.deepEqual(f.session.getProgress(),empty());
});
test('auth rejection clears prior progress; nonauth failure retains it',async()=>{
  let result=signed(race());let failure;
  const f=fixture({status:async()=>{if(failure)throw failure;return result;}});
  await f.session.refreshFrontier();failure=Error('offline');await f.session.refreshFrontier();assert.equal(f.session.getProgress().race.id,'run-a');
  failure={code:'UNAUTHORIZED'};await f.session.refreshFrontier();assert.deepEqual(f.session.getProgress(),empty());
  assert.equal(f.session.currentFrontierWhisper(),null);
});
test('sign preserves previous finished race and cooldown denial; a late status cannot replace start',async()=>{
  const old=deferred();let calls=0;
  const finished=race('old-run',{status:'completed',finishedAt:iso(start-1)});
  const f=fixture({status:()=>++calls===1?Promise.resolve(signed(finished)):old.promise,start:async()=>{throw Error('frontier_run_cooldown');}});
  await f.session.refreshFrontier();await f.session.signFrontier([],true);
  assert.equal(f.session.getProgress().race.id,'old-run');
  assert.deepEqual(f.calls[0],['sign',{strokes:[],shareSignature:true}]);
  await assert.rejects(f.session.startFrontier(),/cooldown/);assert.equal(f.session.getProgress().race.id,'old-run');
  const pending=f.session.refreshFrontier();await f.session.signFrontier([]);old.resolve(empty());await pending;
  assert.equal(f.session.getProgress().race.id,'old-run');
});
test('reveal/find/assemble/abandon use exact authenticated transport shape and preserve emitted progress',async()=>{
  const f=fixture();await f.session.startFrontier();await f.session.revealFrontier('developer');await f.session.revealFrontier('developer');
  const reveal=f.session.frontierDeveloperReveal();assert.deepEqual(reveal,{part:'heart',slotId:'developer'});
  assert.equal(f.session.getReveals(),f.session.getReveals());
  assert(Object.isFrozen(f.session.getReveals()) && Object.isFrozen(reveal));
  assert.equal(JSON.stringify(f.session.getReveals()).includes('opaque-test-token'),false);
  await assert.rejects(f.session.findFrontier('heart','developer','different-run'),/frontier_reveal_required/);
  await f.session.findFrontier('heart','developer','run-a');
  assert(isFound(f.session.getProgress(),'heart'));assert.deepEqual(f.session.getReveals(),[]);
  await f.session.assembleFrontier();assert.equal(f.session.getProgress().race.medal,'gold');
  assert.equal(f.session.currentFrontierWhisper(),null);
  await f.session.abandonFrontier();assert.equal(f.session.getProgress().race,null);
  assert.deepEqual(f.calls,[
    ['reveal',{runId:'run-a',slotId:'developer'}],
    ['find',{runId:'run-a',part:'heart',slotId:'developer',token:'opaque-test-token'}],
    ['assemble',{runId:'run-a'}],['abandon',{runId:'run-a'}],
  ]);
});
test('deadline prevents reveal; delayed reveal cannot cross owner switch or completed race',async()=>{
  const pending=deferred();const f=fixture({reveal:()=>pending.promise});
  await f.session.startFrontier();f.setNow(start+FRONTIER_RUN_MS);
  await f.session.revealFrontier('developer');assert.deepEqual(f.session.getReveals(),[]);
  f.setNow(start+1000);const underway=f.session.revealFrontier('developer');await f.session.assembleFrontier();
  pending.resolve({part:'heart',token:'opaque-test-token'});await underway;assert.deepEqual(f.session.getReveals(),[]);
  const next=deferred();const other=fixture({reveal:()=>next.promise});
  await other.session.startFrontier();const crossing=other.session.revealFrontier('developer');
  other.session.setFrontierSessionOwner('next');next.resolve({part:'heart',token:'opaque-test-token'});await crossing;
  assert.deepEqual(other.session.getReveals(),[]);
});
test('late signature/start/find/assemble/abandon replies cannot update another owner',async()=>{
  for (const action of ['sign','start','find','assemble','abandon']) {
    const pending=deferred();const f=fixture({[action]:()=>pending.promise});
    await f.session.refreshFrontier();await f.session.revealFrontier('developer');
    const operations={sign:()=>f.session.signFrontier([]),start:()=>f.session.startFrontier(),find:()=>f.session.findFrontier('heart','developer'),assemble:()=>f.session.assembleFrontier(),abandon:()=>f.session.abandonFrontier()};
    const inFlight=operations[action]();f.session.setFrontierSessionOwner('next');
    pending.resolve(action==='sign'?signed():race());
    await assert.rejects(inFlight,/frontier_session_changed/);
    assert.deepEqual(f.session.getProgress(),empty());assert.deepEqual(f.session.getReveals(),[]);
  }
});
test('legacy whisper derives clue stage from injected clock, modern server key preserved, older replies ignored',async()=>{
  const previous=deferred();let calls=0;
  const f=fixture({whisper:()=>{calls++;if(calls===1)return Promise.resolve({part:'heart',clue:'clue_developer',remaining:9});
    if(calls===2)return previous.promise;return Promise.resolve({part:'heart',key:'where_settings',slotId:'developer',stage:'clue3',remaining:9,switchInMs:100});}});
  f.setNow(start+21000);await f.session.startFrontier();
  assert.equal(f.session.currentFrontierWhisper().stage,'clue2');
  const older=f.session.refreshFrontierWhisper();await f.session.refreshFrontierWhisper();
  previous.resolve({part:'heart',key:'old',stage:'clue1',remaining:9,switchInMs:20000});await older;
  assert.equal(f.session.currentFrontierWhisper().key,'where_settings');
  const late=deferred();const finish=fixture({whisper:()=>late.promise});
  const starting=finish.session.startFrontier();await Promise.resolve();await finish.session.assembleFrontier();
  late.resolve({part:'heart',key:'clue_developer',stage:'clue1',remaining:9,switchInMs:20000});await starting;
  assert.equal(finish.session.currentFrontierWhisper(),null);
});

test('completed or refreshed found run releases private proof and projected snapshot', async () => {
  const first=fixture();await first.session.startFrontier();await first.session.revealFrontier('developer');
  await first.session.assembleFrontier();
  assert.deepEqual(first.session.getReveals(),[]);
  assert.equal(first.session.frontierDeveloperReveal(),undefined);
  await assert.rejects(first.session.findFrontier('heart','developer'),/frontier_reveal_required/);
  const second=fixture();await second.session.startFrontier();await second.session.revealFrontier('developer');
  second.setStatus(signed(race('run-a',{findings:[{part:'heart',slotId:'developer',foundAt:iso(start),order:1,elapsedMs:0,sincePreviousMs:0}]})));
  await second.session.refreshFrontier();
  assert.deepEqual(second.session.getReveals(),[]);
  await assert.rejects(second.session.findFrontier('heart','developer'),/frontier_reveal_required/);
});
