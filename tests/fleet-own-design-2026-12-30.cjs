// 2026-12-30 (user「自作設計の計算中に落ちる現象がやはり起きるので重さに合わせて読み込み速度を下げる形にできない？」, docs/fleet-own-design-2026-12-30.md) On a phone a great design of the player's own is made for a battle by several Workers in turn:
// what comes of it is what one Worker makes, and it is taken from the device the next time.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(__dirname,'worker-handover-2026-12-30.cjs'),'utf8'),kit=src.slice(src.indexOf('const root='),src.indexOf('const KEY=')).replace("require('./helpers","require('"+__dirname+"/helpers").replace('vm.createContext({console,',"vm.createContext({KS_SOURCE_STAMP:'a'.repeat(20),console,");
const {device:plain,fixture,sig,engine,app}=new Function('require','process','__dirname','fs','path','vm','assert','performance','createHash',kit+';return {device,fixture,sig,engine,app};')(require,process,__dirname,fs,path,vm,assert,require('node:perf_hooks').performance,require('node:crypto').createHash);
// the store of finished designs as well (two tables, by id), which the hand-over's own does not know
const device=()=>{const d=plain(),built={rec:new Map(),meta:new Map()};return {dbs:d.dbs,built,open(name,own=v=>v){if(name!=='ks-built')return d.open(name,own);const rq={};setTimeout(()=>{rq.result={close(){},createObjectStore(){},transaction(){const tx={},q=(f)=>{const r={};open++;setTimeout(()=>{r.result=f();r.onsuccess?.({target:r});if(!--open)setTimeout(()=>tx.oncomplete?.(),0);},0);return r;};let open=0;
 tx.objectStore=s=>({get:k=>q(()=>own(structuredClone(built[s].get(k)))),getAll:()=>q(()=>[...built[s].values()]),put:v=>{const c=structuredClone(v);return q(()=>{built[s].set(c.id,c);});},delete:k=>q(()=>{built[s].delete(k);})});tx.abort=()=>{};return tx;}};rq.onsuccess?.();},0);return rq;}};};
const KEY=process.env.KS_KEY||'gozanti',design=()=>{const f=fixture(undefined);return JSON.parse(JSON.stringify(f.C.serialize(f.C.deserialize(f.design(KEY)))));};
// the page's side of the engine, with Workers that are the fixture's: how many there were, and all that was posted to each
const client=(store,{pace=()=>({ms:1,rest:0,care:2}),lose=0}={})=>{
 const made=[],code=engine.slice(engine.indexOf('const YardEngineClient = (() => {')),boot=()=>{let f=null,over=false;const w={sent:[],ended:false,terminate(){w.ended=true;over=true;},postMessage(m){w.sent.push(m);if(over)return;const c=structuredClone(m);if(c.type==='make')c.apartMs=0;if(lose&&c.type==='takeOver'&&made.filter(q=>q.sent.some(m=>m.type==='takeOver')).length===lose){setTimeout(()=>w.onmessage({data:{type:'takeOver',id:c.id,ok:false}}),0);return;}f.send(c);}};
  f=fixture(store);const push=f.messages.push.bind(f.messages);f.messages.push=m=>{setTimeout(()=>{if(!over)w.onmessage?.({data:m});},0);return push(m);};made.push(w);return Promise.resolve(w);};
 const cx=vm.createContext({console:{...console,warn(){}},setTimeout,clearTimeout,Worker:class{},Blob,URL,YardWire:{decoder:()=>({decode(){}})},YardEngine:{},KSBoot:{createBackgroundWorker:boot}});vm.runInContext(code+';this.Y=YardEngineClient;',cx);cx.Y.heavy(pace);return {Y:cx.Y,made,start:async()=>{await cx.Y.start(null,{workerReady:boot()});}};
};
const answer=r=>({design:sig(r.design),stats:sig(r.stats),profile:sig(r.profile),geometry:sig(r.geometry),radial:sig(r.radial)});
let kept=null;
test('made by several Workers it is the ship that one makes; they are all gone after it',async()=>{
 const d=design(),one=client(device(),{pace:()=>null});await one.start();const whole=await one.Y.request('fleet',{design:structuredClone(d)});assert.equal(whole.src,'built');assert.equal(one.made.length,1);
 const store=device(),q=client(store);await q.start();const r=await q.Y.request('fleet',{design:structuredClone(d)});assert.equal(r.src,'made');assert.deepEqual(answer(r),answer(whole));
 assert.ok(q.made.length>=4,'several: '+q.made.length);assert.equal(q.made[0].ended,false);assert.ok(q.made.slice(1).every(w=>w.ended));assert.deepEqual(q.made[0].sent.map(m=>[m.type,!!m.keptOnly].join()),['fleet,true']);assert.equal(store.dbs.get('ks-handover-2').get('rec').size,0,'nothing of it is left behind');kept={d,store,whole,q};
});
test('the next time it is taken from the device, by the Worker that is there, and flown from there too',async()=>{
 const {d,store,whole}=kept,main=[...store.built.rec.values()].find(r=>r.state);assert.equal(main.slim,true);assert.equal(main.caches,null);assert.ok([...store.built.rec.keys()].some(k=>/^g\|.*\|m$/.test(k)));
 const q=client(store);await q.start();const r=await q.Y.request('fleet',{design:structuredClone(d)});assert.equal(r.src,'disk');assert.deepEqual(answer(r),answer(whole));assert.equal(q.made.length,1);
 const f=await q.Y.request('fleet',{design:structuredClone(d),trial:true}),one=client(device(),{pace:()=>null});await one.start();const f1=await one.Y.request('fleet',{design:structuredClone(d),trial:true});assert.deepEqual(answer(f),answer(f1));
 const ids=f.design.fits.map(q=>q.id),dirs=ids.flatMap(()=>[0,1,0]),rays=[];for(const y of [q.Y,one.Y])rays.push(await y.request('trialRays',{ids,dirs}));assert.equal(rays[0].ready,true,'the Worker that stays holds the ship that is flown');assert.deepEqual([...rays[0].clear],[...rays[1].clear]);
});
test('a trial that finds another ship in the Worker of the design screen: made once, by others, and taken from the device',async()=>{
 const {d}=kept,q=client(device());await q.start();const r=await q.Y.request('fleet',{design:structuredClone(d),trial:true,lean:true,profileKnown:true,statsKnown:true});assert.equal(r.src,'disk');assert.equal(r.geoCached,true,'the model is not made a second time');
 assert.deepEqual(q.made[0].sent.map(m=>[m.type,!!m.keptOnly,!!m.lean].join()),['fleet,true,true','fleet,false,false']);assert.ok(q.made.slice(1).every(w=>w.ended));
});
test('two asks for heavy designs wait for one another, and a light one does not',async()=>{
 const {d}=kept,q=client(device(),{pace:p=>p.design.name==='light'?null:{ms:1,rest:0,care:2}});await q.start();const both=await Promise.all([q.Y.request('fleet',{design:structuredClone(d),statsOnly:true}),q.Y.request('fleet',{design:{...structuredClone(d),name:'other'},statsOnly:true}),q.Y.request('fleet',{design:{...structuredClone(d),name:'light'},statsOnly:true})]);
 assert.deepEqual(both.map(r=>r.src),['made','made','built']);assert.equal(both[1].design.name,'other');assert.equal(sig(both[0].stats),sig(kept.whole.stats));const firsts=q.made.map(w=>w.sent.findIndex(m=>m.type==='make')).map((i,k)=>i>=0?k:-1).filter(k=>k>=0);assert.equal(firsts.length,2);
});
test('a Worker that finds no ship: the design is still made, by the one that stays',async()=>{
 const {d,whole}=kept,q=client(device(),{lose:1});await q.start();const r=await q.Y.request('fleet',{design:structuredClone(d)});assert.equal(r.src,'built');assert.deepEqual(answer(r),answer(whole));assert.ok(q.made.slice(1).every(w=>w.ended));
});
test('a design that cannot be made says why, once',async()=>{
 const q=client(device());await q.start();await assert.rejects(q.Y.request('fleet',{design:{parts:7}}));assert.equal(q.made.filter(w=>w.sent.some(m=>m.type==='make')).length<=1,true);const r=await q.Y.request('fleet',{design:kept.d,statsOnly:true});assert.equal(r.src,'made','the next one is not held up');
});
test('a phone makes only great designs so',()=>{
 const cut=(a,b)=>{const i=app.indexOf(a);return app.slice(i,app.indexOf(b,i));},run=phone=>vm.runInNewContext('('+cut('function fleetPace(','\n')+')',{heavyPage:()=>phone,MAKE_TEXT:3e5,MAKE_GUNS:150,designCare:()=>0,designPace:(t,g,c)=>({t,g,c})}),big={parts:['x'.repeat(4e5)],fits:[]};
 assert.equal(run(false)({design:big}),null);assert.ok(run(true)({design:big}).t>4e5);assert.equal(run(true)({design:{parts:[],fits:[1]}}),null);assert.equal(run(true)({design:{fits:Array(200).fill(1)}}).g,200);assert.match(app,/YardEngineClient\.heavy\?\.\(fleetPace\)/);
});
