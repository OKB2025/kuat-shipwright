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
const opened=async key=>{
 const store=device(),a=fixture(store);a.send({type:'build',id:1,key});const ship=JSON.parse((await a.until(m=>m.type==='built')).state);ship.saveId='mine';ship._client=true;
 a.send({type:'update',gen:1,designId:'mine',state:a.state(ship),what:['all'],reset:true,view:{}});const own=await a.until(m=>m.type==='stats'&&!m.early);if(own.deckHeatM3)ship.deckHeatM3=own.deckHeatM3;
 const settled=JSON.parse(a.messages.filter(m=>m.state&&m.type!=='built').at(-1).state);if(own.deckHeatM3)settled.deckHeatM3=own.deckHeatM3;
 a.send({type:'handOver',id:2,key:'k1',gen:1});const said=await a.until(m=>m.type==='handOver');return {store,a,settled,said,own};
};
// Has another Worker go on wherever the one at work says that it may, until the figures are here: all that was said, and what came next each time.
const relay=async(f,store,gen,key)=>{const said=[],turns=[];for(;;){const m=await f.until(m=>m.gen===gen&&(m.type==='apart'||m.type==='stats'&&!m.early));if(m.type==='stats')return {f,said:[...said,...f.messages],turns,end:m};
 turns.push(m.next);const k=key+turns.length;f.send({type:'handOver',id:1,key:k,gen});assert.equal((await f.until(m=>m.type==='handOver')).ok,true,m.next);said.push(...f.messages);f=fixture(store);f.send({type:'takeOver',id:2,key:k,gen});assert.equal((await f.until(m=>m.type==='takeOver')).ok,true,m.next);f.send({type:'goOn',gen});}};
const near=(a,b,at)=>{if(typeof a==='number'&&typeof b==='number'&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a)))return;if(!a||!b||typeof a!=='object'||typeof b!=='object')return assert.ok(Object.is(a,b),at);assert.equal(Object.keys(a).sort().join(),Object.keys(b).sort().join(),at);for(const k of Object.keys(a))near(a[k],b[k],at+'.'+k);};
const first=opened(KEY),/* a craft with bodies that are no solids: what they show is found face by face (surfaceOpenTriangles) */craft=process.env.KS_KEY?first:opened('v_19_torrent_remodel');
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
test('a design opened by several Workers in turn, for its rooms and what of its skin is open (a stretch at a time), its shapes, its skin and its figures, is the design one Worker opens',async()=>{
 const {settled,a}=await craft,view={wire:false,deferSurfaces:true},job=f=>({type:'update',gen:5,designId:'other',state:f.state({...JSON.parse(JSON.stringify(settled)),saveId:'other',_client:true}),what:['all'],reset:true,view}),one=fixture(device());one.send(job(one));
 const whole=await one.until(m=>m.type==='stats'&&!m.early),skin=one.messages.find(m=>m.type==='surfaceGeometry');assert.ok(skin);assert.ok(!one.messages.some(m=>m.type==='apart'),'only where it is asked for');
 const store=device(),g=fixture(store);g.send({...job(g),apart:true,apartMs:0,skinMs:process.env.KS_KEY?3000:0/* no more than the least that is done each time */});const {f,said,turns,end}=await relay(g,store,5,'t');
 assert.match(turns.join(' '),/^(skin )+shapes figures( figures)?$/);assert.equal(sig(end.stats),sig(whole.stats),'figures');assert.equal(sig(end.profile),sig(whole.profile),'profile');assert.equal(sig(end.interior),sig(whole.interior),'rooms');
 const s2=said.find(m=>m.type==='surfaceGeometry'),geo=said.find(m=>m.type==='geometry');near(s2.caches,skin.caches,'the skin')/* the plane a face is cut in goes by the first triangle that asked for it (surfaceExposurePlane), and another Worker begins with another: the last digit of a corner may differ */;assert.equal(sig(geo.geos),sig(one.messages.find(m=>m.type==='geometry').geos),'the shapes');
 f.send({type:'goOn',gen:5});f.send({type:'handOver',id:9,key:'t9',gen:5});assert.equal((await f.until(m=>m.type==='handOver'&&m.id===9)).ok,true,'and it can be handed over again');assert.equal(f.messages.filter(m=>m.type==='stats'&&!m.early).length,1,'gone on once');
});
test('an edit that comes between two of them gets the shapes that were still owed',async()=>{
 const {settled}=await first,store=device(),view={wire:false,deferSurfaces:true},f=fixture(store),st=()=>({...JSON.parse(JSON.stringify(settled)),saveId:'other',_client:true});f.send({type:'update',gen:5,designId:'other',state:f.state(st()),what:['all'],reset:true,view,apart:true,apartMs:0});
 assert.match((await f.until(m=>m.type==='apart')).next,/^(skin|shapes)$/);f.send({type:'handOver',id:1,key:'e',gen:5});await f.until(m=>m.type==='handOver');const g=fixture(store);g.send({type:'takeOver',id:2,key:'e',gen:5});await g.until(m=>m.type==='takeOver');
 const next=st();next.fits[0].p[0]+=.25;g.send({type:'update',gen:6,designId:'other',state:g.state(next),what:['fits'],reset:false,view});g.send({type:'goOn',gen:5});const geo=await g.until(m=>m.type==='geometry');assert.equal(geo.gen,6);assert.ok(geo.geos.hull?.n>0||geo.geos.struct?.n>0,'the hull too');
 await g.until(m=>m.type==='stats'&&m.gen===6&&!m.early);assert.ok(!g.messages.some(m=>m.gen===5&&m.type!=='takeOver'));
});
test('a long edit has its figures worked out by another Worker: they are those of the Worker that went on',async()=>{
 const {settled}=await first,edited=f=>{const next=JSON.parse(JSON.stringify(settled));next.saveId='other';next._client=true;next.fits[0].p[0]+=.25;return f.state(next);},open=async f=>{f.send({type:'update',gen:1,designId:'other',state:f.state({...JSON.parse(JSON.stringify(settled)),saveId:'other',_client:true}),what:['all'],reset:true,view:{deferSurfaces:true}});await f.until(m=>m.type==='stats'&&!m.early);},edit=f=>f.send({type:'update',gen:2,designId:'other',state:edited(f),what:['fits'],reset:false,view:{deferSurfaces:true},apart:'figures',apartMs:f===a?1e9:0});
 const store=device(),a=fixture(device()),b=fixture(store);await Promise.all([open(a),open(b)]);edit(a);const whole=await a.until(m=>m.type==='stats'&&m.gen===2&&!m.early);assert.ok(!a.messages.some(m=>m.type==='apart'));
 edit(b);const {said,turns,end}=await relay(b,store,2,'x');assert.match(turns.join(' '),/^figures( figures)?$/);const at=f=>said.findIndex(m=>m.gen===2&&f(m));assert.ok(at(m=>m.type==='geometry')>=0&&at(m=>m.type==='geometry')<at(m=>m.type==='apart'),'the shapes are there before');
 assert.equal(sig(end.stats),sig(whole.stats));assert.equal(sig(end.profile),sig(whole.profile));
});
