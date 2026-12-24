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
test('in battle: a shot through the bare deckhouse meets the hull\'s plate beneath it, one that does not reach the hull goes inside',()=>{
 const s=ship(HULL),p=C.fleetProfile(C.computeStats(s),s.name,s),T=C.combatPlates(p),plate=T.rows.filter(r=>/^p1:top:/.test(r.id));near(plate.reduce((n,r)=>n+r.area,0),TOP,1e-4,'the whole deck of the hull');
 const house=p.surface.patches.find(q=>q.host==='p2'&&q.face==='top'),small=C.armorStopTT(RHO*2)*.5,shoot=(q,dir,e=small,at=q.center)=>{const u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;return [u,C.surfaceHit(ctx({shot:e}),u,at.slice(),e,'shot',false,dir)];};assert.ok(!(house.armor.thickness>0)&&!house.plated);
 const [u,left]=shoot(house,[0,-1,0]),hit=u.surfaceLastHit;assert.equal(left,0,'2 m of armor stop a shot of half what they can');const met=p.surface.patches.find(q=>q.id===hit.patch);assert.equal(met.host+':'+met.face,'p1:top');assert.equal(hit.thickness,2);near(hit.point[1],house.center[1]-5,1e-3,'on the hull\'s deck');
 const [,straight]=shoot(house,null);assert.equal(straight,0,'no way known: square through the struck face');
 const slant=[.6,-.8,0],[v]=shoot(house,slant);near(v.surfaceLastHit.path,2/.8,1e-6,'its way through the plate is as long as it is slanted');near(v.surfaceLastHit.point[0]-house.center[0],5*.6/.8,1e-3);
 const side=p.surface.patches.find(q=>q.host==='p2'&&q.face==='stbd'),[w,through]=shoot(side,[0,0,-1]);assert.equal(through,small,'level through the house: no armor on the way');assert.equal(w.surfaceLastHit.patch,side.id);assert.equal(w.surfaceLastHit.thickness,0);
});
test('in battle: the plate beneath wears as one with the plate beside it, and once it is destroyed the deckhouse shields nothing',()=>{
 const s=ship(HULL),p=C.fleetProfile(C.computeStats(s),s.name,s),house=p.surface.patches.find(q=>q.host==='p2'&&q.face==='top'),deck=p.surface.patches.filter(q=>q.host==='p1'&&q.face==='top'),u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;
 C.surfaceHit(ctx({shot:40}),u,house.center.slice(),40,'shot',false,[0,-1,0]);const id=C.combatPlates(p).byPatch.get(deck.find(q=>q.id===u.surfaceLastHit.patch)).id;assert.match(id,/^p1:top:/);assert.ok(u.surfaceArmor[id].integrity<1);
 u.surfaceArmor[id].integrity=0;assert.equal(C.surfaceHit(ctx({shot:1e-4}),u,house.center.slice(),1e-4,'shot',false,[0,-1,0]),1e-4);
});
test('a struck face without armor on a body that has some elsewhere is met as before: nothing is looked for behind it',()=>{
 const s=ship({1:{top:2}}),p=C.fleetProfile(C.computeStats(s),s.name,s),keel=p.surface.patches.find(q=>q.host==='p1'&&q.face==='bottom'),u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;
 assert.equal(C.surfaceHit(ctx({shot:1e-4}),u,keel.center.slice(),1e-4,'shot',false,[0,1,0]),1e-4);assert.equal(u.surfaceLastHit.patch,keel.id);
});
test('a plated body wholly inside a bare one is no part of the skin: its plating counts for nothing, as before',()=>{
 const s=ship();C.placePart(s,'struct',[60,20,0],[20,20,10],{form:'box'},false);const id=s.parts.at(-1).id;C.setPartFaceArmor(s,id,'top',3,RHO);assert.equal(face(s,'p'+id,'top').plated,0);assert.equal(C.computeStats(s).armorVolume,0);
 s.parts.at(-1).c[1]+=10;near(face(s,'p'+id,'top').plated,400,1e-6,'raised through the deck it is');near(C.computeStats(s).armorVolume,1200);
});
