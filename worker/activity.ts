import activityWorker, { type ActivityWorkerApp, type ActivityWorkerTransport } from '@sharpichka/sdk/activity-worker';
import { localAchievementReader, raceAchievements } from '../demo/achievements.js';
import { LocalRaceHost } from '../demo/activity.js';

// A self-contained worker activity: it has local demo state only. The injected
// transport has no platform identity, network, grants or native SBR authority.
type WorkerScope={postMessage(message:unknown):void;addEventListener(kind:'message',listener:(event:{data:unknown})=>void):void};
const scope=self as unknown as WorkerScope;
const transport:ActivityWorkerTransport={postMessage:message=>scope.postMessage(message),onmessage:null};
scope.addEventListener('message',event=>transport.onmessage?.(event));
const worker=activityWorker;
const host=new LocalRaceHost();
const achievements=localAchievementReader(()=>host.readCompletedRaceTimes());
let timer:ReturnType<typeof setInterval>|undefined;
let lastRender='';
let rendering=false;

async function render(app:ActivityWorkerApp){
  if(rendering)return;rendering=true;
  try{
    const state=host.overview(Date.now());
    const entries=await Promise.all(raceAchievements.list().map(definition=>achievements.getAchievement(definition.id)));
    const fingerprint=JSON.stringify([state.status,state.clock,state.found,state.clueStage,state.history,entries.map(entry=>entry.state)]);
    if(fingerprint===lastRender)return;lastRender=fingerprint;
    const view=worker.view().addHeading('Frontier race').addText(`${state.clock} · ${state.status} · ${state.found.length}/${state.total} checkpoints`).addText(`Clue stage ${state.clueStage}`);
    view.addButton('start',state.status==='ready'?'Accept the challenge':'Start another race',state.status==='running');
    for(let start=0;start<state.total;start+=3){const row=worker.view('row');for(let i=start;i<Math.min(start+3,state.total);i++)row.addButton('checkpoint-'+i,`Checkpoint ${i+1}`,state.status!=='running'||state.found.includes(i));view.addNode(row);}
    view.addHeading('Local best times').addText(state.leaderboard.slice(0,5).join(' · ')||'No completed races yet');
    view.addHeading('Local achievement projection (no Sharpy grants)');
    for(const {definition,state:achievementState} of entries){
      const title=typeof definition.title==='string'?definition.title:definition.title.en;
      view.addText(`${title}: ${achievementState.progress}/${definition.progress.target}${achievementState.unlocked?' ✓':''}`);
    }
    app.render(view);
  }finally{rendering=false;}
}
const app=worker.createApp(transport,{
  async onInit(_context,instance){await render(instance);timer=setInterval(()=>{void render(instance);},250);},
  async onPress(id,instance){
    const now=Date.now();if(id==='start'&&host.overview(now).status!=='running')host.signContract(now);
    else if(/^checkpoint-[0-8]$/.test(id))host.collect(Number(id.slice('checkpoint-'.length)),now);
    await render(instance);
  },
  onError(){if(timer!==undefined)clearInterval(timer);app.close();},
});
