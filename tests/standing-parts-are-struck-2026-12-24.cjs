// 2026-12-24 #210 A part that stands out of the skin (a reactor's dome, a nozzle, a room on the deck) is what a shot at that place strikes. User 2026-12-24「中のパーツは装甲を跨ぐと貫通する
// (パーツの方が優先され弱点になる)」. The skin is open where such a part stands across it, and a round body has no skin of its own: until now a shot there met nothing, flew through the ship
// and struck the plate on its far side from within.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const near=(a,b,e=1e-6,m='')=>assert.ok(Math.abs(a-b)<=e*Math.max(Math.abs(a),Math.abs(b),1),`${m} ${a} != ${b}`),RHO=4990,FACES=['top','bottom','fore','aft','port','stbd'];
const ctx=(o={})=>({events:[],ev(u,t){this.events.push(t);},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){},...o});
// A hull of 300 × 100 × 40 m (x 0…300, y 0…40, z ±50) with 3 m of plating on all six faces, a reactor of 30 m whose dome stands 9 m out of the deck at x 100, a tank under the deck aft of
// it and two engines whose nozzles stand out of the stern.
function ship(more=[]){
 const s=C.newShip({L:300,W:100,H:80,assembly:true},'standing');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[150,20,0],[300,100,40],{form:'box'},false);
 for(const f of FACES)assert.equal(C.setPartFaceArmor(s,1,f,3,RHO).ok,true);
 s.parts.push({id:2,k:'gen',c:[100,34,0],d:30},{id:3,k:'fuel',c:[60,20,0],d:12},{id:4,k:'engine',c:[-8,20,20],d:26,nozzleLength:16,dir:[-1,0,0]},{id:5,k:'engine',c:[-8,20,-20],d:26,nozzleLength:16,dir:[-1,0,0]},...more);s.nextId=20;return s;
}
const S0=ship(),p=C.fleetProfile(C.computeStats(S0),S0.name,S0),off=p.surface.offset,STOP=C.armorStopTT(RHO*3),mod=(p,id)=>p.modules.findIndex(m=>m.part===id),at=(p,q)=>q.map((v,i)=>v-p.surface.offset[i]);
// One shot as a battle has it: the way from a to b (in the design's own metres), what of the ship it strikes, and what it does there.
function shot(p,a,b,E){
 const u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;u.shield=0;const A=at(p,a),B=at(p,b),dir=C.norm(C.sub(B,A)),point=C.surfaceRayHit(u,A,B);assert.ok(point,'the ship is struck');const inc=C.combatIncoming();C.combatAdd(inc,u,A,{direct:E,shot:E,hit:{point,dir}},null,'x');C.combatResolve(ctx(),u,inc,.25,C.fleetSystems(u));
 const l=u.surfaceLastHit;return {u,l,point:point.map((v,i)=>v+p.surface.offset[i]),lost:id=>1-u.mods[mod(p,id)],worn:Object.keys(u.surfaceArmor||{}).filter(k=>u.surfaceArmor[k].integrity<1),all:u.mods.reduce((n,m)=>n+1-m,0)};
}
test('the battle profile has the solids of the parts without a skin of their own, each with its module, about the ship\'s centre',()=>{
 const rows=p.surface.bare,row=id=>rows.find(q=>q.m===mod(p,id));assert.ok(Array.isArray(rows)&&rows.length>=4);
 const dome=row(2);near(dome.r,15);assert.deepEqual(Array.from(dome.c,(v,i)=>+(v+off[i]).toFixed(3)),[100,34,0]);assert.equal('h' in dome,false,'a ball');
 const nozzle=row(4);near(nozzle.r,13);assert.ok(nozzle.h>0,'a cylinder');near(Math.abs(nozzle.a[0]),1);assert.ok(rows.every(q=>p.modules[q.m]),'each is a module');assert.ok(JSON.stringify(rows).length<4000);
});
test('a shot at the dome that stands out of the plated deck strikes the reactor, at any strength, and no plate of the ship is met',()=>{
 for(const a of [[100,9000,0],[6100,6049,0],[-5900,6049,2000]]){const r=shot(p,a,[100,46,0],STOP*.5);assert.equal(r.l.patch,null,'no face of the skin');assert.equal(r.l.via,mod(p,2));assert.equal(r.l.thickness,0);assert.ok(r.point[1]>40,'out of the deck');assert.ok(r.lost(2)>0,'the reactor is hurt');assert.deepEqual(r.worn,[],'neither the deck nor, from within, the bottom');}
});
test('a shot from astern into a nozzle strikes the engine; between the nozzles the stern\'s plate stops it',()=>{
 const n=shot(p,[-9000,20,20],[-8,20,20],STOP*.5);assert.equal(n.l.patch,null);assert.equal(n.l.via,mod(p,4));assert.ok(n.lost(4)>0);assert.equal(n.lost(5),0);assert.deepEqual(n.worn,[]);near(n.point[0],-16,1e-3,'the nozzle\'s own end');
 const between=shot(p,[-9000,38,0],[0,38,0],STOP*.5);assert.match(between.l.patch,/^p1:aft/);assert.equal(between.l.thickness,3);assert.equal(between.all,0);assert.equal(between.worn.length,1);
});
test('beside a standing part the plates are as they were',()=>{
 for(const [a,b,face] of [[[150,9000,30],[150,40,30],'top'],[[100,-9000,0],[100,0,0],'bottom'],[[150,20,9000],[150,20,50],'port|stbd']]){const r=shot(p,a,b,STOP*.5);assert.match(r.l.patch,new RegExp(`^p1:(${face})`));assert.equal(r.l.thickness,3);assert.equal(r.all,0,'nothing behind it is reached');}
});
test('a shot that comes out of the dome again above the deck meets the deck\'s plate where it goes into the ship',()=>{
 // in at the dome's aft side 45 m up, out at 41.8 m, down to the deck 20 m on: 3 m of plate at 14 degrees
 const d=C.norm([.97,-.2431,0]),a=[100,45,0].map((v,i)=>v-d[i]*9000),r=shot(p,a,[100,45,0],STOP*.5);assert.equal(r.l.via,mod(p,2));assert.ok(r.lost(2)>0);assert.equal(r.lost(3),0);assert.ok(r.worn.length===1&&/^p1:top/.test(r.worn[0]),JSON.stringify(r.worn));
});
test('a room that stands out of the hull is struck itself: the shot is in it once through its skin',()=>{
 const s=ship([{id:6,k:'command',c:[200,46,0],d:12,room:[20,20,16],s:[20,20,16],placement:{mode:'direct'}}]),q=C.fleetProfile(C.computeStats(s),s.name,s),r=shot(q,[200,9000,0],[200,54,0],STOP*.5);assert.match(r.l.patch,/^p6:top/);assert.equal(r.l.via,mod(q,6));assert.ok(r.lost(6)>0);assert.deepEqual(r.worn,[]);
});
// A drive that the hull cuts to the room it has is kept as triangles (an Imperial's two have twenty thousand each): here its top is the hull's own sloping roof.
test('a machine that the hull cuts to its room keeps only the faces a shot can come to, and is struck there',()=>{
 const s=C.newShip({L:300,W:100,H:80,assembly:true},'fitted');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[150,20,0],[300,100,40],{form:'wedge'},false);C.setPartFaceArmor(s,1,'top',3,RHO);
 C.placePart(s,'hyper',[120,20,0],36,{},false);C.remount(s,{keepFitPose:true});C.syncCompartments(s);const h=s.parts.find(q=>q.k==='hyper'),all=h._clip.tris.length/9,q=C.fleetProfile(C.computeStats(s),s.name,s),T=q.surface.bare.find(b=>b.m===mod(q,h.id)).T,o=q.surface.offset;
 assert.ok(T.length>0&&T.length/9<all/5,`${T.length/9} of ${all}`);for(let i=0;i<T.length;i+=3)near(T[i+1]+o[1],40-(T[i]+o[0])*40/300,1e-3,'on the roof');
 const r=shot(q,[120,9000,0],[120,24,0],STOP*.5);assert.equal(r.l.via,mod(q,h.id));assert.ok(r.lost(h.id)>0);assert.deepEqual(r.worn,[]);const beside=shot(q,[120,9000,25],[120,24,25],STOP*.5);assert.match(beside.l.patch,/^p1:top/);assert.equal(beside.all,0);
});
