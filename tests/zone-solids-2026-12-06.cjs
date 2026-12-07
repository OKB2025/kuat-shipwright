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
const mkE=()=>{const s=mk();delete s.zones;return s;};
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Zone solid fixture');s.parts=[{id:1,k:'gen',c:[200,40,0],d:20},{id:2,k:'fuel',c:[200,40,30],d:5}];s.nextId=3;s.zones={version:1,nextId:2,root:{id:1,kind:'crew'}};return s;};
// The volume enclosed by a zone's faces (divergence theorem over its quads): equal to the zone's counted volume only if the faces close around exactly its cells.
const enclosed=z=>{let V=0;for(let i=0;i<z.dirs.length;i++){const o=i*12,d=z.dirs[i],a=d>>1,sg=d&1?1:-1,u=(a+1)%3,v=(a+2)%3,Q=z.quads,us=[0,1,2,3].map(k=>Q[o+k*3+u]),vs=[0,1,2,3].map(k=>Q[o+k*3+v]);V+=sg*Q[o+a]*(Math.max(...us)-Math.min(...us))*(Math.max(...vs)-Math.min(...vs));}return V/3;/* each of the three axes gives the volume once */};
const near=(a,b,rel,m)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*rel+1e-6,`${m}: ${a} vs ${b}`);

test('an undivided design is one crew solid that encloses the counted living space',()=>{
 const s=mk(),Z=C.zoneSolids(s),R=C.zoneReport(s);assert.equal(Z.length,1);assert.equal(Z[0].kind,'crew');assert.ok(Z[0].dirs.length>0);assert.equal(Z[0].quads.length,Z[0].dirs.length*12);
 near(enclosed(Z[0]),R.zones[0].volume,1e-4,'enclosed volume');near(Z[0].volume,R.zones[0].volume,1e-12,'reported volume');
});

test('each divided zone is its own closed solid; together they fill the same interior',()=>{
 const s=mk();const a=C.zoneSplit(s,1,0,120);assert.ok(a.ok);assert.ok(C.zoneSetKind(s,a.ids[0],'storage').ok);
 const Z=C.zoneSolids(s),R=C.zoneReport(s);assert.equal(Z.length,2);assert.equal(Z.map(z=>z.kind).sort().join(),'crew,storage');
 for(const z of Z)near(enclosed(z),R.zones.find(r=>r.id===z.id).volume,1e-4,'zone '+z.id);
 const st=Z.find(z=>z.kind==='storage');let hi=-Infinity;for(let i=0;i<st.quads.length;i+=3)hi=Math.max(hi,st.quads[i]);assert.ok(hi<=120+C.habitationSpace(s).cell[0],'the storage solid ends at its partition (within one cell)');
});

// 2026-12-06 expectation changed (user「乗員区画以外を透明ではない普通の区画として描く形。乗員区画にパーツ類を入れ込む、ほかの区画は区画優先(砲基部は
// 入り込める)」): this test used to expect a reactor placed in a storage zone to hollow that zone. Now only the crew zone
// takes parts in; a zone of another kind keeps its space and the part placed in it is out of use.
test('parts go into the empty zone: the solid and the volume lose the part\'s space, with no interference',()=>{
 const t=mkE(),c0=C.zoneSolids(t)[0].volume;t.parts.push({id:3,k:'gen',c:[60,40,0],d:24});const c1=C.zoneSolids(t)[0],part=C.partVolume(t.parts.at(-1));assert.ok(c1.volume<c0);near(c0-c1.volume,part,.5,'about the part\'s volume (grid cells)');near(enclosed(c1),c1.volume,1e-4,'empty solid');
 const S=C.computeStats(t);assert.equal(S.zoneHeld,0);assert.ok(!S.info[3].overlap);assert.ok(!S.warnings.some(w=>w.code==='zone-held'),'no interference between the part and the empty zone');
 // the same in a divided design, on the empty side of the partition
 const s=mkE();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');const S2=C.computeStats(s);assert.equal(S2.zoneHeld,0,'the fixture\'s own parts stand in the empty zone');assert.equal(C.zoneIntruders(s).size,0);
});

test('a zone that is not an empty zone has priority: it keeps its space and the part placed in it is out of use',()=>{
 const s=mkE();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');
 const st0=C.zoneSolids(s).find(z=>z.kind==='storage'),v0=st0.volume,empty0=C.zoneSolids(s).find(z=>z.kind==='empty').volume,cargo0=C.computeStats(s).info[C.ZONE_ID_BASE+a.ids[0]];assert.ok(cargo0,'the zone is counted as its room');
 s.parts.push({id:3,k:'gen',c:[60,40,0],d:24});s.nextId=4;
 const after=C.zoneSolids(s),st=after.find(z=>z.kind==='storage');near(st.volume,v0,1e-9,'the zone keeps its volume');assert.equal(st.dirs.length,st0.dirs.length,'and its solid (no hollow)');near(enclosed(st),st.volume,1e-4,'still a closed solid');near(after.find(z=>z.kind==='empty').volume,empty0,1e-9,'the empty zone is untouched');
 assert.equal(JSON.stringify(Array.from(C.zoneIntruders(s))),JSON.stringify([[3,a.ids[0]]]));
 const S=C.computeStats(s);assert.equal(S.zoneHeld,1);assert.equal(S.info[3].overlap,true,'out of use, as an overlapping part is');assert.equal(S.info[3].zoneHeld,a.ids[0]);assert.equal(S.overlap,0,'not reported as two compartments overlapping');
 const w=S.warnings.filter(x=>x.code==='zone-held');assert.equal(w.length,1);assert.match(w[0].text,/1 個/);assert.equal(S.info[1].overlap,false,'the reactor in the empty zone still works');
 // a part that only reaches across the partition is held too (the zone's side of it is the zone's)
 const e=mkE();const b=C.zoneSplit(e,1,0,120);C.zoneSetKind(e,b.ids[0],'hangar')/* 2026-12-06 the heat zone is gone; a hangar zone has the same priority */;e.parts.push({id:3,k:'gen',c:[122,40,0],d:24});assert.equal(C.zoneIntruders(e).get(3),b.ids[0]);
 // moved wholly into the empty zone it works again
 e.parts.at(-1).c=[150,40,-30];assert.equal(C.zoneIntruders(e).size,0);assert.equal(C.computeStats(e).zoneHeld,0);
});

test('what may stand in a zone that is not an empty zone: gun base rooms and the other rooms equipment makes, the zone\'s own kind (not living quarters since 2026-12-07)',()=>{
 const gen={id:3,k:'gen',c:[60,40,0],d:24};
 assert.equal(C.zoneYields(gen,'storage'),true);assert.equal(C.zoneYields(gen,'hangar'),true);assert.equal(C.zoneYields(gen,'crew'),true,'2026-12-07 the crew zone has priority (expectation changed: it took parts in)');assert.equal(C.zoneYields(gen,'empty'),false,'2026-12-06 the empty zone takes parts in');assert.equal(C.zoneYields(gen,'heat'),false,'2026-12-06 there is no heat zone');
 assert.equal(C.zoneYields({id:-400007,k:'capacitor',turretRoom:true,c:[60,40,0],d:6},'storage'),false,'a gun base room may reach into a zone');
 assert.equal(C.zoneYields({id:-200007,k:'gun',c:[60,40,0],d:6},'hangar'),false,'a room generated for mounted equipment');
 assert.equal(C.zoneYields({id:4,k:'habitat',c:[60,40,0],d:6},'storage'),true,'2026-12-07 living quarters house nobody and give way as any part (expectation changed: they stayed living space)');
 assert.equal(C.zoneYields({id:5,k:'cargo',c:[60,40,0],d:6},'storage'),false,'a part of the zone\'s own kind is that zone\'s room');assert.equal(C.zoneYields({id:5,k:'cargo',c:[60,40,0],d:6},'hangar'),true);
 // such a part takes its cells out of the zone, as before
 const s=mkE();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');const v0=C.zoneSolids(s).find(z=>z.kind==='storage').volume;
 s.parts.push({id:5,k:'cargo',c:[60,40,0],d:20});const st=C.zoneSolids(s).find(z=>z.kind==='storage');assert.ok(st.volume<v0);near(enclosed(st),st.volume,1e-4,'closed around the hollow');assert.equal(C.zoneIntruders(s).size,0);assert.equal(C.computeStats(s).zoneHeld,0);
});

// Physics review 2026-12-06: the cells a zone takes back and the parts out of use come from one judgment, so no space
// is counted both for a working part and for the zone, however little of the part crosses the partition.
test('a part reaching a little across a partition: the zone takes cells back only from parts that are out of use',()=>{
 let crossing=0;
 for(let x=106;x<=118.01;x+=.5){const s=mkE();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[1],'storage');s.parts=[x<110?{id:3,k:'gen',c:[x,40,0],d:24}:{id:3,k:'fuel',c:[x-50,40,0],d:10,room:[120,40,40]}/* a long tank: its sample points stay 8.6 m inside its end, the grid's cells are 2.1 m (before the fix it worked while the zone counted 6,960–13,921 m3 of it: /tmp/ks-verify/20261206-hatch/n7.cjs) */];
  const m=C.zoneMeasure(s),held=C.zoneIntruders(s);if(m.keptVolume>0){crossing++;assert.equal(held.get(3),a.ids[1],`x=${x.toFixed(1)}: the zone took ${m.keptVolume} m3 back, so the part is out of use`);}
  const S=C.computeStats(s);assert.equal(S.zoneHeld,held.size);near(S.zones.total.empty+S.zones.total.storage,S.interiorVolume+m.keptVolume,1e-9,'the zones are the free interior and what the zone took back');
  if(!held.size)near(S.zones.total.empty+S.zones.total.storage,S.interiorVolume,1e-9,`x=${x.toFixed(1)}: a working part gives the zone none of its space`);}
 assert.ok(crossing>0,'the scan crosses the partition');
});

test('the warnings point at the held parts; a part that also overlaps another is counted as an overlap too; surface equipment is not held',()=>{
 const s=mkE();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');s.parts.push({id:3,k:'gen',c:[60,40,0],d:24},{id:4,k:'fuel',c:[60,40,30],d:8});
 const S=C.computeStats(s),w=S.warnings.find(x=>x.code==='zone-held');assert.equal(S.zoneHeld,2);assert.equal(S.overlap,0);assert.equal(JSON.stringify(w.targets.map(t=>t.id).sort()),'[3,4]');assert.ok(w.targets.every(t=>t.list==='parts'));assert.equal(S.info[3].zoneOnly,true);
 s.parts.push({id:5,k:'fuel',c:[62,40,2],d:8});const S2=C.computeStats(s);assert.equal(S2.zoneHeld,3);assert.equal(S2.overlap,2,'the reactor and the tank standing in it');assert.equal(S2.info[3].zoneOnly,undefined);assert.equal(S2.info[4].zoneOnly,true);
 const o=S2.warnings.find(x=>/重なり合っている/.test(x.text));assert.equal(JSON.stringify(o.targets.map(t=>t.id).sort()),'[3,5]','the overlap warning points at the overlapping parts only');
 assert.equal(C.zoneYields({id:9,k:'hdis',c:[60,40,0],d:6,surfacePatch:{}},'storage'),false,'surface equipment lies on the skin');
});

// 2026-12-06 expectation changed (same request): the zones that are not crew zones were drawn see-through at 0.42 with
// the crew zone; they are now drawn opaque in the opaque pass, and a crew zone being edited takes the 0.42 pass.
// 2026-12-06 expectations changed (user「各パーツ、区画はわかりやすいように半透明に」): the hangar and storage zones were opaque (depth written);
// now every part and zone is see-through in this view and nothing writes depth. The crew zone stays the faintest.
// 2026-12-06 expectations changed again (browser check, same request): nothing writes depth, so the last drawn lies on top. The crew zones
// were drawn last over the whole interior at 0.16 and washed every part blue; now the hull, then the crew zones (0.08), then the other
// zones, then the parts (0.62) are drawn, and the zone being edited last.
test('the see-through view draws every zone and every part see-through, the crew zone faintest, from the same data',()=>{
 assert.match(gfx,/function meshZones\(solids,kinds,picked=null\)/);
 assert.match(gfx,/gl\.enable\(gl\.BLEND\); gl\.blendFunc\(gl\.SRC_ALPHA, gl\.ONE_MINUS_SRC_ALPHA\); gl\.depthMask\(false\); gl\.enable\(gl\.CULL_FACE\); gl\.cullFace\(gl\.BACK\);[\s\S]*?this\.drawMesh\('hull', m, 0\.13, 0\.25\);[\s\S]*?this\.drawMesh\('zoneCrew', m, XRAY_CREW_ALPHA, 0\.55\);\n\s*this\.drawMesh\('zoneFill', m, XRAY_ZONE_ALPHA, 0\.25\);\n\s*for \(const n of solids\) this\.drawMesh\(n, m, XRAY_PART_ALPHA\);/,'hull, crew zones, other zones, then the parts on top');
 assert.match(gfx,/const XRAY_PART_ALPHA=\.62,XRAY_ZONE_ALPHA=\.32,XRAY_CREW_ALPHA=\.08/);assert.doesNotMatch(gfx.slice(gfx.indexOf("if (opt.mode === 'xray') {"),gfx.indexOf("this.drawRays(m, ['hatchRay'], 0.8);")),/drawMesh\('(?:gen|interior|fits|preview|plant)', m, 1\b/,'no part is drawn opaque in the see-through view');
 assert.match(gfx,/this\.drawMesh\('zonePick', m, 0\.42, 0\.55\);\n\s*this\.drawRays\(m, \['hatchRay'\], 0\.8\);/,'the zone being edited last, before the ray shields');
 assert.equal((gfx.match(/drawMesh\('zoneFill'/g)||[]).length,1);assert.match(gfx,/rasterMesh\(this\.meshes\.zoneFill\?\.geo,'zoneFill',XRAY_ZONE_ALPHA,null\)/);
 assert.match(app,/function zoneFillActive\(\)\{return !!ship&&st\.view==='xray'&&fleet\.mode==='design'&&!trial\.on&&!voy\.open;\}/);
 /* 2026-12-06 expectation changed: the picture now takes the solids brought onto the hull (zoneSolidsFitted; user「普通に船体に合わせて」). The cells themselves (zoneSolids) and every volume test above are unchanged. */assert.match(app,/fitted=C\.zoneSolidsFitted\(ship,12\);/);/* and later the same day: wrapped in its own try so a failed fitting still shows the cells (review) *//* 2026-12-06 expectation changed again (user「内装区画動かす時の再計算で区画が一度段差になってる」): while a new picture is worked out the last finished one of the design stays (zoneLastFitted); the cells only before the first one or after a failure */assert.match(app,/Gfx\.meshZones\(fitted\|\|\(!broke&&zoneLastFitted\)\|\|C\.zoneSolids\(ship\),C\.ZONE_KINDS,zoneActive\(\)\?st\.zone\.leaf:null\)/);assert.match(app,/if\(fitted&&fitted\[0\]\?\.fitted\)\{zoneLastFitted=fitted;zoneLastShip=ship;zoneLastShape=zoneShape;\}else if\(zoneLastShip!==ship\|\|zoneLastShape!==zoneShape\)zoneLastFitted=null;/,'kept only for the same design with the same zones and kinds (a split, merge or new kind shows the cells until its picture is done)');assert.match(app,/view\.upload\('zonePick',geo\?\.pick\|\|new Gfx\.Geo\(4\)\)/);
});

// 2026-12-06 user (of the picture)「何故区画がこんな段差になってるのか。普通に船体に合わせて」, then「角を『いちばん近い外板』へ寄せる方法ではなく、外板をそのまま区画の外壁に使えばいい」.
// Expectations rewritten the same day for the second instruction: the picture is no longer the grid's quads with moved corners (the earlier test
// compared corner by corner) but triangles — the ship's own skin cut to each zone's box, the ship's section on the partition planes, and the hollows of parts.
test('for the picture a zone takes the ship\'s own skin as its outer wall and the ship\'s section as its walls toward other zones; the counted solids are untouched',()=>{
 const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone skin fixture');s.parts=[];s.nextId=1;const a=C.zoneSplit(s,1,0,150);assert.ok(a.ok!==false);C.zoneSetKind(s,a.ids[0],'storage');return s;};
 const s=mk(),raw=C.zoneSolids(s),before=raw.map(z=>Array.from(z.quads)),fit=C.zoneSolidsFitted(s),hs=C.habitationSpace(s);assert.equal(fit.length,raw.length);
 raw.forEach((z,i)=>{assert.deepEqual(Array.from(z.quads),before[i],'zoneSolids is not changed by the picture');assert.equal(z.sides.length,z.dirs.length);assert.equal(fit[i].id,z.id);assert.equal(fit[i].volume,z.volume);});
 const inside=q=>C.insideOriginalEnvelope(s,q),tri=(z,i)=>[0,3,6].map(o=>[z.tris[i+o],z.tris[i+o+1],z.tris[i+o+2]]),normal=([a,b,c])=>{const n=C.cross(C.sub(b,a),C.sub(c,a)),l=C.len(n);return l>1e-9?C.mul(n,1/l):null;};
 const hull=C.hullGeo(s).tris;
 for(const z of fit){assert.ok(z.fitted&&z.tris.length>0&&z.tris.length%9===0);const lo=z.kind==='storage'?-Infinity:150,hi=z.kind==='storage'?150:Infinity;let wall=0,skin=0,wallArea=0;
  for(let i=0;i<z.tris.length;i+=9){const T=tri(z,i),n=normal(T);if(!n)continue;for(const q of T)assert.ok(q[0]>=lo-1e-3&&q[0]<=hi+1e-3,'a triangle of zone '+z.id+' leaves its box: x '+q[0]);
   const g=C.mul(C.add(C.add(T[0],T[1]),T[2]),1/3),flat=T.every(q=>Math.abs(q[0]-150)<1e-4);
   if(flat){wall++;wallArea+=C.len(C.cross(C.sub(T[1],T[0]),C.sub(T[2],T[0])))/2;assert.ok(Math.abs(Math.abs(n[0])-1)<1e-6);assert.equal(Math.sign(n[0]),z.kind==='storage'?1:-1,'the wall faces out of its zone');assert.ok(inside(g),'the middle of a wall triangle lies in the ship');}
   else{skin++;/* the skin: just inside it is the ship, just outside it is not, and the triangle faces outward */assert.ok(inside(C.sub(g,C.mul(n,.2))),'behind a skin triangle is the ship');assert.ok(!inside(C.add(g,C.mul(n,.2))),'in front of a skin triangle is space');}}
  assert.ok(wall>0&&skin>0,`zone ${z.id}: ${wall} wall and ${skin} skin triangles`);
  /* the wall is the ship's section at x=150: its area against a fine count of that section */let cnt=0;const N=240,dy=(hs.b[4]-hs.b[1])/N,dz=(hs.b[5]-hs.b[2])/N;for(let a=0;a<N;a++)for(let b=0;b<N;b++)if(inside([150,hs.b[1]+(a+.5)*dy,hs.b[2]+(b+.5)*dz]))cnt++;const section=cnt*dy*dz;assert.ok(Math.abs(wallArea-section)<section*.03,`wall ${wallArea} against the section ${section}`);
 }
 // the two zones' skins together are the hull's whole skin (nothing dropped, nothing doubled): areas
 const area=T=>{let A=0;for(let i=0;i<T.length;i+=9)A+=C.len(C.cross(C.sub([T[i+3],T[i+4],T[i+5]],[T[i],T[i+1],T[i+2]]),C.sub([T[i+6],T[i+7],T[i+8]],[T[i],T[i+1],T[i+2]])))/2;return A;},flatArea=z=>{let A=0;for(let i=0;i<z.tris.length;i+=9){const T=tri(z,i);if(T.every(q=>Math.abs(q[0]-150)<1e-4))A+=C.len(C.cross(C.sub(T[1],T[0]),C.sub(T[2],T[0])))/2;}return A;};
 const skinSum=fit.reduce((n,z)=>n+area(z.tris)-flatArea(z),0),hullArea=area(hull);assert.ok(Math.abs(skinSum-hullArea)<hullArea*.02,`the zones' skin ${skinSum} against the hull's ${hullArea}`);
 assert.match(gfx,/if\(z\.tris\)\{/);
 // done a slice at a time it gives the same picture
 const t=mk();let r=null,n=0;while(!(r=C.zoneSolidsFitted(t,.001))&&n<1e6)n++;assert.ok(r&&n>0,'it took more than one slice: '+n);r.forEach((z,i)=>assert.deepEqual(Array.from(z.tris),Array.from(fit[i].tris)));
});
// a part inside a zone still shows as the hollow it takes out of it
test('the picture keeps the hollow a part takes out of a zone',()=>{
 const s=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone hollow fixture');s.parts=[];s.nextId=1;C.zoneSplit(s,1,0,150);const hs0=C.habitationSpace(s),c=[220,(hs0.b[1]+hs0.b[4])/2,0];
 const base=C.zoneSolidsFitted(s).reduce((n,z)=>n+z.tris.length,0),before=C.zoneSolidsFitted(s).find(z=>z.tris.length&&C.zoneSolids(s).find(q=>q.id===z.id)&&220>=C.zoneMeasure(s).rows.find(r=>r.id===z.id).region[0]&&220<=C.zoneMeasure(s).rows.find(r=>r.id===z.id).region[3]);assert.ok(base>0&&before);s.parts.push({id:s.nextId++,k:'cargo',c,d:30,room:[40,24,30],corner:0,autoFit:false});
 const cells=C.zoneSolids(s),toPart=cells.reduce((n,z)=>n+z.sides.filter(v=>v===2).length,0);assert.ok(toPart>0,'cells border the part');
 const fit=C.zoneSolidsFitted(s),near=fit.reduce((n,z)=>{for(let i=0;i<z.tris.length;i+=9){const g=[0,1,2].map(a=>(z.tris[i+a]+z.tris[i+3+a]+z.tris[i+6+a])/3);if(Math.abs(g[0]-c[0])<30&&Math.abs(g[1]-c[1])<22&&Math.abs(g[2]-c[2])<25)n++;}return n;},0);assert.ok(near>=12,'faces about the part: '+near);
 /* 2026-12-06 expectation changed (user「区画処理でまだ段差にする」「単に重なってる部分を引くだけでいいのでは」): the hollow is the part's own surface and the skin inside the part is left out,
    so the triangle count is no longer bound to grow (it was `> base`, the grid's cell faces being added). What is asked now: the picture closes around the zone less the part —
    the volume its triangles enclose falls with the part, and stays within 6% of the counted volume (the counted one is the grid's, which is coarse at the skin). */
 const vol=T=>{let V=0;for(let i=0;i<T.length;i+=9)V+=C.dot([T[i],T[i+1],T[i+2]],C.cross([T[i+3],T[i+4],T[i+5]],[T[i+6],T[i+7],T[i+8]]));return V/6;},z1=fit.find(z=>z.id===before.id);
 assert.ok(vol(z1.tris)<vol(before.tris)-.5*(before.volume-z1.volume),`the enclosed volume falls with the part: ${vol(before.tris)} → ${vol(z1.tris)}`);assert.ok(Math.abs(vol(z1.tris)-z1.volume)<=z1.volume*.06,`closed around the zone less the part: ${vol(z1.tris)} vs ${z1.volume}`);
});

// regression review 2026-12-06: the paths the plain hull above does not take — structures (overlapping ones bury part of each other's surface), an assembled
// hull (no hull of its own: structures only), and a working ship without the table of the bodies' boxes.
test('the picture on structures: buried faces are left out, an assembled hull works, and nothing is left on the design',()=>{
 const skinOk=(s,fit)=>{const inside=q=>C.insideOriginalEnvelope(s,q);let n=0;for(const z of fit)for(let i=0;i<z.tris.length;i+=9){const T=[0,3,6].map(o=>[z.tris[i+o],z.tris[i+o+1],z.tris[i+o+2]]),c=C.cross(C.sub(T[1],T[0]),C.sub(T[2],T[0])),l=C.len(c);if(!(l>1e-9))continue;const u=C.mul(c,1/l),g=C.mul(C.add(C.add(T[0],T[1]),T[2]),1/3);
   if(T.every(q=>Math.abs(q[0]-120)<1e-4)){assert.ok(inside(g));continue;}/* the wall between the zones *//* expectation changed 2026-12-06 (user「何故三角形が増えるのか、外板をそのまま使うなら変わらないのでは」「構造物は元々内部に構造物と同じ形で区画を作る」): a plate is no longer cut smaller, so a plate that is
   part skin and part buried in another body is drawn whole (the buried part lies inside that body). Before: every triangle's centre had the ship on exactly one side. Now: its centre or a point near one of its corners has. */
   const one=q=>inside(C.sub(q,C.mul(u,.08)))!==inside(C.add(q,C.mul(u,.08)));assert.ok(one(g)||T.some(q=>one(C.add(q,C.mul(C.sub(g,q),.25)))),'a plate with the ship on both sides or on neither everywhere: '+g.map(v=>v.toFixed(1)));if(one(g))assert.ok(inside(C.sub(g,C.mul(u,.08))),'wound outward');n++;}return n;};
 // an assembled hull: two boxes that overlap by 20 m, cut into two zones at x=120
 const mk=()=>{const s=C.newShip({L:240,W:160,H:160,assembly:true},'Zone skin on structures');s.parts=[];s.fits=[];C.placePart(s,'struct',[90,70,0],[100,60,60],{form:'box'},false);C.placePart(s,'struct',[160,70,0],[80,40,40],{form:'box'},false);C.zoneSplit(s,1,0,120);return s;};
 const s=mk(),marks=s.parts.map(p=>p._solidCutShip),fit=C.zoneSolidsFitted(s);assert.equal(fit.length,2);assert.ok(skinOk(s,fit)>20);
 s.parts.forEach((p,i)=>assert.equal(p._solidCutShip,marks[i],'the parts keep the ship they were solved for'));
 // the two boxes' whole surface is 2(100*60*2+60*60)+2(80*40*2+40*40)=47,200 m²; each buries a 40×40 end and the larger loses... the union's skin: less than the sum, more than the larger box alone
 const area=fit.reduce((n,z)=>{for(let i=0;i<z.tris.length;i+=9){const T=[0,3,6].map(o=>[z.tris[i+o],z.tris[i+o+1],z.tris[i+o+2]]);if(T.every(q=>Math.abs(q[0]-120)<1e-4))continue;n+=C.len(C.cross(C.sub(T[1],T[0]),C.sub(T[2],T[0])))/2;}return n;},0);
 /* union of [40..140]×60×60 and [120..200]×40×40: big box 2*(100*60*2)+2*3600=31,200 less the 40×40 the small one covers on its end = 29,600; small box outside the big one: 60 long × 160 girth = 9,600 + its far end 1,600 → 40,800 *//* expectation changed 2026-12-06 (same reason): plates are whole, so the area is at least the union's skin (40,800) and at most the two boxes' own surfaces (47,200) less the small box's wholly buried end (1,600) = 45,600. Before: 40,800 ±2%. */assert.ok(area>=40800*.98&&area<=45600*1.001,'between the union\'s skin 40,800 and 45,600 m²: '+area);
 /* the plates are not multiplied: no more triangles than the two boxes have, each cut once by the partition and the zone boxes */{const src=s.parts.reduce((n,p)=>n+C.structTriangles(p).length/9,0),got=fit.reduce((n,z)=>{for(let i=0;i<z.tris.length;i+=9)if(![0,3,6].every(o=>Math.abs(z.tris[i+o]-120)<1e-4))n++;return n;},0);assert.ok(got<=src*3,`skin triangles ${got} from ${src} plates`);console.log(`# plates ${src} skin triangles ${got} area ${Math.round(area)}`);}
 // without the table of the bodies' boxes the result is the same, and the design is not written on
 const t=mk();delete t._clipEnvelope;const keys=Object.keys(t).sort().join(),again=C.zoneSolidsFitted(t);again.forEach((z,i)=>assert.deepEqual(Array.from(z.tris),Array.from(fit[i].tris)));assert.equal(Object.keys(t).filter(k=>k!=='_clipEnvelope').sort().join(),keys.split(',').filter(k=>k!=='_clipEnvelope').join(),'no new field on the design');
 // a hull with a structure standing through its skin: the part of the structure inside the hull is not drawn, nor the hull under it
 const h=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone skin, hull and structure');h.parts=[];h.nextId=1;const hb=C.habitationSpace(h).b;C.placePart(h,'struct',[150,hb[4],0],[40,30,30],{form:'box'},false);C.zoneSplit(h,1,0,120);assert.ok(skinOk(h,C.zoneSolidsFitted(h))>50);
});

/* extra review 2026-12-06: in the editor the hull's plates are the Worker's adopted copy, which the zone cache's key does not hold. */
test('the editor\'s picture follows the hull copy it was made from: cells until one arrives, made again when another is adopted',()=>{
 const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone skin, client');s.parts=[];s.fits=[];C.zoneSplit(s,1,0,120);return s;};
 const plain=mk(),geo=C.hullGeo(plain),want=C.zoneSolidsFitted(plain);assert.ok(want[0].fitted&&geo.tris.length>0);
 const s=mk();s._client=true;const early=C.zoneSolidsFitted(s);assert.ok(early.length===2&&!early[0].fitted&&early[0].quads,'no hull has arrived: the cells');
 s._geoProxy={hull:geo};const first=C.zoneSolidsFitted(s);assert.ok(first[0].fitted);assert.equal(first.reduce((n,z)=>n+z.tris.length,0),want.reduce((n,z)=>n+z.tris.length,0),'the same picture as the ship solved here');assert.equal(C.zoneSolidsFitted(s),first,'kept while the copy is the same');
 /* another copy is adopted while a job runs: the job starts again from it, and the kept picture is not shown */
 const other={...geo,tris:geo.tris.slice(0,Math.floor(geo.tris.length/18)*9)};s._geoProxy={hull:other};const again=C.zoneSolidsFitted(s);assert.notEqual(again,first);assert.ok(again.reduce((n,z)=>n+z.tris.length,0)<first.reduce((n,z)=>n+z.tris.length,0),'made from the new copy');
 s._geoProxy={hull:geo};assert.equal(C.zoneSolidsFitted(s,-1),null,'a job for the copy now adopted');s._geoProxy={hull:other};let r,k=0;while(!(r=C.zoneSolidsFitted(s,-1))&&k++<1e6);assert.deepEqual(r.map(z=>z.tris.length),again.map(z=>z.tris.length),'a job begun on one copy does not finish on another');
});

test('slices give the same picture as one go on a ship of several structures',()=>{
 const mk=()=>{const s=C.newShip({L:240,W:160,H:160,assembly:true},'Zone skin, slices');s.parts=[];s.fits=[];C.placePart(s,'struct',[90,70,0],[100,60,60],{form:'box'},false);C.placePart(s,'struct',[160,70,0],[80,40,40],{form:'box'},false);C.placePart(s,'struct',[100,110,0],[40,30,30],{form:'box'},false);C.zoneSplit(s,1,0,120);return s;};
 const whole=C.zoneSolidsFitted(mk()),t=mk();let r,n=0;while(!(r=C.zoneSolidsFitted(t,-1))&&n++<1e6);/* a negative budget stops at every second time check, so the going-on is passed on any machine */assert.ok(n>3,'it stopped between slices: '+n);r.forEach((z,i)=>assert.deepEqual(Array.from(z.tris),Array.from(whole[i].tris)));
});

// regression review 2026-12-06 (of the subtraction): the first zone's parts were skipped (the job's part counter started unset), and the tests only had a part in the
// second zone. A part in the first zone and in an undivided design must close its hollow, and a picture made one step at a time must equal one made at once.
test('a part in the first zone and in an undivided design: the hollow closes, and step by step equals one go',()=>{
 const vol=T=>{let V=0;for(let i=0;i<T.length;i+=9)V+=C.dot([T[i],T[i+1],T[i+2]],C.cross([T[i+3],T[i+4],T[i+5]],[T[i+6],T[i+7],T[i+8]]));return V/6;};
 for(const split of [false,true]){
  const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone first fixture');s.parts=[];s.nextId=1;if(split)C.zoneSplit(s,1,0,150);const hs=C.habitationSpace(s);s.parts.push({id:s.nextId++,k:'cargo',c:[80,(hs.b[1]+hs.b[4])/2,0],d:20,room:[30,16,20],corner:0,autoFit:false});return s;};
  const s=mk(),fit=C.zoneSolidsFitted(s),first=fit[0],empty=(()=>{const t=mk();t.parts=[];return C.zoneSolidsFitted(t)[0];})();
  assert.ok(C.zoneMeasure(s).rows[0].region[3]>=80,'the part stands in the first zone');
  const dropped=vol(empty.tris)-vol(first.tris);assert.ok(Math.abs(dropped-9600)<9600*.1,`${split?'split':'undivided'}: the first zone's picture loses the part's 9,600 m³: ${dropped}`);
  const t=mk();let r=null,n=0;while(!(r=C.zoneSolidsFitted(t,-1))&&n<1e6)n++;assert.ok(n>2,'it took several steps: '+n);r.forEach((z,i)=>assert.deepEqual(Array.from(z.tris),Array.from(fit[i].tris),'step by step equals one go'));
 }
});

// Opus review 2026-12-06: the back end of a cylinder part faced inward (its reference point lay outside the part). Each body kind's hollow must close: the picture
// loses the part's own volume, for a cylinder (hyperdrive), a sphere (generator) and a room (cargo).
test('the hollow of a cylinder, a sphere and a room part each takes the part\'s own volume out of the picture',()=>{
 const vol=T=>{let V=0;for(let i=0;i<T.length;i+=9)V+=C.dot([T[i],T[i+1],T[i+2]],C.cross([T[i+3],T[i+4],T[i+5]],[T[i+6],T[i+7],T[i+8]]));return V/6;};
 const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone body fixture');s.parts=[];s.nextId=1;return s;},empty=vol(C.zoneSolidsFitted(mk())[0].tris);
 for(const part of [{k:'hyper',d:14},{k:'gen',d:16},{k:'cargo',d:20,room:[30,16,20],corner:0,autoFit:false}]){
  const s=mk(),hs=C.habitationSpace(s);s.parts.push({id:s.nextId++,c:[100,(hs.b[1]+hs.b[4])/2,0],...part});const p=s.parts[0],want=C.partVolume(p);
  const got=empty-vol(C.zoneSolidsFitted(s)[0].tris);assert.ok(Math.abs(got-want)<want*.08,`${part.k}: the picture loses ${got} m³ for the part's ${want}`);}
});

// Opus/high review 2026-12-06: quarters in a zone that is not a crew zone were crew space there, so the picture took their hollow out of that zone and
// none out of a crew zone. 2026-12-07 expectation changed: living quarters house nobody (crew live only in crew zones and seats) and are a part like
// any other — in an empty zone they take their room (a hollow), in a crew or storage zone they are out of use and the zone keeps its room (no hollow).
test('living quarters are a part like any other: a hollow in an empty zone, none in a crew or storage zone (they are out of use there)',()=>{
 const vol=T=>{let V=0;for(let i=0;i<T.length;i+=9)V+=C.dot([T[i],T[i+1],T[i+2]],C.cross([T[i+3],T[i+4],T[i+5]],[T[i+6],T[i+7],T[i+8]]));return V/6;};
 for(const kind of ['empty','storage','crew']){
  const mk2=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone body fixture');s.parts=[];s.nextId=1;const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],kind);C.zoneSetKind(s,a.ids[1],kind==='crew'?'storage':'crew')/* the other half is drawn too */;return s;};
  const pick=s=>C.zoneSolidsFitted(s).find(z=>z.kind===kind),s0=mk2(),hs=C.habitationSpace(s0),v0=vol(pick(s0).tris),s=mk2();s.parts.push({id:s.nextId++,k:'habitat',c:[60,(hs.b[1]+hs.b[4])/2,0],d:16});
  const got=v0-vol(pick(s).tris),want=kind==='empty'?C.partVolume(s.parts[0]):0;
  assert.ok(Math.abs(got-want)<=C.partVolume(s.parts[0])*.08,`${kind}: the picture loses ${got} m³, expected ${want}`);
  assert.equal(C.zoneIntruders(s).has(s.parts[0].id),kind!=='empty',kind+': held');}
});
