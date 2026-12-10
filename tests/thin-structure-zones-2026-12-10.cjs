'use strict';
/* 2026-12-10 #94 (docs/thin-structure-zones-2026-12-10.md; found 2026-12-09, docs/retire-eject-bridge-2026-12-09.md「見つけたが直していないこと」):
   a filled structure thinner than the interior grid (a 30×20×4 m box on a 1,100 m ship, whose cells are about 8 m) held no cell's centre, so its
   zone had no volume and did not serve (no command room). It is now sampled finer than the grid: it holds its exact volume, and what it takes of
   cells another zone counted is taken off that zone (the first attempt added it on top: counted twice, physics review 2026-12-09). */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg||''} ${a} vs ${b}`);
const box=(id,c,s,extra={})=>({id,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c,s,...extra});
const design=(parts,zones)=>{const s=C.newShip({L:1100,W:200,H:100,assembly:true},'Thin structure zones');s.parts=parts;s.fits=[];s.hatches=[];s.links=[];s.groups=[];s.nextId=Math.max(...parts.map(p=>p.id))+1;if(zones)s.zones=zones;return C.deserialize({...JSON.parse(C.publicJSON(s)),format:'starship-yard',v:3});};
const whole={version:1,nextId:2,root:{id:1,kind:'crew'}},HULL=()=>box(1,[550,50,0],[1100,100,200])/* 1,100 long, 100 wide (z), 200 high (y −50…150) */,THIN=[30,20,4]/* 30 long, 20 wide, 4 high: 2,400 m³ */;
const pair=(c,fill,s=THIN)=>({plain:design([HULL(),box(2,c,s)],whole),filled:design([HULL(),box(2,c,s,{zoneFill:fill})],whole)});
const zoneOf=(d,host)=>C.zoneReport(d).zones.find(z=>z.structure===host),rest=d=>C.zoneReport(d).zones.find(z=>z.structure==null);
// Places where no cell's centre stands in the box (the cells are 8.46 × 8.33 × 8.33 m; on main each of these gave volume 0 and no room).
const PLACES={'inside the hull':[553,60,2],'half sunk in the top':[550,150,0],'half sunk, moved':[551.7,150,1.2],'standing on the top':[550,152.1,0],'on the top, moved':[553.3,152.1,3.3]};

test('a filled structure thinner than the grid holds its exact volume and serves as its zone',()=>{
 for(const [name,c] of Object.entries(PLACES)){const {filled}=pair(c,'command'),z=zoneOf(filled,2);assert.ok(z,name);assert.equal(z.kind,'command');assert.equal(z.thin,true,name+': no cell\'s centre stands in it (the case of this test)');
  near(z.volume,2400,1e-6*2400,name+': its exact volume (was 0)');const rooms=C.serviceZoneRooms(filled,'command');assert.equal(rooms.length,1,name+': one command room (was none)');near(C.partVolume(rooms[0]),2400,1e-6*2400,name);
  // The room stands where the structure does, not a grid cell wide.
  const r=rooms[0];for(let i=0;i<3;i++){near(r.c[i],c[i],1e-3,name+' centre '+i);near(r.room[i],[30,4,20][i],1e-3,name+' room '+i);}}
});

test('what it takes of cells another zone counted is taken off that zone: no room is counted twice',()=>{
 for(const [name,c] of Object.entries(PLACES))for(const fill of ['command','storage','empty']){const {plain,filled}=pair(c,fill),z=zoneOf(filled,2),before=rest(plain).volume,after=rest(filled).volume;
  near(before-after,z.gridVolume,1e-6*before,name+' '+fill+': the whole-ship zone loses what the structure took');assert.ok(z.gridVolume<=z.volume*(1+1e-9),name+': never more than the structure holds');
  const sum=d=>C.zoneReport(d).zones.reduce((n,r)=>n+r.volume,0);near(sum(filled)-sum(plain),z.volume-z.gridVolume,1e-6*before,name+' '+fill+': the total grows only by the room nobody counted');}
 // In these places every sample stands in a cell the whole-ship zone counted (inside the hull, or in the top row of cells, whose centres are inside): all of it is taken off.
 for(const name of Object.keys(PLACES)){const z=zoneOf(pair(PLACES[name],'storage').filled,2);near(z.gridVolume,2400,1e-6*2400,name);}
 // A thin structure standing clear of every counted cell (on a pylon-high plate far above the hull) takes nothing from anybody.
 {const {plain,filled}=pair([550,200,0],'storage'),z=zoneOf(filled,2),sum=d=>C.zoneReport(d).zones.reduce((n,r)=>n+r.volume,0);near(z.volume,2400,1e-6*2400);near(z.gridVolume,0,1e-6,'nothing taken (physics review 2026-12-10: was an assertion that could not fail)');near(rest(plain).volume-rest(filled).volume,0,1e-6*rest(plain).volume);near(sum(filled)-sum(plain),2400,1e-3,'the total grows by its room');}
});

test('a structure that holds a cell\'s centre is measured as before, and an unfilled thin structure changes nothing',()=>{
 const {plain,filled}=pair([557.7,63.3,6.1],'storage'),z=zoneOf(filled,2);assert.equal(z.thin,undefined,'a cell\'s centre stands in it');near(z.volume,2400,1e-6*2400);const dv=C.habitationSpace(filled).cell.reduce((a,b)=>a*b,1);near(z.gridVolume/dv,Math.round(z.gridVolume/dv),1e-6,'whole cells, as before');assert.ok(z.gridVolume>=dv);
 near(rest(plain).volume-rest(filled).volume,z.gridVolume,1e-6*rest(plain).volume);assert.equal(C.zoneReport(plain).zones.length,1,'unfilled: no zone of its own');
});

test('a point of a thin structure\'s zone is that zone\'s',()=>{
 for(const name of ['inside the hull','standing on the top']){const c=PLACES[name],{filled}=pair(c,'storage'),at=C.zoneAt(filled,c);assert.ok(at,name);assert.equal(at.kind,'storage',name);assert.equal(at.id,50000000+2);
  const beside=C.zoneAt(filled,[c[0]+40,Math.min(c[1],140),c[2]]);assert.equal(beside?.kind,'crew',name+': beside it the whole-ship zone');}
});

test('a later structure crossing a thin one decides inside itself',()=>{
 // A second filled box crossing the thin one: the later (child) one holds the shared points; the thin one keeps the rest.
 const d=design([HULL(),box(2,[553,60,2],THIN,{zoneFill:'storage'}),box(3,[563,60,2],[10,20,4],{zoneFill:'empty'})],whole),a=zoneOf(d,2),b=zoneOf(d,3);
 near(a.volume,2400*(20/30),2400*.07,'the thin one keeps the 20 of its 30 m the other does not cross');near(b.volume,800,1e-6*800,'the other holds its own');assert.equal(a.thin,true);assert.equal(b.thin,true);
});

// Physics review 2026-12-10 (FAIL of the first version: a sample in a cell outside the ship by its centre was counted without asking whether the
// sample itself stands in the ship's shape; a cut took nothing off a thin structure).
test('a cut through a thin structure takes its room out of the zone',()=>{
 const cut=d=>{d.subs=[...(d.subs||[]),{b:[553,40,-30,600,80,30]}];return d;}/* everything of the box past x 553 (it spans 538…568) */;
 const filled=cut(pair([553,60,2],'storage').filled),plain=cut(pair([553,60,2],'storage').plain),z=zoneOf(filled,2);
 near(z.volume,2400*8/15,1e-6*2400,'8 of its 15 rows of samples (2 m each) stand before the cut: 1,280 m³ (the uncut half is 1,200; was 2,400)');
 near(rest(plain).volume-rest(filled).volume,z.gridVolume,1e-6*rest(plain).volume,'the whole-ship zone loses what was taken');assert.ok(z.gridVolume<=z.volume+1e-6);
});

test('parts in a thin structure: a priority zone takes their room and puts them out of use; another zone leaves them their room',()=>{
 const gen=()=>({id:3,k:'gen',c:[553,60,2],d:20}),fuel=()=>({id:4,k:'fuel',c:[140,50,0],d:10}),W=k=>({version:1,nextId:2,root:{id:1,kind:k}}),sum=d=>C.zoneReport(d).zones.reduce((n,r)=>n+r.volume,0);
 const mk=(wk,fill,part)=>design([HULL(),box(2,[553,60,2],THIN,fill?{zoneFill:fill}:{}),part,fuel()],W(wk));
 // The whole ship an empty zone (parts work in it), the thin structure a storage zone (priority): the reactor reaching into it gives way.
 {const d=mk('empty','storage',gen()),ref=mk('empty',null,gen()),z=zoneOf(d,2);near(z.volume,2400,1e-6*2400,'the storage zone holds all its room');assert.equal(C.zoneIntruders(d).get(3),50000000+2,'the reactor is out of use, held by that zone');assert.equal(C.zoneIntruders(ref).size,0,'without the fill it works');
  near(rest(ref).volume-rest(d).volume,z.gridVolume,1e-6*rest(ref).volume);assert.ok(z.gridVolume<2400,'the reactor\'s cells were nobody\'s: only the rest is taken off the empty zone');}
 // The whole ship a crew zone, the thin structure a command zone (no priority): the room in a command part stays out of the structure's zone, and
 // the total is the ship's interior exactly (nothing counted twice; on main the structure's zone was 0).
 {const part={id:3,k:'command',c:[553,60,2],room:[20,12,12]},d=mk('crew','command',part),ref=mk('crew',null,part),z=zoneOf(d,2);assert.ok(z.volume>0&&z.volume<2400,'less the part\'s room: '+z.volume);near(sum(d),sum(ref),1e-6*sum(ref),'the total is unchanged');
  assert.equal(C.serviceZoneRooms(d,'command').length,1);}
});

test('the picture: a thin structure\'s zone is one box, and the other zones\' pictures do not change',()=>{
 const {plain,filled}=pair([553,60,2],'storage'),a=C.zoneSolids(plain),b=C.zoneSolids(filled),t=b.find(o=>o.id===50000000+2),w=b.find(o=>o.id!==50000000+2);
 assert.ok(t&&t.thin);assert.equal(t.quads.length,6*12,'six faces');assert.equal(t.dirs.length,6);assert.equal(w.quads.length,a[0].quads.length,'the whole-ship zone is drawn as before');
 const xs=[...t.quads].filter((_,i)=>i%3===0),ys=[...t.quads].filter((_,i)=>i%3===1),zs=[...t.quads].filter((_,i)=>i%3===2);
 near(Math.min(...xs),538,1e-3);near(Math.max(...xs),568,1e-3);near(Math.min(...ys),58,1e-3);near(Math.max(...ys),62,1e-3);near(Math.min(...zs),-8,1e-3);near(Math.max(...zs),12,1e-3);
});

test('a thin plate lying askew is measured in bounded time',()=>{
 const d=design([HULL(),{...box(2,[553,60,2],[300,90,1],{zoneFill:'storage'}),yaw:20,pitch:10}],whole),t=Date.now(),z=zoneOf(d,2),ms=Date.now()-t;
 assert.ok(z,'zone');assert.ok(z.volume>0&&z.volume<=27000*(1+1e-4),'at most its own volume (float32 sides): '+z.volume);assert.ok(ms<20000,'took '+ms+' ms');
});

// Physics review 2026-12-10 (round 2, FAIL): a deck over a thin structure. The deck's samples in the thin structure were left out of what the deck takes
// of the hangar zone whether or not the thin zone counted them, so with a thin command, hangar or empty structure the hangar zone kept the deck's room.
test('a deck over a thin structure: the hangar zone loses the deck\'s room once, whoever counts the point',()=>{
 const hangar={version:1,nextId:2,root:{id:1,kind:'hangar'}},deck=()=>({id:3,k:'hangar',c:[553,60,2],room:[60,40,12]}),at=[553,60,2];
 const make=fill=>design([HULL(),box(2,at,THIN,fill?{zoneFill:fill}:{}),deck()],hangar),sum=d=>C.zoneReport(d).zones.reduce((n,z)=>n+z.volume,0),base=make(null),V=rest(base).volume;
 near(V,22e6-28800,1,'the hangar zone less the deck\'s room');
 for(const fill of ['command','hangar','empty']){const d=make(fill),z=zoneOf(d,2);assert.equal(z.thin,true);assert.equal(z.volume,0,fill+': the deck does not give way, the thin zone counts nothing');near(rest(d).volume,V,1e-6*V,fill+': the deck\'s room is still off the hangar zone (was left in)');assert.ok(!C.zoneIntruders(d).has(3),fill+': the deck works');}
 for(const fill of ['storage','crew']){const d=make(fill),z=zoneOf(d,2);near(z.volume,2400,1e-6*2400,fill);assert.equal(C.zoneIntruders(d).get(3),z.id,fill+': the deck gives way and is out of use');
  near(rest(d).volume,V,.05*2400,fill+': the hangar zone loses that room once (the two samplings differ by a few percent of the overlap)');assert.ok(sum(d)<=22e6,fill+': no more than the hull holds');}
});
