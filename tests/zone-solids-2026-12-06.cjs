// 2026-12-06 user「区画は内装構造物として確認でき、実際に詰められてるようにして。乗員区画部分に他の部品を入れ込める形」.
// A zone is drawn as the solid it is: the free interior cells its volume is counted from. A part placed inside a zone
// takes its own space out of that solid (and out of the zone's volume), so parts stand inside zones.
// Later the same day: only the crew zone takes parts in; the other zones are ordinary compartments with priority (see below).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),gfx=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8');
// 2026-12-06 fixture changed (user「…空き区画を作れるようにしてそこに他のパーツを設置する」; an undivided design is now one empty zone): these tests are of
// the crew zone (it takes parts in) and of the zones with priority, so the fixture's interior is one crew zone (a saved tree with a crew root),
// as an undivided design was until now. The empty zone has its own tests at the end.
// 2026-12-07 (user「乗員区画は貯蔵区画らと同様、重ねは拒否する形にして。空き区画に個別配置のパーツを置ける。」): the crew zone takes priority as the
// storage and hangar zones do, and the empty zone is the one that takes parts in. Tests 3-7 and the quarters test (expectations changed) now
// use mkE, the same ship with no zones (one empty interior that the partitions divide), where they used the crew zone as the zone that takes
// parts in; `crew` there reads `empty`. Tests 1-2 keep mk (a crew interior) for the solids alone.
// 2026-12-11 #110 rewritten (user「構造物そのものを組み合わせて船体が完成したらその中を埋める形で内部区画を描画する。その後内容積の計算と一緒に区画の数値を割り出す」,
// 「元々各構造物に存在するのは「空き区画」…空き区画は実際に「空いてる区画」なので区画は描画されない」,「空き区画は差し引く必要はないのでは？ 部品を配置できるのは空き区画のみ」).
// A zone is no longer the grid's free cells (quads/dirs) less the parts, fitted to the hull in slices; it is the inside of the hull and structures cut by the partitions,
// drawn at once from the bodies' own faces (zoneSolidsShaped, triangles in tris), and its figure is that room, whatever parts stand in it. What went with the old method:
// the cell solids and their enclosed-volume checks, the hollows parts took out of a zone (and their checks), the room a zone took back from held parts (keptVolume), and
// the picture made in slices. What stays: the kinds, priority and held parts, the warnings, the see-through drawing, the skin and walls of the picture, structures, and the
// hull copy the editor's picture is made from. Volumes of the picture (closed surfaces) are compared with the counted ones within the grid's coarseness.
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Zone solid fixture');s.parts=[{id:1,k:'gen',c:[200,40,0],d:20},{id:2,k:'fuel',c:[200,40,30],d:5}];s.nextId=3;s.zones={version:1,nextId:2,root:{id:1,kind:'hangar'}};return s;};/* 2026-12-16 #135 expectation changed (user「何故乗員区画などが残ってるのか。区画整理が格納と貯蔵だけになってないのか」): the crew zone kind is gone (crew quarters are on the decks, a saved crew zone reads empty); the fixture that used it as the drawn zone uses the hangar zone, which is drawn and has priority as the crew zone had */
const mkE=()=>{const s=mk();delete s.zones;return s;};
const near=(a,b,rel,m)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*rel+1e-6,`${m}: ${a} vs ${b}`);
const vol=T=>{let V=0;for(let i=0;i<T.length;i+=9)V+=C.dot([T[i],T[i+1],T[i+2]],C.cross([T[i+3],T[i+4],T[i+5]],[T[i+6],T[i+7],T[i+8]]));return V/6;};

test('an undivided design is one closed solid around the counted space (a hangar since 2026-12-16 #135; a crew zone before)',()=>{
 const s=mk(),Z=C.zoneSolids(s),R=C.zoneReport(s);assert.equal(Z.length,1);assert.equal(Z[0].kind,'hangar');assert.ok(Z[0].tris.length>0&&Z[0].tris.length%9===0);
 near(Z[0].volume,R.zones[0].volume,1e-12,'reported volume');const hv=vol(C.hullGeo(s).tris);near(vol(Z[0].tris),hv,.02,'the enclosed volume is the hull\'s');near(R.zones[0].volume,hv,.02,'and so is the counted one, within the grid at the skin');
});

test('each divided zone is its own closed solid; together they fill the same interior',()=>{
 const s=mk();const a=C.zoneSplit(s,1,0,120);assert.ok(a.ok);assert.ok(C.zoneSetKind(s,a.ids[0],'storage').ok);
 const Z=C.zoneSolids(s),R=C.zoneReport(s);assert.equal(Z.length,2);assert.equal(Z.map(z=>z.kind).sort().join(),'hangar,storage');
 for(const z of Z){const v=R.zones.find(r=>r.id===z.id).volume;near(vol(z.tris),v,.02+C.zoneSpace(s).cell[0]*120*80/v,'zone '+z.id+' (within the grid at the skin and one slab of cells at the partition)');}
 near(Z.reduce((n,z)=>n+vol(z.tris),0),vol(Z.length?C.hullGeo(s).tris:[]),.02,'together the whole hull (the picture judges each plate at its middle)');
 const st=Z.find(z=>z.kind==='storage');let hi=-Infinity;for(let i=0;i<st.tris.length;i+=3)hi=Math.max(hi,st.tris[i]);near(hi,120,1e-6,'the storage solid ends at its partition');
});

test('parts go into the empty zone: the zone keeps its room and its picture, with no interference',()=>{
 /* 2026-12-11 #110 expectation changed: the solid and the volume lost the part's space; now the empty zone is room left free for parts and nothing is taken out */
 const t=mkE(),c0=C.zoneReport(t).zones[0].volume;t.parts.push({id:3,k:'gen',c:[60,40,0],d:24});near(C.zoneReport(t).zones[0].volume,c0,1e-12,'the empty zone keeps its room');
 const S=C.computeStats(t);assert.equal(S.zoneHeld,0);assert.ok(!S.info[3].overlap);assert.ok(!S.warnings.some(w=>w.code==='zone-held'),'no interference between the part and the empty zone');
 const s=mkE();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');const S2=C.computeStats(s);assert.equal(S2.zoneHeld,0,'the fixture\'s own parts stand in the empty zone');assert.equal(C.zoneIntruders(s).size,0);
 assert.equal(C.zoneSolids(s).filter(z=>z.kind==='empty').length,0,'the empty zone is not drawn');
});

test('a zone that is not an empty zone has priority: it keeps its space and the part placed in it is out of use',()=>{
 const s=mkE();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');
 const st0=C.zoneSolids(s).find(z=>z.kind==='storage'),v0=st0.volume,cargo0=C.computeStats(s).info[C.ZONE_ID_BASE+a.ids[0]];assert.ok(cargo0,'the zone is counted as its room');
 s.parts.push({id:3,k:'gen',c:[60,40,0],d:24});s.nextId=4;
 const st=C.zoneSolids(s).find(z=>z.kind==='storage');near(st.volume,v0,1e-12,'the zone keeps its volume');assert.deepEqual([...st.tris],[...st0.tris],'and its solid (no hollow)');
 assert.equal(JSON.stringify(Array.from(C.zoneIntruders(s))),JSON.stringify([[3,a.ids[0]]]));
 const S=C.computeStats(s);assert.equal(S.zoneHeld,1);assert.equal(S.info[3].overlap,true,'out of use, as an overlapping part is');assert.equal(S.info[3].zoneHeld,a.ids[0]);assert.equal(S.overlap,0,'not reported as two compartments overlapping');
 const w=S.warnings.filter(x=>x.code==='zone-held');assert.equal(w.length,1);assert.match(w[0].text,/1 個/);assert.equal(S.info[1].overlap,false,'the reactor in the empty zone still works');
 const e=mkE();const b=C.zoneSplit(e,1,0,120);C.zoneSetKind(e,b.ids[0],'hangar');e.parts.push({id:3,k:'gen',c:[122,40,0],d:24});assert.equal(C.zoneIntruders(e).get(3),b.ids[0],'a part that only reaches across the partition is held too');
 e.parts.at(-1).c=[150,40,-30];assert.equal(C.zoneIntruders(e).size,0);assert.equal(C.computeStats(e).zoneHeld,0);
});

test('what may stand in a zone that is not an empty zone: gun base rooms and the other rooms equipment makes, the zone\'s own kind (not living quarters since 2026-12-07)',()=>{
 const gen={id:3,k:'gen',c:[60,40,0],d:24};
 assert.equal(C.zoneYields(gen,'storage'),true);assert.equal(C.zoneYields(gen,'hangar'),true);assert.equal(C.zoneYields(gen,'crew'),false,'2026-12-16 #135 expectation changed: crew is no zone kind any more (it reads as the empty zone); 2026-12-07 it had priority');assert.equal(C.zoneYields(gen,'empty'),false,'2026-12-06 the empty zone takes parts in');/* 2026-12-16 #117 had the heat zone take priority as crew, hangar and storage did (user「区画の種類に戻す」) */assert.equal(C.zoneYields(gen,'heat'),false,'2026-12-16 #135 expectation changed (user「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て…）」): heat conversion is given out on the decks, so heat is no zone kind and reads as the empty zone');
 assert.equal(C.zoneYields({id:-400007,k:'capacitor',turretRoom:true,c:[60,40,0],d:6},'storage'),false,'a gun base room may reach into a zone');
 assert.equal(C.zoneYields({id:-200007,k:'gun',c:[60,40,0],d:6},'hangar'),false,'a room generated for mounted equipment');
 assert.equal(C.zoneYields({id:4,k:'habitat',c:[60,40,0],d:6},'storage'),true,'2026-12-07 living quarters house nobody and give way as any part (expectation changed: they stayed living space)');
 assert.equal(C.zoneYields({id:5,k:'cargo',c:[60,40,0],d:6},'storage'),false,'a part of the zone\'s own kind is that zone\'s room');assert.equal(C.zoneYields({id:5,k:'cargo',c:[60,40,0],d:6},'hangar'),true);
 /* such a part takes its cells out of the zone's figure, as before (2026-12-11 #110: the user chose「これまでどおり差し引く」for working parts that keep their place in a zone); the picture has no hollows since #110, so it is unchanged */
 const s=mkE();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');const v0=C.zoneReport(s).zones.find(z=>z.kind==='storage').volume,z0=C.zoneSolids(s).find(z=>z.kind==='storage');
 s.parts.push({id:5,k:'cargo',c:[60,40,0],d:20});const v1=C.zoneReport(s).zones.find(z=>z.kind==='storage').volume,st=C.zoneSolids(s).find(z=>z.kind==='storage');assert.ok(v1<v0,'the figure loses the hold\'s room: '+v1+' < '+v0);assert.deepEqual([...st.tris],[...z0.tris]);assert.equal(C.zoneIntruders(s).size,0);assert.equal(C.computeStats(s).zoneHeld,0);
});

// Physics review 2026-12-06 (a part reaching a little across a partition): the zones and the held parts come from one judgment. 2026-12-11 #110 expectation changed: the
// zone took cells back from held parts (keptVolume) and a working part gave it none — still so; what changed is the empty zone, which now keeps the working part's room, so the
// zones add up to the room inside (the part here gives way to the storage zone or works in the empty one).
test('a part reaching a little across a partition: the zones add up to the room inside, and a part in a priority zone is out of use',()=>{
 let crossing=0;
 for(let x=106;x<=118.01;x+=.5){const s=mkE();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[1],'storage');s.parts=[x<110?{id:3,k:'gen',c:[x,40,0],d:24}:{id:3,k:'fuel',c:[x-50,40,0],d:10,room:[120,40,40]}];s.nextId=4;
  const m=C.zoneMeasure(s),held=C.zoneIntruders(s);if(m.keptVolume>0)assert.equal(held.get(3),a.ids[1],`x=${x.toFixed(1)}: the zone took ${m.keptVolume} m3 back, so the part is out of use`);if(held.size){crossing++;assert.equal(held.get(3),a.ids[1]);}
  const S=C.computeStats(s);assert.equal(S.zoneHeld,held.size);near(S.zones.total.empty+S.zones.total.storage,C.zoneSpace(s).volume,1e-9,`x=${x.toFixed(1)}: the zones are the room inside`);}
 assert.ok(crossing>0,'the scan crosses the partition');
});

test('the warnings point at the held parts; a part that also overlaps another is counted as an overlap too; surface equipment is not held',()=>{
 const s=mkE();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');s.parts.push({id:3,k:'gen',c:[60,40,0],d:24},{id:4,k:'fuel',c:[60,40,30],d:8});
 const S=C.computeStats(s),w=S.warnings.find(x=>x.code==='zone-held');assert.equal(S.zoneHeld,2);assert.equal(S.overlap,0);assert.equal(JSON.stringify(w.targets.map(t=>t.id).sort()),'[3,4]');assert.ok(w.targets.every(t=>t.list==='parts'));assert.equal(S.info[3].zoneOnly,true);
 s.parts.push({id:5,k:'fuel',c:[62,40,2],d:8});const S2=C.computeStats(s);assert.equal(S2.zoneHeld,3);assert.equal(S2.overlap,2,'the reactor and the tank standing in it');assert.equal(S2.info[3].zoneOnly,undefined);assert.equal(S2.info[4].zoneOnly,true);
 const o=S2.warnings.find(x=>/重なり合っている/.test(x.text));assert.equal(JSON.stringify(o.targets.map(t=>t.id).sort()),'[3,5]','the overlap warning points at the overlapping parts only');
 assert.equal(C.zoneYields({id:9,k:'hdis',c:[60,40,0],d:6,surfacePatch:{}},'storage'),false,'surface equipment lies on the skin');
});

test('the see-through view draws every zone and every part see-through, the crew zone faintest, from the same data',()=>{
 assert.match(gfx,/function meshZones\(solids,kinds,picked=null\)/);
 assert.match(gfx,/const XRAY_PART_ALPHA=\.62,XRAY_ZONE_ALPHA=\.32,XRAY_CREW_ALPHA=\.08/);assert.doesNotMatch(gfx.slice(gfx.indexOf("if (opt.mode === 'xray') {"),gfx.indexOf("this.drawRays(m, ['hatchRay'], 0.8);")),/drawMesh\('(?:gen|interior|fits|preview|plant)', m, 1\b/,'no part is drawn opaque in the see-through view');
 /* 2026-12-24 #205 expectation changed (user「透視で見える装甲は区画の装甲だけじゃなく船体の装甲も」): the armour plate picked in a structure's window is drawn with it */assert.match(gfx,/this\.drawMesh\('zonePick', m, 0\.42, 0\.55\);this\.drawMesh\('platePick', m, 0\.42, 0\.55\);\n\s*this\.drawRays\(m, \['hatchRay'\], 0\.8\);/,'the zone being edited last, before the ray shields');
 assert.equal((gfx.match(/drawMesh\('zoneFill'/g)||[]).length,1);assert.match(gfx,/rasterMesh\(this\.meshes\.zoneFill\?\.geo,'zoneFill',XRAY_ZONE_ALPHA,null\)/);
 assert.match(app,/function zoneFillActive\(\)\{return !!ship&&st\.view==='xray'&&fleet\.mode==='design'&&!trial\.on&&!voy\.open;\}/);
 /* 2026-12-11 #110 expectation changed: the editor draws the shaped picture at once (zoneSolidsShaped, with the empty zone picked in the zone editor), keeping the last picture of the
    same design and zones only while the hull's plates are on their way; the slices (zoneSolidsFitted(ship,12)) and the cells meanwhile are gone */
 assert.match(app,/pic=C\.zoneSolidsShaped\(ship,pick\)/);assert.match(app,/Gfx\.meshZones\(pic\|\|zoneLastFitted\|\|\[\],C\.ZONE_KINDS,pick\)/);
 assert.match(app,/if\(pic\)\{zoneLastFitted=pic;zoneLastShip=ship;zoneLastShape=zoneShape;\}else if\(zoneLastShip!==ship\|\|zoneLastShape!==zoneShape\)zoneLastFitted=null/);assert.match(app,/view\.upload\('zonePick',geo\?\.pick\|\|new Gfx\.Geo\(4\)\)/);
});

// 2026-12-06 user (of the picture)「何故区画がこんな段差になってるのか。普通に船体に合わせて」, then「外板をそのまま区画の外壁に使えばいい」: a zone's outer wall is the ship's own skin, its walls
// toward other zones the ship's section on the partition.
test('a zone takes the ship\'s own skin as its outer wall and the ship\'s section as its walls toward other zones',()=>{
 const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone skin fixture');s.parts=[];s.nextId=1;const a=C.zoneSplit(s,1,0,150);assert.ok(a.ok!==false);C.zoneSetKind(s,a.ids[0],'storage');C.zoneSetKind(s,a.ids[1],'hangar');return s;};
 const s=mk(),fit=C.zoneSolidsShaped(s),hs=C.zoneSpace(s),R=C.zoneReport(s);assert.equal(fit.length,2);
 const inside=q=>C.insideOriginalEnvelope(s,q),tri=(z,i)=>[0,3,6].map(o=>[z.tris[i+o],z.tris[i+o+1],z.tris[i+o+2]]),normal=([a,b,c])=>{const n=C.cross(C.sub(b,a),C.sub(c,a)),l=C.len(n);return l>1e-9?C.mul(n,1/l):null;};
 for(const z of fit){assert.ok(z.fitted&&z.tris.length>0&&z.tris.length%9===0);assert.equal(z.volume,R.zones.find(r=>r.id===z.id).volume,'the figure is the counted one');const lo=z.kind==='storage'?-Infinity:150,hi=z.kind==='storage'?150:Infinity;let wall=0,skin=0,wallArea=0;
  for(let i=0;i<z.tris.length;i+=9){const T=tri(z,i),n=normal(T);if(!n)continue;for(const q of T)assert.ok(q[0]>=lo-1e-3&&q[0]<=hi+1e-3,'a triangle of zone '+z.id+' leaves its box: x '+q[0]);
   const g=C.mul(C.add(C.add(T[0],T[1]),T[2]),1/3),flat=T.every(q=>Math.abs(q[0]-150)<1e-4);
   if(flat){wall++;wallArea+=C.len(C.cross(C.sub(T[1],T[0]),C.sub(T[2],T[0])))/2;assert.ok(Math.abs(Math.abs(n[0])-1)<1e-6);assert.equal(Math.sign(n[0]),z.kind==='storage'?1:-1,'the wall faces out of its zone');assert.ok(inside(g),'the middle of a wall triangle lies in the ship');}
   else{skin++;assert.ok(inside(C.sub(g,C.mul(n,.2))),'behind a skin triangle is the ship');assert.ok(!inside(C.add(g,C.mul(n,.2))),'in front of a skin triangle is space');}}
  assert.ok(wall>0&&skin>0,`zone ${z.id}: ${wall} wall and ${skin} skin triangles`);
  let cnt=0;const N=240,dy=(hs.b[4]-hs.b[1])/N,dz=(hs.b[5]-hs.b[2])/N;for(let a=0;a<N;a++)for(let b=0;b<N;b++)if(inside([150,hs.b[1]+(a+.5)*dy,hs.b[2]+(b+.5)*dz]))cnt++;const section=cnt*dy*dz;assert.ok(Math.abs(wallArea-section)<section*.03,`wall ${wallArea} against the section ${section}`);
  /* closed: the volume the triangles enclose is the counted one, within the grid's coarseness at the skin */assert.ok(Math.abs(vol(z.tris)-z.volume)<=z.volume*.06,`zone ${z.id}: enclosed ${vol(z.tris)} vs counted ${z.volume}`);
 }
 const area=T=>{let A=0;for(let i=0;i<T.length;i+=9)A+=C.len(C.cross(C.sub([T[i+3],T[i+4],T[i+5]],[T[i],T[i+1],T[i+2]]),C.sub([T[i+6],T[i+7],T[i+8]],[T[i],T[i+1],T[i+2]])))/2;return A;},flatArea=z=>{let A=0;for(let i=0;i<z.tris.length;i+=9){const T=tri(z,i);if(T.every(q=>Math.abs(q[0]-150)<1e-4))A+=C.len(C.cross(C.sub(T[1],T[0]),C.sub(T[2],T[0])))/2;}return A;};
 const skinSum=fit.reduce((n,z)=>n+area(z.tris)-flatArea(z),0),hullArea=area(C.hullGeo(s).tris);assert.ok(Math.abs(skinSum-hullArea)<hullArea*.02,`the zones' skin ${skinSum} against the hull's ${hullArea}`);
 assert.match(gfx,/if\(z\.tris\)\{/);
});

test('parts of every kind leave the picture as it is (no hollows)',()=>{
 /* 2026-12-11 #110 expectation changed: the picture took a hollow out of an empty zone for a part (cylinder, sphere, room, living quarters) and none out of a priority zone;
    now no zone is hollowed, so a part changes nothing in the picture */
 const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone body fixture');s.parts=[];s.nextId=1;const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');C.zoneSetKind(s,a.ids[1],'hangar');return s;};
 const base=C.zoneSolidsShaped(mk()),mid=(C.zoneSpace(mk()).b[1]+C.zoneSpace(mk()).b[4])/2;
 for(const part of [{k:'hyper',d:14},{k:'gen',d:16},{k:'cargo',d:20,room:[30,16,20],corner:0,autoFit:false},{k:'habitat',d:16}])for(const x of [60,200]){
  const s=mk();s.parts.push({id:s.nextId++,c:[x,mid,0],...part});const got=C.zoneSolidsShaped(s);assert.equal(got.length,base.length);got.forEach((z,i)=>{assert.equal(z.volume,base[i].volume);assert.deepEqual([...z.tris],[...base[i].tris],part.k+' at '+x);});
  assert.equal(C.zoneIntruders(s).has(s.parts[0].id),!(part.k==='cargo'&&x<120),part.k+' at '+x+': held in a priority zone (a cargo hold is the storage zone\'s own room)');}
});

test('the picture on structures: buried faces are left out, an assembled hull works, and nothing is left on the design',()=>{
 const skinOk=(s,fit)=>{const inside=q=>C.insideOriginalEnvelope(s,q);let n=0;for(const z of fit)for(let i=0;i<z.tris.length;i+=9){const T=[0,3,6].map(o=>[z.tris[i+o],z.tris[i+o+1],z.tris[i+o+2]]),c=C.cross(C.sub(T[1],T[0]),C.sub(T[2],T[0])),l=C.len(c);if(!(l>1e-9))continue;const u=C.mul(c,1/l),g=C.mul(C.add(C.add(T[0],T[1]),T[2]),1/3);
   if(T.every(q=>Math.abs(q[0]-120)<1e-4)){assert.ok(inside(g));continue;}/* the wall between the zones *//* expectation changed 2026-12-06 (user「何故三角形が増えるのか、外板をそのまま使うなら変わらないのでは」「構造物は元々内部に構造物と同じ形で区画を作る」): a plate is no longer cut smaller, so a plate that is
   part skin and part buried in another body is drawn whole (the buried part lies inside that body). Before: every triangle's centre had the ship on exactly one side. Now: its centre or a point near one of its corners has. */
   const one=q=>inside(C.sub(q,C.mul(u,.08)))!==inside(C.add(q,C.mul(u,.08)));assert.ok(one(g)||T.some(q=>one(C.add(q,C.mul(C.sub(g,q),.25)))),'a plate with the ship on both sides or on neither everywhere: '+g.map(v=>v.toFixed(1)));if(one(g))assert.ok(inside(C.sub(g,C.mul(u,.08))),'wound outward');n++;}return n;};
 // an assembled hull: two boxes that overlap by 20 m, cut into two zones at x=120
 const mk=()=>{const s=C.newShip({L:240,W:160,H:160,assembly:true},'Zone skin on structures');s.parts=[];s.fits=[];C.placePart(s,'struct',[90,70,0],[100,60,60],{form:'box'},false);C.placePart(s,'struct',[160,70,0],[80,40,40],{form:'box'},false);const z=C.zoneSplit(s,1,0,120);/* 2026-12-11 #110: an empty zone is not drawn, so both halves are given kinds */C.zoneSetKind(s,z.ids[0],'storage');C.zoneSetKind(s,z.ids[1],'hangar');return s;};
 const s=mk(),marks=s.parts.map(p=>p._solidCutShip),fit=C.zoneSolidsShaped(s);assert.equal(fit.length,2);assert.ok(skinOk(s,fit)>20);
 s.parts.forEach((p,i)=>assert.equal(p._solidCutShip,marks[i],'the parts keep the ship they were solved for'));
 // the two boxes' whole surface is 2(100*60*2+60*60)+2(80*40*2+40*40)=47,200 m²; each buries a 40×40 end and the larger loses... the union's skin: less than the sum, more than the larger box alone
 const area=fit.reduce((n,z)=>{for(let i=0;i<z.tris.length;i+=9){const T=[0,3,6].map(o=>[z.tris[i+o],z.tris[i+o+1],z.tris[i+o+2]]);if(T.every(q=>Math.abs(q[0]-120)<1e-4))continue;n+=C.len(C.cross(C.sub(T[1],T[0]),C.sub(T[2],T[0])))/2;}return n;},0);
 /* union of [40..140]×60×60 and [120..200]×40×40: big box 2*(100*60*2)+2*3600=31,200 less the 40×40 the small one covers on its end = 29,600; small box outside the big one: 60 long × 160 girth = 9,600 + its far end 1,600 → 40,800 *//* expectation changed 2026-12-06 (same reason): plates are whole, so the area is at least the union's skin (40,800) and at most the two boxes' own surfaces (47,200) less the small box's wholly buried end (1,600) = 45,600. Before: 40,800 ±2%. */assert.ok(area>=40800*.98&&area<=45600*1.001,'between the union\'s skin 40,800 and 45,600 m²: '+area);
 /* the plates are not multiplied: no more triangles than the two boxes have, each cut once by the partition and the zone boxes */{const src=s.parts.reduce((n,p)=>n+C.structTriangles(p).length/9,0),got=fit.reduce((n,z)=>{for(let i=0;i<z.tris.length;i+=9)if(![0,3,6].every(o=>Math.abs(z.tris[i+o]-120)<1e-4))n++;return n;},0);assert.ok(got<=src*3,`skin triangles ${got} from ${src} plates`);console.log(`# plates ${src} skin triangles ${got} area ${Math.round(area)}`);}
 // without the table of the bodies' boxes the result is the same, and the design is not written on
 const t=mk();delete t._clipEnvelope;const keys=Object.keys(t).sort().join(),again=C.zoneSolidsShaped(t);again.forEach((z,i)=>assert.deepEqual(Array.from(z.tris),Array.from(fit[i].tris)));assert.equal(Object.keys(t).filter(k=>k!=='_clipEnvelope').sort().join(),keys.split(',').filter(k=>k!=='_clipEnvelope').join(),'no new field on the design');
 // a hull with a structure standing through its skin: the part of the structure inside the hull is not drawn, nor the hull under it
 const h=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone skin, hull and structure');h.parts=[];h.nextId=1;const hb=C.zoneSpace(h).b;C.placePart(h,'struct',[150,hb[4],0],[40,30,30],{form:'box'},false);{const z=C.zoneSplit(h,1,0,120);C.zoneSetKind(h,z.ids[0],'storage');C.zoneSetKind(h,z.ids[1],'crew');}assert.ok(skinOk(h,C.zoneSolidsShaped(h))>50);
});

/* extra review 2026-12-06: in the editor the hull's plates are the Worker's adopted copy, which the zone cache's key does not hold. 2026-12-11 #110 expectation changed: until a copy
   arrives nothing is drawn (null; the editor keeps the last picture of the same design and zones), where the cells were drawn; and there are no slices to finish on another copy. */
test('the editor\'s picture follows the hull copy it was made from: nothing until one arrives, made again when another is adopted',()=>{
 const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone skin, client');s.parts=[];s.fits=[];const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');return s;};
 const plain=mk(),geo=C.hullGeo(plain),want=C.zoneSolidsShaped(plain);assert.ok(want[0].fitted&&geo.tris.length>0);
 const s=mk();s._client=true;assert.equal(C.zoneSolidsShaped(s),null,'no hull has arrived: nothing yet');assert.equal(C.zoneSolids(s).length,0,'the plain call gives no solids meanwhile');
 s._geoProxy={hull:geo};const first=C.zoneSolidsShaped(s);assert.ok(first[0].fitted);assert.equal(first.reduce((n,z)=>n+z.tris.length,0),want.reduce((n,z)=>n+z.tris.length,0),'the same picture as the ship solved here');assert.equal(C.zoneSolidsShaped(s),first,'kept while the copy is the same');
 const other={...geo,tris:geo.tris.slice(0,Math.floor(geo.tris.length/18)*9)};s._geoProxy={hull:other};const again=C.zoneSolidsShaped(s);assert.notEqual(again,first);assert.ok(again.reduce((n,z)=>n+z.tris.length,0)<first.reduce((n,z)=>n+z.tris.length,0),'made from the new copy');
});

test('the empty zone picked in the zone editor is drawn, and no other empty zone',()=>{
 const s=mkE();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');
 assert.equal(JSON.stringify(C.zoneSolidsShaped(s).map(z=>z.kind)),'["storage"]');
 const p=C.zoneSolidsShaped(s,a.ids[1]);assert.equal(JSON.stringify(p.map(z=>z.kind).sort()),'["empty","storage"]');assert.ok(p.find(z=>z.kind==='empty').tris.length>0);
 assert.equal(JSON.stringify(C.zoneSolidsShaped(s,a.ids[0]).map(z=>z.kind)),'["storage"]','picking a drawn zone adds nothing');
 const u=mkE();assert.equal(C.zoneSolidsShaped(u).length,0,'an undivided design draws nothing');assert.equal(C.zoneSolidsShaped(u,1).length,1,'unless its one zone is picked');
});
