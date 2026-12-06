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
 const s=mk();fit(s);const inside=s._habitationInside,skin=s._zoneSkin;assert.ok(inside&&skin,'both are kept after the first picture');
 s.parts.find(p=>p.id===1).c=[60,40,0];same(s,fresh(s));assert.equal(s._habitationInside,inside,'the inside grid is reused');assert.equal(s._zoneSkin,skin,'the skin is reused');
 s.parts=s.parts.filter(p=>p.id!==2);same(s,fresh(s));assert.equal(s._habitationInside,inside);assert.equal(s._zoneSkin,skin);
});
test('a structure edit or a partition move is not served from the kept results',()=>{
 const s=mk();fit(s);const inside=s._habitationInside,skin=s._zoneSkin;
 s.parts.find(p=>p.id===3).c=[150,90,10];same(s,fresh(s));assert.notEqual(s._habitationInside,inside);assert.notEqual(s._zoneSkin,skin);
 const skin2=s._zoneSkin,cut=s.zones.root.id;assert.ok(C.zoneMove(s,cut,140).ok);same(s,fresh(s));assert.notEqual(s._zoneSkin,skin2);
});
