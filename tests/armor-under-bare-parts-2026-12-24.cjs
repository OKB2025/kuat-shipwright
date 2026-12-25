// 2026-12-24 #208 The plating of a hull or a tier goes on beneath the parts that have none. User 2026-12-24「装甲化するのは船体部と主要な雛壇型に積み上がる構造物だけでよく小さいパーツは
// 非装甲でいい」「構造物ごとに装甲を設定するので設定する構造物を船体と主要雛壇だけにすればいい」. Before, whatever stood on the armor left a hole of its own outline in it, plated or not.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const near=(a,b,e=1e-6,m='')=>assert.ok(Math.abs(a-b)<=e*Math.max(Math.abs(a),Math.abs(b),1),`${m} ${a} != ${b}`),RHO=4990,ctx=(o={})=>({events:[],ev(u,t){this.events.push(t);},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){},...o});
// A hull of 200 × 20 × 60 m, on it a deckhouse of 20 × 5 × 10 m amidships (id 2) and a step of 40 × 10 × 40 m further forward (id 3), with a reactor and a tank inside.
function ship(plates={}){
 const s=C.newShip({L:200,W:60,H:20,assembly:true},'bare');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};
 C.placePart(s,'struct',[100,20,0],[200,60,20],{form:'box'},false);C.placePart(s,'struct',[100,32.5,0],[20,10,5],{form:'box'},false);C.placePart(s,'struct',[160,35,0],[40,40,10],{form:'box'},false);
 assert.deepEqual(Array.from(s.parts,p=>[p.id,...p.s]),[[1,200,60,20],[2,20,10,5],[3,40,40,10]]);s.parts.push({id:4,k:'gen',c:[90,20,0],d:14},{id:5,k:'fuel',c:[60,20,0],d:8});s.nextId=6;
 for(const [id,faces] of Object.entries(plates))for(const [face,t] of Object.entries(faces))assert.equal(C.setPartFaceArmor(s,+id,face,t,RHO).ok,true);return s;
}
const face=(s,host,name)=>{const out={area:0,open:0,plated:0};for(const p of C.surfacePatches(s))if(p.host===host&&p.face===name){out.area+=p.area;out.open+=p.exposed?p.exposedArea:0;out.plated+=p.platedArea??(p.exposed?p.exposedArea:0);}return out;};
const HULL={1:{top:2,port:2,stbd:2,fore:2,aft:2,bottom:2}},TOP=12000,HOUSE=200,STEP=1600;

test('the hull\'s plating goes on beneath an unplated deckhouse and step; a plated step has its own and ends it',()=>{
 const s=ship(HULL);let f=face(s,'p1','top');near(f.open,TOP-HOUSE-STEP,1e-6,'what is open to view stays as it was');near(f.plated,TOP);
 C.setPartFaceArmor(s,3,'top',1,RHO);f=face(s,'p1','top');near(f.open,TOP-HOUSE-STEP);near(f.plated,TOP-STEP,1e-6,'beneath the plated step none');
 C.setPartFaceArmor(s,2,'top',1,RHO);near(face(s,'p1','top').plated,TOP-STEP-HOUSE,1e-6,'all three plated: as before this day');
 assert.equal(C.setPartFaceArmor(s,2,'top',0,RHO).ok,true);near(face(s,'p1','top').plated,TOP-STEP,1e-6,'the deckhouse without armor again');
});
test('the roof of a plated step carries its armor under what stands on it, and a face that only bare parts cover has the whole of it',()=>{
 const s=ship({...HULL,3:{top:1,fore:1,aft:1,port:1,stbd:1}});C.placePart(s,'struct',[160,42.5,0],[40,40,5],{form:'box'},false);const lid=s.parts.at(-1).id,f=face(s,'p3','top');near(f.open,0,1e-6,'the roof is covered altogether');near(f.plated,STEP);
 const S=C.computeStats(s),p=C.fleetProfile(S,s.name,s),T=C.combatPlates(p);near(T.byId.get('p3:top:4').area,STEP,1e-4);assert.equal(T.byId.has(`p${lid}:top:4`),false,'the bare cover is no plate');near(S.armorVolume,2*(TOP-STEP)+2*TOP+2*2*(4000+1200)+STEP+1600,1e-4,'volume');
});
test('area, volume and mass count the plating beneath, in the figures and in the list',()=>{
 const s=ship({1:{top:2}}),S=C.computeStats(s),bare=ship(),B=C.computeStats(bare);near(S.armorVolume,2*TOP,1e-6);near(S.armorMass,2*TOP*RHO,1e-3);near(S.mass-B.mass,S.armorMass-B.armorMass,2e-2,'nothing else weighs more');
 const row=C.armorPlates(s,S).rows.find(r=>r.id==='face-1-top');near(row.area,TOP);near(row.volume,2*TOP);assert.equal(C.armorPlates(s,S).rows.length,1);
});
test('the drawn plate has no hole where the bare parts stand',()=>{
 const s=ship({1:{top:2}});let r,it=C.armorShellWork(s);do r=it.next();while(!r.done);assert.equal(r.value.length,1);const {p,i,faces}=r.value[0];let area=0;const [name,first,count]=faces.find(f=>f[0]==='top');assert.equal(name,'top');
 for(let k=first;k<first+count;k+=3){const v=[0,1,2].map(j=>Array.from(p.slice(i[k+j]*3,i[k+j]*3+3)));if(v.every(q=>Math.abs(q[1]-28)<1e-3))area+=Math.abs((v[1][0]-v[0][0])*(v[2][2]-v[0][2])-(v[2][0]-v[0][0])*(v[1][2]-v[0][2]))/2;}
 near(area,TOP,1e-3,'its inner side, 2 m below the deck');
});
test('a ship whose bodies are all plated, or none, keeps its rows as they were',()=>{
 for(const s of [ship(),ship({...HULL,2:{top:1},3:{top:1}})])for(const p of C.surfacePatches(s)){assert.equal('platedArea' in p,false,p.id);assert.equal('platedTriangles' in p,false,p.id);}
 const s=ship();s.armor.hull=.5/* one thickness for the whole ship, as the craft have it */;for(const p of C.surfacePatches(s))assert.equal('platedArea' in p,false,p.id);
});
// 2026-12-24, after a review of this change found it: a hit on a body without armor had been moved on to the next plated face, and what stood in that body was never touched. The struck face now stays
// where the shot landed; the body is entered there, and the plate beneath is met on the way to what stands behind it (combatPenetrate). The two tests below said the former.
const mods=p=>Object.fromEntries(p.modules.map((m,i)=>[m.part,i])),unit=p=>{const u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;return u;};
// One shot of `e` TT at `at` along `dir` through the battle's own step; pick: the module the draw falls on first.
function shot(p,at,dir,e,seed=.5){const u=unit(p),o=C.combatIncoming();o.direct=e;o.shotE=e;o.shotN=1;o.by.x=e;o.hits=[{point:at.slice(),...(dir?{dir}:{}),direct:e,energy:0,ion:0,hull:0,src:'x'}];C.combatResolve(ctx({rand:typeof seed==='function'?seed:()=>seed}),u,o,.25,C.fleetSystems(u));return u;}
const frame=u=>u.sec.reduce((n,q)=>n+q.max-q.s,0),worn=(u,re)=>Object.entries(u.surfaceArmor||{}).filter(([k,v])=>re.test(k)&&v.integrity<1).map(([k])=>k);
test('in battle: a hit on the bare deckhouse lands there and goes into it; the hull\'s plate beneath is met on the way to what stands below',()=>{
 const s=ship(HULL),p=C.fleetProfile(C.computeStats(s),s.name,s),T=C.combatPlates(p),plate=T.rows.filter(r=>/^p1:top:/.test(r.id));near(plate.reduce((n,r)=>n+r.area,0),TOP,1e-4,'the whole deck of the hull');
 const house=p.surface.patches.find(q=>q.host==='p2'&&q.face==='top'),e=C.armorStopTT(RHO*2)*.5;assert.ok(!(house.armor.thickness>0)&&!house.plated);
 for(const dir of [[0,-1,0],null,[.6,-.8,0]]){const u=unit(p),left=C.surfaceHit(ctx({shot:e}),u,house.center.slice(),e,'shot',false,dir),hit=u.surfaceLastHit;assert.equal(left,e,'nothing stops it at the deckhouse');assert.equal(hit.patch,house.id);assert.deepEqual(Array.from(hit.point),Array.from(house.center));assert.equal(hit.thickness,0);
  assert.deepEqual(Array.from(hit.before.from),Array.from(house.center));assert.deepEqual(Array.from(hit.before.dir,v=>+v.toFixed(9)+0),dir||[0,-1,0],'no way known: square through the struck face');}
 const u=shot(p,house.center,[0,-1,0],e);assert.ok(frame(u)>0,'the structure takes it');assert.ok(u.mods.every(m=>m===1));assert.equal(u.surfaceLastHit.patch,house.id);
 const deck=p.surface.patches.find(q=>q.host==='p1'&&q.face==='top'&&q.armor.thickness>0),open=unit(p);C.surfaceHit(ctx({shot:e}),open,[house.center[0]+40,deck.center[1],20],e,'shot',false,[0,-1,0]);assert.equal('before' in open.surfaceLastHit,false,'a hit on the plating itself has none before it');
});
test('in battle: the way from the deckhouse into the hull bores its deck plate, as thick as the way is slanted; what stands in the deckhouse is met without it',()=>{
 const s=ship(HULL);s.parts.push({id:6,k:'fuel',c:[100,32.5,0],d:4},{id:7,k:'fuel',c:[100,20,0],d:8});s.nextId=8;const p=C.fleetProfile(C.computeStats(s),s.name,s),at=mods(p),house=p.surface.patches.find(q=>q.host==='p2'&&q.face==='top'),e=C.armorStopTT(RHO*2)*400;
 assert.ok(at[6]>=0&&at[7]>=0&&at[4]>=0);const only=id=>{const q={...p,modules:p.modules.map((m,i)=>i===at[id]?m:{...m,w:0})};return q;};
 const a=shot(only(6),house.center,[0,-1,0],e);assert.ok(a.mods[at[6]]<1,'the tank in the deckhouse is struck');const b=shot(only(7),house.center,[0,-1,0],e);assert.ok(b.mods[at[7]]<1,'the one in the hull too');assert.match(worn(b,/^p1:top:/).join(),/^p1:top:\d+$/);assert.ok(worn(b,/^p1:/).length===1,'and no other plate');
 const rec=q=>q.hitLog.at(-1),plain=ship({1:{bottom:2}}/* armor only where this shot does not come by */);plain.parts.push({id:6,k:'fuel',c:[100,32.5,0],d:4},{id:7,k:'fuel',c:[100,20,0],d:8});const n=C.fleetProfile(C.computeStats(plain),plain.name,plain),nat=mods(n),c=shot({...n,modules:n.modules.map((m,i)=>i===nat[7]?m:{...m,w:0})},house.center,[0,-1,0],e);
 assert.equal(rec(b).thick,2,'the picture of the hit names the plate that was met');assert.equal(rec(c).thick,0);assert.ok(rec(b).path[0].enter<rec(c).path[0].enter,'less of the shot gets there than without the plate');
 // the straight way to the tank 12.5 m further aft and 12.5 m deeper is slanted by 45 degrees
 const far=ship(HULL);far.parts.push({id:7,k:'fuel',c:[82.5,17.5,0],d:8});const f=C.fleetProfile(C.computeStats(far),far.name,far),fat=mods(f),h=f.surface.patches.find(q=>q.host==='p2'&&q.face==='top'),g={...f,modules:f.modules.map((m,i)=>i===fat[7]?m:{...m,w:0})},v=shot(g,h.center,[0,-1,0],e),w=v.surfaceArmor[worn(v,/^p1:top:/)[0]].integrity,x=b.surfaceArmor[worn(b,/^p1:top:/)[0]].integrity;
 near((1-w)/(1-x),Math.hypot(17.5,17.5)/17.5,.02,'the volume bored grows with the way through the plate');
});
test('in battle: a shot that finds nothing on its way ends in the structure, a plate behind the bare body in its way or not; a destroyed plate stops nothing',()=>{
 const s=ship(HULL),p=C.fleetProfile(C.computeStats(s),s.name,s),none={...p,modules:p.modules.map(m=>({...m,w:0}))},house=p.surface.patches.find(q=>q.host==='p2'&&q.face==='top'),side=p.surface.patches.find(q=>q.host==='p2'&&q.face==='stbd'),e=C.armorStopTT(RHO*2)*50;
 const down=shot(none,house.center,[0,-1,0],e);assert.deepEqual(worn(down,/./).map(k=>k.replace(/\d+$/,'')),['p1:top:'],'its own way leads through the deck');const level=shot(none,side.center,[0,0,-1],e);assert.deepEqual(worn(level,/./),[],'level through the house: no armor on the way');assert.ok(frame(level)>0);
 const u=unit(none),id=worn(down,/^p1:top:/)[0];u.surfaceArmor={[id]:{integrity:0,at:0}};const o=C.combatIncoming();o.direct=e;o.shotE=e;o.shotN=1;o.by.x=e;o.hits=[{point:house.center.slice(),dir:[0,-1,0],direct:e,energy:0,ion:0,hull:0,src:'x'}];C.combatResolve(ctx(),u,o,.25,C.fleetSystems(u));assert.ok(frame(u)>frame(down),'nothing of it stays in the plate');
});
test('in battle: hits without a known way land where each of them struck, whatever was hit before',()=>{
 const s=C.newShip({L:500,W:100,H:50,assembly:true},'long');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};C.placePart(s,'struct',[250,25,0],[500,100,50],{form:'box'},false);C.placePart(s,'struct',[250,60,0],[400,40,20],{form:'box'},false);C.setPartFaceArmor(s,1,'top',3,RHO);
 const p=C.fleetProfile(C.computeStats(s),s.name,s),house=p.surface.patches.find(q=>q.host==='p2'&&q.face==='top'),y=house.center[1],one=x=>{const u=unit(p);C.surfaceHit(ctx({shot:1}),u,[x,y,0],1);return [u.surfaceLastHit.section,u.surfaceLastHit.before.from[0]];};
 const first=one(190),again=one(-190);assert.notEqual(first[0],again[0]);assert.deepEqual([first[1],again[1]],[190,-190]);assert.deepEqual(one(190),first);
});
test('a struck face without armor on a body that has some elsewhere is met as before: nothing is looked for behind it',()=>{
 const s=ship({1:{top:2}}),p=C.fleetProfile(C.computeStats(s),s.name,s),keel=p.surface.patches.find(q=>q.host==='p1'&&q.face==='bottom'),u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;
 assert.equal(C.surfaceHit(ctx({shot:1e-4}),u,keel.center.slice(),1e-4,'shot',false,[0,1,0]),1e-4);assert.equal(u.surfaceLastHit.patch,keel.id);
});
test('a plated body wholly inside a bare one is no part of the skin: its plating counts for nothing, as before',()=>{
 const s=ship();C.placePart(s,'struct',[60,20,0],[20,20,10],{form:'box'},false);const id=s.parts.at(-1).id;C.setPartFaceArmor(s,id,'top',3,RHO);assert.equal(face(s,'p'+id,'top').plated,0);assert.equal(C.computeStats(s).armorVolume,0);
 s.parts.at(-1).c[1]+=10;near(face(s,'p'+id,'top').plated,400,1e-6,'raised through the deck it is');near(C.computeStats(s).armorVolume,1200);
});

test('what an armored structure stands on ends its plating, with or without armor of its own: the side it rests with is no plate',()=>{
 const faces=s=>Object.fromEntries(['top','bottom','fore','stbd'].map(f=>[f,face(s,'p3',f).plated])),s=ship({3:{top:1,bottom:1,fore:1,aft:1,port:1,stbd:1}});assert.deepEqual(faces(s),{top:STEP,bottom:0,fore:400,stbd:400});near(C.computeStats(s).armorVolume,STEP+4*400);
 const shell=ship();C.setPartSolidArmor(shell,3,RHO);assert.equal(face(shell,'p3','bottom').plated,0);near(C.computeStats(shell).armorMass,16000*RHO,1e-3,'an armor shell weighs its volume all the same');
 const p=C.fleetProfile(C.computeStats(s),s.name,s),Z=C.combatZones(p,p.sectionCuts.length+1);for(let i=5;i<Z.T.length;i+=6)assert.ok(Z.T[i]<.005/* the table is kept to the centimetre */,'what lies on the ship is no armor of its bottom: '+Z.T[i]);
 // a small bare keel beneath the plated hull stands on it: there the plating goes on
 const k=ship(HULL);C.placePart(k,'struct',[100,7.5,0],[60,10,5],{form:'box'},false);const f=face(k,'p1','bottom');near(f.open,TOP-600);near(f.plated,TOP);
});
