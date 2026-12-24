// 2026-12-24 #214 User「区画の装甲は区画として影響してる構造物内に収めて」: the plating of the zones — the armored partitions and the three plates of the box round the machinery — stands
// only in the hull and in the structures the ship-wide division applies to: not in a structure with a zone of its own (空き区画 too), not in a zone's box, not outside. Area, weight,
// battle and picture alike.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const near=(a,b,e=1e-6,m='')=>assert.ok(Math.abs(a-b)<=e*Math.max(Math.abs(a),Math.abs(b),1),`${m} ${a} != ${b}`),RHO=4990;
// A hull of 170 × 60 × 40 m (x 0…170, y 0…40, z ±30) with a tier of 60 × 30 m on it (x 60…120, z ±15, up to y 60; `sunk` metres of it stand in the hull), a reactor (a ball of 20 m) and,
// when asked, an armored partition of 2 m at x `cut`. The sizes put the measuring grid's lines on the bodies' sides.
function ship(o={}){
 const s=C.newShip({L:170,W:60,H:40,assembly:true},'inside');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[85,20,0],[170,60,40],{form:'box'},false);
 const sunk=o.sunk||0;C.placePart(s,'struct',[90,50-sunk/2,0],[60,30,20+sunk],{form:'box'},false);const tier=s.parts[1];assert.deepEqual([tier.id,Array.from(tier.c),Array.from(tier.s)],[2,[90,50-sunk/2,0],[60,30,20+sunk]]);
 if('fill' in o)tier.zoneFill=o.fill;if(o.exterior)tier.exterior=true;s.parts.push({id:3,k:'gen',c:o.gen||[60,20,0],d:20},...(o.parts||[]));s.nextId=20;
 if(o.cut!=null){const r=C.zoneSplit(s,1,0,o.cut);assert.equal(r.ok,true);assert.equal(C.zoneSetCutArmor(s,r.cut,2,RHO).ok,true);}return s;
}
const cut=s=>C.zonePartitionArmor(s).rows[0],box=(id,k,c,size)=>({id,k,c,d:Math.cbrt(size[0]*size[1]*size[2]),room:size,s:size.slice(),placement:{mode:'direct'}});
const HULL=2400,TIER=600;
// the drawn plate: how far it reaches and the area of its face towards the bow (or the side it looks to)
const drawn=(s,id)=>{const z=C.zoneArmorSolids(s).find(q=>q.id===id);if(!z)return null;const T=z.tris,b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity],A=[0,0,0];for(let i=0;i<T.length;i+=9){for(let k=0;k<9;k++){b[k%3]=Math.min(b[k%3],T[i+k]);b[k%3+3]=Math.max(b[k%3+3],T[i+k]);}
 const u=[T[i+3]-T[i],T[i+4]-T[i+1],T[i+5]-T[i+2]],v=[T[i+6]-T[i],T[i+7]-T[i+1],T[i+8]-T[i+2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for(let a=0;a<3;a++)A[a]+=Math.abs(n[a])/4;/* both faces */}return {b,A};};

test('an armored partition runs on into a tier that follows the division and ends below one with a zone of its own: area, weight and the drawn plate',()=>{
 for(const fill of [undefined,'none']){const s=ship({cut:95,fill}),r=cut(s);near(r.area,HULL+TIER,1e-9,String(fill));near(drawn(s,r.id).b[4],60);}
 for(const fill of ['empty','storage','command']){const s=ship({cut:95,fill}),r=cut(s),S=C.computeStats(s),d=drawn(s,r.id);near(r.area,HULL,1e-9,fill);near(r.mass,2*HULL*RHO);near(S.partitionArmorMass,2*HULL*RHO);near(S.partitionArmorVolume,2*HULL);near(d.b[4],40,1e-6,'the drawn plate ends at the hull\'s roof');near(d.A[0],HULL,1e-6);}
});
test('where such a tier is sunk into the hull it keeps the plate out there too; set back into the division the plate is whole again',()=>{
 const s=ship({cut:95,fill:'empty',sunk:10}),r=cut(s);near(r.area,HULL-10*30,1e-9);near(drawn(s,r.id).A[0],HULL-300,1e-6);
 s.parts[1].zoneFill='none';near(cut(s).area,HULL+TIER,1e-9);near(drawn(s,r.id).A[0],HULL+TIER,1e-6);s.parts[1].zoneFill='empty';near(cut(s).area,HULL-300,1e-9);
});
test('a zone\'s box in the hull keeps it out; an exterior body and one that is armor itself hold none',()=>{
 const s=ship({cut:95,fill:'empty',parts:[box(4,'zoneStorage',[95,20,0],[40,20,10])]}),r=cut(s);near(r.area,HULL-200,1e-9);assert.equal('open' in r,false,'no part goes through it: the plate is not there');near(drawn(s,r.id).A[0],HULL-200,1e-6);
 near(cut(ship({cut:95,exterior:true})).area,HULL,1e-9);const a=ship({cut:95});assert.equal(C.setPartSolidArmor(a,2,1000).ok,true);near(cut(a).area,HULL,1e-9);
});
test('what stands across the plate opens it only where there is plate',()=>{
 const s=ship({cut:95,fill:'empty',parts:[box(4,'firecontrol',[95,40,0],[30,10,8])]}),r=cut(s);near(r.open[0].area,40,1e-3,'half of its section is in the tier');near(r.area,HULL-40,1e-3);
});
test('the box round the machinery: each wall only where the division applies, and none outside the ship',()=>{
 const s=ship({fill:'empty',sunk:15});s.armor.cit=1;const S=C.computeStats(s),w=Object.fromEntries(S.citWalls.map(q=>[q.side,q]));assert.deepEqual(Array.from(S.citBox),[50,10,-10,70,30,10]);
 near(w.fore.area,20*20-5*20);near(w.port.area,20*20-5*10);near(w.stbd.area,350);assert.ok(w.fore.part&&w.port.part);near(S.citArea,1000);near(S.armorMass,1000*RHO);near(S.armorVolume,1000);
 for(const [side,A,a] of [['fore',300,0],['port',350,2],['stbd',350,2]])near(drawn(s,'cit:'+side).A[a],A,1e-6,side);
 const rows=C.armorPlates(s,S).rows;assert.deepEqual(Array.from(rows,q=>[q.id,Math.round(q.area)]),[['cit-fore',300],['cit-port',350],['cit-stbd',350]]);
 const high=ship({gen:[60,35,0],exterior:true});high.armor.cit=1;const H=C.computeStats(high);near(H.citArea,3*20*15,1e-9,'the reactor stands 5 m out of the roof');
 const whole=ship({fill:'empty'});whole.armor.cit=1;const W=C.computeStats(whole);near(W.citArea,1200);assert.equal('citWalls' in W,false,'all of it in the hull: as before');
});
test('a partition that meets only structures with zones of their own has no plate',()=>{
 const s=ship({cut:95,fill:'empty'});s.parts[0].zoneFill='empty';assert.equal(C.zonePartitionArmor(s).rows.length,0);assert.equal(C.zoneArmorSolids(s).length,0);const S=C.computeStats(s),q=C.armorPlates(s,S).rows.find(r=>r.what==='cut');assert.deepEqual([q.area,q.volume,q.mass],[null,null,null]);assert.equal(S.partitionArmorMass,0);
 s.armor.cit=1;const T=C.computeStats(s);assert.equal(T.citArea,0);assert.deepEqual(Array.from(C.armorPlates(s,T).rows,r=>r.area),[null,null,null,null]);const p=C.fleetProfile(T,s.name,s);assert.equal(C.combatPlates(p).rows.some(r=>r.what!=='face'),false,'nothing of it in a battle');
});
// In battle. The way goes from the tier's bow side to a tank in the tier aft of the partition, or through the hull below it.
const ctx=(o={})=>({events:[],ev(u,t){this.events.push(t);},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){},...o});
test('a shot along the tier meets the partition only when the tier follows the division; one through the hull meets it either way',()=>{
 for(const [fill,y,stopped] of [['none',50,true],['empty',50,false],['empty',20,true],['none',20,true]]){
  const s=ship({cut:95,fill,gen:[20,20,0],parts:[{id:4,k:'fuel',c:[70,y,0],d:6}]}),S=C.computeStats(s),p=C.fleetProfile(S,s.name,s),i=p.modules.findIndex(m=>m.part===4);assert.ok(i>=0);const F=p.partitions.frame,off=[p.partitions.frame[0]/2,p.surface.offset[1],p.surface.offset[2]],u=C.fleetUnit('t','t',p,0),si=u.secOf[i];
  for(const m of p.modules)if(m!==p.modules[i])m.w=0;assert.equal(p.partitions.planes.length,1);const e=C.armorStopTT(RHO*2)*.5,r=C.combatPenetrate(ctx({shot:e}),u,si,0,e,null,1,e,[120-off[0],y-off[1],0],1);
  assert.equal(r.partition>0,stopped,`${fill} y ${y}: the plate`);assert.equal(r.path.some(q=>q.i===i),!stopped,`${fill} y ${y}: the tank`);assert.ok(F[0]>0);}
});
test('a wall of the box is not met where it does not stand',()=>{
 const FR=[100,10,17.5],bx={lo:[.1,-1,-1],hi:[.7,1,1]},stand={a:0,u0:-10,v0:-17.5,du:10,dv:17.5,n:2,rows:[[0,1],[0,1]]}/* only below y 0 */,mk=y=>({p:{modules:[{k:'reactor',name:'反応炉',crew:0,share:1,vol:1e6,w:1,at:.5,y,z:0,vital:1}],len:100,width:35,height:20,sections:[1],secMass:[1e-9],crewNeed:0,
  citadel:{t:2,dens:RHO,area:900,box:bx,walls:[{side:'fore',area:350,stand:[stand]/* one outline for each layer of the wall */},{side:'port',area:275},{side:'stbd',area:275}]},partitions:{frame:FR,planes:[]}},mods:[1],crew:0,secOf:[0],sec:[{s:1e-9,max:1e-9}],fire:[0],secLost:[]}),e=C.armorStopTT(RHO*2)*.5;
 const low=C.combatPenetrate(ctx(),mk(-.5),0,0,e,null,1,e,[50,-5,0]),high=C.combatPenetrate(ctx(),mk(.5),0,0,e,null,1,e,[50,5,0]);assert.ok(low.citadel>0);assert.equal(low.path.length,0);assert.equal('citadel' in high,false);assert.equal(high.path[0].i,0);
});
// 2026-12-24, after a review of this change found it: the outline a battle asks had left out the cells whose middle lies outside the skin, so that along the edge of a hull's section (14 % of it near
// the bow of a wedge) a shot passed a partition that stands there, in designs without any setting of this day too.
test('in battle a partition reaches the skin: it is missing only where another setting rules, and a design without such a place has no outline at all',()=>{
 const make=fill=>{const s=C.newShip({L:1000,W:500,H:140,assembly:true},'wedge');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[500,50,0],[1000,500,100],{form:'wedge'},false);
  if(fill){C.placePart(s,'struct',[850,120,0],[200,40,40],{form:'box'},false);s.parts[1].zoneFill=fill;}s.parts.push({id:9,k:'gen',c:[250,50,0],d:60},{id:10,k:'fuel',c:[700,50,0],d:16});s.nextId=11;const r=C.zoneSplit(s,1,0,900);assert.equal(C.zoneSetCutArmor(s,r.cut,2,RHO).ok,true);const S=C.computeStats(s);return {S,p:C.fleetProfile(S,s.name,s)};};
 for(const fill of [null,'none','empty']){const {S,p}=make(fill),plane=p.partitions.planes[0],F=p.partitions.frame,mid=(S.ybox[0]+S.ybox[1])/2,i=p.modules.findIndex(m=>m.part===10),e=C.armorStopTT(RHO*2)*.5;assert.equal('stand' in plane,fill==='empty',String(fill));for(const m of p.modules)if(m!==p.modules[i])m.w=0;
  // the hull is 50 m wide at x 900: from 10 m ahead of the partition to 10 m behind it, a metre off the skin and further in; then in the tier above it
  const meets=(y,z)=>{Object.assign(p.modules[i],{at:890/F[0],y:(y-mid)/F[1],z:z/F[2]});const u=C.fleetUnit('t','t',p,0);return C.combatPenetrate(ctx({shot:e}),u,u.secOf[i],0,e,null,1,e,[910-F[0]/2,y-mid,z],1).partition>0;};
  for(const y of [1,25,50,75,99])for(const z of [-24,-20,-12,0,12,20,24])assert.equal(meets(y,z),true,`${fill} y ${y} z ${z}`);assert.equal(meets(120,0),fill!=='empty'&&fill!=null,`${fill}: in the tier`);}
});
// 2026-12-24, after a review of this change: beside a structure with a zone of its own the plate was weighed by the coarse cells of the ship's grid (a tenth more than is drawn, and a plate where
// none is drawn), and a wall of the box was told on one plane, the middle of its thickness (there or not at all, a jump of half the box at a metre's change).
const volume=T=>{let v=0;for(let i=0;i<T.length;i+=9)v+=(T[i]*(T[i+4]*T[i+8]-T[i+5]*T[i+7])-T[i+1]*(T[i+3]*T[i+8]-T[i+5]*T[i+6])+T[i+2]*(T[i+3]*T[i+7]-T[i+4]*T[i+6]))/6;return Math.abs(v);};
const plain=(L,W,H)=>{const s=C.newShip({L,W,H,assembly:true},'plates');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;return s;};
test('beside a structure with a zone of its own a partition weighs what is drawn, and where that structure stands all round the hull there is none',()=>{
 // a hull of 40 × 20 m in section; the tier on it reaches half a metre into it
 const make=(c,size)=>{const s=plain(300,100,60);C.placePart(s,'struct',[0,0,0],[300,40,20],{form:'box'},false);if(c){C.placePart(s,'struct',c,size,{form:'box'},false);s.parts[1].zoneFill='empty';}s.parts.push({id:9,k:'gen',c:[-120,0,0],d:10});s.nextId=10;const z=C.zoneSplit(s,1,0,0);assert.equal(C.zoneSetCutArmor(s,z.cut,2,RHO).ok,true);return s;};
 near(cut(make()).area,800);const on=make([3,28,0],[203,101,37]),r=cut(on);near(r.area,780,.01);near(r.mass,2*r.area*RHO);near(volume(C.zoneArmorSolids(on)[0].tris),2*780,1e-6);
 for(const roll of [0,10]){const s=make([3,1,0],[203,101,57]);if(roll){s.parts[1].roll=roll;s._cache=null;}assert.equal(C.zonePartitionArmor(s).rows.length,0,`turned ${roll}°`);assert.equal(C.zoneArmorSolids(s).length,0);}
});
test('a wall of the box that reaches through the ship\'s side counts by its layers: as much as is drawn, and no jump when it gets thicker',()=>{
 // a hull of 100 m beam (z ±50); the box is 14 m high and long round a reactor of 14 m
 const make=(z,t)=>{const s=plain(300,100,60);C.placePart(s,'struct',[0,0,0],[300,100,60],{form:'box'},false);s.parts.push({id:3,k:'gen',c:[-30,0,z],d:14});s.nextId=4;s.armor.cit=t;return s;};
 for(const z of [30,40,41,42]){const s=make(z,5),S=C.computeStats(s),out=Math.min(5,50-z-7),d=C.zoneArmorSolids(s).find(q=>q.id==='cit:stbd');near(volume(d.tris),196*out,1e-6,'drawn');const w=S.citWalls?.find(q=>q.side==='stbd');near((w?w.area:196)*5,196*out,1e-6,`reactor at z ${z}`);near(S.citArea,196*(2+out/5));}
 const at=t=>C.computeStats(make(20,t)).citArea*t/* m³ */;for(const [a,b] of [[45,47],[46,48],[30,31]])near(at(b)/at(a),b/a,.05,`${a} → ${b} m`);
});
test('in battle such a wall is as thick as it stands on the way, and what lies outside the ship is no part of it',()=>{
 const FR=[100,10,17.5],bx={lo:[.1,-1,-1],hi:[.7,1,1]},none={a:0,u0:-10,v0:-17.5,du:10,dv:17.5,n:2,rows:[[],[]]};
 const mk=stand=>({p:{modules:[{k:'reactor',name:'反応炉',crew:0,share:1,vol:1e6,w:1,at:.5,y:0,z:0,vital:1}],len:100,width:35,height:20,sections:[1],secMass:[1e-9],crewNeed:0,citadel:{t:4,dens:RHO,area:900,box:bx,walls:[{side:'fore',area:350,...(stand?{stand}:{})},{side:'port',area:275},{side:'stbd',area:275}]},partitions:{frame:FR,planes:[]}},mods:[1],crew:0,secOf:[0],sec:[{s:1e-9,max:1e-9}],fire:[0],secLost:[]});
 const through=(stand,x,m,k)=>{const e=C.armorStopTT(RHO*m)*k;return C.combatPenetrate(ctx({shot:e}),mk(stand),0,0,e,null,1,e,[x,0,0]).path.length>0;};
 assert.deepEqual([through(null,50,4,.95),through(null,50,4,1.05)],[false,true],'the whole wall: 4 m');
 assert.deepEqual([through([null,null,none,none],50,2,.95),through([null,null,none,none],50,2,1.05)],[false,true],'its inner half: 2 m');assert.equal(through([none,none,none,none],50,1,.01),true,'none of it');
 // the skin is a metre before the box (x 21 m from the middle, the box's face at 20): three of the four metres are outside the ship
 assert.deepEqual([through(null,21,1,.95),through(null,21,1,1.05)],[false,true]);
 // a part that stands a metre before the wall is struck first: what gets through it still meets the four metres
 const two=mk(null),e=C.armorStopTT(RHO*4)*.95;two.p.modules.unshift({k:'aux',name:'補機',crew:0,share:0,vol:1,w:1,at:.71,y:0,z:0});two.mods=[1,1];two.secOf=[0,0];
 const r=C.combatPenetrate(ctx({shot:e,rand:()=>0}),two,0,0,e,null,1,e,[50,0,0]);assert.equal(r.path.map(q=>q.k).join(),'aux');assert.equal(two.mods[1],1);
});
