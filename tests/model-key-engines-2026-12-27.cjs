// 2026-12-27 (user「直す」, docs/model-key-engines-2026-12-27.md): the examples' stored figures are made by Node and read by every browser. Math.pow, exp, sin, cbrt and the like may
// differ in the last digit from one JavaScript engine to another, and two guns' traverse did: the keys of all the stored figures differed in Chromium and in Safari's engine, and each
// example was worked out again there. The keys now write a number by its first 30 bits (Core.keyNumber). Here the tables are worked out by a Math of other last digits, and the keys must still be the stored ones.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8');
// Another engine: each inexact result goes one double up or down for about two inputs in three, always the same way for the same input. Exact results (whole numbers, quarters) stay, as they do in every engine.
const otherMath=seed=>`(()=>{const f=new Float64Array(1),u=new BigInt64Array(f.buffer),mix=x=>{f[0]=x;const v=u[0];return Number((v^(v>>29n)^(v>>47n))&0xffffn);};
for(const n of ['pow','exp','log','log2','log10','log1p','expm1','sin','cos','tan','asin','acos','atan','atan2','sinh','cosh','tanh','cbrt','hypot']){const g=Math[n];Math[n]=(...a)=>{const r=g(...a);if(!Number.isFinite(r)||Number.isInteger(r*4))return r;
let h=${seed};for(const x of a)h=Math.imul(h^mix(+x),2654435761)>>>7;const k=h%3;if(!k)return r;f[0]=r;u[0]+=k===1?1n:-1n;return f[0];};}})()`;
// 2026-12-28 (docs/same-result-everywhere-2026-12-28.md) js/core.js brings its own functions, so a browser's last digits no longer reach the tables (the test below: engine). The keys are still tried with other last digits, now put into the file's own Math (own).
const START='/* solid library: begin',withOwn=(src,seed)=>{const i=src.indexOf(START);assert.ok(i>0,'the file\'s own Math stands before the solid library');return src.slice(0,i)+otherMath(seed)+';\n'+src.slice(i);};
function load(seed,where='own'){const cx=vm.createContext({console,performance});if(seed&&where==='engine')vm.runInContext(otherMath(seed),cx);for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(seed&&where==='own'&&f==='js/core.js'?withOwn(read(f),seed):read(f),cx,{filename:f});return vm.runInContext('({C:Core,data:YardFleetData})',cx);}
const numbers=(o,f,seen=new Set())=>{if(!o||typeof o!=='object'||seen.has(o))return;seen.add(o);for(const k of Object.keys(o)){const v=o[k];if(typeof v==='number'){const w=f(v);if(!Object.is(w,v))o[k]=w;}else numbers(v,f,seen);}};
const copy=o=>JSON.parse(JSON.stringify(o));

for(const seed of [1,2,3])test('stored figures are good in an engine with other last digits ('+seed+')',()=>{
 const {C,data}=load(seed),plain=load();let moved=0;for(const [k,d] of Object.entries(C.FITS))if(d.traverseDegS!==plain.C.FITS[k].traverseDegS)moved++;assert.ok(moved>10,'the test does change last digits: '+moved);
 assert.equal(C.profileModelKey(),plain.C.profileModelKey());assert.equal(C.costModelSignature(),plain.C.costModelSignature());
 const stored=[];for(const [key,row] of Object.entries(data.designs))stored.push([key,row.model]);
 // Read from the files' heads: the key stands before the figures.
 for(const key of Object.keys(data.blueprints))for(const f of ['prepared','battle']){const file=path.join(root,'data/examples',key,f+'.json.gz');if(!fs.existsSync(file))continue;const t=zlib.gunzipSync(fs.readFileSync(file)).toString('utf8').slice(0,20000),own=n=>{const m=new RegExp('"'+n+'":("[^"]*")').exec(t);return m?JSON.parse(m[1]):undefined;};stored.push([key+' '+f,{modelKey:own('modelKey'),kinds:own('kinds')}]);}
 assert.ok(stored.length>80,'rows, prepared figures and battle records: '+stored.length);const good=load().C,bad=[];
 for(const [key,m] of stored){const kinds=C.storedKinds(m);if(m.modelKey!==good.profileModelKey(kinds))continue;/* old in Node as well: other tests tell of it */if(m.modelKey!==C.profileModelKey(kinds)||m.costSignature!==undefined&&m.costSignature!==C.costModelSignature(kinds))bad.push(key);}
 assert.deepEqual(bad,[]);
});
test('2026-12-28 an engine with other last digits works out the same tables to the last bit',()=>{
 const cx=vm.createContext({});vm.runInContext(otherMath(1),cx);assert.ok([.1,.2,.3,.7,1.3,2.9].some(x=>vm.runInContext('Math.sin('+x+')',cx)!==Math.sin(x)),'the engine is another one');
 const {C}=load(1,'engine'),plain=load().C;assert.equal(JSON.stringify(C.FITS),JSON.stringify(plain.FITS));assert.equal(JSON.stringify(C.PARTS),JSON.stringify(plain.PARTS));
});
test('no number of the tables lies where its last digits decide the key',()=>{
 const {C}=load(),kinds=C.storedKinds({}),key=C.profileModelKey(kinds),cost=C.costModelSignature(kinds),f=new Float64Array(1),u=new BigInt64Array(f.buffer);
 for(const by of [16n,-16n]){const {C:D}=load(),nudge=v=>{if(!Number.isFinite(v)||Number.isInteger(v))return v;f[0]=v;u[0]+=by;return f[0];};
  for(const T of [D.PARTS,D.FITS])for(const k of Object.keys(T)){const row=copy(T[k]);numbers(row,nudge);T[k]=row;}
  // A row copied through JSON is the row the key writes. Should this fail, a table holds a number that lies just between two of 30 bits: change its last digits (or Core.keyNumber).
  assert.equal(D.profileModelKey(kinds),key,'model key, '+by);assert.equal(D.costModelSignature(kinds),cost,'price signature, '+by);}
});
test('a real change of a table still changes the key',()=>{
 const {C}=load(),kinds=C.storedKinds({}),key=C.profileModelKey(kinds),cost=C.costModelSignature(kinds);
 for(const [T,k,p] of [[C.FITS,'monCal200','traverseDegS'],[C.FITS,'triple480','traverseDegS'],[C.PARTS,'struct','dens']]){const was=T[k];assert.ok(was[p]>0,k);T[k]={...was,[p]:was[p]*(1+1e-8)};assert.notEqual(C.profileModelKey(kinds),key,k+'.'+p);T[k]=was;assert.equal(C.profileModelKey(kinds),key);}
 const s=C.PARTS.struct;C.PARTS.struct={...s,cost:(s.cost||1)*(1+1e-8)};assert.notEqual(C.costModelSignature(kinds),cost);C.PARTS.struct=s;assert.equal(C.costModelSignature(kinds),cost);
 assert.equal(C.keyNumber(13.868605595285919),C.keyNumber(13.86860559528592));assert.equal(C.keyNumber(3),3);assert.equal(C.keyNumber(1073741823),1073741823);assert.equal(C.keyNumber(0),0);assert.equal(C.keyNumber(1e308),1e308);assert.ok(Number.isNaN(C.keyNumber(NaN)));assert.equal(C.keyNumber(13903791002172610),C.keyNumber(13903791002172614));assert.equal(C.keyNumber('x'),'x');
});
// The trial's targets and a fleet's ships are asked for by name with lite:true. When the engine has no current figures for the example, the page asks for them to be worked out: that answer is
// the ship's (it was refused with 「catalogue-only fleet profile」, so the trial had no targets at all).
test('an example whose stored figures are not good is flown on figures worked out',async()=>{
 const app=read('js/app.js'),from=app.indexOf('async function fleetAsset('),to=app.indexOf('async function fleetAdd(');assert.ok(from>0&&to>from);
 const run=async answers=>{const asked=[],cx=vm.createContext({console,Map,fleet:{assets:new Map(),saves:[]},view:null,C:{},Rts:{CRAFT:{}},YardFleetData:{designs:{ship:{p:{catalogOnly:true}}}},YardEngineClient:{request:async(type,p)=>{asked.push({...p});return answers[asked.length-1];}}});
  vm.runInContext("const LocalExamples={kept:new Set(),sha:()=>'',check:async()=>true,said:async(k,e)=>e};/* 2026-12-30 the marks of what is on the device */"+app.slice(from,to),cx);let a=null,error=null;try{a=await vm.runInContext("fleetAsset('ship',fleetExampleOptions('ship'))",cx);}catch(e){error=e.message;}return {asked,a,error};};
 const profile={mass:1},stats={m:1},ok=await run([{design:{},geometry:{},profile:null},{profile,stats}]);assert.equal(ok.error,null);assert.equal(ok.a.p,profile);assert.equal(ok.a.stats,stats);
 assert.deepEqual(ok.asked.map(q=>[q.key,q.lite,!!q.statsOnly]),[['ship',true,false],['ship',false,true]]);
 const good=await run([{design:{},geometry:{},profile,stats}]);assert.equal(good.a.p,profile);assert.equal(good.asked.length,1);
 const none=await run([{design:{},geometry:{},profile:null},{profile:null}]);assert.match(none.error,/catalogue-only/);
});
