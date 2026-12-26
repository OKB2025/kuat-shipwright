// 2026-12-26 (user「軽量化のマージ後に内部計算へ」): the contact check (Core groundingStats) wrote the whole hull out as text for every point it tested, to find the hull's cache: half a million times for an Imperial, 22 of the
// 24 s it took to be read. While the check runs its point tests keep the cache (withPointCaches, pointCache). What the check finds may not change, and an edit made between two checks must be seen by the second.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),J=vm.runInContext('JSON',cx),plain=v=>JSON.parse(JSON.stringify(v));
// How often a hull is written out as text while fn runs: its key is the array [hull, cuts, subs, trenches, solidCuts, portal hatches, launchers, bays].
const keysWritten=fn=>{const real=J.stringify;let n=0;J.stringify=function(v){if(Array.isArray(v)&&v.length===8&&v[0]&&typeof v[0]==='object'&&'plan' in v[0])n++;return real.apply(this,arguments);};try{fn();}finally{J.stringify=real;}return n;};
const check=ship=>{const S={warnings:[]};C.groundingStats(ship,S);return plain({ungrounded:S.ungrounded,warnings:S.warnings,buried:S.buried});};
const design=key=>{const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz'))).toString('utf8'));return d.design||d;};
test('reading an Imperial, whose hull has a solid cut, writes the hull out a few times and not once for every point',()=>{
 let ship;const d=design('imperial'),n=keysWritten(()=>{ship=C.deserialize(d);});assert.ok(ship.solidCuts.length,'the design has a solid cut');
 assert.ok(n<20000,'hulls written out while it is read: '+n);const again=keysWritten(()=>check(ship));assert.ok(again<2000,'in one check: '+again);
});
// Two boxes on one another, and a third standing on the second: a cut through the second takes the third's hold away.
function tower(){const s=C.newShip();s.parts=[];s.hatches=[];s.fits=[];s.hull.assembly=true;const box=(id,y,h)=>({id,k:'struct',form:'box',taper:0,c:[0,y,0],s:[40,40,h]});s.parts.push(box(1,0,20),box(2,20,20),box(3,40,20));s.nextId=10;for(const p of s.parts)p._solidCutShip=s;return s;}
test('an edit between two checks is seen: a cut made, moved and taken away again, and a part moved off',()=>{
 const s=tower(),whole=check(s);assert.deepEqual(whole.ungrounded.parts,[]);
 const cut=y=>C.normalizeSolidCut({id:9,shape:'box',c:[0,y,0],s:[80,80,30],structures:true});
 s.solidCuts=[cut(20)];const through=check(s);assert.deepEqual(through.ungrounded.parts,[2,3],'the second is cut away: nothing holds it, nor the third');
 s.solidCuts[0]=cut(200);assert.deepEqual(check(s).ungrounded.parts,[],'the same list, the cut moved clear');
 Object.assign(s.solidCuts[0],{c:[0,20,0]});assert.deepEqual(check(s).ungrounded.parts,through.ungrounded.parts,'the same cut, moved back in place');
 s.solidCuts=[];assert.deepEqual(check(s),whole);s.parts[2].c=[0,300,0];assert.deepEqual(check(s).ungrounded.parts,[3]);
});
test('a check that fails, and one within the statistics (which hold the whole cache), leave nothing held',()=>{
 const s=tower();s.solidCuts=[C.normalizeSolidCut({id:9,shape:'box',c:[0,200,0],s:[80,80,30],structures:true})];const before=check(s),parts=s.parts;
 // It fails where the result is handed over, after its point tests have kept the hull's cache.
 const S={warnings:[]};Object.defineProperty(S,'ungrounded',{get(){return undefined;},set(){throw new Error('stopped (test fixture)');}});assert.ok(keysWritten(()=>assert.throws(()=>C.groundingStats(s,S),/stopped/))>0,'the check asked for the cache before it failed');
 s.solidCuts[0]=C.normalizeSolidCut({id:9,shape:'box',c:[0,20,0],s:[80,80,30],structures:true});assert.ok(C.solidCutsContain(s,[0,20,0],true),'the point test after the failed check asks for the cut as it is now');assert.equal(s.parts,parts);assert.deepEqual(check(s).ungrounded.parts,[2,3]);
 s.solidCuts[0]=C.normalizeSolidCut({id:9,shape:'box',c:[0,200,0],s:[80,80,30],structures:true});assert.deepEqual(plain(C.computeStats(s).ungrounded),before.ungrounded);assert.equal(s._lockedCache,undefined);assert.deepEqual(check(s),before);
});
