import { raceAchievements, localAchievementReader } from '/dist/demo/achievements.js';
import { openRace, LocalRaceHost } from '/dist/demo/activity.js';
const get = id => document.getElementById(id);
const host = new LocalRaceHost();
const achievements = localAchievementReader(() => host.readCompletedRaceTimes());
async function renderAchievements(){
 const entries=await Promise.all(raceAchievements.list().map(item=>achievements.getAchievement(item.id)));
 get('achievements').replaceChildren(...entries.map(({definition,state})=>{const li=document.createElement('li');li.textContent=(typeof definition.title==='string'?definition.title:definition.title.en)+' · '+state.progress+'/'+definition.progress.target+(state.unlocked?' ✓':'');return li;}));
 }
const start = get('start');
const checkpoints = get('checkpoints');
try {
  const response = await fetch('/sharpy.activity.json');
  if (!response.ok) throw new Error('manifest unavailable');
  const activity = openRace(await response.json());
  document.title=activity.getName('en');
  for(let i=0;i<9;i++){
    const button=document.createElement('button');
    button.textContent='Checkpoint '+(i+1);
    button.addEventListener('click',()=> {host.collect(i,Date.now());render();void renderAchievements();});
    checkpoints.append(button);
  }
  function render(){
    const state=host.overview(Date.now());
    get('clock').textContent=state.clock;get('status').textContent=state.status+' · '+state.found.length+'/'+state.total;
    get('hint').textContent='Clue stage '+state.clueStage;
    get('progress').value=state.found.length;
    Array.from(checkpoints.children).forEach((button,i)=>{button.disabled=state.status!=='running'||state.found.includes(i);});
    if(state.status==='completed'||state.status==='expired'){start.textContent='Start another race';start.disabled=false;}
    if(state.leaderboard.length)get('times').replaceChildren(...state.leaderboard.map(value=>{const li=document.createElement('li');li.textContent=value;return li;}));
  }
  start.addEventListener('click',()=>{host.signContract(Date.now());start.disabled=true;get('race').hidden=false;render();});
  const timer=setInterval(render,200);
  addEventListener('pagehide',()=>clearInterval(timer),{once:true});
  render();
  await renderAchievements();
}catch{get('error').textContent='Could not load the activity.';start.disabled=true;}
