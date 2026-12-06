// 2026-12-06 user「区画は内装構造物として確認でき、実際に詰められてるようにして。乗員区画部分に他の部品を入れ込める形」.
// A zone is drawn as the solid it is: the free interior cells its volume is counted from. A part placed inside a zone
// takes its own space out of that solid (and out of the zone's volume), so parts stand inside zones.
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

test('a part placed inside a zone hollows that zone: the solid and the volume lose the part\'s space',()=>{
 const s=mk();const a=C.zoneSplit(s,1,0,120);C.zoneSetKind(s,a.ids[0],'storage');
 const before=C.zoneSolids(s).find(z=>z.kind==='storage'),v0=before.volume,crew0=C.zoneSolids(s).find(z=>z.kind==='crew').volume;
 s.parts.push({id:3,k:'gen',c:[60,40,0],d:24});s.nextId=4;
 const after=C.zoneSolids(s),st=after.find(z=>z.kind==='storage'),part=C.partVolume(s.parts.at(-1));
 assert.ok(st.volume<v0,'the zone gave room');near(v0-st.volume,part,.5,'about the part\'s volume (grid cells)');near(enclosed(st),st.volume,1e-4,'still a closed solid');
 near(after.find(z=>z.kind==='crew').volume,crew0,1e-9,'the other zone is untouched');
 // and the same holds in a crew zone: the part stands inside it
 const t=mk(),c0=C.zoneSolids(t)[0].volume;t.parts.push({id:3,k:'gen',c:[60,40,0],d:24});const c1=C.zoneSolids(t)[0];assert.ok(c1.volume<c0);near(enclosed(c1),c1.volume,1e-4,'crew solid');
 const S=C.computeStats(t);assert.ok(!S.warnings.some(w=>/区画/.test(w.text)&&/重な|干渉/.test(w.text)),'no interference between the part and the zone');
});

test('the see-through view draws the solids: crew fainter, the others stronger, from the same data',()=>{
 assert.match(gfx,/function meshZones\(solids,kinds,picked=null\)/);assert.match(gfx,/this\.drawMesh\('zoneCrew', m, 0\.16, 0\.55\);this\.drawMesh\('zoneFill', m, 0\.42, 0\.55\);\n\s*this\.drawRays\(m, \['hatchRay'\], 0\.8\);/,'drawn while blending is on, before the ray shields');
 assert.match(app,/function zoneFillActive\(\)\{return !!ship&&st\.view==='xray'&&fleet\.mode==='design'&&!trial\.on&&!voy\.open;\}/);
 assert.match(app,/Gfx\.meshZones\(C\.zoneSolids\(ship\),C\.ZONE_KINDS,zoneActive\(\)\?st\.zone\.leaf:null\)/);
});
