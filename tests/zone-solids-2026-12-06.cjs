// 2026-12-06 user「区画は内装構造物として確認でき、実際に詰められてるようにして。乗員区画部分に他の部品を入れ込める形」.
// A zone is drawn as the solid it is: the free interior cells its volume is counted from. A part placed inside a zone
// takes its own space out of that solid (and out of the zone's volume), so parts stand inside zones.
// Later the same day: only the crew zone takes parts in; the other zones are ordinary compartments with priority (see below).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),gfx=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8');
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Zone solid fixture');s.parts=[{id:1,k:'gen',c:[200,40,0],d:20},{id:2,k:'fuel',c:[200,40,30],d:5}];s.nextId=3;return s;};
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
test('parts go into the crew zone: the solid and the volume lose the part\'s space, with no interference',()=>{
 const t=mk(),c0=C.zoneSolids(t)[0].volume;t.parts.push({id:3,k:'gen',c:[60,40,0],d:24});const c1=C.zoneSolids(t)[0],part=C.partVolume(t.parts.at(-1));assert.ok(c1.volume<c0);near(c0-c1.volume,part,.5,'about the part\'s volume (grid cells)');near(enclosed(c1),c1.volume,1e-4,'crew solid');
 const S=C.computeStats(t);assert.equal(S.zoneHeld,0);assert.ok(!S.info[3].overlap);assert.ok(!S.warnings.some(w=>w.code==='zone-held'),'no interference between the part and the crew zone');
 // the same in a divided design, on the crew side of the partition
 const s=mk();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');const S2=C.computeStats(s);assert.equal(S2.zoneHeld,0,'the fixture\'s own parts stand in the crew zone');assert.equal(C.zoneIntruders(s).size,0);
});

test('a zone that is not a crew zone has priority: it keeps its space and the part placed in it is out of use',()=>{
 const s=mk();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');
 const st0=C.zoneSolids(s).find(z=>z.kind==='storage'),v0=st0.volume,crew0=C.zoneSolids(s).find(z=>z.kind==='crew').volume,cargo0=C.computeStats(s).info[C.ZONE_ID_BASE+a.ids[0]];assert.ok(cargo0,'the zone is counted as its room');
 s.parts.push({id:3,k:'gen',c:[60,40,0],d:24});s.nextId=4;
 const after=C.zoneSolids(s),st=after.find(z=>z.kind==='storage');near(st.volume,v0,1e-9,'the zone keeps its volume');assert.equal(st.dirs.length,st0.dirs.length,'and its solid (no hollow)');near(enclosed(st),st.volume,1e-4,'still a closed solid');near(after.find(z=>z.kind==='crew').volume,crew0,1e-9,'the crew zone is untouched');
 assert.equal(JSON.stringify(Array.from(C.zoneIntruders(s))),JSON.stringify([[3,a.ids[0]]]));
 const S=C.computeStats(s);assert.equal(S.zoneHeld,1);assert.equal(S.info[3].overlap,true,'out of use, as an overlapping part is');assert.equal(S.info[3].zoneHeld,a.ids[0]);assert.equal(S.overlap,0,'not reported as two compartments overlapping');
 const w=S.warnings.filter(x=>x.code==='zone-held');assert.equal(w.length,1);assert.match(w[0].text,/1 個/);assert.equal(S.info[1].overlap,false,'the reactor in the crew zone still works');
 // a part that only reaches across the partition is held too (the zone's side of it is the zone's)
 const e=mk();const b=C.zoneSplit(e,1,0,120);C.zoneSetKind(e,b.ids[0],'heat');e.parts.push({id:3,k:'gen',c:[122,40,0],d:24});assert.equal(C.zoneIntruders(e).get(3),b.ids[0]);
 // moved wholly into the crew zone it works again
 e.parts.at(-1).c=[150,40,-30];assert.equal(C.zoneIntruders(e).size,0);assert.equal(C.computeStats(e).zoneHeld,0);
});

test('what may stand in a zone that is not a crew zone: gun base rooms and the other rooms equipment makes, quarters, the zone\'s own kind',()=>{
 const gen={id:3,k:'gen',c:[60,40,0],d:24};
 assert.equal(C.zoneYields(gen,'storage'),true);assert.equal(C.zoneYields(gen,'hangar'),true);assert.equal(C.zoneYields(gen,'heat'),true);assert.equal(C.zoneYields(gen,'crew'),false,'the crew zone takes parts in');
 assert.equal(C.zoneYields({id:-400007,k:'capacitor',turretRoom:true,c:[60,40,0],d:6},'storage'),false,'a gun base room may reach into a zone');
 assert.equal(C.zoneYields({id:-200007,k:'gun',c:[60,40,0],d:6},'heat'),false,'a room generated for mounted equipment');
 assert.equal(C.zoneYields({id:4,k:'habitat',c:[60,40,0],d:6},'storage'),false,'quarters stay living space');
 assert.equal(C.zoneYields({id:5,k:'cargo',c:[60,40,0],d:6},'storage'),false,'a part of the zone\'s own kind is that zone\'s room');assert.equal(C.zoneYields({id:5,k:'cargo',c:[60,40,0],d:6},'heat'),true);
 // such a part takes its cells out of the zone, as before
 const s=mk();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');const v0=C.zoneSolids(s).find(z=>z.kind==='storage').volume;
 s.parts.push({id:5,k:'cargo',c:[60,40,0],d:20});const st=C.zoneSolids(s).find(z=>z.kind==='storage');assert.ok(st.volume<v0);near(enclosed(st),st.volume,1e-4,'closed around the hollow');assert.equal(C.zoneIntruders(s).size,0);assert.equal(C.computeStats(s).zoneHeld,0);
});

// Physics review 2026-12-06: the cells a zone takes back and the parts out of use come from one judgment, so no space
// is counted both for a working part and for the zone, however little of the part crosses the partition.
test('a part reaching a little across a partition: the zone takes cells back only from parts that are out of use',()=>{
 let crossing=0;
 for(let x=106;x<=118.01;x+=.5){const s=mk();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[1],'storage');s.parts=[x<110?{id:3,k:'gen',c:[x,40,0],d:24}:{id:3,k:'fuel',c:[x-50,40,0],d:10,room:[120,40,40]}/* a long tank: its sample points stay 8.6 m inside its end, the grid's cells are 2.1 m (before the fix it worked while the zone counted 6,960–13,921 m3 of it: /tmp/ks-verify/20261206-hatch/n7.cjs) */];
  const m=C.zoneMeasure(s),held=C.zoneIntruders(s);if(m.keptVolume>0){crossing++;assert.equal(held.get(3),a.ids[1],`x=${x.toFixed(1)}: the zone took ${m.keptVolume} m3 back, so the part is out of use`);}
  const S=C.computeStats(s);assert.equal(S.zoneHeld,held.size);near(S.zones.total.crew+S.zones.total.storage,S.interiorVolume+m.keptVolume,1e-9,'the zones are the free interior and what the zone took back');
  if(!held.size)near(S.zones.total.crew+S.zones.total.storage,S.interiorVolume,1e-9,`x=${x.toFixed(1)}: a working part gives the zone none of its space`);}
 assert.ok(crossing>0,'the scan crosses the partition');
});

test('the warnings point at the held parts; a part that also overlaps another is counted as an overlap too; surface equipment is not held',()=>{
 const s=mk();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');s.parts.push({id:3,k:'gen',c:[60,40,0],d:24},{id:4,k:'fuel',c:[60,40,30],d:8});
 const S=C.computeStats(s),w=S.warnings.find(x=>x.code==='zone-held');assert.equal(S.zoneHeld,2);assert.equal(S.overlap,0);assert.equal(JSON.stringify(w.targets.map(t=>t.id).sort()),'[3,4]');assert.ok(w.targets.every(t=>t.list==='parts'));assert.equal(S.info[3].zoneOnly,true);
 s.parts.push({id:5,k:'fuel',c:[62,40,2],d:8});const S2=C.computeStats(s);assert.equal(S2.zoneHeld,3);assert.equal(S2.overlap,2,'the reactor and the tank standing in it');assert.equal(S2.info[3].zoneOnly,undefined);assert.equal(S2.info[4].zoneOnly,true);
 const o=S2.warnings.find(x=>/重なり合っている/.test(x.text));assert.equal(JSON.stringify(o.targets.map(t=>t.id).sort()),'[3,5]','the overlap warning points at the overlapping parts only');
 assert.equal(C.zoneYields({id:9,k:'hdis',c:[60,40,0],d:6,surfacePatch:{}},'storage'),false,'surface equipment lies on the skin');
});

// 2026-12-06 expectation changed (same request): the zones that are not crew zones were drawn see-through at 0.42 with
// the crew zone; they are now drawn opaque in the opaque pass, and a crew zone being edited takes the 0.42 pass.
test('the see-through view draws the zones that are not crew zones opaque and the crew zone see-through, from the same data',()=>{
 assert.match(gfx,/function meshZones\(solids,kinds,picked=null\)/);
 assert.match(gfx,/gl\.enable\(gl\.CULL_FACE\);this\.drawMesh\('zoneFill', m, 1, 0\.25\);gl\.disable\(gl\.CULL_FACE\);\n\s*this\.drawGlow\(m\);\n\s*gl\.enable\(gl\.BLEND\)/,'opaque, before blending is turned on (depth is written)');
 assert.match(gfx,/this\.drawMesh\('zoneCrew', m, 0\.16, 0\.55\);this\.drawMesh\('zonePick', m, 0\.42, 0\.55\);\n\s*this\.drawRays\(m, \['hatchRay'\], 0\.8\);/,'the crew zone while blending is on, before the ray shields');
 assert.equal((gfx.match(/drawMesh\('zoneFill'/g)||[]).length,1);assert.match(gfx,/rasterMesh\(this\.meshes\.zoneFill\?\.geo,'zoneFill',1,null\)/);
 assert.match(app,/function zoneFillActive\(\)\{return !!ship&&st\.view==='xray'&&fleet\.mode==='design'&&!trial\.on&&!voy\.open;\}/);
 /* 2026-12-06 expectation changed: the picture now takes the solids brought onto the hull (zoneSolidsFitted; user「普通に船体に合わせて」). The cells themselves (zoneSolids) and every volume test above are unchanged. */assert.match(app,/fitted=C\.zoneSolidsFitted\(ship,12\);/);/* and later the same day: wrapped in its own try so a failed fitting still shows the cells (review) */assert.match(app,/Gfx\.meshZones\(fitted\|\|C\.zoneSolids\(ship\),C\.ZONE_KINDS,zoneActive\(\)\?st\.zone\.leaf:null\)/);assert.match(app,/view\.upload\('zonePick',geo\?\.pick\|\|new Gfx\.Geo\(4\)\)/);
});

// 2026-12-06 user (of the picture)「何故区画がこんな段差になってるのか。普通に船体に合わせて」.
test('for the picture the zones are brought onto the hull: no corner stands out of the ship, zones still share their corners, the counted solids are untouched',()=>{
 const s=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone fit fixture');s.parts=[];s.nextId=1;const a=C.zoneSplit(s,1,0,150);assert.ok(a.ok!==false);C.zoneSetKind(s,a.ids[0],'storage');
 const raw=C.zoneSolids(s),before=raw.map(z=>Array.from(z.quads)),fit=C.zoneSolidsFitted(s),hs=C.habitationSpace(s),ws=s;assert.equal(fit.length,raw.length);
 raw.forEach((z,i)=>assert.deepEqual(Array.from(z.quads),before[i],'zoneSolids is not changed by the fitting'));
 const inside=q=>C.insideOriginalEnvelope(ws,q),corners=z=>{const o=[];for(let i=0;i<z.quads.length;i+=3)o.push([z.quads[i],z.quads[i+1],z.quads[i+2]]);return o;};
 // how far a corner stands out of the ship: pulled toward the hull's axis until it is inside
 const mid=[150,(hs.b[1]+hs.b[4])/2,0],out=q=>{if(inside(q))return 0;let lo=0,hi=1;for(let r=0;r<14;r++){const t=(lo+hi)/2,p=q.map((v,i)=>v+(mid[i]-v)*t);if(inside(p))hi=t;else lo=t;}return hi*Math.hypot(...q.map((v,i)=>v-mid[i]));};
 const worst=zs=>Math.max(...zs.flatMap(z=>corners(z).map(out))),w0=worst(raw),w1=worst(fit),cell=Math.max(...hs.cell);
 assert.ok(w0>cell*.2,'the cells do stand out of this hull: '+w0);assert.ok(w1<Math.max(.05,cell*.02),`fitted, nothing stands out: ${w1} (cells ${w0}, cell ${cell})`);
 // every corner of the grid has one place, whichever zone or face uses it
 const place=new Map();fit.forEach((z,zi)=>{const R=corners(raw[zi]),F=corners(z);R.forEach((r,i)=>{const k=r.map(v=>v.toFixed(3)).join();const f=F[i].map(v=>v.toFixed(4)).join();if(place.has(k))assert.equal(place.get(k),f);else place.set(k,f);});});
 // the partition itself stays where it is, except where it ends on the skin
 const st=fit.find(z=>z.kind==='storage'),flat=corners(st).filter(q=>Math.abs(q[0]-150)<hs.cell[0]*.6);assert.ok(flat.length>0);assert.ok(flat.filter(q=>Math.abs(q[0]-150)<1e-3).length>flat.length*.3);
 assert.match(gfx,/if\(z\.fitted\)\{/);
 // done a slice at a time it gives the same solids
 const t=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone fit fixture');t.parts=[];t.nextId=1;C.zoneSplit(t,1,0,150);let r=null,n=0;while(!(r=C.zoneSolidsFitted(t,.001))&&n<1e6)n++;assert.ok(r&&n>0,'it took more than one slice: '+n);const whole=C.zoneSolidsFitted(s);r.forEach((z,i)=>assert.deepEqual(Array.from(z.quads),Array.from(whole[i].quads)));
});
