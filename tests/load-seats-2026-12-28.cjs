// 2026-12-28 (user「そのような根本的解決を行い軽くできるところを探して」, docs/load-seats-2026-12-28.md) A design that is opened has its fittings put on the open faces of its structures: the faces of one structure are measured once in that pass
// (js/core.js hostPatches), and the hull's mesh is locked as in remount. What comes out is what came out when each fitting measured them for itself.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),core=read('js/core.js');
// two copies of the game: this one, and one in which every fitting measures for itself as before
const load=change=>{const cx=vm.createContext({console,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(f==='js/core.js'?change(read(f)):read(f),cx,{filename:f});return vm.runInContext('({C:Core,data:YardFleetData})',cx);};
const now=load(s=>s),before=load(s=>{const a="!h.kinds?.includes('patches')",b='if(ship._client)return refreshFitPlacementAttachmentsRaw(ship);syncAviationSurfaces(ship);';assert.ok(s.includes(a)&&s.includes(b));return s.replace(a,'true').replace(b,'return refreshFitPlacementAttachmentsRaw(ship);');});
const design=key=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,now.data.blueprints[key].url))).toString('utf8'));
const state=({C},key)=>{const d=C.deserialize(design(key)),of=()=>JSON.stringify([C.serialize(d),d.fits.map(f=>[f.id,f.p,f.n,f.host,!!f.float,f.placement,f._fitPlacementError])]),a=of();C.remount(d,{keepFitPose:true});assert.equal(d._rayLock,undefined,'no lock is left behind');assert.equal(d._lockedCache,undefined);assert.ok(d.fits.length>1);return [a,of()];};
test('the faces of a structure are measured once for all the fittings on it, and again in the next pass',()=>{
 const cx=vm.createContext({Map,Set}),i=core.indexOf('let HELD_TEXTS=null;'),j=core.indexOf('function withHullCacheScope(',i);assert.ok(i>0&&j>i);
 vm.runInContext('let n=0;function surfacePatches(ship,a,b,ids){n++;return [{id:[...ids][0]}];}'+core.slice(i,j),cx);const run=s=>vm.runInContext(s,cx);run('const A={},B={}');
 assert.equal(run("withHeldTexts(A,['patches'],()=>{for(let i=0;i<9;i++){hostPatches(A,1);hostPatches(A,2);}return n;})"),2);
 assert.equal(run("n=0;withHeldTexts(A,['patches'],()=>{hostPatches(B,1);hostPatches(B,1);hostPatches(A,1);return n;})"),3,'another ship is measured each time');
 assert.equal(run("n=0;hostPatches(A,1);hostPatches(A,1);withHeldTexts(A,['aviation'],()=>hostPatches(A,1));withHeldTexts(A,null,()=>hostPatches(A,1));n"),4,'outside such a pass nothing is held');
});
for(const key of ['vigil','raider_ii'])test('a design is opened to the same state as when each fitting measured for itself: '+key,()=>{assert.deepEqual(state(now,key),state(before,key));});
