// 2026-12-05 parts consolidation, phase C (P-14: the interior is divided into zones).
// User「配置した構造物、船体の内部を全て区画にする、構造物、船体内に区画割を視覚的にわかるドラックやバーで作りその割られた区画をどの区画にするか割り当てる」.
// The free interior is cut by flat partitions; each piece is a crew, hangar, heat or storage zone. With no cut it is one crew zone
// and the design's figures are what they were.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),near=(a,b,e=1e-9,m='')=>assert.ok(Math.abs(a-b)<=Math.max(1,Math.abs(b))*e,`${m} ${a} != ${b}`);
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Phase C fixture');s.parts=[{id:1,k:'gen',c:[200,40,0],d:20},{id:2,k:'fuel',c:[200,40,30],d:5}];s.nextId=3;return s;};
const plain=o=>JSON.parse(JSON.stringify(o));
// 2026-12-06 new zone model (user「ストレージ、ハンガー、乗員区画の3つを部品として区画分け、空き区画を作れるようにしてそこに他のパーツを設置する。
// 熱エネルギー変換装置は復活させて」; 未分割は空き区画; 排熱区画は空き区画に変える; 乗員区画はパーツよりも優先度を低く): the undivided interior is
// one empty zone (no living space), there is no heat zone, and the expectations below were changed to that. `mkCrew` gives a fixture
// whose whole interior is a crew zone, which is what an undivided design was before.
const mkCrew=()=>{const s=mk();s.zones={version:1,nextId:2,root:{id:1,kind:'crew'}};return s;};
// 2026-12-06 expectation fixtures changed (user「乗員区画にパーツ類を入れ込む、ほかの区画は区画優先」): a part placed in a zone that is
// not a crew zone is now out of use and the zone keeps its space, so the tests that measure what a zone itself does keep
// the fixture's reactor and tank in the part of the interior that stays a crew zone (`at`: where to put them).
const mkAt=at=>{const s=mk();s.parts[0].c=[at[0],at[1],at[2]];s.parts[1].c=[at[0],at[1],at[2]+(at[2]>0?-18:18)];return s;};

test('a design with no cut is one empty zone, saves no zones and has no living space from zones',()=>{
 const s=mk(),S=C.computeStats(s),R=C.zoneReport(s);
 assert.equal(s.zones,undefined);assert.equal('zones' in C.serialize(s),false);
 assert.equal(R.zones.length,1);assert.equal(R.zones[0].kind,'empty');assert.equal(R.cuts.length,0);
 near(R.zones[0].volume,C.zoneSpace(s).volume,1e-9)/* 2026-12-11 #110 expectation changed (user「空き区画は空いてる区画なので差し引く必要はないのでは？部品を配置できるのは空き区画のみ」): the empty zone loses no part's room and no part here keeps room in a zone of another kind, so the zones add up to the whole interior (zoneSpace), not to the free interior less the parts (interiorVolume) */;/* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て…）」「区画整理が格納と貯蔵だけになってないのか」, docs/deck-management-2026-12-16.md): the living space is the quarters the decks give out to the crew that needs them, whatever the zones (was 0: an empty zone is not living space) */assert.ok(S.autoHabitationVolume>0);near(S.autoHabitationVolume,S.deckPlan.crewM3,1e-9,'the decks\' quarters');assert.ok(S.crewCapacity>=S.crew,'the decks house the crew');
 assert.deepEqual(Object.keys(S.zones.total).sort(),['charge','command','empty','firecontrol','hangar','storage'])/* 2026-12-19 #156 expectation changed (review item; user「貯蔵庫や格納庫と同じような区画に充電区画を追加」): the charging zone kind is counted *//* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て…）」「区画整理が格納と貯蔵だけになってないのか」, docs/deck-management-2026-12-16.md): no crew or heat kind (they are given out over the decks) *//* 2026-12-16 #117 expectation changed (user「区画の種類に戻す」: the heat converter zone is a zone kind again and the converter part leaves the list); */ /* 2026-12-07 expectation changed (#89b, user「各構造物で区画を編集」→ kinds plus 制御システム区画・指揮区画): the totals carry the two kinds a structure may be filled with (0 here) */;near(S.zones.total.empty,C.zoneSpace(s).volume);
 // A whole-crew interior is what an undivided design was before: all of the free interior is living space.
 /* 2026-12-07 expectation changed (user「乗員区画は貯蔵区画らと同様、重ねは拒否する形にして。空き区画に個別配置のパーツを置ける。」): the crew zone holds the parts placed in it out of use and keeps
    their room, so the whole-crew design's crew zone is the free interior and the room it took back from the reactor and tank (keptVolume), and all of it is living space.
    (A first version of this change took the parts out of the fixture instead; the physics review of 2026-12-07 found that this hid the living space topping out at the free interior.) */
 /* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て…）」「区画整理が格納と貯蔵だけになってないのか」, docs/deck-management-2026-12-16.md): a whole-crew design in memory reads as the undivided design (the retired kind is read as empty, and the decks give the same quarters); was: its crew zone is the free interior plus the parts' room, all of it living space, and it saves its zones */
 const w=mkCrew(),W=C.computeStats(w);assert.equal(JSON.stringify(C.zoneReport(w).zones.map(z=>z.kind)),'["empty"]');near(W.autoHabitationVolume,S.autoHabitationVolume,1e-9,'the same quarters as the undivided design');assert.equal('zones' in C.serialize(w),false);
 // Setting the only zone to empty, or a failed split, leaves the design without zones.
 assert.equal(C.zoneSetKind(s,1,'empty').ok,true);assert.equal(s.zones,undefined);assert.equal(C.zoneSplit(s,99,0).ok,false);assert.equal(s.zones,undefined);
 assert.equal(C.zoneSetKind(w,1,'empty').ok,true);assert.equal(w.zones,undefined);
 assert.equal(C.normalizeZones({root:{id:1,kind:'empty'}}),null);assert.equal(C.normalizeZones({root:{id:1,kind:'heat'}}),null,'2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て…）」「区画整理が格納と貯蔵だけになってないのか」, docs/deck-management-2026-12-16.md): a saved heat zone becomes empty again, the converters are given out over the decks (2026-12-16 #117 had kept it heat)');assert.equal(C.normalizeZones(null),null);assert.equal(C.normalizeZones({root:7}),null);
});
test('splitting, moving and removing partitions keeps every part of the interior in exactly one zone',()=>{
 const s=mk(),whole=C.zoneReport(s).zones[0].volume;
 const a=C.zoneSplit(s,1,0,150);assert.equal(a.ok,true);assert.equal(a.at,150);assert.deepEqual(plain(a.ids),[1,2]);
 const b=C.zoneSplit(s,a.ids[0],1,40),c=C.zoneSplit(s,b.ids[0],2,0);assert.equal(b.ok&&c.ok,true);
 const sum=()=>C.zoneReport(s).zones.reduce((n,z)=>n+z.volume,0);near(sum(),whole,1e-9,'four zones');assert.equal(C.zoneReport(s).zones.length,4);
 // A partition moves inside its own zone and not past a partition on the same axis beneath it.
 const range=C.zoneCutRange(s,a.cut);assert.ok(range[0]<150&&range[1]>150);assert.equal(C.zoneMove(s,a.cut,1e9).at,range[1]);assert.equal(C.zoneMove(s,a.cut,-1e9).at,range[0]);
 assert.equal(C.zoneMove(s,a.cut,100).at,100);near(sum(),whole,1e-9,'after the move');
 const d=C.zoneSplit(s,a.ids[1],0,200);assert.equal(d.ok,true);const r2=C.zoneCutRange(s,a.cut);assert.ok(r2[1]<=200-.25+1e-9,'not past the cut beneath it');
 assert.equal(C.zoneSplit(s,1,7).ok,false);assert.equal(C.zoneSetKind(s,1,'bridge').ok,false);assert.equal(C.zoneMove(s,999,1).ok,false);
 // Removing a partition joins both sides into the kind of its first zone; removing all of them leaves no zones.
 C.zoneSetKind(s,d.ids[1],'storage');for(const id of [d.cut,c.cut,b.cut,a.cut])assert.equal(C.zoneMerge(s,id).ok,true);
 assert.equal(s.zones,undefined);near(C.zoneReport(s).zones[0].volume,whole,1e-9);
});
test('a storage zone carries cargo, a hangar zone is hangar volume, an empty zone is nothing; the decks give the living space',()=>{
 /* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て…）」「区画整理が格納と貯蔵だけになってないのか」, docs/deck-management-2026-12-16.md): the whole-ship zone starts empty (was crew), the living space is the decks' quarters for the crew, which the storage, hangar and empty zones leave the same here, and no zone is a heat zone. Changed lines say so. */
 const s=mkAt([75,20,-32])/* x<150, y<40, z<0: the zone that is made empty below. 2026-12-07 fixture changed (was z>0, the side that stays crew): the crew zone now holds parts out of use and keeps their room, so the parts stand where the interior ends up empty. No expectation changed. */;const base=C.computeStats(s)/* #135: no whole-crew zone (was s.zones root crew) */;assert.equal(base.cargoCapacity||0,0);assert.equal(base.aviationVolume||0,0);
 const a=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,a.ids[1],'storage');
 const S1=C.computeStats(s),z1=C.zoneReport(s);near(S1.zones.total.storage,z1.zones.find(z=>z.kind==='storage').volume);
 assert.ok(S1.cargoCapacity>0,'the storage zone carries cargo');near(S1.autoHabitationVolume,S1.deckPlan.crewM3,1e-9,'living space is the decks\' quarters')/* #135 was: the crew zones */;
 assert.equal(S1.crewCapacity,base.crewCapacity,'the decks still house the crew')/* #135 was: < base (the storage zone took crew zone) */;
 const b=C.zoneSplit(s,a.ids[0],1,40);C.zoneSetKind(s,b.ids[1],'hangar');const S2=C.computeStats(s);
 near(S2.aviationVolume,S2.zones.total.hangar,1e-9,'the hangar zone is the hangar volume');
 const c=C.zoneSplit(s,b.ids[0],2,0);assert.equal(C.zoneSetKind(s,c.ids[0],'heat').ok,false,'#135: no heat kind (2026-12-16 #117 had made it one again)');C.zoneSetKind(s,c.ids[0],'empty');const S3=C.computeStats(s),N=C.heatNetwork(s,S3);
 assert.ok(!N.dis.some(d=>String(d.id).startsWith('p')&&Number(String(d.id).slice(1))>=C.ZONE_ID_BASE),'no zone converts heat');near(S3.autoHabitationVolume,S2.autoHabitationVolume,1e-9,'#135: an empty zone changes no quarters here (was: less, the crew zone it had been was living space)');
 near(S3.zones.total.hangar+S3.zones.total.empty+S3.zones.total.storage/* #135 no crew kind */,C.zoneSpace(s).volume,1e-6,'the kinds add up to the interior')/* 2026-12-11 #110 expectation changed (user「空き区画は空いてる区画なので差し引く必要はないのでは？部品を配置できるのは空き区画のみ」): the empty zone loses no part's room and no part here keeps room in a zone of another kind, so the zones add up to the whole interior (zoneSpace), not to the free interior less the parts (interiorVolume) */;
 // The zone rooms are never parts of the design.
 assert.deepEqual(plain(s.parts.map(p=>p.id)),[1,2]);assert.ok(C.zoneRooms(s).every(p=>p.id>=C.ZONE_ID_BASE));
});
test('zones are saved with the design and read back the same; broken zone data is repaired or dropped',()=>{
 const s=mk(),a=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,a.ids[1],'storage');const b=C.zoneSplit(s,a.ids[0],2,10);C.zoneSetKind(s,b.ids[1],'crew')/* 2026-12-06 was heat */;
 const o=plain(C.serialize(s)),t=C.deserialize(plain(o));assert.deepEqual(plain(t.zones),plain(s.zones));
 const A=C.computeStats(s),B=C.computeStats(t);near(B.cargoCapacity,A.cargoCapacity);near(B.autoHabitationVolume,A.autoHabitationVolume);near(B.mass,A.mass);
 // A wrong kind becomes an empty zone, a duplicate id gets a fresh one, a cut with one side missing collapses to the other.
 const z=C.normalizeZones({root:{id:5,axis:0,at:10,a:{id:5,kind:'nope'},b:{id:6,axis:1,at:3,a:{id:7,kind:'storage'}}}});
 const ids=[];(function walk(n){ids.push(n.id);if(n.a){walk(n.a);walk(n.b);}})(z.root);assert.equal(new Set(ids).size,ids.length);assert.equal(z.root.a.kind,'empty')/* 2026-12-06 a wrong kind becomes the root kind, now empty */;assert.equal(z.root.b.kind,'storage');
 // Too many zones: no more than ZONE_MAX_LEAVES.
 const m=mk();let leaf=1,n=1;for(let i=0;i<200;i++){const r=C.zoneSplit(m,leaf,i%3);if(!r.ok)break;n++;leaf=r.ids[i%2];}
 assert.ok(C.zoneReport(m).zones.length<=C.ZONE_MAX_LEAVES);
});
test('crew zones give the life support for the people living in them',()=>{
 const s=mk(),S=C.computeStats(s),R=S.craftSystems;assert.ok(R,'every design has the equipment check');
 assert.ok(R.lifeSupportCapacity>=Math.min(S.livingCapacity??S.crewCapacity,R.cabinCrew??S.crew),'the crew zone covers the crew it houses');
});
// 2026-12-05 regression review: the blueprint of a craft cut from a design copied only the keys on its list, and `zones` was not on it.
test('a craft snapshot of a design keeps its zones, and the blueprint computes the same figures',()=>{
 const s=C.newShip({L:30,W:12,H:8,sec:'rect',plan:'rect'},'Phase C craft');s.parts=[{id:1,k:'gen',c:[20,4,0],d:2},{id:2,k:'fuel',c:[20,4,3],d:1,capsule:true/* 2026-12-22 #182: the mark every loaded tank has. This 30 m design now starts with zones, so its tank takes room from the decks, and without the mark the tank was a different shape before and after the save */}];s.nextId=3;
 const a=C.zoneSplit(s,1,0,15);assert.equal(a.ok,true);C.zoneSetKind(s,a.ids[1],'storage');const S=C.computeStats(s);
 const snap=C.designCraftSnapshot(s,S,'t');assert.ok(snap&&snap.blueprint,'the snapshot is made');assert.deepEqual(plain(snap.blueprint.zones),plain(s.zones));
 const T=C.computeStats(C.deserialize(plain(snap.blueprint)));near(T.cargoCapacity,S.cargoCapacity);near(T.autoHabitationVolume,S.autoHabitationVolume);
});
// The partitions are at ship coordinates. When the hull shrinks past one, the zones still cover the whole interior exactly once.
test('after the hull is made smaller the zones still add up to the interior',()=>{
 const s=mk(),a=C.zoneSplit(s,1,0,250);C.zoneSetKind(s,a.ids[1],'storage');s.parts=[{id:1,k:'gen',c:[100,40,0],d:20},{id:2,k:'fuel',c:[100,40,30],d:5}];
 s.hull.L=200;const S=C.computeStats(s),R=C.zoneReport(s);near(R.zones.reduce((n,z)=>n+z.volume,0),C.zoneSpace(s).volume,1e-6)/* 2026-12-11 #110 expectation changed (user「空き区画は空いてる区画なので差し引く必要はないのでは？部品を配置できるのは空き区画のみ」): the empty zone loses no part's room and no part here keeps room in a zone of another kind, so the zones add up to the whole interior (zoneSpace), not to the free interior less the parts (interiorVolume) */;
 assert.ok(R.zones.every(z=>z.volume>=0));near(S.zones.total.empty+S.zones.total.storage,C.zoneSpace(s).volume,1e-6)/* 2026-12-06 the other side is an empty zone, was crew */;
});
// 2026-12-05 physics review. The free interior is hull material (0.20 t/m3); a zone replaces it with its part's density, all
// of it, in a tapering half as in a box-shaped one. Before the fix 40 % of the replaced material stayed (ratio 0.45–0.48).
test('a zone changes the mass by the difference between its density and the hull material, wherever it lies',()=>{
 for(const kind of ['storage','hangar']/* 2026-12-06 no heat zone */)for(const side of [0,1]){const at=[side?75:200,40,0],base=C.computeStats(mkAt(at)).mass,s=mkAt(at),r=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,r.ids[side],kind);const S=C.computeStats(s),V=S.zones.total[kind],dens=C.PARTS[C.ZONE_KINDS[kind].part].dens;
  const ratio=(S.mass-base)/((dens*C.STRUCTURE_MASS_FACTOR-.2/* 2026-12-23 #187 (expectation changed; user「推力を変更してるので小型機は外装を軽くして反応炉を小さくすれば軽量化されて…」「燃料タンクの密度により外装の重量が変わるように」): the hull material weighs its own density, the zone's equipment 8 times */)/* 2026-12-21 #170 (expectation changed; user「大重量の燃料タンクを支えられるレベルには艦内構造や設備なども重くして」→「8 倍」): structure and equipment weigh C.STRUCTURE_MASS_FACTOR (8) times their tabled density */*V);assert.ok(ratio>.999&&ratio<1.004,`${kind} ${side}: ${ratio}`);}
});
// A living-quarters part stayed living space in a storage zone: its volume was not counted as storage too.
// 2026-12-07 expectation changed (user「定数は操作要員、乗員数は乗員区画＋座席でそれ以外の場所で乗員はカウントしない」, then「乗員区画は貯蔵区画らと同様、
// 重ねは拒否する形にして」): it houses nobody and is a part like any other, so in a storage zone it is out of use and the zone keeps its room.
test('a living-quarters part inside a storage zone is out of use and the zone keeps its room',()=>{
 const a=mk(),ra=C.zoneSplit(a,1,0,150);C.zoneSetKind(a,ra.ids[0],'storage');const A=C.computeStats(a);
 const b=mk();b.parts.push({id:3,k:'habitat',c:[60,40,0],d:30,room:[30,30,30]});b.nextId=4;const rb=C.zoneSplit(b,1,0,150);C.zoneSetKind(b,rb.ids[0],'storage');const B=C.computeStats(b);
 near(B.zones.total.storage,A.zones.total.storage,1e-9,'the storage zone keeps its room');assert.equal(C.zoneIntruders(b).get(3),rb.ids[0]);assert.equal(B.info[3].overlap,true,'out of use');
 near(Object.values(B.zones.total).reduce((x,y)=>x+y,0),C.zoneSpace(b).volume,1e-6,'the kinds are the whole interior')/* 2026-12-11 #110 expectation changed (user「空き区画は空いてる区画なので差し引く必要はないのでは？部品を配置できるのは空き区画のみ」): the empty zone loses no part's room and no part here keeps room in a zone of another kind, so the zones add up to the whole interior (zoneSpace), not to the free interior less the parts (interiorVolume) */;
 // a point of the zone's room is a cell of that zone, not any point of its bounding box
 const room=C.zoneRooms(b)[0];assert.equal(C.inPart(room,[60,40,0]),true,'inside the held quarters: the zone\'s');assert.equal(C.inPart(room,[20,40,0]),true);assert.equal(C.inPart(room,[200,40,0]),false,'the other zone');
});
// 2026-12-05 review: read from a file, a deep one-sided tree could keep more zones than a design may have.
test('a saved tree of any shape is read as no more than ZONE_MAX_LEAVES zones',()=>{
 let n={id:1,kind:'storage'};for(let i=0;i<23;i++)n={id:100+i,axis:i%3,at:i,a:n,b:{id:200+i,axis:(i+1)%3,at:i,a:{id:300+i,kind:'heat'},b:{id:400+i,axis:(i+2)%3,at:i,a:{id:500+i,kind:'hangar'},b:{id:600+i,kind:'storage'}}}};
 const z=C.normalizeZones({root:n});let leaves=0;(function walk(q){if(q.a){walk(q.a);walk(q.b);}else leaves++;})(z.root);assert.ok(leaves<=C.ZONE_MAX_LEAVES,'zones '+leaves);assert.ok(leaves>1);
});
// 2026-12-05 physics re-review: a fighter with less than 100 m³ of free interior has no crew zone to live in, so it still
// needs a life-support part (or suits), as before phase C.
test('a small craft with less than 100 m³ free: its seat carries the life support (was: short without the part)',()=>{
 const s=C.newShip({L:9,W:3,H:2.4,sec:'rect',plan:'rect'},'Phase C fighter');s.parts=[{id:1,k:'cockpit',d:.97,room:[1.1,.7,1.2],c:[5,1.2,0],seats:1},{id:2,k:'gen',c:[2.5,1.2,0],d:1}];s.nextId=3;
 // 2026-12-08 #82 expectation changed (user「生命維持装置は要員区画や乗員区画に含まれるとして廃止」「艦載機は座席に含まれ制限がない」): the seat carries its
 // occupant's life support, so this fighter is no longer short (was: capacity 0 and the warning「生命維持の対応人数が不足」); its time is not limited (null).
 const S=C.computeStats(s);assert.ok(S.interiorVolume<100,'free interior '+S.interiorVolume);assert.equal(S.craftSystems.lifeSupportCapacity,1);assert.equal(S.craftSystems.lifeSupportHours,null);
 assert.equal(S.warnings.some(w=>/生命維持の対応人数|乗員物資/.test(w.text)),false);
});
