// 2026-12-30 (user「MC-70も重い、公試に出そうとするとiPhone特有の再読み込みが入る」; docs/trial-memory-2026-12-30.md) A trial from the design screen of a phone: the same model as before without the copies made beside it, answered before
// the figures that the Worker still owes, and a page that was ended while a trial loaded comes back to a lighter one.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test'),{performance}=require('node:perf_hooks'),{createHash}=require('node:crypto');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),helper=app.split('\n').find(line=>line.startsWith('function engineShipState('));
const sorted=o=>JSON.stringify(o,(k,v)=>typeof v==='number'&&!Number.isFinite(v)?String(v):v&&typeof v==='object'&&!Array.isArray(v)&&!ArrayBuffer.isView(v)?Object.fromEntries(Object.keys(v).sort().map(x=>[x,v[x]])):v);
function fixture(){
 const cx=vm.createContext({console,performance,setTimeout,clearTimeout,structuredClone,...require('./helpers/example-reader.cjs')(root)});
 for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
 vm.runInContext('const C=Core;'+helper,cx);const {E,state}=vm.runInContext('({E:YardEngine,state:engineShipState})',cx),messages=[];let wake=()=>{};
 const scope={postMessage(m){if(m.type!=='ready')messages.push(structuredClone(m));wake();}};E.listenWorker(scope);
 const until=f=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('no answer: '+messages.map(m=>m.type).join())),100000);wake=()=>{const e=messages.find(m=>m.type==='error');if(e){clearTimeout(t);reject(Error(e.message));}const m=messages.find(f);if(m){clearTimeout(t);resolve(m);}};wake();});
 const C=vm.runInContext('Core',cx);return {C,cx,state,messages,kept:()=>E.fleetRecordSizes().length,serial:()=>JSON.parse(JSON.stringify(C.serialize(JSON.parse(messages.filter(m=>m.state&&m.type!=='built').at(-1).state)))),design:key=>JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'data/examples/'+key+'/design.json.gz')))),send:data=>scope.onmessage({data}),until};
}

const digest=g=>{const h=createHash('sha256');(function put(v){if(ArrayBuffer.isView(v))h.update(Buffer.from(v.buffer,v.byteOffset,v.byteLength));else if(Array.isArray(v)){h.update('[');v.forEach(put);}else if(v&&typeof v==='object')for(const k of Object.keys(v).sort()){h.update(k);put(v[k]);}else h.update(String(v)+';');})(g);return h.digest('hex');};
async function open(key){const f=fixture();f.send({type:'build',id:1,key});const built=await f.until(m=>m.type==='built'),ship=JSON.parse(built.state);ship.saveId='mine';ship._client=true;f.send({type:'update',gen:1,state:f.state(ship),what:['all'],reset:true,view:{}});return {f};}
test('a lean trial has the very model of an ordinary one, and leaves no record behind',async()=>{
 const {f}=await open('gozanti');await f.until(m=>m.type==='stats'&&!m.early);const d=f.serial(),ask=(id,more)=>{f.send({type:'fleet',id,design:JSON.parse(JSON.stringify(d)),trial:true,profileKnown:true,statsKnown:true,...more});return f.until(m=>m.type==='fleet'&&m.id===id);};
 const lean=await ask(5,{lean:true});assert.equal(lean.src,'editor');assert.equal(lean.cacheSaved,false);assert.equal(f.kept(),0,'the Worker keeps nothing of it');const full=await ask(6);assert.equal(full.src,'editor');assert.ok(f.kept()>0);
 assert.ok(lean.geometry.turrets.length&&lean.geometry.wreck);assert.equal(digest(lean.geometry),digest(full.geometry));assert.equal(digest(lean.radial),digest(full.radial));assert.equal(digest(lean.design),digest(full.design));
});
test('a trial asked while the Worker works out figures that the page already shows is answered first; they come when the trial is over',async()=>{
 const {f}=await open('gozanti');await f.until(m=>m.early);const d=f.serial();f.send({type:'fleet',id:5,design:d,trial:true,lean:true,profileKnown:true,statsKnown:true});const r=await f.until(m=>m.type==='fleet');
 assert.equal(r.src,'editor');assert.equal(f.messages.some(m=>m.type==='stats'&&!m.early),false,'the figures wait');await new Promise(go=>setTimeout(go,700));assert.equal(f.messages.some(m=>m.type==='stats'&&!m.early),false,'also while the trial is flown');
 f.send({type:'trialEnd'});const own=await f.until(m=>m.type==='stats'&&!m.early);assert.equal(own.gen,1);assert.ok(own.interior?.zones);
});
test('the two trial variants of a surface design share what they come apart into',async()=>{
 const f=fixture();f.send({type:'fleet',id:9,key:'gozanti',trial:true});const r=await f.until(m=>m.type==='fleet');assert.ok(r.geometry.wreck.seeds.length&&!('parts' in r.geometry));
});
test('the library of solids is put down between calculations and gives the same figures when it is made anew',()=>{
 const f=fixture(),C=f.C,read=()=>{const s=C.deserialize(JSON.parse(JSON.stringify(f.design('gozanti'))));C.remount(s);C.syncCompartments(s);return JSON.stringify(C.computeStats(s).mass)+digest(C.surfacePatches(s).map(q=>[q.id,q.area,q.exposed]));},a=read();
 assert.equal(C.solidRest(),true);assert.equal(C.solidRest(),false,'nothing is left to put down');assert.equal(read(),a);
});
test('the mark of a trial that was loading when the page ended is read once and makes this tab\'s next trials light',()=>{
 const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);},code=cut("const TRIAL_MARK=",'async function trialStart('),store=new Map(),tab={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},hide=[];
 const page=()=>vm.runInNewContext('(()=>{const trial={},heavyPage=0,trialPark=0,trialUnpark=0;'+code+'return {mark:trialMark,read:trialMarkRead,light:trialLight};})()',{window:{sessionStorage:tab},clearTimeout,setTimeout,addEventListener:(k,f)=>k==='pagehide'&&hide.push(f)});
 let p=page();assert.equal(p.read(),false);assert.equal(p.light(),false);p.mark(true);hide.splice(0).forEach(f=>f());p=page();assert.equal(p.read(),false,'left in the ordinary way');
 p.mark(true);p=page();assert.equal(p.read(),true,'ended by the browser');assert.equal(p.light(),true);assert.equal(page().read(),false,'once');
 const broken=vm.runInNewContext('(()=>{const trial={},heavyPage=0,trialPark=0,trialUnpark=0;'+code+'return {mark:trialMark,read:trialMarkRead,light:trialLight};})()',{window:{get sessionStorage(){throw Error('no');}},clearTimeout,setTimeout,addEventListener(){}});broken.mark(true);assert.equal(broken.read(),false);assert.equal(broken.light(),false);
});
test('the design screen gives its meshes back for the trial of a phone and has them again after it',()=>{
 const i=app.indexOf('function trialPark('),code=app.slice(i,app.indexOf('// The page that was ended',i)),view={meshes:{hull:1,fits:1,own:1},drop(k){delete this.meshes[k];}},x={view,trial:{},ship:{},meshStore:{geos:{hull:{},fits:{}}},heavyPage:()=>x.phone,phone:false,uploadStored(){x.back=(x.back||0)+1;}};
 const p=vm.runInNewContext('(()=>{'+code+'return {trialPark,trialUnpark};})()',x);p.trialPark();assert.deepEqual(Object.keys(view.meshes),['hull','fits','own'],'not on a computer');p.trialUnpark();assert.equal(x.back,undefined);
 x.phone=true;const q=vm.runInNewContext('(()=>{'+code+'return {trialPark,trialUnpark};})()',x);q.trialPark();assert.deepEqual(Object.keys(view.meshes),['own']);q.trialUnpark();q.trialUnpark();assert.equal(x.back,1);
});
