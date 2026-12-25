// 2026-12-24 (#200, published before): in a design with armor of its own on a face — every large ship — the four ship-wide armor settings (the hull's thickness and density, the box's thickness and
// density) did not reach the figures the Worker worked out: it kept the settings the design had when it was first measured. The figures after such an edit are those of the design opened afresh.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const J=v=>JSON.parse(JSON.stringify(v,(k,x)=>k[0]==='_'?undefined:x)),fresh=s=>C.deserialize({...J(s),format:'starship-yard',v:3});
const design=()=>{const s=C.newShip({L:300,W:100,H:40,assembly:true},'settings');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:.5,cit:1};const a=C.placePart(s,'struct',[150,20,0],[300,100,40],{form:'box'},false);C.placePart(s,'struct',[150,50,0],[60,40,20],{form:'box'},false);C.placePart(s,'gen',[150,20,0],20,{},false);assert.equal(C.setPartFaceArmor(s,a.id,'top',3,1000).ok,true);return s;};
// the Worker's copy of a design: it is brought up to date by each edit, not made anew
const worker=s=>{const w=JSON.parse(C.publicJSON(s));C.syncCompartments(w);C.remount(w,{keepFitPose:true});C.syncCompartments(w);C.computeStats(w);return {edit(change){change(s);C.patchShip(w,JSON.parse(C.publicJSON(s)));C.syncCompartments(w);return C.computeStats(w);}};};
const same=(a,b,name)=>{for(const k of new Set([...Object.keys(a),...Object.keys(b)])){if(k[0]==='_')continue;const x=a[k],y=b[k];if(typeof x==='number'&&typeof y==='number')assert.ok(Math.abs(x-y)<=1e-6*Math.max(1e-9,Math.abs(y))||Object.is(x,y),`${name}: ${k} ${x}, opened afresh ${y}`);else if(typeof x!=='object')assert.equal(x,y,name+': '+k);}};
const EDITS=[['the hull\'s thickness',s=>C.setShipFaceArmor(s,1)],['the hull\'s density',s=>{s.armor.hullDens=1000;}],['the box\'s thickness',s=>{s.armor.cit=5;}],['the box\'s density',s=>{s.armor.citDens=1000;}]];
test('each of the four settings changes the figures, to those of the design opened afresh',()=>{
 const start=C.computeStats(fresh(design())).armorMass;for(const [name,change] of EDITS){const s=design(),S=worker(s).edit(change),F=C.computeStats(fresh(s));same(S,F,name);assert.ok(Math.abs(S.armorMass/start-1)>1e-4,`${name}: ${S.armorMass} t, ${start} before`);}
});
test('one after the other too, and taken back again',()=>{
 const s=design(),w=worker(s),before=C.computeStats(fresh(s));for(const [name,change] of EDITS)same(w.edit(change),C.computeStats(fresh(s)),name);
 same(w.edit(q=>{C.setShipFaceArmor(q,.5);delete q.armor.hullDens;q.armor.cit=1;delete q.armor.citDens;}),before,'back');
});
