// 2026-12-30 (user「まだ再読み込みする」, MC-70 on an iPhone 17 Pro; docs/trial-memory-2-2026-12-30.md) A Worker that has worked a ship out is ended and a new one takes the ship over: what comes after, a trial, an edit, its figures, is what the
// first Worker would have answered, and nothing is worked out twice.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test'),{performance}=require('node:perf_hooks'),{createHash}=require('node:crypto');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),engine=fs.readFileSync(path.join(root,'js/engine.js'),'utf8'),helper=app.split('\n').find(line=>line.startsWith('function engineShipState('));
// a store of the device, as far as the hand-over uses one
function device(){const dbs=new Map();return {dbs,open(name,own=v=>v){const rq={};setTimeout(()=>{let d=dbs.get(name);const made=!d;if(made)dbs.set(name,d=new Map());rq.result={createObjectStore(s){d.set(s,new Map());},close(){},transaction(s){const tx={},store=()=>d.get(s);let open=0;const end=()=>{if(!open)setTimeout(()=>tx.oncomplete?.(),0);},ask=f=>{const q={};open++;setTimeout(()=>{q.result=f();q.onsuccess?.();open--;end();},0);return q;};
 tx.objectStore=()=>({put:(v,k)=>{const c=structuredClone(v);return ask(()=>{store().set(k,c);});},get:k=>ask(()=>own(store().get(k))),clear:()=>ask(()=>store().clear()),delete:k=>ask(()=>store().delete(k))});return tx;}};if(made)rq.onupgradeneeded?.();rq.onsuccess?.();},0);return rq;}};}
// what the store gives back belongs to the page that asks, as in a browser: Core weighs an array by what it is (instanceof Float32Array)
const OWN=`(v=>{const seen=new Map();return (function own(v){if(!v||typeof v!=='object')return v;if(seen.has(v))return seen.get(v);const kind=Object.prototype.toString.call(v).slice(8,-1);let out;if(/Array$/.test(kind)&&kind!=='Array'){seen.set(v,out=new globalThis[kind](v));return out;}
 if(kind==='Map'){seen.set(v,out=new Map());for(const [k,x] of v)out.set(own(k),own(x));return out;}if(kind==='Set'){seen.set(v,out=new Set());for(const x of v)out.add(own(x));return out;}out=kind==='Array'?new Array(v.length):{};seen.set(v,out);for(const k of Object.keys(v))out[k]=own(v[k]);return out;})(v);})`;
function fixture(device){
 let own=null;const indexedDB=device&&{open:name=>device.open(name,v=>own(v))},cx=vm.createContext({console,performance,setTimeout,clearTimeout,structuredClone,indexedDB,...require('./helpers/example-reader.cjs')(root)});
 own=vm.runInContext(OWN,cx);for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
 vm.runInContext('const C=Core;'+helper,cx);const {E,state}=vm.runInContext('({E:YardEngine,state:engineShipState})',cx),messages=[];let wake=()=>{};
 const scope={postMessage(m){if(m.type!=='ready')messages.push(structuredClone(m));wake();}};E.listenWorker(scope);
 const until=f=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('no answer: '+messages.map(m=>m.type).join())),200000);wake=()=>{const e=messages.find(m=>m.type==='error');if(e){clearTimeout(t);reject(Error(e.message));}const m=messages.find(f);if(m){clearTimeout(t);resolve(m);}};wake();});
 return {C:vm.runInContext('Core',cx),state,messages,design:key=>JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'data/examples/'+key+'/design.json.gz')))),send:data=>scope.onmessage({data}),until};
}
const sig=v=>{const h=createHash('sha256');(function put(v){if(ArrayBuffer.isView(v))h.update(Buffer.from(v.buffer,v.byteOffset,v.byteLength));else if(Array.isArray(v)){h.update('[');v.forEach(put);}else if(v&&typeof v==='object'){if(v instanceof Map||Object.prototype.toString.call(v)==='[object Map]'){for(const [k,x] of v){put(k);put(x);}return;}for(const k of Object.keys(v).sort())if(!/Ms$|^ms$/.test(k)){h.update(k);put(v[k]);}}else h.update(String(v)+';');})(v);return h.digest('hex');};
const KEY=process.env.KS_KEY||'gozanti';
const first=(async()=>{
 const store=device(),a=fixture(store);a.send({type:'build',id:1,key:KEY});const ship=JSON.parse((await a.until(m=>m.type==='built')).state);ship.saveId='mine';ship._client=true;
 a.send({type:'update',gen:1,designId:'mine',state:a.state(ship),what:['all'],reset:true,view:{}});const own=await a.until(m=>m.type==='stats'&&!m.early);if(own.deckHeatM3)ship.deckHeatM3=own.deckHeatM3;
 const settled=JSON.parse(a.messages.filter(m=>m.state&&m.type!=='built').at(-1).state);if(own.deckHeatM3)settled.deckHeatM3=own.deckHeatM3;
 a.send({type:'handOver',id:2,key:'k1',gen:1});const said=await a.until(m=>m.type==='handOver');return {store,a,settled,said,own};
})();
test('the new Worker has the ship, and the record is gone from the device',async()=>{
 const {store,said}=await first;assert.equal(said.ok,true);const b=fixture(store);b.send({type:'takeOver',id:3,key:'other',gen:1});assert.equal((await b.until(m=>m.type==='takeOver')).ok,false,'only its own record');
 assert.equal(store.dbs.get('ks-handover').get('rec').size,0);
});
test('a trial and an edit after the hand-over are those of the Worker that went on',async()=>{
 const {store,a,settled}=await first;a.send({type:'handOver',id:12,key:'k2',gen:1});assert.equal((await a.until(m=>m.type==='handOver'&&m.id===12)).ok,true);
 const b=fixture(store);b.send({type:'takeOver',id:3,key:'k2',gen:1});assert.equal((await b.until(m=>m.type==='takeOver')).ok,true);
 const design=JSON.parse(JSON.stringify(a.C.serialize(JSON.parse(JSON.stringify(settled))))),out=[];
 for(const f of [a,b]){f.send({type:'fleet',id:20,design:JSON.parse(JSON.stringify(design)),trial:true,lean:true,profileKnown:true,statsKnown:true});const r=await f.until(m=>m.type==='fleet'&&m.id===20);assert.equal(r.src,'editor','made from the ship that is there, not from the file');out.push([sig(r.geometry),sig(r.radial),sig(r.design)]);f.send({type:'trialEnd'});}
 assert.deepEqual(out[1],out[0],'the trial\'s model');
 const next=JSON.parse(JSON.stringify(settled));next.saveId='mine';next._client=true;const g=next.fits.find(f=>a.C.FITS[f.k].cat==='w')||next.fits[0];g.p[0]+=.5;const edits=[];
 for(const f of [a,b]){f.send({type:'update',gen:2,designId:'mine',state:f.state(next),what:['fits'],reset:false,view:{}});const s=await f.until(m=>m.type==='stats'&&m.gen===2),geo=f.messages.find(m=>m.type==='geometry'&&m.gen===2);edits.push([sig(s.stats),sig(s.profile),sig(geo.geos),geo.state]);}
 assert.equal(edits[1][3],edits[0][3],'the design');assert.equal(edits[1][0],edits[0][0],'figures');assert.equal(edits[1][1],edits[0][1],'profile');assert.equal(edits[1][2],edits[0][2],'meshes');
});
test('no hand-over while figures are owed or a trial stands, nor without a store',async()=>{
 const {a}=await first;a.send({type:'handOver',id:30,key:'k3',gen:99});assert.equal((await a.until(m=>m.type==='handOver'&&m.id===30)).ok,false,'another edit than the one on the screen');
 const c=fixture(undefined);c.send({type:'handOver',id:31,key:'k4',gen:1});assert.equal((await c.until(m=>m.type==='handOver')).ok,false);
});
