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

test('in battle: one plate; what it stops goes no further, what gets through meets the plating behind it, and both are worn',()=>{
 const s=ship({dens:1000,side:3}),p=profile(s),T=C.combatPlates(p),row=T.byId.get('p2:body'),own=p.surface.patches.filter(q=>q.host==='p2');assert.equal(T.rows.filter(r=>/^p2:/.test(r.id)).length,1);near(row.vol,SHELL);near(row.t,2,1e-3);near(row.dens,1000);assert.ok(own.length>=5&&own.every(q=>T.byPatch.get(q)===row));near(own.reduce((n,q)=>n+q.armor.vol,0),SHELL);
 const side=own.find(q=>q.face==='stbd'),at=side.center.slice(),hit=(e,dir=[0,0,-1],point=at)=>{const u=unit(p),left=C.surfaceHit(ctx({shot:e}),u,point.slice(),e,'shot',false,dir);return {left,last:u.surfaceLastHit,worn:u.surfaceArmor||{}};};
 const shell=C.armorStopTT(2*1000),hull=C.armorStopTT(3*RHO),a=hit(shell*.5);assert.equal(a.left,0);near(a.last.thickness,2,1e-3);assert.deepEqual(Object.keys(a.worn),['p2:body'],'the hull behind it is not touched');
 const b=hit(shell*4);assert.ok(shell*4<hull);assert.equal(b.left,0,'stopped by the hull\'s side');near(b.last.thickness,5,1e-3);assert.match(b.last.patch,/^p1:stbd/);assert.deepEqual(Object.keys(b.worn).sort(),['p1:stbd:0','p2:body']);
 const c=hit(hull*4);assert.ok(c.left>0&&c.left<hull*4-hull);near(c.last.thickness,5,1e-3);const bare=unit(p),beside=C.surfaceHit(ctx({shot:hull*4}),bare,[at[0],at[1]-100+100,at[2]-11],hull*4,'shot',false,[0,0,-1],p.surface.patches.find(q=>q.host==='p1'&&q.face==='stbd'));assert.ok(c.left<beside,'the shell took its share first');
 const slant=hit(shell*.5,[0,0,-1]),oblique=C.norm([1,0,-1]);assert.equal(slant.left,0);const o=hit(shell*4,oblique);near(o.last.path/o.last.thickness,Math.SQRT2,1e-6,'a slanting shot has the longer way through both');
});

test('without plating behind it the shot goes on into the ship, and a design without such a structure fights as before',()=>{
 const p=profile(ship({dens:1000})),u=unit(p),q=p.surface.patches.find(q=>q.host==='p2'&&q.face==='stbd'),e=C.armorStopTT(2000)*8,left=C.surfaceHit(ctx({shot:e}),u,q.center.slice(),e,'shot',false,[0,0,-1]);assert.ok(left>0&&left<e);assert.equal(u.surfaceLastHit.patch,q.id);
 const plain=profile(ship({side:3}));assert.ok(plain.surface.patches.every(q=>!('body' in q)&&!('vol' in q.armor)));assert.ok(C.combatPlates(plain).rows.every(r=>!/:body$/.test(r.id)));
});

test('the see-through view draws the sides that look at the ship and its ends, not the outer one',()=>{
 const s=ship({dens:1000}),work=C.armorShellWork(s);let step;while(!(step=work.next()).done);const b=step.value.find(b=>b.host==='p2');assert.ok(b,'it is among the plates');const faces=Object.fromEntries(b.faces.map(([f,from,n])=>[f,n/3]));
 assert.equal(faces.stbd,undefined,'the skin is drawn there');assert.equal(faces.port,2);assert.equal(faces.fore,2);assert.equal(faces.aft,2);assert.ok(b.lines.length>0,'its edges');
});
