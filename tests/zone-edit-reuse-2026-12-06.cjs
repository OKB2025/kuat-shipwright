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
