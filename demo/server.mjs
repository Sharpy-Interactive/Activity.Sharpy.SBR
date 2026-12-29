import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const files=new Map([
 ['/',['demo/index.html','text/html']], ['/demo/index.html',['demo/index.html','text/html']], ['/demo/style.css',['demo/style.css','text/css']], ['/demo/preview.mjs',['demo/preview.mjs','text/javascript']], ['/demo/manifest.mjs',['demo/manifest.mjs','text/javascript']],
 ['/dist/demo/activity.js',['dist/demo/activity.js','text/javascript']], ['/dist/demo/achievements.js',['dist/demo/achievements.js','text/javascript']], ['/dist/src/race.js',['dist/src/race.js','text/javascript']],
 ['/dist/src/race-time.js',['dist/src/race-time.js','text/javascript']], ['/dist/src/race-rules.js',['dist/src/race-rules.js','text/javascript']], ['/dist/src/frontier-achievements.js',['dist/src/frontier-achievements.js','text/javascript']], ['/dist/src/frontier-achievements.json',['dist/src/frontier-achievements.json','application/json']], ['/sharpy.activity.json',['sharpy.activity.json','application/json']],
 ['/sdk/activity-scopes.js',['sdk/activity-scopes.js','text/javascript']], ['/sdk/activities.js',['sdk/activities.js','text/javascript']], ['/sdk/activity-worker.js',['sdk/activity-worker.js','text/javascript']], ['/sdk/achievements.js',['sdk/achievements.js','text/javascript']], ['/sdk/core.js',['sdk/core.js','text/javascript']], ['/sdk/panel-wire.js',['sdk/panel-wire.js','text/javascript']], ['/sdk/panel-scopes.js',['sdk/panel-scopes.js','text/javascript']],
]);
createServer(async(req,res)=>{
  const item=files.get(req.url);
  if(!['GET','HEAD'].includes(req.method)||!item){res.writeHead(404).end();return;}
  try{const bytes=await readFile(new URL('../'+item[0],import.meta.url));res.writeHead(200,{'content-type':item[1]+'; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; script-src 'self' 'sha256-CO/dkN86Jo0fnTlMN7HOvwbuqAJIuU/h50F60Kh3/B4='; style-src 'self'; connect-src 'none'; base-uri 'none'; frame-ancestors 'none'"}).end(req.method==='HEAD'?undefined:bytes);}catch{res.writeHead(404).end();}
}).listen(4174,'127.0.0.1',()=>console.log('Preview: http://127.0.0.1:4174'));
