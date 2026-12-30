// 2026-12-30 (user「まだ再読み込みする」「17pro」「負荷の高いところで流し込む処理を時間がかかってでも少なくする」; docs/trial-memory-2-2026-12-30.md) On a phone: which heavy stage the page was in when its browser ended it, the Worker put away once it has
// worked long, one heavy thing at a time in a trial, and the hand-over in pieces.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),engine=fs.readFileSync(path.join(root,'js/engine.js'),'utf8');
const cut=(from,to)=>{const a=app.indexOf(from),b=app.indexOf(to,a);assert.ok(a>=0&&b>a,from);return app.slice(a,b);};
const stages=cut("const PAGE_STAGE='yard.pageStage'",'async function engineRenew(){');
const tabOf=()=>{const m=new Map();return {m,getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
const page=(tab,{phone=true,version='abcdef0123',name='MC-70',shares}={})=>{const on={},cx={window:{sessionStorage:tab,KS_FILES:{hashes:{'js/app.js':version}}},ship:{name},heavyPage:()=>phone,esc:s=>String(s).replace(/</g,'&lt;'),addEventListener:(k,f)=>{on[k]=f;},...(shares?{loadShare:x=>shares.push(x)}:{})};return {on,...vm.runInNewContext('(()=>{'+stages+'return {set:pageStage,read:pageStageRead,now:()=>pageStageNow};})()',cx)};};
test('a page that was ended says at which stage, of which ship and in which version',()=>{
 const tab=tabOf(),a=page(tab);assert.equal(a.read(),'');a.set('model');const b=page(tab,{version:'123456789'}).read();
 assert.match(b,/「MC-70」/);assert.match(b,/公試用の3Dモデルを作っている時に/);assert.match(b,/版 abcdef → 123456/);assert.equal(page(tab).read(),'','said once');
});
test('nothing is said after an ordinary leave, a stage that ended, on a computer, or without a store',()=>{
 let tab=tabOf(),a=page(tab);a.read();a.set('draw');a.on.pagehide();assert.equal(page(tab).read(),'');a=page(tab);a.set('open');a.set(null);assert.equal(page(tab).read(),'');
 a=page(tab,{phone:false});a.set('open');assert.equal(tab.m.size,0);const none=page({getItem(){throw Error('no');},setItem(){throw Error('no');},removeItem(){throw Error('no');}});none.set('open');assert.equal(none.read(),'');
 tab.setItem('yard.pageStage','{"s":"model","name":"<b>"}');assert.match(page(tab).read(),/&lt;b>/);
});
test('the loading screen hears how far the wait is',()=>{const shares=[],a=page(tabOf(),{shares});for(const s of ['renew','model','draw'])a.set(s);a.set(null);assert.deepEqual(shares,[.1,.3,.9]);});
test('a trial\'s target ship waits on a phone until the flight has run a while',async()=>{
 const code=cut('async function trialCalm(','\nasync function trialTargetsBattle('),make=(phone,trial,at)=>{const clock={t:at};return {clock,calm:vm.runInNewContext('('+code+')',{heavyPage:()=>phone,trial,performance:{now:()=>clock.t},setTimeout:f=>{clock.t+=100;setImmediate(f);},Promise})};};
 assert.equal(await make(false,{resetGen:1}).calm(1),true);const trial={resetGen:1,on:true,startedAt:1000},q=make(true,trial,1000);assert.equal(await q.calm(1),true);assert.ok(q.clock.t>5000&&q.clock.t<5300);
 trial.resetGen=2;assert.equal(await make(true,trial,1000).calm(1),false,'another flight has begun');
});
test('the Worker is put away only when its answers are here and it has worked long',()=>{
 const code=cut('const RENEW_WORK=6000','// What a phone\'s page was about')+cut('async function engineRenew(){','function enginePending()'),run=(eng,over={})=>{const calls=[];const cx={eng,ship:{},dragSnap:null,pageStageNow:null,pageStage(){},YardEngineClient:{renew:async g=>{calls.push(g);return true;}},...over};return vm.runInNewContext('(()=>{'+code+'return engineRenew;})()',cx)().then(r=>[r,calls.length]);};
 const calm=()=>({gen:4,sentGen:4,statsGen:4,adoptedGen:4,geoGen:4,work:9000});
 return Promise.all([run(calm()),run({...calm(),work:500}),run({...calm(),statsGen:3}),run({...calm(),waiting:true}),run({...calm(),uploading:1}),run(calm(),{dragSnap:{}})]).then(r=>assert.deepEqual(r,[[true,1],[false,0],[false,0],[false,0],[false,0],[false,0]]));
});
test('between two long pieces of work the page changes the Worker and has the new one go on; an edit made meanwhile is left alone',async()=>{
 const code='const OPEN_SHARE=.92;'+cut('const APART_REST=','async function engineRenew()'),run=async(eng,gen,renew=async()=>true)=>{const said=[],cx={eng,pageStageNow:'open',loadShare:k=>said.push(k),setTimeout:f=>f(),YardEngineClient:{renew:async g=>{said.push('renew '+g);return renew();},post:m=>said.push(m.type+' '+m.gen)}};await vm.runInNewContext('(()=>{'+code+'return onEngineApart;})()',cx)({gen,next:'shapes'});return said.join();};
 assert.equal(await run({gen:3,sentGen:3},3),'0.75,renew 3,goOn 3');assert.equal(await run({gen:4,sentGen:3},3),'goOn 3');assert.equal(await run({gen:3,sentGen:3},3,async()=>{throw Error('lost');}),'0.75,renew 3,goOn 3','the same Worker goes on where there is no other');
});
test('while a design opens, how far the wait is keeps moving, and stops with the stage',()=>{
 const code=cut('const OPEN_SHARE=','// Between two long pieces of'),run=(phone,text)=>{const said=[],clock={t:0};let tick=null;const cx={YardEngineClient:{renew:phone},heavyPage:()=>phone,pageStageNow:'open',loadShare:k=>said.push(k),performance:{now:()=>clock.t},setInterval:f=>(tick=f,1),clearInterval:()=>{tick=null;}};vm.createContext(cx);vm.runInContext(code+';openShare('+text+')',cx);
  return {said,cx,on:ms=>{for(let i=0;i<ms&&tick;i+=400){clock.t+=400;tick();}},live:()=>!!tick};};
 const q=run(true,1.5e6);q.on(60000);assert.ok(q.said.every((x,i)=>!i||x>q.said[i-1]),'always onward');assert.ok(q.said[36]>.3&&q.said[36]<.45,'a quarter of the time: '+q.said[36]);assert.ok(q.said.at(-1)>.7&&q.said.at(-1)<.8,'after a minute: '+q.said.at(-1));q.on(300000);assert.ok(q.said.at(-1)<.92,'never to the end');
 const n=q.said.length;q.cx.pageStageNow='figures';q.on(400);assert.equal(q.said.length,n);assert.equal(q.live(),false);
 const d=run(false,1.5e6);d.on(30000);assert.ok(Math.abs(d.said.at(-1)-q.said[149])<.01,'twice as fast where one Worker does it all');
});
test('what a ship knows goes over in pieces, each made when the one before is away: shared things once, in the order they stood',()=>{
 const code=engine.slice(engine.indexOf('const HAND_PIECE'),engine.indexOf('\n// Exact authored pick geometry')),make=(piece,list)=>vm.runInNewContext('(()=>{'+code.replace('HAND_PIECE = 8e6','HAND_PIECE = '+piece).replace('HAND_LIST = 256','HAND_LIST = '+list)+'return {ownPieces,ownTaken,Map,Set,Array};})()',{SHIP_SKIP:new Set(['_client'])});
 for(const [size,entries] of [[8e6,256],[2000,16],[1,2]]){
  const w=make(size,entries),rd=make(size,entries),own=v=>{const seen=new Map();return (function go(v){if(!v||typeof v!=='object'||ArrayBuffer.isView(v))return v;if(seen.has(v))return seen.get(v);const k=Object.prototype.toString.call(v);let o;if(k==='[object Map]'){seen.set(v,o=new rd.Map());for(const [a,b] of v)o.set(go(a),go(b));}else if(k==='[object Set]'){seen.set(v,o=new rd.Set());for(const a of v)o.add(go(a));}else{seen.set(v,o=Array.isArray(v)?new rd.Array(v.length):{});for(const a of Object.keys(v))o[a]=go(v[a]);}return o;})(v);};
  const long=w.Array.from({length:3000},(_,i)=>i/7),bits=new Float32Array(3000).fill(.1),corner=w.Array.of(1.5,2,3),faces=w.Array.from({length:900},(_,i)=>({i,at:i%3?corner:w.Array.of(i,0,1),none:undefined,f(){}})),part={id:7,k:'x',_shape:{a:long,b:bits,again:long,corner,sec:null}},loop={name:'ring'};loop.self=loop;
  const ship={parts:[part,{id:8}],fits:[{id:7,_on:part}],hatches:[],hull:{L:1},_client:true,_info:{t:bits,p:part,loop,faces,byFace:new w.Map(faces.map(f=>[f,f.i])),some:new w.Set(faces.slice(0,300)),geoFlat:long,holes:w.Array.of(null,undefined,'x')}};ship._info.back=ship;
  const pieces=[];for(const p of w.ownPieces(ship,{_hand:{faces,n:NaN}}))pieces.push(own(p));if(size<8e6)assert.ok(pieces.length>20,'in many pieces');
  const fresh={parts:[{id:7,k:'x'},{id:8}],fits:[{id:7}],hatches:[],hull:{L:1}},put=rd.ownTaken(fresh);for(const p of pieces)put(p);const i=fresh._info,s=fresh.parts[0]._shape,plain=v=>JSON.stringify(v);
  assert.equal(fresh._client,undefined);assert.equal(plain(s.a),plain(long));assert.equal(s.a,s.again);assert.deepEqual([...s.b],[...bits]);assert.equal(i.p,fresh.parts[0]);assert.equal(fresh.fits[0]._on,fresh.parts[0]);assert.equal(i.back,fresh);assert.equal(i.loop.self,i.loop);assert.equal('geoFlat' in i&&i.geoFlat!==undefined,false);
  assert.equal(plain(i.faces),plain(faces));assert.equal(fresh._hand.faces,i.faces,'one list, not two');assert.ok(Number.isNaN(fresh._hand.n));assert.ok(i.faces.every((f,k)=>k%3===0||f.at===s.corner),'one corner');assert.ok('none' in i.faces[5]);
  assert.equal([...i.byFace.keys()].map(f=>f.i).join(),faces.map(f=>f.i).join());assert.ok([...i.byFace.keys()].every((f,k)=>f===i.faces[k]));assert.ok([...i.some].every((f,k)=>f===i.faces[k]));assert.equal(i.some.size,300);assert.equal(i.holes.length,3);assert.equal(i.holes[1],undefined);
 }
});
test('the notice stands on the title itself, which covers the page\'s notices, and is there in English',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),lang=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8'),at=html.indexOf('id="title"');assert.ok(at>0&&html.indexOf('id="pageEnded"')>at&&html.indexOf('id="pageEnded"')<html.indexOf('</footer>',at));assert.match(app,/p = \$\('#pageEnded'\)/);
 for(const s of ['open','figures','renew','model','draw','targets']){const tab=tabOf();tab.setItem('yard.pageStage',JSON.stringify({s,name:'{0}',v:'{1}'}));assert.ok(lang.includes('"'+page(tab,{version:'{1}'}).read()+'"'),s);}
});
