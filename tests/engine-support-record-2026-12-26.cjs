// 2026-12-26 (user「軽量化のマージ後に内部計算へ」): the volume each engine mount support adds is kept with the structures' record (record.supports), so a design with supports opens without
// joining all its structures again; and a ship's shape is written out as text once in a pass, not at every question. No figure changes: a file without the volumes, one whose key does not
// fit, and a design whose engine was moved with its support are worked out as before.
const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),G=C.deserialize.constructor('return globalThis')();
const plain=x=>JSON.parse(JSON.stringify(x)),pick=S=>{const {structuralRecord,...rest}=S;return JSON.stringify(rest);};
const file=plain(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/tie_in_remodel/design.json.gz')))));/* two engines on supports, 40 structures */
const without=o=>{const q=plain(o);delete q.structuralMaterial.supports;return q;},measure=o=>{const s=C.deserialize(plain(o)),S=C.computeStats(s);return {s,S,text:pick(S)};};
const old=measure(without(file)),kept=plain(C.serialize(old.s));
test('a file without the supports\' volumes is worked out, and is saved with them',()=>{
 const u=kept.structuralMaterial.supports;assert.equal(kept.parts.filter(p=>p.engineMountSupport).length,2);assert.ok(u,'saved');assert.equal(u.steps.length,2);assert.ok(u.steps.every(v=>v>0));
 assert.ok(u.key.startsWith(kept.structuralMaterial.key+'/'),'its key holds the record\'s');assert.deepEqual(plain(old.S.structuralRecord),kept.structuralMaterial,'the figures carry them to the editor');
});
test('a reload takes them, with the same figures; other volumes under the same key show that they are the ones used',()=>{
 assert.equal(measure(kept).text,old.text,'every figure');assert.deepEqual(plain(C.serialize(measure(kept).s)).structuralMaterial,kept.structuralMaterial,'saved again as it was');
 const half=plain(kept);half.structuralMaterial.supports.steps=half.structuralMaterial.supports.steps.map(v=>v/2);const drop=old.S.mass-measure(half).S.mass;assert.ok(drop>0,'lighter supports: '+drop);
});
test('a key that does not fit, and values that are no volumes, are not used; the structures\' own record stays',()=>{
 const other=plain(kept);other.structuralMaterial.supports={key:'2:2:zzzz/2:2:zzzz',steps:other.structuralMaterial.supports.steps.map(v=>v/2)};const m=measure(other);
 assert.equal(m.text,old.text);assert.deepEqual(plain(C.serialize(m.s)).structuralMaterial,kept.structuralMaterial,'put right in the next save');
 const {v,key,steps}=kept.structuralMaterial;for(const bad of [null,'no',{key:1,steps:[1]},{key:'k',steps:'no'},{key:'k',steps:[1,-2]},{key:'k',steps:[1,null]}])assert.deepEqual(plain(C.cleanStructuralRecord({v,key,steps,supports:bad})),{v,key,steps});
 assert.deepEqual(plain(C.cleanStructuralRecord({v,key,steps,supports:{key:'k',steps:[1,2],more:3}}).supports),{key:'k',steps:[1,2]});
});
test('an engine moved with its support: as a design that never had the volumes',()=>{
 const moved=plain(kept),e=moved.parts.find(p=>p.engineMountSupport);e.c=[e.c[0]+.13,e.c[1],e.c[2]];const m=measure(moved),fresh=plain(moved);delete fresh.structuralMaterial;const f=measure(fresh);
 assert.equal(m.text,f.text);assert.notDeepEqual(plain(C.serialize(m.s)).structuralMaterial.supports.steps,kept.structuralMaterial.supports.steps,'worked out for the new place');assert.deepEqual(plain(C.serialize(m.s)).structuralMaterial,plain(C.serialize(f.s)).structuralMaterial);
});
test('with twelve gunhouses the shape is written out as text a few times in a pass, and a change after it is seen by the next',()=>{
 const s=C.newShip({L:100,W:100,H:30,assembly:true},'texts');s.parts=[];s.fits=[];C.placePart(s,'struct',[50,-10,0],[100,100,20],{form:'box',corner:0},false);
 for(let i=0;i<12;i++)s.fits.push({id:s.nextId++,k:'quad200',p:[12+14*(i%6),0,i<6?-20:20],n:[0,1,0],a:0,ped:0,base:0,low:0,float:false});C.syncCompartments(s);C.computeStats(s);
 const J=G.JSON,real=J.stringify,shape=real(s.parts.filter(p=>p.k==='struct'),(k,v)=>k.startsWith('_')?undefined:v);let texts=0;
 J.stringify=function(...a){const r=real.apply(this,a);if(r?.includes(shape))texts++;return r;};let before;try{before=pick(C.computeStats(s));}finally{J.stringify=real;}
 assert.ok(s.fits.length===12&&texts>0&&texts<=20/* 14; 50 before */,'texts of the whole shape: '+texts);
 const p=s.parts.find(p=>p.k==='struct');p.s=[p.s[0],p.s[1]-1,p.s[2]];p.c=[p.c[0],p.c[1]-.5,p.c[2]];const now=pick(C.computeStats(s)),again=plain(C.serialize(s));delete again.structuralMaterial;
 assert.notEqual(now,before);const t=C.deserialize(again);assert.equal(C.computeStats(t).mass,JSON.parse(now).mass,'a structure made smaller after it: as a design opened that way');
});
test('the Worker takes the volumes with the record beside the state and sends them back; the editor\'s draft is known to hold them',async()=>{
 const vm=require('node:vm'),cx=vm.createContext({console:{log(){},warn(){},error:console.error},performance,setTimeout,clearTimeout,structuredClone});
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const {W,E}=vm.runInContext('({W:Core,E:YardEngine})',cx);let done,failed;const arrived=new Promise((a,b)=>{done=a;failed=b;}),scope={postMessage(m){const q=structuredClone(m);if(q.type==='error')failed(Error(q.message));else if(q.type==='stats')done(q.stats);}};E.listenWorker(scope);
 const b=W.deserialize(plain(kept)),state=JSON.stringify(b,(k,v)=>k.startsWith('_')?undefined:v),marked=plain(kept.structuralMaterial);marked.supports.steps=marked.supports.steps.map(v=>v/2)/* the same key, other volumes: only a Worker that takes them returns these */;
 scope.onmessage({data:structuredClone({type:'update',gen:1,designId:'supports',state,structuralRecord:marked,what:['all'],reset:true,statsDelay:0,view:{deferSurfaces:true}})});
 assert.deepEqual(plain((await arrived).structuralRecord),marked);
 // The key autosave reads out of the draft it has written (js/app.js), so that the draft is written again when the volumes come after it.
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),found=/autosavedSupportsKey=(\/.+?\/)\.exec\(draft\)/.exec(app);assert.ok(found);const read=new RegExp(found[1].slice(1,-1));
 assert.equal(read.exec(JSON.stringify(kept))?.[1],kept.structuralMaterial.supports.key);assert.equal(read.exec(JSON.stringify(without(kept))),null);
});
