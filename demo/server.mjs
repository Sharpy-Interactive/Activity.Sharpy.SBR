import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const files=new Map([
 ['/',['demo/index.html','text/html']], ['/demo/style.css',['demo/style.css','text/css']], ['/demo/preview.mjs',['demo/preview.mjs','text/javascript']],
 ['/dist/demo/activity.js',['dist/demo/activity.js','text/javascript']], ['/dist/src/race.js',['dist/src/race.js','text/javascript']],
 ['/dist/src/race-time.js',['dist/src/race-time.js','text/javascript']], ['/dist/src/race-rules.js',['dist/src/race-rules.js','text/javascript']], ['/sharpy.activity.json',['sharpy.activity.json','application/json']],
 ['/sdk/activities.js',['node_modules/@sharpichka/sdk/dist/activities.js','text/javascript']], ['/sdk/core.js',['node_modules/@sharpichka/sdk/dist/core.js','text/javascript']],
]);
createServer(async(req,res)=>{
  const item=files.get(req.url);
  if(!['GET','HEAD'].includes(req.method)||!item){res.writeHead(404).end();return;}
  try{const bytes=await readFile(new URL('../'+item[0],import.meta.url));res.writeHead(200,{'content-type':item[1]+'; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; script-src 'self' 'sha256-uTYcLR0mm4uNz0vYwioGURrcAjfkMH6YrT4WbzpiiG0='; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"}).end(req.method==='HEAD'?undefined:bytes);}catch{res.writeHead(404).end();}
}).listen(4174,'127.0.0.1',()=>console.log('Preview: http://127.0.0.1:4174'));
