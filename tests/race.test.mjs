import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {frontierClueStage,frontierClueSwitchInMs,FRONTIER_CRITICAL_MS} from '../dist/src/race-rules.js';
import {RaceSession, RACE_DURATION_MS} from '../dist/src/race.js';
import {formatClock,formatFrontierDuration} from '../dist/src/race-time.js';
import {frontierMagnetTarget,frontierRemoveNearbyAnchors} from '../dist/src/discovery-physics.js';
import {localAchievementReader,raceAchievements} from '../dist/demo/achievements.js';
import {openRace,LocalRaceHost} from '../dist/demo/activity.js';
test('valid SDK manifest and two declared views',async()=>{const data=JSON.parse(await readFile(new URL('../sharpy.activity.json',import.meta.url),'utf8'));const activity=openRace(data);assert.equal(activity.getId(),'frontier-race-example');assert.deepEqual(activity.getEffectiveScopes('guest'),[]);assert.deepEqual(activity.getEffectiveScopes('account'),data.scopes);assert.deepEqual(activity.getAchievements(),raceAchievements.list());assert(!('requiresAccount' in activity.toJSON()));assert(!activity.getScopes().includes('achievements:grant'));assert(!activity.getScopes().includes('achievements:progress:read:authorized'));assert.equal(activity.isAvailable(false),false);assert.equal(activity.isAvailable(true),true);assert.deepEqual(activity.getViews(),['overview','contract']);assert.deepEqual(activity.getNetwork(),{images:[],media:[],http:[]});});
test('race deadline, progressive hints, invalid and duplicate checkpoints',()=>{const race=new RaceSession();assert.equal(race.snapshot(0).status,'ready');race.start(1000);assert.equal(race.snapshot(61000).clueStage,4);assert.equal(race.collect(9,61000),false);assert.equal(race.collect(1,61000),true);assert.equal(race.collect(1,61001),false);assert.equal(race.snapshot(61001).clueStage,1);assert.equal(race.collect(2,1000+RACE_DURATION_MS),false);assert.equal(race.snapshot(1000+RACE_DURATION_MS).status,'expired');});
test('completed run is recorded only once and has stable clock',()=>{const host=new LocalRaceHost();host.signContract(0);for(let i=0;i<9;i++)assert.equal(host.collect(i,1000*(i+1)),true);assert.equal(host.collect(8,10000),false);assert.deepEqual(host.overview(15000).history,['00:09.00']);assert.equal(host.overview(15000).status,'completed');});
test('shared production pure formatting and visual physics',()=>{assert.equal(formatFrontierDuration(61321),'01:01.32');assert.equal(formatFrontierDuration(-1),'00:00.00');assert.deepEqual(frontierMagnetTarget(0,0),{x:0,y:0});assert.equal(frontierRemoveNearbyAnchors([{x:0,y:0},{x:1,y:1},{x:100,y:100}],10).length,2);});

test('native display clock rounds up and shared clue boundaries stay exact',()=>{assert.equal(formatClock(1),'00:01');assert.equal(formatClock(60001),'01:01');assert.equal(formatClock(0),'00:00');assert.equal(FRONTIER_CRITICAL_MS,60000);for(const [ms,stage,until] of [[-1,'clue1',20000],[19999,'clue1',1],[20000,'clue2',20000],[40000,'clue3',20000],[60000,'clue4',0]]){assert.equal(frontierClueStage(ms),stage);assert.equal(frontierClueSwitchInMs(ms),until);}});

test('local read-only projection follows production medal rules and strict best-tier progress',async()=>{
 const completed=[]; const reader=localAchievementReader(()=>completed);
 assert.equal(await reader.isUnlocked('frontier-race'),false);
 assert.equal('unlock' in reader,false);
 completed.push({elapsedMs:800_000,completedAt:1_000_000});
 assert.equal(await reader.isUnlocked('frontier-race'),true);
 assert.equal(await reader.getProgress('frontier-race'),0);
 assert.equal(await reader.isUnlocked('frontier-completed'),true);
 assert.equal(await reader.isUnlocked('frontier-gold'),false);
 completed.push({elapsedMs:300_000,completedAt:2_000_000});
 assert.equal(await reader.getProgress('frontier-race'),3);
 assert.equal(await reader.isUnlocked('frontier-gold'),true);
 assert.equal(await reader.isUnlocked('frontier-silver'),false);
 assert.equal(await reader.isUnlocked('frontier-bronze'),false);
 completed.push({elapsedMs:480_000,completedAt:3_000_000},{elapsedMs:660_000,completedAt:4_000_000});
 assert.equal(await reader.isUnlocked('frontier-silver'),true);
 assert.equal(await reader.isUnlocked('frontier-bronze'),true);
 assert.equal((await reader.getAchievement('frontier-race')).state.unlockedAt,new Date(2_000_000).toISOString());
 completed.push({elapsedMs:-1,completedAt:0},{elapsedMs:0,completedAt:NaN});
 assert.equal((await reader.getAchievement('frontier-race')).state.unlockedAt,new Date(2_000_000).toISOString());
});

test('native achievement declaration preserves legacy storage key and requests only own activity/account scope', async()=>{
 const {FRONTIER_ACHIEVEMENT_DECLARATION: native}=await import('../dist/src/native/server/frontier-achievement-declaration.js');
 const metadata=JSON.parse(await readFile(new URL('../sharpy.activity.json',import.meta.url),'utf8'));
 const activity=openRace({...metadata,id:'sbr',scopes:native.scopes,scopeJustifications:native.scopeJustifications,achievements:native.definitions});
 assert.equal(native.storageKey,'frontier_race');
 assert.equal(activity.getAchievements()[0].id,'frontier-race');
 assert.equal(activity.getAchievements()[0].progress.target,3);
 assert.deepEqual(activity.getAchievements().map(item=>item.id),['frontier-race','frontier-completed','frontier-bronze','frontier-silver','frontier-gold']);
 assert.deepEqual(metadata.achievements,JSON.parse(await readFile(new URL('../src/frontier-achievements.json',import.meta.url),'utf8')));
 assert.deepEqual(activity.getEffectiveScopes('guest'),[]);
 assert.deepEqual(activity.getEffectiveScopes('account'),native.scopes);
 assert(!activity.getScopes().includes('achievements:grant'));
 assert(!activity.getScopes().includes('achievements:progress:write:authorized'));
});
