// 2026-12-07 (user「空き区画に白色の区画が満たされるのはおかしい。」): in the see-through view every zone was drawn as a solid; the empty
// zone (空き区画, whitish grey) went into the faint crew mesh, so an undivided design showed its whole interior filled white. An empty
// zone is no zone in use: Gfx.meshZones leaves it out. Only the one being edited in the zone editor is drawn (the 'pick' mesh), as before.
// 2026-12-07 (user「乗員区画は貯蔵区画らと同様、重ねは拒否する形にして。空き区画に個別配置のパーツを置ける。」): the crew zone now takes priority over
// parts as storage and hangar do, and is drawn with them in the `other` mesh; the faint `crew` mesh holds nothing for the four kinds. The
// expectations below changed from `crew` to `other` for the crew zone for that reason; that the empty zone is not drawn is unchanged.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx);
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Zone picture fixture');s.parts=[];s.nextId=1;return s;};
const tris=g=>g.ni/3;

// 2026-12-11 #110 expectations changed (user「空き区画は実際に「空いてる区画」なので区画は描画されない」): the empty zone is no longer handed to Gfx.meshZones to be left out
// there — the picture (zoneSolids / zoneSolidsShaped) has no empty zone in it at all, except the one picked in the zone editor (passed as its second argument), which goes into
// the 'pick' mesh as before. What is drawn is unchanged.
test('an undivided design (one empty zone) draws no zone solid',()=>{
 const s=mk(),solids=C.zoneSolids(s);assert.equal(solids.length,0,'no solid at all');
 const g=G.meshZones(solids,C.ZONE_KINDS,null);assert.equal(tris(g.crew),0,'not in the faint mesh');assert.equal(tris(g.other),0);assert.equal(tris(g.pick),0);
 const p=C.zoneSolids(s,1);assert.equal(p.length,1);assert.equal(p[0].kind,'empty');assert.ok(tris(G.meshZones(p,C.ZONE_KINDS,1).pick)>0,'the empty zone being edited is drawn');
});

// 2026-12-16 #135 fixture changed (review item; user spec「区画を「甲板」単位で管理する」「区画整理が格納と貯蔵だけになってないのか」): the crew kind is
// gone (the crew live in quarters given out over the decks), so the cases below that used a crew zone use a hangar zone, which is drawn in the
// same stronger `other` mesh. No expectation about what is drawn changed; the faint `crew` mesh still holds nothing.
test('of a divided design, the hangar and storage zones are drawn and the empty one is not',()=>{
 const s=mk(),a=C.zoneSplit(s,1,0,100);assert.ok(a.ok);const b=C.zoneSplit(s,a.ids[1],0,200);assert.ok(b.ok);
 assert.ok(C.zoneSetKind(s,a.ids[0],'hangar').ok);assert.ok(C.zoneSetKind(s,b.ids[0],'storage').ok);
 const solids=C.zoneSolids(s);assert.equal(JSON.stringify(solids.map(z=>z.kind).sort()),'["hangar","storage"]');
 const only=kind=>G.meshZones(solids.filter(z=>z.kind===kind),C.ZONE_KINDS,null),all=G.meshZones(solids,C.ZONE_KINDS,null);
 assert.ok(tris(only('hangar').other)>0,'the hangar zone in the stronger mesh, with storage');assert.equal(tris(only('hangar').crew),0);assert.ok(tris(only('storage').other)>0,'the storage zone in the stronger one');
 assert.equal(tris(all.crew),0,'the faint mesh holds nothing');assert.equal(tris(all.other),tris(only('hangar').other)+tris(only('storage').other));
 // The empty zone being edited is drawn, in the edited zone's mesh.
 const emptyId=b.ids[1],withPick=C.zoneSolids(s,emptyId),picked=G.meshZones(withPick,C.ZONE_KINDS,emptyId);assert.equal(withPick.find(z=>z.id===emptyId)?.kind,'empty');assert.ok(tris(picked.pick)>0,'the empty zone being edited');assert.equal(tris(picked.other),tris(all.other));
 // A hangar zone being edited stays in the stronger mesh, as storage and hangar do.
 const hangar=solids.find(z=>z.kind==='hangar'),pc=G.meshZones(C.zoneSolids(s,hangar.id),C.ZONE_KINDS,hangar.id);assert.equal(tris(pc.other),tris(all.other));
});

test('the same holds for the picture the editor shows',()=>{
 const s=mk(),a=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,a.ids[0],'hangar');const fitted=C.zoneSolidsShaped(s);assert.ok(fitted?.length===1&&fitted.every(z=>z.tris&&z.fitted),'fitted');
 const g=G.meshZones(fitted,C.ZONE_KINDS,null);assert.ok(tris(g.other)>0);assert.equal(tris(g.crew),0);
});
