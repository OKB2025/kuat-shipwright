// 2026-12-30 (docs/example-figures-first-2026-12-30.md) A bundled ship opened in the editor shows its shipped figures with its shape; the Worker's own follow, and are the same.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test'),{performance}=require('node:perf_hooks');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),helper=app.split('\n').find(line=>line.startsWith('function engineShipState('));
const sorted=o=>JSON.stringify(o,(k,v)=>typeof v==='number'&&!Number.isFinite(v)?String(v):v&&typeof v==='object'&&!Array.isArray(v)&&!ArrayBuffer.isView(v)?Object.fromEntries(Object.keys(v).sort().map(x=>[x,v[x]])):v);
function fixture(){
 const cx=vm.createContext({console,performance,setTimeout,clearTimeout,structuredClone,...require('./helpers/example-reader.cjs')(root)});
 for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
 vm.runInContext('const C=Core;'+helper,cx);const {E,state}=vm.runInContext('({E:YardEngine,state:engineShipState})',cx),messages=[];let wake=()=>{};
 const scope={postMessage(m){if(m.type!=='ready')messages.push(structuredClone(m));wake();}};E.listenWorker(scope);
 const until=f=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('no answer: '+messages.map(m=>m.type).join())),100000);wake=()=>{const e=messages.find(m=>m.type==='error');if(e){clearTimeout(t);reject(Error(e.message));}const m=messages.find(f);if(m){clearTimeout(t);resolve(m);}};wake();});
 return {state,messages,send:data=>scope.onmessage({data}),until};
}
const doctrine={type:'freighter'};
async function open(key){const f=fixture();f.send({type:'build',id:1,key,doctrine});const built=await f.until(m=>m.type==='built'),ship=JSON.parse(built.state);ship.saveId='mine';ship._client=true;return {f,built,ship};}
test('the shipped figures come with the shape, before the calculation, and the calculation gives the same',async()=>{
 const {f,built,ship}=await open('gozanti');assert.deepEqual(ship.doctrine,doctrine,'the player\'s doctrine is in the design that is opened');assert.equal(f.state(ship),built.state);
 f.send({type:'update',gen:1,state:f.state(ship),what:['all'],reset:true,view:{deferSurfaces:true}});const own=await f.until(m=>m.type==='stats'&&!m.early),order=f.messages.map(m=>m.type+(m.early?' early':'')),early=f.messages.find(m=>m.early);
 assert.ok(early,'shipped figures first: '+order);assert.ok(order.indexOf('stats early')<order.indexOf('surfaceGeometry'),order.join());assert.equal(order.indexOf('stats early'),order.indexOf('geometry')+1);assert.equal(early.interior,undefined);assert.ok(own.interior?.zones);
 const skip=new Set(['doctrine']);for(const [name,a,b] of [['figures',early.stats,own.stats],['profile',early.profile,own.profile]])for(const k of new Set([...Object.keys(a),...Object.keys(b)]))if(!skip.has(k))assert.equal(sorted(a[k]),sorted(b[k]),name+' '+k);
});
test('a design that was changed, or that is only an update of the one on the screen, waits for its own figures',async()=>{
 for(const change of [s=>{s.name='別の艦';},null]){const {f,ship}=await open('gozanti');change?.(ship);f.send({type:'update',gen:1,state:f.state(ship),what:['all'],reset:!!change,stats:change?undefined:false,view:{}});await f.until(m=>m.type===(change?'stats':'geometry'));assert.equal(f.messages.filter(m=>m.early).length,0);}
});
test('the page keeps no early figures as finished ones, and shows its tables as being worked out',()=>{
 assert.match(app,/if \(S && eng\.statsGen === eng\.gen && !eng\.interior\?\.early\) Object\.assign\(kept/);assert.match(app,/eng\.interior\.early\|\|eng\.statsMs>5000/);assert.match(app,/eng\.interior=msg\.early\?\{early:true,S,zones:null,decks:null,key:null\}/);
});
test('the page puts nothing of its own on the design it opened, so that what it sends back is what the Worker built',async()=>{
 const {f,built}=await open('gozanti'),key=JSON.parse(built.state).family;assert.equal(key,'ex:gozanti');const body=app.slice(app.indexOf('async function openExample(key)')),made=body.slice(body.indexOf('JSON.parse(r.state)'),body.indexOf('setShip('));assert.ok(made.length>20);assert.doesNotMatch(made,/\bs\.\w+\s*=[^=]/);
});
