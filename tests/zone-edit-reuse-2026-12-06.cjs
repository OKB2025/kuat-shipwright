// 2026-12-06 user「一つ一つ内装を動かす、消すたびに区画内装を再計算してない？」: moving or deleting equipment redid the whole interior
// grid (which cells are inside the ship, ~4 s on the user's 280-part design) and the zones' fitted picture (the skin cut to each zone,
// ~4.5 s). Both depend on the hull, the structures and the partitions alone, so they are kept across equipment edits; only the
// cells parts take and the hollows about them are redone. The kept results must equal a fresh computation, and a structure edit
// (or a partition move) must not reuse them.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx);
// 2026-12-11 #110 rewritten (user「構造物そのものを組み合わせて船体が完成したらその中を埋める形で内部区画を描画する。その後内容積の計算と一緒に区画の数値を割り出す」,
// 「空き区画は差し引く必要はないのでは？ 部品を配置できるのは空き区画のみ」): the zones are now the inside of the hull and structures (zoneSpace) cut by the partitions,
// with no part taken out, and their picture (zoneSolidsShaped) is drawn at once from the structures' faces. The old checks of the kept skin (zoneReuseState) and of the
// picture made in slices (zoneSolidsFitted with a budget and sameDesign) went with the old method. What stays: moving or deleting equipment reuses the inside grid,
// the measure and the picture (nothing about them depends on equipment), and every kept result equals a fresh computation after any edit.
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Zone reuse fixture');s.parts=[{id:1,k:'gen',c:[200,40,0],d:20},{id:2,k:'fuel',c:[200,40,30],d:5},{id:3,k:'struct',form:'box',c:[150,90,0],s:[60,30,40]}];s.nextId=4;
 const a=C.zoneSplit(s,1,0,120);assert.ok(a.ok);assert.ok(C.zoneSetKind(s,a.ids[0],'storage').ok);return s;};
const fresh=s=>C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));
const pic=s=>C.zoneSolidsShaped(s);
function same(a,b){const ha=C.zoneSpace(a),hb=C.zoneSpace(b);assert.equal(ha.volume,hb.volume);assert.deepEqual([...ha.mask],[...hb.mask]);
 const fa=pic(a),fb=pic(b);assert.ok(fa&&fb,'the picture is ready');assert.equal(fa.length,fb.length);fa.forEach((z,i)=>{assert.equal(z.id,fb[i].id);assert.equal(z.volume,fb[i].volume);assert.deepEqual([...z.tris],[...fb[i].tris]);});
 assert.equal(JSON.stringify(C.zoneReport(a).total),JSON.stringify(C.zoneReport(b).total));}
test('moving or deleting equipment keeps the inside grid and the picture, and equals a fresh computation',()=>{
 const s=mk(),sp=C.zoneSpace(s),p0=pic(s);assert.ok(p0&&p0.length,'the storage zone is drawn');
 s.parts.find(p=>p.id===1).c=[60,40,0];same(s,fresh(s));assert.equal(C.zoneSpace(s),sp,'the inside grid is reused');assert.equal(pic(s),p0,'the picture is reused');
 s.parts=s.parts.filter(p=>p.id!==2);same(s,fresh(s));assert.equal(C.zoneSpace(s),sp);assert.equal(pic(s),p0);
});
test('a structure edit or a partition move is not served from the kept results',()=>{
 const s=mk(),sp=C.zoneSpace(s),p0=pic(s);
 s.parts.find(p=>p.id===3).c=[150,90,10];same(s,fresh(s));assert.notEqual(C.zoneSpace(s),sp);assert.notEqual(pic(s),p0);
 const p1=pic(s),cut=s.zones.root.id;assert.ok(C.zoneMove(s,cut,140).ok);same(s,fresh(s));assert.notEqual(pic(s),p1);
});
test('opening or shutting a hatch (its mouth is no zone room) is not served from the kept grid',()=>{
 const s=mk();s.parts.push({id:5,k:'hangar',c:[60,40,0],room:[40,30,20],airRole:'mixed'});s.hatches=[{id:7,bay:5,face:'top',portal:true,open:0}];s.nextId=8;const sp=C.zoneSpace(s);pic(s);
 s.hatches[0].open=1;same(s,fresh(s));
});
// regression review 2026-12-06 (items 3 and 4): structures that cut (exterior), a structure turned, several structures — each equals a fresh computation.
test('an exterior structure, a turned structure and a second structure edited are served right',()=>{
 const s=mk();s.parts.push({id:4,k:'struct',form:'box',c:[60,40,0],s:[30,20,20],exterior:true},{id:6,k:'struct',form:'box',c:[250,30,-30],s:[40,20,20]});s.nextId=7;pic(s);
 s.parts.find(p=>p.id===4).c=[70,40,5];same(s,fresh(s));
 s.parts.find(p=>p.id===6).yaw=30;same(s,fresh(s));
 s.parts.find(p=>p.id===3).s=[60,30,50];s.parts.find(p=>p.id===6).c=[240,30,-30];same(s,fresh(s));
 s.parts=s.parts.filter(p=>p.id!==6);same(s,fresh(s));
});
test('several structures: moves, adds, deletes and an exterior switch equal a fresh computation',()=>{
 const s=mk();s.parts.push({id:4,k:'struct',form:'box',c:[170,95,0],s:[40,20,30]},{id:6,k:'struct',form:'box',c:[40,30,-30],s:[40,20,20]});s.nextId=7;pic(s);
 s.parts.find(p=>p.id===6).c=[45,30,-28];same(s,fresh(s));
 s.parts.find(p=>p.id===4).c=[172,95,2];same(s,fresh(s));
 s.parts=[...s.parts,{id:7,k:'struct',form:'box',c:[260,40,30],s:[20,20,20]}];s.nextId=8;same(s,fresh(s));
 s.parts=s.parts.filter(p=>p.id!==4);same(s,fresh(s));
 s.parts=s.parts.map(p=>p.id===6?{...p,exterior:true}:p);same(s,fresh(s));
});
test('a surface hatch: a structure moved in or out of its bay equals a fresh computation',()=>{
 const s=mk();s.parts.push({id:5,k:'hangar',c:[60,60,0],room:[40,20,20],airRole:'mixed'},{id:6,k:'struct',form:'box',c:[60,40,40],s:[16,16,16]});
 s.hatches=[{id:8,k:'open',bay:5,portal:true,surface:true,face:'top',n:[0,1,0],a:[48,80,0],b:[72,80,0],w:12,open:1,aperture:.85}];s.nextId=9;pic(s);
 s.parts.find(p=>p.id===6).c=[60,60,8];same(s,fresh(s));
 s.parts.find(p=>p.id===6).c=[60,40,40];same(s,fresh(s));
});
// extra review 2026-12-06 (item 2): the editor changes a dragged part in place, so a kept result must follow a change made in place, even one put back.
test('a structure changed in place, even when put back, gives the fresh result',()=>{
 for(const back of [false,true]){const s=mk();pic(s);const p3=s.parts.find(p=>p.id===3),was=p3.c.slice();p3.c=[150,90,12];same(s,fresh(s));if(back){p3.c=was;same(s,fresh(s));}
  p3.c=[150,90,6];same(s,fresh(s));}
});
test('two structures under one id: deleting one gives the fresh result',()=>{
 const s=mk();s.parts.push({id:3,k:'struct',form:'box',c:[60,40,0],s:[30,20,20]});pic(s);s.parts=s.parts.filter((p,i)=>!(p.id===3&&p.c[0]===150));same(s,fresh(s));
});
