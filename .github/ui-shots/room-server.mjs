// The room server (server/online-rooms/worker.js, unchanged) on this machine alone, on Node's own SQLite. Only for trying the page with two browsers. node room-server.mjs WORKER.JS PORT ORIGINS
import {DatabaseSync} from 'node:sqlite';import http from 'node:http';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
const [,,file,port,ORIGINS]=process.argv,Real=Response;
globalThis.Response=class extends Real{constructor(b,o={}){if(o.status===101){super(null,{headers:o.headers});Object.defineProperty(this,'status',{value:101});this.webSocket=o.webSocket;}else super(b,o);}};
globalThis.WebSocketRequestResponsePair=class{};
class End{constructor(){this.q=[];}send(t){this.out?this.out(t):this.q.push(t);}flow(f){this.out=f;for(const t of this.q)f(t);this.q=[];}close(){this.shut?.();}serializeAttachment(a){this.at=a;}deserializeAttachment(){return this.at;}}
globalThis.WebSocketPair=class{constructor(){const e=new End();this[0]=e;this[1]=e;}};
class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env;}}globalThis.DurableObject=DurableObject;
const tmp=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'room-')),'w.mjs');fs.writeFileSync(tmp,fs.readFileSync(file,'utf8').replace(/import \{DurableObject\} from 'cloudflare:workers';/,''));const W=await import(pathToFileURL(tmp));
const env={ORIGINS},space=Cls=>{const all=new Map();return {idFromName:n=>n,get(n){if(!all.has(n)){let db=new DatabaseSync(':memory:');const socks=[],ctx={storage:{sql:{exec(q,...a){if(!a.length&&/;\s*\S/.test(q)){db.exec(q);return {toArray:()=>[]};}const r=db.prepare(q).all(...a);return {toArray:()=>r,one:()=>r[0]};}},setAlarm:async()=>{},deleteAlarm:async()=>{},deleteAll:async()=>{db=new DatabaseSync(':memory:');}},
 setWebSocketAutoResponse(){},acceptWebSocket(s,tags){s.tags=tags;socks.push(s);s.gone=()=>{const i=socks.indexOf(s);if(i>=0)socks.splice(i,1);};},getWebSockets:t=>socks.filter(s=>!t||s.tags.includes(t))};all.set(n,new Cls(ctx,env));}return all.get(n);}};};
env.ROOM=space(W.Room);env.GATE=space(W.Gate);
const ask=(q,body)=>new Request('http://127.0.0.1:'+port+q.url,{method:q.method,headers:Object.entries(q.headers).filter(([k])=>!['connection','host','keep-alive','transfer-encoding'].includes(k)),...(body?.length?{body}:{})});
const srv=http.createServer(async(q,a)=>{const l=[];for await(const c of q)l.push(c);try{const r=await W.default.fetch(ask(q,Buffer.concat(l)),env);a.writeHead(r.status,Object.fromEntries(r.headers));a.end(Buffer.from(await r.arrayBuffer()));}catch(e){console.error(e);a.writeHead(500);a.end();}});
srv.on('upgrade',async(q,s)=>{s.on('error',()=>{});const r=await W.default.fetch(ask(q),env);if(r.status!==101){s.end(`HTTP/1.1 ${r.status} no\r\n\r\n`);return;}const e=r.webSocket;
 s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Protocol: ks-room\r\nSec-WebSocket-Accept: '+createHash('sha1').update(q.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')+'\r\n\r\n');
 e.flow(t=>{const b=Buffer.from(t),h=b.length<126?Buffer.from([0x81,b.length]):Buffer.from([0x81,126,b.length>>8,b.length&255]);if(!s.destroyed)s.write(Buffer.concat([h,b]));});e.shut=()=>s.end(Buffer.from([0x88,0]));s.on('close',()=>e.gone());s.on('data',b=>{if((b[0]&15)===8)s.end();});});
srv.listen(+port,'127.0.0.1',()=>console.log('room server ready'));
