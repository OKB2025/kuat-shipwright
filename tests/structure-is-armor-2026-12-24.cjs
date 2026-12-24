// 2026-12-24 #211 (user「分離主義系の艦艇の外殻のようなパーツはそれそのものが装甲の構造物として扱えないか」): a structure can be armor itself, all of it. Its thickness is the one it has, only the density is set; it weighs its
// volume at that density (and nothing as structure beside it), holds no zone and no deck, is one plate in battle, and a shot that gets through it meets the plating behind it.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const near=(a,b,e=1e-9,m='')=>assert.ok(Math.abs(a-b)<=e*Math.max(Math.abs(a),Math.abs(b),1),`${m} ${a} != ${b}`),RHO=4990,ctx=(o={})=>({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){},...o});
// A hull of 200 × 60 × 20 m (x 0…200, y 20…40, z ±30) and, 9 m off its starboard side, a shell of 80 × 10 × 2 m (x 60…140, y 25…35, z 39…41).
function ship(o={}){
 const s=C.newShip({L:200,W:60,H:20,assembly:true},'shells');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:o.hull??0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[100,30,0],[200,60,20],{form:'box'},false);
 C.placePart(s,'struct',[100,30,o.z??40],[80,2,10],{form:'box',...(o.shell||{})},false);if(o.side)C.setPartFaceArmor(s,1,'stbd',o.side,RHO);if(o.dens)assert.equal(C.setPartSolidArmor(s,2,o.dens).ok,true);return s;
}
const SHELL=1600/* m³ */,part=(s,id)=>s.parts.find(p=>p.id===id),unit=p=>{const u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;return u;},profile=s=>C.fleetProfile(C.computeStats(s),s.name,s);

test('it is a setting of a structure other than the hull, with the density of armor; switched off the design is what it was',()=>{
 const s=ship(),was=J(C.serialize(s)),S=C.computeStats(s);assert.deepEqual(J(C.setPartSolidArmor(s,2,1000)),{ok:true,dens:1000});assert.equal(part(s,2).solidArmor,1000);assert.equal(C.solidArmorOf(part(s,2)),1000);
 assert.equal(C.setPartSolidArmor(s,2,1e9).dens,C.ARMOR_DENSITY.max);assert.equal(C.setPartSolidArmor(s,2,1e-9).dens,C.ARMOR_DENSITY.min);for(const bad of [0,-5,NaN,'9'])assert.equal(C.setPartSolidArmor(s,2,bad).ok,false,String(bad));
 C.setPartSolidArmor(s,2,null);assert.equal('solidArmor' in part(s,2),false);const T=C.computeStats(s);for(const k of ['mass','armorMass','interiorVolume','cost','hp','accelG'])assert.equal(T[k],S[k],k);assert.equal('solidArmor' in T,false);
 const now=J(C.serialize(s));assert.deepEqual(now.parts,was.parts);assert.deepEqual(now.armor,was.armor);
 const hull=C.newShip({L:200,W:60,H:20},'hull');C.ensurePrimaryHull(hull);const h=hull.parts.find(p=>p.form==='hull');assert.ok(h);assert.equal(C.setPartSolidArmor(hull,h.id,1000).ok,false,'the hull is what the zones divide');
 assert.equal(C.setPartSolidArmor(s,99,1000).ok,false);s.parts.push({id:7,k:'fuel',c:[50,30,0],d:8});assert.equal(C.setPartSolidArmor(s,7,1000).ok,false,'no structure');
});

test('it is saved and opened with the structure, and a twin has it too; a value that is no density is left out',()=>{
 const s=ship({dens:1500}),t=C.deserialize(C.serialize(s));assert.equal(part(t,2).solidArmor,1500);assert.equal(C.computeStats(t).mass,C.computeStats(s).mass);assert.equal(C.mirrorPart(part(s,2),s).solidArmor,1500);
 for(const [v,want] of [[0,undefined],[-3,undefined],['x',undefined],[null,undefined],[1e7,C.ARMOR_DENSITY.max]]){const raw=J(C.serialize(ship()));raw.parts.find(p=>p.id===2).solidArmor=v;assert.equal(part(C.deserialize(raw),2).solidArmor,want,String(v));}
 const hull=J(C.serialize(ship()));hull.parts.push({id:9,k:'fuel',c:[50,30,0],d:8,solidArmor:1000});assert.equal('solidArmor' in part(C.deserialize(hull),9),false);
});

test('its thickness is the way through the body behind each face',()=>{
 const D=C.solidArmorDepths(part(ship(),2));near(D.stbd.t,2,1e-3);near(D.port.t,2,1e-3);near(D.top.t,10,1e-3);near(D.fore.t,80,1e-3);near(D.stbd.area,800);near(D.fore.area,20);
 const curved=ship({shell:{form:'shell',plateT:3,profile:[[0,10,0,20,0],[1,10,0,20,0]]}}),p=part(curved,2),E=C.solidArmorDepths(p),wide=Object.values(E).sort((a,b)=>b.area-a.area)[0];assert.ok(wide.t>0&&wide.t<=Math.max(...p.s),JSON.stringify(E));assert.equal(C.solidArmorDepths(p),E,'worked out once');
});

test('it weighs its volume at that density and nothing as structure beside it; composite plating makes it lighter as any plate',()=>{
 const S=C.computeStats(ship()),T=C.computeStats(ship({dens:1000}));near(S.info[2].materialVolume,SHELL);assert.ok(S.info[2].materialMass>0&&S.info[2].materialMass<SHELL*10);assert.equal(S.armorMass,0);
 near(T.armorMass,SHELL*1000);near(T.info[2].materialMass,SHELL*1000);assert.deepEqual(J(T.solidArmor.map(r=>[r.id,r.dens])),[[2,1000]]);near(T.solidArmor[0].volume,SHELL);near(T.solidArmor[0].mass,SHELL*1000);near(T.info[1].materialMass,S.info[1].materialMass,1e-12,'the hull is as it was');
 const bare=S=>S.mass-S.repulsorlift.mass/* it is sized by the ship's mass */;near(bare(T)-bare(S),SHELL*1000-S.info[2].materialMass,1e-9,'the shell alone is heavier');assert.ok(T.armorInteriorVolume===S.armorInteriorVolume,'its volume is no room of the ship\'s');
 const c=ship({dens:1000});c.armor.composite=5;near(C.computeStats(c).armorMass,SHELL*200);const own=ship({dens:1000,side:3});near(C.computeStats(own).armorMass,SHELL*1000+3*RHO*4000,1e-9,'beside the plating of other faces');
});

test('no zone and no deck lies in it: both ways to fill the grid of the ship\'s inside agree',()=>{
 const inside=s=>C.habitationSpace(s).envelopeVolume,whole=inside(ship({z:29}))/* the shell stands in the side: x 60…140, z 28…30, inside the hull */,solid=ship({z:29,dens:1000});near(whole-inside(solid),SHELL,.2,'by the grid\'s cells');
 const z=ship({z:29,dens:1000});C.zoneSpace(z);const a=C.habitationSpace(z);assert.equal(a.envelopeVolume,inside(solid),'the zones asked first');for(const q of [part(solid,2),part(ship({z:29}),2)]){q.zoneFill='storage';assert.equal(C.structureZoneFill(q),q.solidArmor?null:'storage');}
 const S=C.computeStats(solid),free=C.computeStats(ship({z:29}));assert.ok(S.interiorVolume<free.interiorVolume);
});

test('a gun that stands on it opens it by its room and takes that share off its weight',()=>{
 const s=ship({z:29});part(s,2).s=[80,10,10];part(s,2).c=[100,45,0];s._cache=null;assert.equal(C.setPartSolidArmor(s,2,1000).ok,true);const whole=C.computeStats(s).solidArmor[0];near(whole.volume,8000);const r=C.placeFit(s,'triple40',[100,50,0],[0,1,0],0,false);assert.ok(!r.err,r.err);C.syncCompartments(s);
 const S=C.computeStats(s),b=S.solidArmor[0],top=S.skinOpen?.find(q=>q.host==='p2'&&q.face==='top');assert.ok(top,'the room goes through its upper side');assert.ok(b.area<whole.area&&b.volume<whole.volume);near(b.volume/whole.volume,b.area/whole.area,1e-9);near(b.mass,b.volume*1000);near(S.armorMass,b.mass);
 const row=C.armorPlates(s,S).rows.find(q=>q.id==='body-2');assert.ok(row.through.length>=1);assert.equal(s.fits[0].float,false,'the gun keeps its place');
});

test('in the list it is one plate, its thickness that of its largest side, and the masses add up to the ship\'s armor',()=>{
 const s=ship({dens:1000,side:3}),S=C.computeStats(s),L=C.armorPlates(s,S),row=L.rows.find(r=>r.id==='body-2');assert.deepEqual(J(L.rows.filter(r=>r.part===2).map(r=>r.id)),['body-2'],'no faces of it beside');assert.deepEqual([row.what,row.host,row.dens],['body','p2',1000]);near(row.t,2,1e-3);near(row.volume,SHELL);near(row.mass,SHELL*1000);
 near(L.mass,S.armorMass);near(L.volume,S.armorInteriorVolume,1e-9,'the room the plating takes inside the ship');
});

// One shot of `e` TT at `at` along `dir` through the battle's own step.
function shot(p,at,dir,e,rand=()=>.5){const u=unit(p),o=C.combatIncoming();o.direct=e;o.shotE=e;o.shotN=1;o.by.x=e;o.hits=[{point:Array.from(at),...(dir?{dir}:{}),direct:e,energy:0,ion:0,hull:0,src:'x'}];C.combatResolve(ctx({rand}),u,o,.25,C.fleetSystems(u));return u;}
const only=(p,part)=>({...p,modules:p.modules.map(m=>m.part===part?m:{...m,w:0})})/* the draw falls on that part's module */,left=(u,part)=>u.mods[u.p.modules.findIndex(m=>m.part===part)],worn=u=>Object.entries(u.surfaceArmor||{}).filter(([,v])=>v.integrity<1).map(([k])=>k).sort(),frame=u=>u.sec.reduce((n,q)=>n+q.max-q.s,0);
// 2026-12-24, after a review of this change found it: the plating behind a shell had been worked out at once, at the struck point, as far off as it might be; a shell on the ship's far side was then bored
// before anything within the ship. What gets through the shell now goes on from there and meets plating where its way to a module (or its own way) enters some (combatPenetrate).
test('in battle: one plate; what it stops goes no further, what gets through meets the plating behind it, and both are worn',()=>{
 const s=ship({dens:1000,side:3});s.parts.push({id:3,k:'fuel',c:[100,30,0],d:10});s.nextId=4;const p=profile(s),T=C.combatPlates(p),row=T.byId.get('p2:body'),own=p.surface.patches.filter(q=>q.host==='p2');assert.equal(T.rows.filter(r=>/^p2:/.test(r.id)).length,1);near(row.vol,SHELL);near(row.t,2,1e-3);near(row.dens,1000);assert.ok(own.length>=5&&own.every(q=>T.byPatch.get(q)===row));near(own.reduce((n,q)=>n+q.armor.vol,0),SHELL);
 const at=own.find(q=>q.face==='stbd').center.slice(),hit=(e,dir=[0,0,-1])=>{const u=unit(p),got=C.surfaceHit(ctx({shot:e}),u,at.slice(),e,'shot',false,dir);return {left:got,last:u.surfaceLastHit,worn:worn(u)};};
 const shell=C.armorStopTT(2*1000),hull=C.armorStopTT(3*RHO),a=hit(shell*.5);assert.equal(a.left,0);near(a.last.thickness,2,1e-3);assert.equal('before' in a.last,false);assert.deepEqual(a.worn,['p2:body'],'the hull behind it is not touched');
 const b=hit(shell*4);assert.ok(shell*4<hull);assert.ok(b.left>0&&b.left<shell*3.01);near(b.last.thickness,2,1e-3);assert.match(b.last.patch,/^p2:stbd/);assert.equal(b.last.before.own,'p2');near(at[2]-b.last.before.from[2],2,2e-3,'it comes out 2 m further in');
 const oblique=hit(shell*4,C.norm([1,0,-1]));near(oblique.last.path/oblique.last.thickness,Math.SQRT2,1e-6,'a slanting shot has the longer way');near(at[2]-oblique.last.before.from[2],2,2e-3);
 const tank=only(p,3),c=shot(tank,at,[0,0,-1],shell*4);assert.equal(left(c,3),1,'stopped by the hull\'s side');assert.deepEqual(worn(c),['p1:stbd:0','p2:body']);assert.equal(c.hitLog.length,0);
 const e=hull*400,d=shot(tank,at,[0,0,-1],e);assert.ok(left(d,3)<1);near(d.hitLog.at(-1).thick,5,1e-3,'the picture of the hit names both');const beside=shot(tank,[at[0],at[1],at[2]-11],[0,0,-1],e);assert.match(beside.surfaceLastHit.patch,/^p1:stbd/);assert.ok(d.hitLog.at(-1).path[0].enter<beside.hitLog.at(-1).path[0].enter,'the shell took its share first');
});

test('in battle: shells on both sides: what gets through the near one is in the ship; the far one matters only to a shot that comes out there',()=>{
 const both=(o={})=>{const s=ship({dens:RHO});C.placePart(s,'struct',[100,30,o.far??-40],[80,2,10],{form:'box'},false);assert.equal(s.parts.at(-1).id,3);C.setPartSolidArmor(s,3,RHO);s.parts.push({id:4,k:'fuel',c:[100,30,0],d:10});s.nextId=5;return s;},one=ship({dens:RHO});one.parts.push({id:4,k:'fuel',c:[100,30,0],d:10});one.nextId=5;
 const p=only(profile(both()),4),q=only(profile(one),4),at=p.surface.patches.find(r=>r.host==='p2'&&r.face==='stbd').center,stop=C.armorStopTT(2*RHO);
 for(const k of [1.5,3]){const a=shot(p,at,[0,0,-1],stop*k),b=shot(q,at,[0,0,-1],stop*k);near(frame(a),frame(b),1e-6,'the structure takes as much with the far shell as without, '+k);assert.ok(frame(a)>stop*(k-1)*.2);assert.deepEqual(worn(a),['p2:body']);}
 const a=shot(p,at,[0,0,-1],stop*4000),b=shot(q,at,[0,0,-1],stop*4000);assert.ok(left(a,4)<1&&left(b,4)<1);assert.ok(worn(a).includes('p3:body'),'a shot strong enough to cross the ship comes out through it');
 // and a second shell on the same side is met after the first
 const near2=only(profile(both({far:50})),4),outer=near2.surface.patches.find(r=>r.host==='p3'&&r.face==='stbd').center,c=shot(near2,outer,[0,0,-1],stop*1.5),d=shot(near2,outer,[0,0,-1],stop*4000);assert.ok(frame(c)<stop*1e-4,'nothing on the open way between them');assert.deepEqual(worn(c),['p2:body','p3:body']);assert.ok(left(d,4)<1);
});

test('in battle: the part that stands in the shell\'s opening is struck first, with more plating behind it as without',()=>{
 for(const behind of [false,true]){const s=ship({dens:RHO});C.placePart(s,'struct',[100,30,-40],[80,2,10],{form:'box'},false);C.setPartSolidArmor(s,3,RHO);if(behind)C.setPartFaceArmor(s,1,'stbd',3,RHO);
  s.parts.push({id:4,k:'firecontrol',c:[100,30,39.5],d:4,room:[6,3,6],s:[6,3,6],placement:{mode:'direct'}});s.nextId=5;C.syncCompartments(s);const p=profile(s),q=p.surface.patches.find(r=>r.host==='p2'&&r.face==='stbd'),mi=p.modules.findIndex(m=>m.part===4);assert.ok(q.open?.some(o=>o.m===mi&&o.whole),'it goes through the whole shell');
  const e=C.armorStopTT(2*RHO)*.5,u=unit(p),got=C.surfaceHit(ctx({shot:e}),u,Array.from(q.center),e,'shot',false,[0,0,-1]);assert.equal(got,e);assert.equal(u.surfaceLastHit.via,mi);
  const v=shot(p,q.center,[0,0,-1],e);assert.ok(v.mods[mi]<1,'struck at half of what the shell stops, plating behind: '+behind);assert.ok(!worn(v).includes('p3:body'));}
});

test('without plating behind it the shot goes on into the ship, and a design without such a structure fights as before',()=>{
 const p=profile(ship({dens:1000})),u=unit(p),q=p.surface.patches.find(q=>q.host==='p2'&&q.face==='stbd'),e=C.armorStopTT(2000)*8,left=C.surfaceHit(ctx({shot:e}),u,q.center.slice(),e,'shot',false,[0,0,-1]);assert.ok(left>0&&left<e);assert.equal(u.surfaceLastHit.patch,q.id);
 const plain=profile(ship({side:3}));assert.ok(plain.surface.patches.every(q=>!('body' in q)&&!('vol' in q.armor)));assert.ok(C.combatPlates(plain).rows.every(r=>!/:body$/.test(r.id)));
});

test('the see-through view draws the sides that look at the ship and its ends, not the outer one',()=>{
 const s=ship({dens:1000}),work=C.armorShellWork(s);let step;while(!(step=work.next()).done);const b=step.value.find(b=>b.host==='p2');assert.ok(b,'it is among the plates');const faces=Object.fromEntries(b.faces.map(([f,from,n])=>[f,n/3]));
 assert.equal(faces.stbd,undefined,'the skin is drawn there');assert.equal(faces.port,2);assert.equal(faces.fore,2);assert.equal(faces.aft,2);assert.ok(b.lines.length>0,'its edges');
});

// 2026-12-24, after a review of this change: of a body sunk into the hull only what stands out of it is armor (the hull keeps the room they share), and only that was weighed; but its thickness was
// told through the hull as well, so that it protected twice what it weighs, and machinery in the hull under it took weight off it.
test('of a body sunk into the hull what stands out of it is the armor: weight, thickness, list and battle; what stands in the hull under it opens nothing',()=>{
 const make=(part2)=>{const s=C.newShip({L:200,W:60,H:20,assembly:true},'sunk');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[100,30,0],[200,60,20],{form:'box'},false);C.placePart(s,'struct',[100,40,0],[80,40,20],{form:'box'},false);
  s.parts.push({id:3,k:'gen',c:[150,30,0],d:10},{id:4,k:'fuel',c:[100,part2,0],d:14});s.nextId=5;assert.equal(C.setPartSolidArmor(s,2,1000).ok,true);return s;};
 const s=make(31)/* the tank ends 2 m under the roof */,S=C.computeStats(s),b=S.solidArmor[0];near(b.volume,80*40*10,1e-6);near(b.mass,32000*1000,1e-6);assert.equal('skinOpen' in S,false);near(b.faces.top,10,1e-3,'from its top down to the hull');near(b.faces.fore,80,1e-3);near(b.faces.stbd,40,1e-3);
 const row=C.armorPlates(s,S).rows.find(q=>q.what==='body');near(row.t,row.face==='top'||row.face==='bottom'?10:40,1e-3);const p=C.fleetProfile(S,s.name,s),top=p.surface.patches.find(q=>q.host==='p2'&&q.face==='top');near(top.armor.thickness,10,1e-3);
 const shot=(p,k)=>{const u=unit(p),e=C.armorStopTT(1000*10)*k,off=p.surface.offset;return C.surfaceHit(ctx({shot:e}),u,[70-off[0],50-off[1],10-off[2]],e,'shot',false,[0,-1,0]);};assert.equal(shot(p,.95),0);assert.ok(shot(p,1.1)>0);
 const deep=C.solidArmorDepths(part(s,2));near(deep.top.t,20,1e-3,'the body alone');
 // a tank that stands in the part above the roof takes its room out of it: 7 m deep, half of its ball
 const t=C.computeStats(make(40)).solidArmor[0];near(t.volume,32000-Math.PI*14**3/12,.01);
});
