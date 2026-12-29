import { readFile } from 'node:fs/promises';
import { openRace, LocalRaceHost } from '../dist/demo/activity.js';
const activity = openRace(JSON.parse(await readFile(new URL('../sharpy.activity.json',import.meta.url), 'utf8')));
const host = new LocalRaceHost();
host.signContract(0);
for (let i=0;i<9;i++) host.collect(i,1000*(i+1));
console.log(activity.getName('en'), host.overview(9000));
