// 2026-12-06 user「一つ一つ内装を動かす、消すたびに区画内装を再計算してない？」: moving or deleting equipment redid the whole interior
// grid (which cells are inside the ship, ~4 s on the user's 280-part design) and the zones' fitted picture (the skin cut to each zone,
// ~4.5 s). Both depend on the hull, the structures and the partitions alone, so they are kept across equipment edits; only the
// cells parts take and the hollows about them are redone. The kept results must equal a fresh computation, and a structure edit
// (or a partition move) must not reuse them.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx);
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Zone reuse fixture');s.parts=[{id:1,k:'gen',c:[200,40,0],d:20},{id:2,k:'fuel',c:[200,40,30],d:5},{id:3,k:'struct',form:'box',c:[150,90,0],s:[60,30,40]}];s.nextId=4;
 const a=C.zoneSplit(s,1,0,120);assert.ok(a.ok);assert.ok(C.zoneSetKind(s,a.ids[0],'storage').ok);return s;};
const fit=s=>{let r=null,i=0;while(!(r=C.zoneSolidsFitted(s,1e9))&&i++<1000);return r;};
const fresh=s=>C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));
function same(a,b){const ha=C.habitationSpace(a),hb=C.habitationSpace(b);assert.equal(ha.volume,hb.volume);assert.deepEqual([...ha.mask],[...hb.mask]);
 const fa=fit(a),fb=fit(b);assert.equal(fa.length,fb.length);fa.forEach((z,i)=>{assert.equal(z.id,fb[i].id);assert.equal(z.volume,fb[i].volume);assert.deepEqual([...z.tris],[...fb[i].tris]);});
 assert.equal(JSON.stringify(C.zoneReport(a).total),JSON.stringify(C.zoneReport(b).total));}
test('moving or deleting equipment keeps the inside grid and the skin, and equals a fresh computation',()=>{
 const s=mk();fit(s);const inside=C.zoneReuseState(s).inside,skin=C.zoneReuseState(s).skin;assert.ok(inside&&skin,'both are kept after the first picture');
 s.parts.find(p=>p.id===1).c=[60,40,0];same(s,fresh(s));assert.equal(C.zoneReuseState(s).inside,inside,'the inside grid is reused');assert.equal(C.zoneReuseState(s).skin,skin,'the skin is reused');
 s.parts=s.parts.filter(p=>p.id!==2);same(s,fresh(s));assert.equal(C.zoneReuseState(s).inside,inside);assert.equal(C.zoneReuseState(s).skin,skin);
});
test('a structure edit or a partition move is not served from the kept results',()=>{
 const s=mk();fit(s);const inside=C.zoneReuseState(s).inside,skin=C.zoneReuseState(s).skin;
 s.parts.find(p=>p.id===3).c=[150,90,10];same(s,fresh(s));assert.notEqual(C.zoneReuseState(s).inside,inside);assert.notEqual(C.zoneReuseState(s).skin,skin);
 const skin2=C.zoneReuseState(s).skin,cut=s.zones.root.id;assert.ok(C.zoneMove(s,cut,140).ok);same(s,fresh(s));assert.notEqual(C.zoneReuseState(s).skin,skin2);
});
test('a picture made in slices that go on without re-measuring (sameDesign) equals one made at once',()=>{
 const a=mk(),b=mk();let r=C.zoneSolidsFitted(a,-1),n=1;while(!r){r=C.zoneSolidsFitted(a,-1,{sameDesign:true});n++;}assert.ok(n>3,'it took several slices');
 const w=C.zoneSolidsFitted(b);assert.equal(r.length,w.length);r.forEach((z,i)=>assert.deepEqual([...z.tris],[...w[i].tris]));
 // an edit between slices is seen by a call without sameDesign (the editor passes sameDesign only while its edit counter is unchanged)
 const c=mk();assert.equal(C.zoneSolidsFitted(c,-1),null);c.parts.find(p=>p.id===3).c=[150,90,10];let q=C.zoneSolidsFitted(c,-1);while(!q)q=C.zoneSolidsFitted(c,-1,{sameDesign:true});
 const d=fresh(c);same(c,d);
});
test('opening or shutting a hatch (its mouth is cut in the plates) is not served from the kept skin',()=>{
 // physics review 2026-12-06: the plates carry the openings, so the hatches, the bays they open into and embedded launchers are in the skin's key
 const s=mk();s.parts.push({id:5,k:'hangar',c:[60,40,0],room:[40,30,20],airRole:'mixed'});s.hatches=[{id:7,bay:5,face:'top',portal:true,open:0}];s.nextId=8;fit(s);const skin=C.zoneReuseState(s).skin;
 s.hatches[0].open=1;same(s,fresh(s));assert.notEqual(C.zoneReuseState(s).skin,skin);
});
// regression review 2026-12-06 (items 3 and 4): structures that cut (exterior), a structure turned, several structures, and pictures stopped at
// different places — each equals a fresh computation.
test('an exterior structure, a turned structure and a second structure edited are served right',()=>{
 const s=mk();s.parts.push({id:4,k:'struct',form:'box',c:[60,40,0],s:[30,20,20],exterior:true},{id:6,k:'struct',form:'box',c:[250,30,-30],s:[40,20,20]});s.nextId=7;fit(s);
 s.parts.find(p=>p.id===4).c=[70,40,5];same(s,fresh(s));
 s.parts.find(p=>p.id===6).yaw=30;same(s,fresh(s));
 s.parts.find(p=>p.id===3).s=[60,30,50];s.parts.find(p=>p.id===6).c=[240,30,-30];same(s,fresh(s));
 s.parts=s.parts.filter(p=>p.id!==6);same(s,fresh(s));
});
test('a picture stopped at different places after a structure edit equals one made at once',()=>{
 for(const budget of [-1,1,3]){const s=mk();s.parts.push({id:6,k:'struct',form:'box',c:[250,30,-30],s:[40,20,20]});s.nextId=7;fit(s);
  s.parts.find(p=>p.id===6).c=[245,32,-28];let r=C.zoneSolidsFitted(s,budget),n=0;while(!r&&n++<100000)r=C.zoneSolidsFitted(s,budget,{sameDesign:true});
  const w=fit(fresh(s));assert.equal(r.length,w.length);r.forEach((z,i)=>assert.deepEqual([...z.tris],[...w[i].tris],'budget '+budget));}
});
// physics review 2026-12-06 (items 2 and 3): several structures (two overlapping, one apart) moved, added, deleted and switched to exterior, with the
// kept plates really copied; and a surface hatch whose opening width depends on the plates it meets, with a structure moved into its bay.
test('several structures: moves copy kept plates; adds, deletes and an exterior switch equal a fresh computation',()=>{
 const s=mk();s.parts.push({id:4,k:'struct',form:'box',c:[170,95,0],s:[40,20,30]},{id:6,k:'struct',form:'box',c:[40,30,-30],s:[40,20,20]});s.nextId=7;fit(s);
 s.parts.find(p=>p.id===6).c=[45,30,-28];same(s,fresh(s));assert.ok(C.zoneReuseState(s).skin.copied>0,'kept plates were copied');
 s.parts.find(p=>p.id===4).c=[172,95,2];same(s,fresh(s));assert.ok(C.zoneReuseState(s).skin.copied>0);
 s.parts=[...s.parts,{id:7,k:'struct',form:'box',c:[260,40,30],s:[20,20,20]}];s.nextId=8;same(s,fresh(s));
 s.parts=s.parts.filter(p=>p.id!==4);same(s,fresh(s));
 s.parts=s.parts.map(p=>p.id===6?{...p,exterior:true}:p);same(s,fresh(s));
});
test('a surface hatch: a structure moved in or out of its bay is not served from the kept skin',()=>{
 const s=mk();s.parts.push({id:5,k:'hangar',c:[60,60,0],room:[40,20,20],airRole:'mixed'},{id:6,k:'struct',form:'box',c:[60,40,40],s:[16,16,16]});
 s.hatches=[{id:8,k:'open',bay:5,portal:true,surface:true,face:'top',n:[0,1,0],a:[48,80,0],b:[72,80,0],w:12,open:1,aperture:.85}];s.nextId=9;fit(s);
 s.parts.find(p=>p.id===6).c=[60,60,8];same(s,fresh(s));
 s.parts.find(p=>p.id===6).c=[60,40,40];same(s,fresh(s));
});
// extra review 2026-12-06 (items 2 and 4): the editor changes a dragged part in place between its edit counts, so a job that goes on (sameDesign) must not
// finish from two states; and two structures under one id keep nothing for a later picture.
test('a structure changed in place while a picture goes on, even when put back, gives the fresh picture',()=>{
 for(const back of [false,true]){const s=mk();s.parts.push({id:6,k:'struct',form:'box',c:[250,30,-30],s:[40,20,20]});s.nextId=7;fit(s);
  s.parts.find(p=>p.id===6).c=[245,32,-28];let r=null;for(let i=0;i<3;i++)r=C.zoneSolidsFitted(s,-1,i?{sameDesign:true}:null);assert.equal(r,null);
  const p3=s.parts.find(p=>p.id===3),was=p3.c.slice();p3.c=[150,90,12];for(let i=0;i<3&&!r;i++)r=C.zoneSolidsFitted(s,-1,{sameDesign:true});if(back)p3.c=was;
  let n=0;while(!r&&n++<100000)r=C.zoneSolidsFitted(s,-1,{sameDesign:true});same(s,fresh(s));
  p3.c=[150,90,6];same(s,fresh(s));}
});
test('two structures under one id: deleting one gives the fresh picture',()=>{
 const s=mk();s.parts.push({id:3,k:'struct',form:'box',c:[60,40,0],s:[30,20,20]});fit(s);s.parts=s.parts.filter((p,i)=>!(p.id===3&&p.c[0]===150));same(s,fresh(s));
});
