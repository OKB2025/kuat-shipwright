// 2026-12-31 (docs/calculation-stops-2026-12-31.md) A design whose figures took long has them kept on the device: opened again as it was, by another Worker, it has the very same figures without working them out; after an edit they are worked out.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test'),{performance}=require('node:perf_hooks');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),helper=read('js/app.js').split('\n').find(line=>line.startsWith('function engineShipState('));
// the device's store, as far as DISK uses one
function device(){const dbs=new Map();return {dbs,open(name){const rq={};setTimeout(()=>{let d=dbs.get(name);const made=!d;if(made)dbs.set(name,d=new Map());rq.result={createObjectStore(s){d.set(s,new Map());},close(){},transaction(){const tx={};let open=0;const end=()=>{if(!open)setTimeout(()=>open||tx.oncomplete?.(),0);},ask=f=>{const q={};open++;setTimeout(()=>{q.result=f();q.onsuccess?.();open--;end();},0);return q;};
 tx.objectStore=s=>({put:(v,k)=>{const c=structuredClone(v);return ask(()=>{d.get(s).set(k??c.id,c);});},get:k=>ask(()=>{const v=d.get(s).get(k);return v&&structuredClone(v);}),getAll:()=>ask(()=>[...d.get(s).values()].map(v=>structuredClone(v))),delete:k=>ask(()=>{d.get(s).delete(k);}),clear:()=>ask(()=>d.get(s).clear())});return tx;}};if(made)rq.onupgradeneeded?.();rq.onsuccess?.();},0);return rq;}};}
function worker(store,stamp='0123456789abcdef0123'){
 const cx=vm.createContext({console,performance,setTimeout,clearTimeout,structuredClone,indexedDB:store,KS_SOURCE_STAMP:stamp,...require('./helpers/example-reader.cjs')(root)});for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(file==='js/engine.js'?read(file).replace('const OWN_MS = 3000;','const OWN_MS = 0;'):read(file),cx,{filename:file});
 vm.runInContext('const C=Core;'+helper,cx);const {E,state}=vm.runInContext('({E:YardEngine,state:engineShipState})',cx),messages=[];let wake=()=>{};const scope={postMessage(m){if(m.type!=='ready')messages.push(structuredClone(m));wake();}};E.listenWorker(scope);
 return {C:vm.runInContext('Core',cx),state,messages,send:data=>scope.onmessage({data}),until:f=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('no answer: '+messages.map(m=>m.type).join())),200000);wake=()=>{const e=messages.find(m=>m.type==='error');if(e){clearTimeout(t);reject(Error(e.message));}const m=messages.find(f);if(m){clearTimeout(t);resolve(m);}};wake();})};
}
const plain=v=>JSON.parse(JSON.stringify(v,(k,x)=>ArrayBuffer.isView(x)?Array.from(x):x)),design=key=>JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'data/examples/'+key+'/design.json.gz'))));
const quiet=async w=>{for(let n=-1;n!==w.messages.length;){n=w.messages.length;await new Promise(r=>setTimeout(r,150));}};
async function open(store,ship,gen=1,stamp){const w=worker(store,stamp),t={...ship,saveId:'x'+gen,_client:true};w.send({type:'update',gen,designId:t.saveId,state:w.state(t),what:['all'],reset:true,view:{}});const m=await w.until(m=>m.type==='stats');await quiet(w);return {w,m};}
test('opened again it has the figures that were worked out, and the shape is the same',async()=>{
 const store=device(),first=worker(store),ship=first.C.deserialize(design('gozanti'));delete ship.deckHeatM3;const a=await open(store,ship);assert.ok(!a.m.kept);const kept=[...store.dbs.get('ks-built').get('rec').keys()].filter(k=>k.startsWith('f:'));assert.ok(kept.length>=1);
 const b=await open(store,ship,2);assert.equal(b.m.kept,true,'the very file that was opened first');assert.equal(b.w.messages.filter(m=>m.type==='stats').length,1,'and nothing is worked out behind it');
 for(const k of ['stats','profile','interior','deckHeatM3','placementDraftStatus'])assert.deepEqual(plain(b.m[k]??null),plain(a.m[k]??null),k);
 const geo=w=>plain(w.messages.filter(m=>m.type==='geometry').at(-1).geos);assert.deepEqual(geo(b.w),geo(a.w));
 // as it is saved: what the page holds once the figures are here, through a file and back
 const page=JSON.parse(a.w.messages.filter(m=>m.state).at(-1).state);if(a.m.deckHeatM3>0)page.deckHeatM3=a.m.deckHeatM3;const file=JSON.parse(JSON.stringify(first.C.serialize(page))),c=await open(store,first.C.deserialize(file),3);assert.equal(c.m.kept,true,'the saved design');
 // an edit of it is worked out
 const t=JSON.parse(c.w.messages.filter(m=>m.state).at(-1).state);t.armor.hull+=.1;c.w.send({type:'update',gen:4,designId:'x3',state:c.w.state({...t,_client:true}),what:['hull'],view:{}});const e=await c.w.until(m=>m.type==='stats'&&m.gen===4);assert.ok(!e.kept);assert.notEqual(e.stats.mass,c.m.stats.mass);
 // another version of the game takes none of them
 const d=await open(store,ship,5,'ffffffffffffffffffff');assert.ok(!d.m.kept);
});
test('very many heat paths are kept as columns and read back as they were',()=>{
 const C=worker(device()).C,row=i=>({s:i%3453,d:i%452,cap:1e21*(i%7+1/3),sec:i%9-1,dedicated:i%5===0}),few=Array.from({length:50},(_,i)=>row(i)),many=Array.from({length:400001},(_,i)=>row(i)),kept=structuredClone(C.heatLinksKept(many));
 assert.ok(Array.isArray(C.heatLinksKept(few))&&!Array.isArray(kept)&&kept.n===many.length);assert.deepEqual(plain(C.heatLinksOf({links:C.heatLinksKept(few)})),few);assert.deepEqual(plain(C.heatLinksOf({links:kept})),many);assert.deepEqual(plain(C.heatLinksOf({links:few},{kind:'heat',ok:true})[3]),{...few[3],kind:'heat',ok:true});
});
