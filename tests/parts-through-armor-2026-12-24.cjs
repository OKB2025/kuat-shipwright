// 2026-12-24 #210 A part inside the ship that stands across an armor plate goes through it. User 2026-12-24「中のパーツは装甲を跨ぐと貫通する(パーツの方が優先され弱点になる)」: the plate is open there
// (smaller, lighter), and a shot that comes to the opening meets the part instead of the plate.「表示上はパーツを優先して描けばいい」: the drawn plates stay whole.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const near=(a,b,e=1e-6,m='')=>assert.ok(Math.abs(a-b)<=e*Math.max(Math.abs(a),Math.abs(b),1),`${m} ${a} != ${b}`),RHO=4990,ctx=(o={})=>({events:[],ev(u,t){this.events.push(t);},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){},...o});
// A hull of 200 × 60 × 40 m (x 0…200, y 0…40, z ±30) with a reactor (a ball of 20 m at x 90) and a tank aft of it, cut across at x 95 by an armored partition of 2 m (94…96) when asked.
function ship(o={}){
 const s=C.newShip({L:200,W:60,H:40,assembly:true},'across');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[100,20,0],[200,60,40],{form:'box'},false);
 s.parts.push({id:2,k:'gen',c:[o.gen??90,20,0],d:20},{id:3,k:'fuel',c:[50,20,0],d:8},...(o.parts||[]));s.nextId=10;if(o.cut!=null){const r=C.zoneSplit(s,1,0,o.cut);assert.equal(r.ok,true);assert.equal(C.zoneSetCutArmor(s,r.cut,o.t??2,RHO).ok,true);}return s;
}
const room=(id,k,c,size)=>({id,k,c,d:Math.cbrt(size[0]*size[1]*size[2]),room:size,s:size.slice(),placement:{mode:'direct'}})/* a box of exact size that is set where it stands */,cut=s=>C.zonePartitionArmor(s).rows[0],WHOLE=2400;

test('a part right across an armored partition takes its own section out of the plate: area, volume and mass',()=>{
 const none=cut(ship({cut:130}));near(none.area,WHOLE);assert.equal('open' in none,false,'nothing across it: the row as it always was');
 const box=cut(ship({gen:60,cut:95,parts:[room(4,'firecontrol',[95,20,0],[30,10,8])]}));near(box.area,WHOLE-80);near(box.volume,2*(WHOLE-80));near(box.mass,2*(WHOLE-80)*RHO);assert.deepEqual(Array.from(box.open,o=>[o.id,o.whole]),[[4,true]]);
 const ball=cut(ship({cut:95}));near(ball.area,WHOLE-Math.PI*75,.004,'the reactor\'s round section 5 m off its middle');assert.deepEqual(Array.from(ball.open,o=>o.name),['反応炉']);
});
test('a part that reaches half into the plate takes half of it; two parts in one place take it once; what stands outside the hull takes none',()=>{
 const half=cut(ship({gen:60,cut:95,parts:[room(4,'firecontrol',[80,20,0],[30,10,8])]}));near(half.area,WHOLE-40,1e-3);assert.equal('whole' in half.open[0],false,'nowhere right through');
 const twice=cut(ship({gen:60,cut:95,parts:[room(4,'firecontrol',[95,20,0],[30,10,8]),room(5,'firecontrol',[95,20,5],[20,10,8])]}));near(twice.area,WHOLE-15*8,.02,'z −5…5 and 0…10');
 const out=cut(ship({gen:60,cut:95,parts:[room(4,'firecontrol',[95,20,30],[30,10,8])]}));near(out.area,WHOLE-40,.004,'z 25…35, the hull ends at 30');
});
test('a zone, a zone box and a reactor\'s own plating open nothing; a room that is fitted into what is left gives way to the plate',()=>{
 const s=ship({gen:60,cut:95,parts:[/* the zone box stands beside the partition: across it there is no plate at all, zone-armor-inside-2026-12-24 */{id:4,k:'zoneStorage',c:[140,20,0],d:20,room:[40,20,10]},{id:5,k:'firecontrol',c:[95,20,15],d:12,room:[12,12,12],s:[12,12,12]}]});C.setReactorWall(s,2,3,RHO);const r=cut(s);near(r.area,WHOLE);assert.equal('open' in r,false);
});
test('the three walls of the box round the machinery: a part across one takes its section out of that wall alone',()=>{
 const s=ship({parts:[room(4,'firecontrol',[100,20,0],[30,6,4])]});s.armor.cit=1;const b=C.citadelBox(s),fore=(b[4]-b[1])*(b[5]-b[2]),side=(b[3]-b[0])*(b[4]-b[1]);assert.deepEqual(Array.from(b,v=>Math.round(v)),[46,10,-10,100,30,10]);
 const S=C.computeStats(s),w=Object.fromEntries(S.citWalls.map(w=>[w.side,w]));near(w.fore.area,fore-24);near(w.port.area,side);near(w.stbd.area,side);near(S.citArea,fore+2*side-24);assert.deepEqual(Array.from(w.fore.open,o=>o.id),[4]);assert.equal(w.port.open.length,0);
 const p=C.fleetProfile(S,s.name,s);assert.deepEqual(Array.from(p.citadel.walls,q=>q.side),['fore','port','stbd']);near(C.combatPlates(p).byId.get('cit:fore').area,fore-24,1e-5);near(p.citadel.area,S.citArea,1e-5);
 const plain=ship();plain.armor.cit=1;const P=C.computeStats(plain);assert.equal('citWalls' in P,false);assert.equal('walls' in C.fleetProfile(P,plain.name,plain).citadel,false,'nothing across the box: as before');
});
// A gun on the hull's roof has its room under it, through the roof's plating.
function gunship(t=3){const s=ship({gen:60});for(const f of ['top','port'])C.setPartFaceArmor(s,1,f,t,RHO);const r=C.placeFit(s,'triple40',[140,40,0],[0,1,0],0,false);assert.ok(!r.err,r.err);C.syncCompartments(s);return s;}
test('a gun\'s room goes through the plating of the roof it stands on: the figures, the list and the profile',()=>{
 const s=gunship(),S=C.computeStats(s),r=S.skinOpen;assert.equal(r.length,1);assert.deepEqual([r[0].host,r[0].face],['p1','top']);const lost=r[0].area;assert.ok(lost>20&&lost<2000,String(lost));near(S.armorVolume,3*(12000-lost)+3*8000);near(r[0].volume,3*lost);near(r[0].mass,3*lost*RHO);
 // its section, from its own body: random places on the roof, points through the plate tested one by one
 const body=C.allOccupied(s).filter(p=>p.weaponId!=null);assert.ok(body.length>=1);let hit=0;const N=20000;for(let i=0;i<N;i++){const x=100+80*((i*.754877666)%1),z=-30+60*((i*.569840291)%1);let k=0;for(let e=0;e<30;e++)if(body.some(p=>C.inPart(p,[x,40-3*(e+.5)/30,z])))k++;hit+=k/30;}near(lost,hit/N*80*60,.03);
 const L=C.armorPlates(s,S),top=L.rows.find(q=>q.id==='face-1-top'),port=L.rows.find(q=>q.id==='face-1-port');near(top.area,12000-lost);near(top.volume,3*(12000-lost));assert.ok(top.through.length>=1&&top.through.every(q=>q.name&&q.area>0));assert.equal('through' in port,false);near(L.volume,S.armorInteriorVolume,1e-9);near(L.mass,S.armorMass,1e-9);
 const p=C.fleetProfile(S,s.name,s),deck=p.surface.patches.find(q=>q.host==='p1'&&q.face==='top');near(deck.lost,lost);near(C.combatPlates(p).rows.filter(q=>/^p1:top/.test(q.id)).reduce((n,q)=>n+q.area,0),12000-lost,1e-6);near(deck.area,12000,1e-6,'what is open to view stays the measure of what a shot strikes');
 assert.ok(deck.open.every(o=>p.modules[o.m]?.k==='weapon'),'the gun\'s room is the gun\'s');
});
const unit=p=>{const u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;return u;};
test('in battle: a shot at the opening meets the gun and not the plate, one beside it is stopped, and fire without a struck point looks for no opening',()=>{
 const s=gunship(),p=C.fleetProfile(C.computeStats(s),s.name,s),deck=p.surface.patches.find(q=>q.host==='p1'&&q.face==='top'),off=p.surface.offset,e=C.armorStopTT(RHO*3)*.5,at=(x,z)=>[x-off[0],40-off[1],z-off[2]],down=[0,-1,0],gun=p.modules.findIndex(m=>m.k==='weapon');
 const a=unit(p);assert.equal(C.surfaceHit(ctx({shot:e}),a,at(110,0),e,'shot',false,down),0,'beside it');assert.equal(a.surfaceLastHit.thickness,3);assert.equal('via' in a.surfaceLastHit,false);
 const b=unit(p);near(C.surfaceHit(ctx({shot:e}),b,at(140,0),e,'shot',false,down),e,1e-12,'through the opening it goes in whole');assert.equal(b.surfaceLastHit.via,gun);assert.equal(b.surfaceLastHit.thickness,0);assert.deepEqual(Object.keys(b.surfaceArmor||{}).filter(k=>b.surfaceArmor[k].integrity<1),[],'the plate has lost nothing');
 const l=b.surfaceLastHit,rec=C.combatPenetrate(ctx({shot:e}),b,l.section,l.face,e,null,C.hullBreakTT(p)*1e-3,e,l.point,l.shots,l.via);assert.equal(rec.path[0].i,gun,'the gun is met first');assert.deepEqual(Array.from(rec.weak),[gun]);assert.ok(b.mods[gun]<1);assert.equal(rec.path.filter(q=>q.i===gun).length,1,'and only once');
 const c=unit(p);assert.equal(C.surfaceHit(ctx({shot:e}),c,at(140,0),e,'shot',false,down,deck),0,'spread fire (the patch is given, the point stands for all of it)');
});
// A bare hull of 100 m with a partition, a tank aft of it and a reactor that stands across it or not: only plates and modules count (the frames are next to nothing).
const FR=[100,10,17.5],grid=(m,o={})=>({a:0,u0:-5,v0:-5,du:10,dv:10,n:1,c:[o.k??1],m,...(o.whole===false?{}:{whole:true})}),plane=open=>({id:7,axis:0,at:.6,lo:[0,-1,-1],hi:[1,1,1],area:1000,t:2,dens:RHO,...(open?{open:[open]}:{})});
const bare=(planes,o={})=>({p:{modules:[{k:'reactor',name:'反応炉',crew:0,share:1,vol:1e6,w:o.w?.[0]??1,at:o.at??.55,y:0,z:0,...(o.vital?{vital:1}:{}),...(o.wall?{wall:o.wall}:{})},{k:'fuel',name:'燃料タンク',crew:0,share:1,vol:1e5,w:o.w?.[1]??1,at:.2,y:0,z:0,...(o.vital?{vital:1}:{})}],len:100,width:35,height:20,sections:[1],secMass:[1e-9],crewNeed:0,...(o.citadel?{citadel:o.citadel}:{}),partitions:{frame:FR,planes}},
 mods:[1,1],crew:0,secOf:[0,0],sec:[{s:1e-9,max:1e-9}],fire:[0],secLost:[]}),small=C.armorStopTT(RHO*2)*.5,shoot=(u,e=small,from=[50,0,0],c=ctx())=>C.combatPenetrate(c,u,0,0,e,null,1,e,from);
test('a partition: what goes through it is no longer behind it, and what lies behind it is reached only past the part in the opening',()=>{
 const only=[1,0],tank=[0,1],closed=shoot(bare([plane()],{w:only}));assert.equal(closed.path.length,0,'the whole plate stops a small shot');assert.ok(closed.partition>0);
 const own=shoot(bare([plane(grid(0))],{w:only}));assert.deepEqual(Array.from(own.path,q=>q.i),[0],'the reactor stands through it: struck as if there were no plate');assert.equal('partition' in own,false);assert.equal('weak' in own,false,'it was the one wanted');
 const behind=shoot(bare([plane(grid(0))],{w:tank}));assert.equal(behind.path[0].i,0,'on the way to the tank the opening leads into the reactor');assert.deepEqual(Array.from(behind.weak),[0]);assert.equal(behind.path.filter(q=>q.i===0).length,1);assert.equal('partition' in behind,false);
 const beside=shoot(bare([plane(grid(0))],{w:tank}),small,[50,9,17]);assert.equal(beside.path.length,0,'a way beside the opening meets the plate');
 const u=bare([plane(grid(0,{whole:false}))],{w:only});assert.deepEqual(Array.from(shoot(u).path,q=>q.i),[0]);
});
test('an opening that takes half of the plate leaves the other half to be bored',()=>{
 const full=C.combatPenetrate(ctx(),bare([plane()],{w:[0,1]}),0,0,1,null,1,1,[50,0,0]),half=C.combatPenetrate(ctx(),bare([plane(grid(0,{k:.5,whole:false}))],{w:[0,1]}),0,0,1,null,1,1,[50,0,0]);near(half.partition,full.partition/2,1e-9);assert.deepEqual(Array.from(half.weak),[0]);
});
test('a reactor met in an opening still has its own plating, and is not struck twice',()=>{
 const wall={A:1000,t:2,dens:RHO},u=bare([plane(grid(0))],{w:[0,1],wall}),r=shoot(u);assert.equal(r.path.length,0,'its own plating stops the small shot');assert.ok(r.citadel>0);assert.deepEqual(Array.from(r.weak),[0]);
 const v=bare([plane(grid(0))],{w:[1,1]}),q=C.combatPenetrate(ctx(),v,0,0,1,null,1,1,[50,0,0]);assert.equal(q.path.filter(x=>x.i===0).length,1);
});
test('a wall of the box: the shot goes past it through the part that stands in it',()=>{
 const box={lo:[.1,-.5,-.5],hi:[.7,.5,.5]},wall=open=>({t:2,dens:RHO,area:3e4,box,...(open?{walls:[{side:'fore',area:900,open:[open]},{side:'port',area:1e4},{side:'stbd',area:1e4}]}:{})}),extra={k:'fire',name:'砲管制区画',crew:0,share:1,vol:1e4,w:0,at:.72,y:0,z:0};
 const mk=open=>{const u=bare([],{vital:true,citadel:wall(open),w:[1,0]});u.p.modules.push(extra);u.mods.push(1);u.secOf.push(0);return u;};assert.equal(shoot(mk()).path.length,0);const r=shoot(mk(grid(2)));assert.equal(r.path[0].i,2);assert.deepEqual(Array.from(r.weak),[2]);assert.equal('citadel' in r,false);
});
test('where nothing stands across the plates nothing changes: the figures and the profile carry no openings',()=>{
 const s=ship({gen:60,cut:130});C.setPartFaceArmor(s,1,'top',2,RHO);s.armor.cit=1;const S=C.computeStats(s),p=C.fleetProfile(S,s.name,s);for(const k of ['skinOpen','citWalls'])assert.equal(k in S,false,k);assert.equal(S.partitionArmor.some(r=>'open' in r),false);assert.equal(/"open":\[|"lost":|"walls":/.test(JSON.stringify([p.partitions,p.citadel,p.surface.patches])),false);near(S.armorVolume,2*12000+S.citArea);
});
// 2026-12-24, after a review of this change: the machinery of an engine and its shafts are routes of several lengths; where two of them meet, their end faces lie in one place, and the plates they stand
// across were opened by a ring or not at all. A gun's room that is fitted into a structure may have a face missing, and its inside was taken for its outside.
test('the machinery of an engine opens the stern and a partition by its own section',()=>{
 const s=C.newShip({L:200,W:60,H:40,assembly:true},'machinery');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[0,0,0],[200,60,40],{form:'box'},false);C.setPartFaceArmor(s,1,'aft',2,RHO);
 s.parts.push({id:2,k:'gen',c:[30,0,0],d:16},{id:3,k:'engine',c:[-110,0,0],d:30,dir:[-1,0,0]});s.nextId=4;assert.equal(C.zoneSetCutArmor(s,C.zoneSplit(s,1,0,-70).cut,2,RHO).ok,true);
 const S=C.computeStats(s),m=C.allOccupied(s).find(p=>p.k==='machinery'),section=x=>{let n=0;const N=400;for(let i=0;i<N;i++)for(let j=0;j<N;j++)if(C.inPart(m,[x,-20+40*(i+.5)/N,-20+40*(j+.5)/N]))n++;return 1600*n/N/N;},sum=o=>o.reduce((n,q)=>n+q.area,0);assert.ok(section(-70)>100);
 near(sum(S.partitionArmor[0].open),section(-70),.02);near(sum(S.skinOpen.filter(q=>q.face==='aft')),(section(-99.999)+section(-98.001))/2,.02);near(S.armorMass,2*RHO*(2*WHOLE-sum(S.partitionArmor[0].open)-sum(S.skinOpen)),1e-6);
});
test('a gun\'s room with a face missing opens the plate by its section',()=>{
 // a wall of 10 × 36 × 8 m with a foot of 20 × 4 × 8 m before it, of which there are the faces across x and the top of its foot; the box it is told in is 32 m high
 const tris=[],quad=(a,b,c,d)=>tris.push(...a,...b,...c,...a,...c,...d),x=(at,y0,y1)=>quad([at,y0,-4],[at,y1,-4],[at,y1,4],[at,y0,4]);
 quad([0,38,4],[0,38,-4],[0,2,-4],[0,2,4])/* the first corner is at its top */;x(10,6,38);x(30,2,6);quad([10,6,-4],[10,6,4],[30,6,4],[30,6,-4]);const T=Float32Array.from(tris,(v,i)=>i%3===0?v+90:v);
 const n=i=>{const a=[0,1,2].map(k=>T[i+3+k]-T[i+k]),b=[0,1,2].map(k=>T[i+6+k]-T[i+k]);return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];};assert.ok(n(0)[0]<0&&n(18)[0]>0&&n(36)[0]>0&&n(54)[1]>0,'its faces look outwards');
 const s=ship({gen:60,cut:95});s.parts.push({id:4,k:'gen',c:[105,20,0],d:32,turretRoom:true,_clip:{tris:T,volume:3520,area:1,bounds:[90,2,-4,120,38,4]}});near(cut(s).area,WHOLE-32*8,1e-3);
});
