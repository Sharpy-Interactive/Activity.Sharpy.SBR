import test from 'node:test';
import assert from 'node:assert/strict';
import {randomInt,timingSafeEqual} from 'node:crypto';
import {FRONTIER_CONCEALMENTS,FRONTIER_SLOTS,FRONTIER_SLOT_IDS,frontierMedal} from '../dist/src/native/browser/frontier-slots.js';
import {createFrontierPlacements,presentFrontierSlotIds,frontierStartEligibility,frontierDeadline,frontierDiscoveryEligibility,frontierFinding,frontierWhisper,frontierCompletion} from '../dist/src/native/server/frontier-rules.js';
import {assessFrontierRace} from '../dist/src/native/server/frontier-race-audit.js';
import {FRONTIER_RELICS,frontierRelicKey,frontierCompletionKeys} from '../dist/src/native/server/frontier-collectible-rules.js';
const date=ms=>new Date(ms);
const parts=FRONTIER_RELICS.map(([part])=>part);
const matches=(given,issued)=>given.length===issued.length&&timingSafeEqual(Buffer.from(given),Buffer.from(issued));
test('secure placement contains nine distinct slots and one per concealment without exposing order',()=>{
 for(let i=0;i<30;i++){
  const placements=createFrontierPlacements(parts,randomInt);
  assert.deepEqual(new Set(placements.map(x=>x.part)),new Set(parts));
  assert.equal(new Set(placements.map(x=>x.slotId)).size,9);
  assert.deepEqual(new Set(placements.map(x=>FRONTIER_SLOTS.find(s=>s.id===x.slotId).concealment)),new Set(FRONTIER_CONCEALMENTS));
  assert.deepEqual(presentFrontierSlotIds(placements),FRONTIER_SLOT_IDS.filter(id=>placements.some(x=>x.slotId===id)));
 }
});
test('fresh signature and cooldown checks retain inclusive boundaries',()=>{
 const last={startedAt:date(0),finishedAt:date(100)};
 assert.equal(frontierStartEligibility(last,date(100),99999),'fresh_signature_required');
 assert.equal(frontierStartEligibility(last,date(101),30099),'cooldown');
 assert.equal(frontierStartEligibility(last,date(101),30100),null);
 assert.equal(frontierStartEligibility(null,undefined,0),null);
});
test('deadline is bounded by event and inclusive medal thresholds',()=>{
 assert.equal(frontierDeadline(date(100)).getTime(),900100);
 assert.equal(frontierDeadline(date(100),date(400)).getTime(),400);
 for(const [ms,medal] of [[300000,'gold'],[300001,'silver'],[480000,'silver'],[480001,'bronze'],[660000,'bronze'],[660001,'none']]){
  assert.equal(frontierMedal(ms),medal);assert.deepEqual(frontierCompletion(date(100),date(ms+100)),{elapsedMs:ms,medal});
 }
});
test('discovery proof and cooldown require exact reveal and trusted clock',()=>{
 const reveal={token:'a'.repeat(48),issuedAt:date(100)};
 assert.equal(frontierDiscoveryEligibility(reveal,reveal.token,date(0),0,date(1299),matches),'unverified');
 assert.equal(frontierDiscoveryEligibility(reveal,'b'.repeat(48),date(0),0,date(1300),matches),'unverified');
 assert.equal(frontierDiscoveryEligibility(reveal,reveal.token,date(401),1,date(1300),matches),'too_fast');
 assert.equal(frontierDiscoveryEligibility(reveal,reveal.token,date(400),1,date(1300),matches),null);
 assert.deepEqual(frontierFinding('heart','developer',date(1300),date(100),date(400),1),{part:'heart',slotId:'developer',foundAt:date(1300),order:2,elapsedMs:1200,sincePreviousMs:900});
});
test('whisper projects only current uncollected step and restarts its clock',()=>{
 const placements=[{part:'heart',slotId:'developer'},{part:'eyes',slotId:'version'}];
 const found=[{part:'heart',foundAt:date(1000)}];
 assert.deepEqual(frontierWhisper(placements,found,date(0),21000),{part:'eyes',slotId:'version',stage:'clue2',key:'where_settings',remaining:8,switchInMs:20000});
 assert.equal(frontierWhisper(placements,[...found,{part:'eyes',foundAt:date(1000)}],date(0),21000),null);
});
test('audit is advisory and award mapping does not grant resources',()=>{
 const reveals=Array.from({length:16},(_,i)=>({slotId:String(i),issuedAt:date(i*100)}));
 assert.deepEqual(assessFrontierRace(reveals,[0,100,200,300].map(ms=>({foundAt:date(ms)}))),['rapid_reveal_burst','wide_slot_probe','rapid_collection_burst']);
 assert.equal(frontierRelicKey('heart'),'frontier_relic_heart');assert.equal(frontierRelicKey('unknown'),null);
 assert.deepEqual(frontierCompletionKeys('gold'),['frontier_completed','frontier_gold']);
 assert.deepEqual(frontierCompletionKeys('none'),['frontier_completed']);
});
