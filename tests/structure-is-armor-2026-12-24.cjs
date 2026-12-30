// 2026-12-24 #211 (user「分離主義系の艦艇の外殻のようなパーツはそれそのものが装甲の構造物として扱えないか」): a structure can be armor itself, all of it. Its thickness is the one it has, only the density is set; it weighs its
// volume at that density (and nothing as structure beside it), holds no zone and no deck, is one plate in battle, and a shot that gets through it meets the plating behind it.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C,R}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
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

// 2026-12-25, after a review: this test asked that a shell sunk into the hull takes its volume off the ship's room. But such a shell adds no weight and no protection there: the place is the hull's
// (docs/compressed-armor-2026-12-21.md「沈んだ所の場所は船体のもの」), and the plate of a partition had a hole in it with nothing in the hole. Now it takes room only where the hull or a
// structure placed before it does not hold the place.
test('no zone and no deck lies in it; where it is sunk into the hull the place is the hull\'s, for rooms and for the partitions\' plates; both ways to fill the grid agree',()=>{
 const inside=s=>C.habitationSpace(s).envelopeVolume,none=ship();none.parts=none.parts.filter(p=>p.id===1);const hull=inside(none),sunk=ship({z:29,dens:1000})/* the shell stands in the side: x 60…140, z 28…30, inside the hull */;assert.equal(inside(sunk),hull);
 for(const make of [()=>ship({z:29,dens:1000}),()=>ship({dens:1000})]){const z=make();C.zoneSpace(z);assert.equal(C.habitationSpace(z).envelopeVolume,inside(make()),'the zones asked first');}
 for(const [o,want] of [[{dens:1000},null],[{},'storage']]){const q=part(ship({z:29,...o}),2);q.zoneFill='storage';assert.equal(C.structureZoneFill(q),want);}
 // a block of 80 × 40 × 20 m on the deck (y 40), 10 m of it sunk: a partition of 2 m across the ship (x 100) is as large as in the hull alone, in the list, in battle and drawn
 const cut=dens=>{const s=ship();if(dens==null)s.parts.pop();else{part(s,2).s=[80,40,20];part(s,2).c=[100,40,0];part(s,2).placement=undefined;s._cache=null;if(dens)C.setPartSolidArmor(s,2,dens);else part(s,2).zoneFill='empty';}const r=C.zoneSplit(s,1,0,100);assert.equal(C.zoneSetCutArmor(s,r.cut,2,RHO).ok,true);return s;},area=s=>C.zonePartitionArmor(s).rows[0].area;
 near(area(cut()),1200,1e-6);const block=cut(RHO);near(inside(block),240000,.05,'the hull alone, as fine as the grid is');near(inside(cut(0)),240000+80*40*10,.05,'an ordinary one holds room above the deck');near(area(block),1200,1e-6);near(area(cut(0)),1200-40*10,1e-6,'an ordinary structure with a zone of its own keeps the plate out');near(C.zoneArmorSolids(block)[0].tris.reduce((n,_,i,T)=>i%9?n:n+C.dot([T[i],T[i+1],T[i+2]],C.cross([T[i+3],T[i+4],T[i+5]],[T[i+6],T[i+7],T[i+8]]))/6,0),2400,1e-3,'drawn');
 const planes=profile(block).partitions.planes;assert.equal(planes.length,1);near(planes[0].area,1200,1e-5,'in battle');
});
// 2026-12-25, after a review: a shell's thickness was told at fixed places of the whole side; where all of them lay in the hull, a side with a narrow open edge had none, and a shot there met no armor.
test('every open side of a shell that is partly sunk has its thickness, and what the sides hold in battle is what the list weighs',()=>{
 for(const [form,size,y] of [['ellipsoid',[80,50,16],41],['ellipsoid',[80,50,16],43],['box',[80,50,16],32.5]]){const s=ship();part(s,2).s=size;part(s,2).form=form;part(s,2).c=[100,y,0];part(s,2).placement=undefined;s._cache=null;assert.equal(C.setPartSolidArmor(s,2,RHO).ok,true);
  const S=C.computeStats(s),row=S.solidArmor[0],T=C.combatPlates(profile(s)),name=`${form} ${y}`,open={};for(const q of C.surfacePatches(s))if(q.host==='p2'){const E=q.platedTriangles??(q.exposed?q.exposedTriangles??q.triangles:[]);for(let i=0;i+8<E.length;i+=9)open[q.face]=(open[q.face]||0)+Math.hypot(...C.cross(C.sub(E.slice(i+3,i+6),E.slice(i,i+3)),C.sub(E.slice(i+6,i+9),E.slice(i,i+3))))/2;}
  assert.ok(Object.values(open).some(a=>a>1),name);for(const f in open)if(open[f]>1e-3)assert.ok(row.faces[f]>0,`${name}: ${f} ${open[f]} m² ${row.faces[f]}`);near(T.byId.get('p2:body').vol,row.volume,2e-3,name);}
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

// 2026-12-27 (setup changed; user「乗員の数え方だけ直す」): a tank stands amidships, as in the tests above. The control room was the ship's only post, and with the control
// posts at 21% of the others it has no crew, so no quarters are made: nothing was left within the ship to stop the shot, and it came out through the far shell.
test('in battle: the part that stands in the shell\'s opening is struck first, with more plating behind it as without',()=>{
 for(const behind of [false,true]){const s=ship({dens:RHO});C.placePart(s,'struct',[100,30,-40],[80,2,10],{form:'box'},false);C.setPartSolidArmor(s,3,RHO);if(behind)C.setPartFaceArmor(s,1,'stbd',3,RHO);
  s.parts.push({id:4,k:'firecontrol',c:[100,30,39.5],d:4,room:[6,3,6],s:[6,3,6],placement:{mode:'direct'}},{id:5,k:'fuel',c:[100,30,0],d:10});s.nextId=6;C.syncCompartments(s);const p=profile(s),q=p.surface.patches.find(r=>r.host==='p2'&&r.face==='stbd'),mi=p.modules.findIndex(m=>m.part===4);assert.ok(q.open?.some(o=>o.m===mi&&o.whole),'it goes through the whole shell');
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
// 2026-12-24, after a second review of this change: struck on its edge a shell was charged the thickness of its middle over the cosine (80 m for a plate of 4 m), and one with another body lying straight
// on it was not met at all, though all of its weight counts. A shot meets such a body by its own shape now (profile.surface.solid): what counts is the way it has through it.
// A hull of 200 × 60 × 40 m (y 0…40) with a reactor of 20 m and, on it, bodies in the order given: [y of the underside, height, length, width, armor itself?, thickness of its plating].
const deck=(...list)=>{const s=C.newShip({L:200,W:60,H:120,assembly:true},'deck');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[100,20,0],[200,60,40],{form:'box'},false);
 for(const [y,h,l,w,solid,t] of list){C.placePart(s,'struct',[100,y+h/2,0],[l,w,h],{form:'box'},false);const id=s.parts.at(-1).id;if(solid)assert.equal(C.setPartSolidArmor(s,id,RHO).ok,true);if(t)for(const f of ['top','bottom','fore','aft','port','stbd'])C.setPartFaceArmor(s,id,f,t,RHO);}
 const id=s.nextId;s.parts.push({id,k:'gen',c:[100,20,0],d:20});s.nextId=id+1;return {s,id};};
test('struck on its edge a shell is as thick as the way the shot has through it, and the shot comes out where that way ends',()=>{
 const {s}=deck([40,4,80,40,true]),p=profile(s),o=p.surface.offset,edge=[140,42,0].map((v,i)=>v-o[i]),big=C.armorStopTT(80*RHO)*100;
 for(const deg of [10,30,45,60]){const a=deg*Math.PI/180,d=[-Math.cos(a),-Math.sin(a),0],way=2/Math.sin(a),u=unit(p);C.surfaceHit(ctx({shot:big}),u,edge.slice(),big,'shot',false,d);const l=u.surfaceLastHit;assert.match(l.patch,/^p2:fore/);near(l.path??l.thickness,way,2e-3,deg+'° down: the way');
  near(l.thickness,way*Math.cos(a),2e-3,'its depth square to the edge');near(l.before.from[1]+o[1],40,1e-3,'out of its underside');near(l.before.from[0]+o[0],140-2/Math.tan(a),2e-3);}
 // at 30° its way is the 4 m it is thick: it takes from the shot what it takes from one square on its top
 const E=2*C.armorStopTT(4*RHO),took=(q,d)=>E-C.surfaceHit(ctx({shot:E}),unit(p),q.map((v,i)=>v-o[i]),E,'shot',false,d);near(took([140,42,0],[-Math.cos(Math.PI/6),-.5,0]),took([100,44,0],[0,-1,0]),1e-3);
 const flat=unit(p);C.surfaceHit(ctx({shot:big}),flat,edge.slice(),big,'shot',false,[-1,0,0]);near(flat.surfaceLastHit.thickness,80,1e-4,'end on it is as deep as it is long');
});
test('a shell keeps its worth under what lies on it: another shell, a larger box, a plated one',()=>{
 const down=(list,top,k=20)=>{const {s,id}=deck(...list),p=only(profile(s),id),o=p.surface.offset,e=C.armorStopTT(4*RHO)*k,u=shot(p,[100,top,0].map((v,i)=>v-o[i]),[0,-1,0],e),T=C.combatPlates(p);return {left:left(u,id),worn:Object.fromEntries(Object.entries(u.surfaceArmor||{}).filter(([,v])=>v.integrity<1).map(([k,v])=>[k,(1-v.integrity)*T.byId.get(k).vol]))};};
 const alone=down([[41,4,100,40,true]],45);assert.ok(alone.worn['p2:body']>10&&alone.left<1);
 for(const gap of [1,0,-1]){const q=down([[41,2,100,40,true],[43+gap,2,100,40,true]],45+gap);if(gap>=0){near(q.worn['p2:body'],q.worn['p3:body'],1e-6,'two of 2 m, '+gap+' m apart');near(q.worn['p2:body']+q.worn['p3:body'],alone.worn['p2:body'],1e-6,'as one of 4 m');near(q.left,alone.left,1e-9);}else near(q.worn['p2:body']+q.worn['p3:body'],alone.worn['p2:body']*.75,1e-6,'sunk into each other: 3 m in all');}
 for(const [name,box,top] of [['a larger bare box',[45,10,120,50],55],['a smaller bare box',[45,10,30,20],55],['a box sunk 2 m into it',[43,10,30,20],53]])near(down([[41,4,100,40,true],box],top).worn['p2:body'],alone.worn['p2:body'],1e-6,name);
 const plated=down([[41,4,100,40,true],[45,10,30,20,false,1]],55);near(plated.worn['p2:body'],alone.worn['p2:body'],1e-6);assert.ok(plated.worn['p3:top:0']>1,'the plating of the box on it first');
 const over=down([[45,20,30,20],[41,4,100,40,true]].map((q,i)=>i?q:[35,20,30,20]),55);assert.deepEqual(over.worn,{},'where a box that was there before it goes through it, it has no armor and weighs none');
});
test('the battle has the shape the figures weigh: what of a shell stands out of the bodies placed before it',()=>{
 const volume=T=>{let v=0;for(let i=0;i<T.length;i+=9)v+=(T[i]*(T[i+4]*T[i+8]-T[i+5]*T[i+7])+T[i+1]*(T[i+5]*T[i+6]-T[i+3]*T[i+8])+T[i+2]*(T[i+3]*T[i+7]-T[i+4]*T[i+6]))/6;return v;};
 for(const [name,list,want] of [['on the hull',[[40,4,80,40,true]],12800],['half in the hull',[[38,4,80,40,true]],6400],['two, one sunk into the other',[[41,4,80,40,true],[43,4,60,30,true]],12800+3600],['round a box that was there first',[[36,20,30,20],[41,4,80,40,true]],12800-2400]]){const {s}=deck(...list),S=C.computeStats(s),p=C.fleetProfile(S,s.name,s),rows=p.surface.solid;
  assert.deepEqual(J(rows.map(r=>r.host).sort()),J(S.solidArmor.map(r=>'p'+r.id).sort()),name);for(const r of S.solidArmor)near(volume(rows.find(q=>q.host==='p'+r.id).T),r.volume,1e-5,name+' p'+r.id);near(S.solidArmor.reduce((n,r)=>n+r.volume,0),want,1e-5,name);}
 assert.equal('solid' in profile(ship({side:3})).surface,false,'a design without such a body has none');
});
// 2026-12-25, after a third review: a shell that a larger body covers on every side has no face of its own to strike. The battle had no plate for it (it stopped shots all the same and never wore), and
// where it was all the armor of the ship, a shot at that ship ended the battle's reckoning with an error.
test('a shell covered on every side is a plate in battle all the same: it stops the shot and wears, also where it is the ship\'s only armor',()=>{
 const took=cover=>{const {s,id}=deck(...[[40,4,60,30,true],...(cover?[[36,50,120,50]]:[])]),S=C.computeStats(s),p=C.fleetProfile(S,s.name,s),u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;assert.equal(S.solidArmor[0].area>0,!cover);const T=C.combatPlates(p),row=T.byId.get('p2:body');assert.ok(row,'its plate');near(row.vol,7200,1e-6);near(row.t,cover?row.t:4,1e-3);
  const e=C.armorStopTT(4*RHO)*.5,inc=C.combatIncoming();C.combatAdd(inc,u,[0,5000,0],{direct:e,shot:e},null,'x');C.combatResolve(ctx(),u,inc,.25,C.fleetSystems(u));assert.ok(u.surfaceArmor?.['p2:body']?.integrity<1,'it wears, covered: '+cover);assert.equal(left(u,id),1,'and the reactor behind it is whole');return T.rows.length;};
 assert.equal(took(true),took(false),'one plate either way');
});
// The same review: what stands through a shell opens it by the shell's own shape, not only where the shell's face is open to view.
test('what stands through the shells opens each of them, also where another shell or a bare box lies on it; beside it they are whole',()=>{
 for(const [name,list,room,top] of [['one of 4 m',[[40,4,60,30,true]],[41,10],46],['two of 2 m that touch',[[40,2,60,30,true],[42,2,60,30,true]],[41,10],46],['two of 2 m, one apart',[[40,2,60,30,true],[43,2,60,30,true]],[41,12],47],['under a bare box',[[40,4,60,30,true],[44,10,60,30]],[42,12],54]])for(const beside of [false,true]){
  const {s,id}=deck(...list);s.parts.push({id:s.nextId++,k:'firecontrol',c:[100,room[0],0],d:6,room:[10,10,room[1]],s:[10,10,room[1]],placement:{mode:'direct'}});C.syncCompartments(s);const p=only(profile(s),id),o=p.surface.offset,e=C.armorStopTT(4*RHO)*8,u=shot(p,[100+(beside?20:0),top,1].map((v,i)=>v-o[i]),[0,-1,0],e),w=worn(u).filter(k=>/:body$/.test(k));
  if(beside)assert.equal(w.length,list.filter(q=>q[4]).length,name+', beside the room: '+w);else assert.deepEqual(w,[],name+', through the room');}
});
test('the weight of a shell is that of the shape it has in battle, with others sunk into it at a slant too',()=>{
 const volume=T=>{let v=0;for(let i=0;i<T.length;i+=9)v+=(T[i]*(T[i+4]*T[i+8]-T[i+5]*T[i+7])+T[i+1]*(T[i+5]*T[i+6]-T[i+3]*T[i+8])+T[i+2]*(T[i+3]*T[i+7]-T[i+4]*T[i+6]))/6;return v;};
 for(const yaw of [0,20,45]){const {s}=deck([36,20,30,20],[41,4,80,40,true],[43,6,50,20,true]);s.parts[1].yaw=yaw;s.parts[3].yaw=-yaw;s.parts[3].pitch=yaw/9;s._cache=null;const S=C.computeStats(s),p=C.fleetProfile(S,s.name,s);assert.equal(S.solidArmor.length,2);for(const r of S.solidArmor)near(r.volume,volume(p.surface.solid.find(q=>q.host==='p'+r.id).T),1e-4,`turned ${yaw}°, p${r.id}`);}
});
// The same day, after a check of those repairs. A body with walls one behind the other (a ring) had one opening for all that look the same way: half a hole in the wall the part stands in, half in the other.
/* where a line from a to b (metres of the design) first meets the ship, in the battle's frame */
const meets=(p,a,b)=>{const o=p.surface.offset,h=C.surfaceLineHit(unit(p),a.map((v,i)=>v-o[i]),b.map((v,i)=>v-o[i]),0);assert.ok(h,'the line meets the ship');return Array.from(h.point);};
test('a part in one wall of a ring opens that wall alone, for a shot through it; one that passes beside it meets both walls whole',()=>{
 const make=room=>{const {s}=deck();C.placePart(s,'struct',[100,60,0],[80,80,10],{form:'arc',arcStart:-180,arcSweep:360,arcInner:.65},false);const ring=s.parts.at(-1).id;C.setPartSolidArmor(s,ring,RHO);if(room)s.parts.push({id:s.nextId++,k:'firecontrol',c:[100,60,33],d:6,room:[8,24,8],s:[8,24,8],placement:{mode:'direct'}});const t=s.nextId++;s.parts.push({id:t,k:'fuel',c:[104,60,-60],d:8});C.syncCompartments(s);return {p:only(profile(s),t),ring,t};};
 const bored=(room,at,d)=>{const {p,ring,t}=make(room),e=C.armorStopTT(14*RHO)*30,u=shot(p,meets(p,at,at.map((v,i)=>v+d[i]*100)),d,e);return {m3:(1-(u.surfaceArmor?.['p'+ring+':body']?.integrity??1))*C.combatPlates(p).byId.get('p'+ring+':body').vol,left:left(u,t)};};
 const slant=C.norm([.13,0,-1]),beside=room=>bored(room,[91.05,60.3,40],slant);near(beside(true).m3,beside(false).m3,.01,'a way that passes the part by 5 m and goes into the far wall 47 m behind it');
 const p=make(true).p,rows=p.surface.solid[0];for(const [k,list] of Object.entries(rows.open))for(const o of list)if(o.a===2)assert.ok(Math.max(...o.c)===1&&o.lo+p.surface.offset[2]>20,'side '+k+': all of the near wall, at z '+(o.lo+p.surface.offset[2]));
 const through=bored(true,[100,60.3,45],[0,0,-1]),whole=bored(false,[100,60.3,40],[0,0,-1]);assert.ok(through.m3>whole.m3*.3&&through.m3<whole.m3*.7,`through the part only the far wall is bored: ${through.m3} of ${whole.m3} m³`);
});
// A face at 45 degrees looks to two sides alike; which of them was told once when the profile was made and once in the battle, from rounded corners.
test('a plate turned by 45 degrees has the hole of the part through it, wherever it stands',()=>{
 for(let i=0;i<16;i++){const {s,id}=deck([50+i*1.7,4,60,30,true]),q=s.parts.find(q=>q.solidArmor),y=q.c[1];q.roll=45;s._cache=null;s.parts.push({id:s.nextId++,k:'firecontrol',c:[100,y,0],d:6,room:[6,6,16],s:[6,6,16],placement:{mode:'direct'}});C.syncCompartments(s);
  const p=only(profile(s),id),fire=x=>worn(shot(p,meets(p,[x,y+20,.5],[x,y-20,.5]),[0,-1,0],C.armorStopTT(4*RHO)*8)).includes('p'+q.id+':body');assert.equal(fire(100),false,'through the part, at y '+y);assert.equal(fire(115),true,'beside it');}
});
// Where two plates touch, a way comes out of one just where it goes into the next; for half of the directions it counted as begun inside that one, and its hole was not asked for.
test('two plates that touch, a part through the inner one: the same shot from port and from starboard, as with a gap between them',()=>{
 const fire=(gap,g)=>{const s=C.newShip({L:200,W:60,H:120,assembly:true},'x');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[100,20,0],[200,60,40],{form:'box'},false);
  C.placePart(s,'struct',[100,20,g*31],[60,2,30],{form:'box'},false);C.placePart(s,'struct',[100,20,g*(33+gap)],[60,2,30],{form:'box'},false);for(const q of [2,3])C.setPartSolidArmor(s,q,RHO);s.parts.push({id:4,k:'firecontrol',c:[100,20,g*28],d:6,room:[10,8,10],s:[10,8,10],placement:{mode:'direct'}},{id:5,k:'gen',c:[100,20,0],d:16});s.nextId=6;C.syncCompartments(s);
  const p=only(profile(s),5),o=p.surface.offset,u=shot(p,[100,20.5,g*(34+gap)].map((v,i)=>v-o[i]),[0,0,-g],C.armorStopTT(2*RHO)*8);return [worn(u),left(u,4),left(u,5)];};
 const want=fire(.01,1);assert.deepEqual(want[0],['p3:body']);assert.ok(want[1]<1&&want[2]<1);for(const [gap,g] of [[.01,-1],[0,1],[0,-1]]){const q=fire(gap,g);assert.deepEqual(q[0],want[0],`gap ${gap}, side ${g}`);near(q[1],want[1],1e-4);near(q[2],want[2],1e-4);}
});
test('a plate covered on every side is mended by the supply line as the open one is',()=>{
 const need=(cover,was)=>{const {s}=deck(...[[40,4,60,30,true],...(cover?[[36,50,120,50]]:[])]),p0=profile(s),p={...p0,cls:{...p0.cls,craft:true}}/* 2026-12-30 (user「せいぜい数日で応急処置ができるくらいが関の山では？」, docs/ship-repair-2026-12-30.md): only craft are mended between sorties */,u=C.fleetUnit('t','t',p,0);Object.assign(u,{squads:[],sys:0,side:0,pos:[0,0,0],secLost:[]});u.surfaceArmor={'p2:body':{integrity:was,load:0,at:0}};C.surfaceArmorSync?.(u);
  const w={squads:new Map(),sides:[{}],sector:{systems:[{}]},units:new Map()},line={home:true,eff:1},first=R.supplyNeeds(w,u,line);for(let i=0;i<200;i++){const n=R.supplyNeeds(w,u,line);if(!(n.total>0))break;R.supplyGive(w,u,n,n.total);}assert.equal(u.surfaceArmor['p2:body'].integrity,1,`covered ${cover}, from ${was}`);return first.plate+first.plateLost;};
 for(const was of [.8,0]){const open=need(false,was);assert.ok(open>0);near(need(true,was),open,.01,'as much is asked for it');}
});
// structTriangles carries the sheets of a hangar's doors, which move.
test('a body of armor with a hangar mouth through it weighs the same whether its doors are open or closed',()=>{
 const make=open=>{const s=C.newShip({L:200,W:60,H:20,assembly:true},'x');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[100,30,0],[200,60,20],{form:'box'},false);C.placePart(s,'struct',[100,30,30],[80,4,16],{form:'box'},false);
  const h=C.openBay(s,C.placePart(s,'hangar',[100,30,20],10,{room:[25,25,10],autoFit:false},false),'stbd','open');h.open=open;C.setPartSolidArmor(s,2,RHO);const S=C.computeStats(s);return [S.solidArmor[0].volume,C.combatPlates(C.fleetProfile(S,s.name,s)).byId.get('p2:body').vol];};
 const open=make(1);assert.ok(open[0]>1500&&open[0]<2560*.95,'the mouth is out of it: '+open[0]);near(open[1],open[0],1e-5);for(const q of [.5,0]){const now=make(q);near(now[0],open[0],1e-6,'open by '+q);near(now[1],open[1],1e-6);}
});
// The mesh of a Mon Calamari pod is not closed: its volume is that of its pieces together, and a way through it may lack an end.
test('a Mon Calamari pod that is armor weighs what its pieces hold wherever it stands, and is met where it is and nowhere else',()=>{
 for(const key of ['moncal_pod_55A','moncal_pod_56F']){const a=C.REFERENCE_ASSETS[key],make=c=>{const s=C.newShip({L:200,W:60,H:20,assembly:true},'x');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[100,30,0],[200,60,20],{form:'box'},false);C.placePart(s,'struct',c,[a.size[0],a.size[2],a.size[1]],{form:'reference',skinAsset:key},false);C.setPartSolidArmor(s,2,1000);C.syncCompartments(s);return s;};
  for(const c of [[100,80,60],[100,160,60],[600,80,60],[100,80,-60]])near(C.computeStats(make(c)).solidArmor[0].volume,a.unionVolume*a.size[0]*a.size[1]*a.size[2],1e-3,key+' at '+c);
  const s=make([100,80,60]),p=profile(s),o=p.surface.offset,b=C.partAABB(part(s,2)),e=C.armorStopTT(1000)*1e6,long=Math.hypot(b[3]-b[0],b[4]-b[1],b[5]-b[2]);let met=0;
  for(const d of [[0,-1,0],[0,1,0],[-1,0,0],[1,0,0],[0,0,1],[0,0,-1]])for(let i=1;i<8;i++)for(let j=1;j<8;j++){const k=d.findIndex(v=>v),q=[0,1,2].map(m=>m===k?(b[m]+b[m+3])/2-d[m]*long:b[m]+(b[m+3]-b[m])*(m===(k+1)%3?i:j)/8-o[m]).map((v,m)=>m===k?v-o[m]:v),u=unit(p),h=C.surfaceLineHit(u,q,q.map((v,m)=>v+d[m]*long*2),0);if(!h)continue;C.surfaceHit(ctx({shot:e}),u,Array.from(h.point),e,'shot',false,d);const l=u.surfaceLastHit;if(!/^p2:/.test(l?.patch||''))continue;met++;assert.ok((l.path??l.thickness)<=long,`${key}: ${l.path??l.thickness} m through a body ${long} m long`);}assert.ok(met>60,key+': '+met);}
});
// The Munificent's shells lie on each other at many angles; by the growth of the ship's whole body one of a mirrored pair weighed 5% less than its twin and than the body that stands in battle.
test('the bundled Munificent and Recusant: the plate of every shell has the volume of its shape, and a mirrored pair the same',()=>{
 const fs=require('node:fs'),zlib=require('node:zlib'),volume=T=>{let v=0;for(let i=0;i<T.length;i+=9)v+=(T[i]*(T[i+4]*T[i+8]-T[i+5]*T[i+7])+T[i+1]*(T[i+5]*T[i+6]-T[i+3]*T[i+8])+T[i+2]*(T[i+3]*T[i+7]-T[i+4]*T[i+6]))/6;return v;};
 for(const [key,shells] of [['munificent',24],['recusant',22]]){const p=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${key}/prepared.json.gz`)))).profile,T=C.combatPlates(p);assert.equal(p.surface.solid.length,shells,key);
  for(const q of p.surface.solid)near(T.byId.get(q.host+':body').vol,volume(q.T),2e-3,key+' '+q.host);}
 const m=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/munificent/prepared.json.gz')))).profile,T=C.combatPlates(m);near(T.byId.get('p2007:body').vol,T.byId.get('p2029:body').vol,2e-3,'the pair');
});
