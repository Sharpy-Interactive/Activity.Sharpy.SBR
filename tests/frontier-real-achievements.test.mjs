import test from 'node:test';
import assert from 'node:assert/strict';
import { FRONTIER_ACHIEVEMENT_DECLARATION, evaluateFrontierCompletion } from '../dist/src/native/server/frontier-achievement-declaration.js';
import { FRONTIER_REWARDS, FRONTIER_RELICS, frontierCompletionKeys } from '../dist/src/native/server/frontier-collectible-rules.js';
import achievements from '@sharpichka/sdk/achievements';
import { FRONTIER_ACHIEVEMENT_DEFINITIONS, FRONTIER_ACHIEVEMENT_RULES, evaluateFrontierRule, FRONTIER_MEDAL_RANK, frontierAchievementTierFromRank } from '../dist/src/frontier-achievements.js';
import { frontierMedal, FRONTIER_MEDALS } from '../dist/src/race-rules.js';
const finishedAt = new Date('2026-03-01T10:00:00Z');
const evidence = medal => ({status:'completed', medal, findingsCount:9, finishedAt});

test('actual persisted identity, locale labels and event collectible strings are preserved',()=>{
 assert.equal(FRONTIER_ACHIEVEMENT_DECLARATION.storageKey,'frontier_race');
 assert.deepEqual(FRONTIER_ACHIEVEMENT_DECLARATION.definition.title,{en:'Frontier race',ru:'Забег SBR',uk:'Забіг SBR',be:'Забег SBR'});
 assert.deepEqual(FRONTIER_REWARDS,[
   ['frontier_completed','Steel Ball Run','Завершить забег и собрать все девять частей.'],
   ['frontier_bronze','Бронзовый призёр','Получить бронзовую медаль Steel Ball Run.'],
   ['frontier_silver','Серебряный призёр','Получить серебряную медаль Steel Ball Run.'],
   ['frontier_gold','Золотой призёр','Получить золотую медаль Steel Ball Run.'],
 ]);
 assert.equal(FRONTIER_RELICS.length,9);
 assert(!FRONTIER_ACHIEVEMENT_DECLARATION.definitions.some(item=>item.id.includes('relic')));
});
test('all medal transitions preserve first no-medal unlock and strictly monotonic upgrades',()=>{
 const tiers=['none','bronze','silver','gold'];
 for(const prior of [null,...tiers]) for(const tier of tiers){
   const proposal=evaluateFrontierCompletion(evidence(tier),prior);
   assert(proposal);
   assert.equal(proposal.global.shouldUpgrade, prior===null || FRONTIER_MEDAL_RANK[tier]>FRONTIER_MEDAL_RANK[prior]);
   assert.equal(proposal.global.unlocked,true);
   assert.equal(proposal.global.progress,FRONTIER_MEDAL_RANK[tier]);
   assert.equal(proposal.global.storageKey,'frontier_race');
   assert.equal(proposal.global.notificationKey,'frontier_race_'+tier);
   assert.equal(proposal.global.notificationTitle,'Frontier · '+tier);
   assert.deepEqual(proposal.global.achievedAt,finishedAt);
   assert.notEqual(proposal.global.achievedAt,finishedAt);
   assert.deepEqual(proposal.collectibleKeys,tier==='none'?['frontier_completed']:['frontier_completed','frontier_'+tier]);
 }
});
test('invalid, unverified, incomplete and stale/lower-tier evidence cannot authorize an upgrade',()=>{
 for(const invalid of [
  {...evidence('gold'),status:'running'}, {...evidence('gold'),status:'failed'}, {...evidence('gold'),status:'abandoned'},
  {...evidence('gold'),findingsCount:8}, {...evidence('gold'),findingsCount:10}, {...evidence('gold'),findingsCount:'9'},
  evidence('platinum'), evidence(null), {...evidence('gold'),finishedAt:new Date(NaN)}, {...evidence('gold'),finishedAt:finishedAt.toISOString()}
 ]) assert.equal(evaluateFrontierCompletion(invalid,null),null);
 assert.equal(evaluateFrontierCompletion(evidence('gold'),'unrecognized'),null);
 assert.equal(evaluateFrontierCompletion(evidence('gold'),undefined),null);
 assert.equal(evaluateFrontierCompletion(evidence('none'),'gold').global.shouldUpgrade,false);
 assert.equal(evaluateFrontierCompletion(evidence('gold'),'gold').global.shouldUpgrade,false);
 assert.equal(frontierAchievementTierFromRank('3'),null);
 assert.equal(frontierAchievementTierFromRank(4),null);
 assert.equal(frontierAchievementTierFromRank(0),'none');
 assert.equal(frontierAchievementTierFromRank(3),'gold');
});
test('production medal thresholds unchanged and exact medal collectibles do not cascade',()=>{
 assert.deepEqual(FRONTIER_MEDALS,{gold:300000,silver:480000,bronze:660000});
 for(const [ms,tier] of [[300000,'gold'],[300001,'silver'],[480000,'silver'],[480001,'bronze'],[660000,'bronze'],[660001,'none']]){
   assert.equal(frontierMedal(ms),tier);
   assert.deepEqual(frontierCompletionKeys(tier),tier==='none'?['frontier_completed']:['frontier_completed','frontier_'+tier]);
 }
 // Historical reconciliation behavior for old missing medal values remains intact.
 assert.deepEqual(frontierCompletionKeys('legacy'),['frontier_completed']);
});

test('SDK 0.8 rule catalog validates exact five JSON definitions and reuses actual TypeScript condition map', () => {
 const catalog=achievements.createRuleCatalog(FRONTIER_ACHIEVEMENT_DEFINITIONS,FRONTIER_ACHIEVEMENT_RULES);
 assert.deepEqual(catalog.listDefinitions(),FRONTIER_ACHIEVEMENT_DEFINITIONS);
 for(const state of [{completed:false,tier:null}, ...['none','bronze','silver','gold'].map(tier=>({completed:true,tier}))]){
   for(const definition of catalog.listDefinitions()){
     const proposal=catalog.evaluateOne(definition.id,state);
     const direct=evaluateFrontierRule(definition.id,state);
     assert.equal(proposal.progress,direct.progress);assert.equal(proposal.unlocked,direct.unlocked);
     assert.equal(proposal.completed,direct.progress===definition.progress.target);
   }
 }
 assert.deepEqual(catalog.evaluate({completed:true,tier:'none'}).map(x=>[x.id,x.progress,x.unlocked]),[
   ['frontier-race',0,true],['frontier-completed',1,true],['frontier-bronze',0,false],['frontier-silver',0,false],['frontier-gold',0,false],
 ]);
 for(const prior of [null,'none','bronze','silver','gold']) for(const tier of ['none','bronze','silver','gold']){
   assert.deepEqual(evaluateFrontierCompletion(evidence(tier),prior,catalog.evaluateOne),evaluateFrontierCompletion(evidence(tier),prior));
 }
 assert.equal(evaluateFrontierCompletion(evidence('gold'),null,()=>({progress:0,unlocked:true})),null);
 assert.equal(evaluateFrontierCompletion(evidence('gold'),null,()=>({progress:3,unlocked:false})),null);
 assert.equal(evaluateFrontierCompletion(evidence('gold'),null,(id, state) =>
   id === 'frontier-silver' ? { progress:1, unlocked:true } : catalog.evaluateOne(id,state)),null);
});
