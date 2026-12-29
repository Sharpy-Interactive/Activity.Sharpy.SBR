import { parentPort } from 'node:worker_threads';
// Only the two public Worker transport primitives, no production authority.
globalThis.self={postMessage:message=>parentPort.postMessage(message),addEventListener:(kind,callback)=>{if(kind==='message')parentPort.on('message',data=>callback({data}));}};
await import('../dist/worker/activity.js');
