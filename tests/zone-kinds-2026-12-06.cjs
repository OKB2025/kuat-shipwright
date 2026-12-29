'use strict';
/* 2026-12-06 new zone model (user「ストレージ、ハンガー、乗員区画の3つを部品として区画分け、空き区画を作れるようにしてそこに他のパーツを設置する。
   熱エネルギー変換装置は復活させて」; answers: 空き区画の残りは「何にも使わない」, 未分割は「空き区画」, 排熱区画は「空き区画に変える。また乗員区画は
   パーツよりも優先度を低くして」). The kinds are empty, crew, hangar and storage. Hangar and storage zones keep their space (a part in them is out of
   use); crew and empty zones take parts in, and the parts take their volume out of the zone.
   2026-12-07 (user「乗員区画は貯蔵区画らと同様、重ねは拒否する形にして。空き区画に個別配置のパーツを置ける。」): the crew zone takes priority as the
   hangar and storage zones do; only the empty zone takes parts in. Tests 1, 3 and 4 were changed to that (expectations), and the battle-crew tests
   below put their crew zone aft of x = 250 m (crewAft), clear of the fixture's reactor and tank (x 190-210 m) and seats (x 60 m), which a crew zone
   over the whole interior would now hold out of use (fixtures; their expectations are unchanged). Test 4: living quarters house nobody since
   2026-12-07 (crew live only in crew zones and seats). */
const test=require('node:test'),assert=require('node:assert/strict'),path=require('path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Zone kinds');s.parts=[{id:1,k:'gen',c:[200,40,0],d:20,techGen:1},{id:2,k:'fuel',c:[200,40,30],d:5,techGen:1}]/* 2026-12-28 (user「等級「なし」はなくして」, docs/no-unset-generation-2026-12-28.md): the generation whose crew is the whole base quantity; one with none written is of the fourth now */;s.nextId=3;return s;};
/* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する」, 「区画整理が格納と貯蔵だけになってないのか」): the crew zone is gone; the crew live on the decks' free floor, given out automatically. crewAft is kept as a no-op so the battle-crew tests below read as before. */
const crewAft=s=>s;
const near=(a,b,e=1e-6,m='')=>assert.ok(Math.abs(a-b)<=Math.max(1,Math.abs(b))*e,`${m} ${a} != ${b}`);
test('the kinds are empty, crew, hangar and storage; crew, hangar and storage take priority over parts',()=>{
 /* 2026-12-07 #89b expectation changed: the control-systems and command zones joined ZONE_KINDS for a structure's fill only (user「各構造物で区画を編集」, kinds = the zone kinds plus 制御システム区画・指揮区画); the whole-ship partition still offers these four */
 assert.deepEqual(Object.keys(C.ZONE_KINDS).filter(k=>!C.ZONE_KINDS[k].structureOnly).sort(),['charge','empty','hangar','storage'])/* 2026-12-19 #156 expectation changed (review item; user「貯蔵庫や格納庫と同じような区画に充電区画を追加」): the charging zone joins the kinds drawn *//* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する」, 「区画整理が格納と貯蔵だけになってないのか」): only empty, hangar and storage are drawn (crew and heat were) */;assert.deepEqual(Object.keys(C.ZONE_KINDS).filter(k=>C.ZONE_KINDS[k].structureOnly).sort(),['command','firecontrol']);
 assert.equal(C.ZONE_KINDS.empty.name,'空き区画');assert.equal(C.ZONE_KINDS.empty.part,null);
 for(const k of ['hangar','storage','charge'/* 2026-12-19 #156 (user「貯蔵庫や格納庫と同じような区画」) */])assert.equal(C.ZONE_KINDS[k].priority,true,k);/* #135: crew left the list */assert.notEqual(C.ZONE_KINDS.empty.priority,true,'empty');/* 2026-12-07 expectation changed: crew was without priority */
});
test('an undivided design is one empty zone: no living space from a zone (#135: the crew live on the decks), and nothing else either',()=>{
 const s=mk(),S=C.computeStats(s),R=C.zoneReport(s);assert.equal(R.zones.length,1);assert.equal(R.zones[0].kind,'empty');
 /* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する」, 「区画整理が格納と貯蔵だけになってないのか」): the living space was 0 with no crew zone; now it is the room the decks give the crew (their whole need on this roomy hull) */
 assert.ok(S.autoHabitationVolume>0);near(S.autoHabitationVolume,S.deckCrew.officersM3+S.deckCrew.ratingsM3,1e-9,'the deck allocation');/* 2026-12-11 #110 expectation changed (user「空き区画は「空いてる区画」なので差し引く必要はないのでは？ 部品を配置できるのは空き区画のみ」): parts no longer take room out of any zone, so the zones add up to the room inside the hull and structures (zoneSpace), not to interiorVolume, which still leaves out the parts' room */near(S.zones.total.empty,C.zoneSpace(s).volume);assert.equal(S.zones.total.crew||0,0);
 assert.equal(S.cargoCapacity||0,0);assert.equal(S.aviationVolume||0,0);
});
test('a part in an empty zone works and the zone keeps its room; in a storage zone it is out of use and the zone keeps its room',()=>{
 /* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する」, 「区画整理が格納と貯蔵だけになってないのか」): the crew zone is gone, so the cases below that used it use the storage zone (or the empty zone) instead. */
 /* 2026-12-07 expectation changed (user「乗員区画は貯蔵区画らと同様、重ねは拒否する形にして。空き区画に個別配置のパーツを置ける。」): the crew zone took
    the parts in and gave them its room, as the empty zone does; now it holds them out of use as the storage zone does. */
 {const s=mk();const a=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,a.ids[0],'storage')/* the parts stand in the other, empty, half (#135: was a crew zone) */;const S=C.computeStats(s);assert.equal(S.zoneHeld||0,0,'empty: no part is held');assert.equal(S.info[1].overlap,false);}
 for(const kind of ['storage']){/* #135: crew left the kinds */const s=mk();const a=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,a.ids[1],kind);const S=C.computeStats(s);
  assert.ok(S.zoneHeld>=1,`the reactor in the ${kind} zone is held: `+S.zoneHeld);assert.equal(S.info[1].overlap,true,kind+': out of use, as a part overlapping another');
  assert.ok(S.warnings.some(w=>w.code==='zone-held'&&/貯蔵区画・格納区画に入り込んでいる/.test(w.text)/* #135: no crew zone in the warning */&&/空き区画へ移して/.test(w.text)),kind+': the warning');}
 // the crew zone keeps its room: the same reactor leaves it as large as with no parts; in an empty zone the reactor takes its room
 const room=(kind,parts)=>{const s=mk();if(!parts)s.parts=[];const a=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,a.ids[1],kind);return C.zoneReport(s).zones.find(z=>z.id===a.ids[1]).volume;};
 near(room('storage',true),room('storage',false),1e-9,'the storage zone keeps its room')/* #135: was the crew zone */;
 /* 2026-12-11 #110 expectation changed (user「空き区画は「空いてる区画」なので差し引く必要はないのでは？ 部品を配置できるのは空き区画のみ」): parts no longer take room out of any zone, so the zones add up to the room inside the hull and structures (zoneSpace), not to interiorVolume, which still leaves out the parts' room */near(room('empty',true),room('empty',false),1e-9,'the empty zone keeps its room too');
});
test('living quarters house nobody: in an empty zone they are no living space (#135: they take deck floor as any part), in a storage zone they are out of use like any part',()=>{
 /* 2026-12-07 expectation changed: the test was 'living quarters in an empty zone are living space' (about 27,000 m³ of crew space). Since the user's
    「定数は操作要員、乗員数は乗員区画＋座席でそれ以外の場所で乗員はカウントしない」 a living-quarters part houses nobody and fills its own room as any part does. */
 const a=mk(),b=mk();b.parts.push({id:3,k:'habitat',c:[60,40,0],d:30,room:[30,30,30]});b.nextId=4;
 const A=C.computeStats(a),B=C.computeStats(b);/* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する」, 「区画整理が格納と貯蔵だけになってないのか」): the living space was 0 in both; now both house their crew on the decks and the part adds nothing to it *//* 2026-12-22 #170 (expectation changed; user「区画を分ける壁と外殻が厚くなってるのでその通りに容積を減らせばいいのでは？」): the decks give the crew extra room for what the plating takes, a share that follows the room the parts leave (7,179.3 and 7,181.4 m³ here), so the living space compared is the one left to the crew after it, 7,000 m³ in both; was autoHabitationVolume */near(B.habitableVolume,A.habitableVolume,1e-9,'the quarters part adds no living space');assert.equal(B.crewCapacity,A.crewCapacity,'nor any crew');assert.equal(B.zones.total.crew||0,0,'no crew space');assert.equal(B.zoneHeld||0,0,'in the empty zone it works');
 const took=A.interiorVolume-B.interiorVolume;assert.ok(took>27000*.9&&took<27000*1.1,'the part fills its own room: '+took);
 /* 2026-12-11 #110 expectation changed (user「空き区画は「空いてる区画」なので差し引く必要はないのでは？ 部品を配置できるのは空き区画のみ」): parts no longer take room out of any zone, so the zones add up to the room inside the hull and structures (zoneSpace), not to interiorVolume, which still leaves out the parts' room */near(Object.values(B.zones.total).reduce((x,y)=>x+y,0),C.zoneSpace(b).volume,1e-6,'the kinds add up to the room inside');
 const c=mk();c.parts.push({id:3,k:'habitat',c:[60,40,0],d:30,room:[30,30,30]});c.nextId=4;const z=C.zoneSplit(c,1,0,150);C.zoneSetKind(c,z.ids[0],'storage')/* #135: was a crew zone */;const S=C.computeStats(c);
 assert.equal(C.zoneIntruders(c).get(3),z.ids[0],'in the storage zone it is held');assert.equal(S.info[3].overlap,true);
});
test('a saved heat or crew zone loads as an empty zone (#135; #117 had brought the heat zone back); neither can be made',()=>{
 /* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する」, 「区画整理が格納と貯蔵だけになってないのか」): heat and crew zones are given out over the decks automatically, so a saved one loads as an empty zone (was: heat stays heat, crew stays crew) */
 const s=mk();s.zones={version:1,nextId:4,root:{id:1,axis:0,at:150,a:{id:2,kind:'heat'},b:{id:3,kind:'storage'}}};
 const t=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.equal(t.zones.root.a.kind,'empty');assert.equal(t.zones.root.b.kind,'storage');
 const u=mk();u.zones={version:1,nextId:2,root:{id:1,kind:'heat'}};const v=C.deserialize(JSON.parse(JSON.stringify(C.serialize(u))));assert.equal(v.zones?.root?.kind??'empty','empty','one saved heat zone becomes the empty interior');
 const w=mk();w.zones={version:1,nextId:2,root:{id:1,kind:'crew'}};const x=C.deserialize(JSON.parse(JSON.stringify(C.serialize(w))));assert.equal(x.zones?.root?.kind??'empty','empty','one saved crew zone becomes the empty interior');
 assert.equal(C.zoneSetKind(mk(),1,'heat').ok,false,'a heat zone cannot be made');assert.equal(C.zoneSetKind(mk(),1,'crew').ok,false,'nor a crew zone');
});
test('the heat converter is a part in the list again; only the cargo hold repeats a zone',()=>{
 assert.equal(C.PARTS.hdis.catalogHidden,true);assert.notEqual(C.PARTS.hdis.retired,true);assert.deepEqual([...C.ZONE_ONLY_PARTS],['cargo','hdis','chargeStore'])/* 2026-12-19 #156 expectation changed (review item; user「貯蔵庫や格納庫と同じような区画に充電区画を追加」): the charging zone's part is placed through its zone, as the cargo hold *//* 2026-12-16 #117 expectation changed (user「区画の種類に戻す」: the heat converter zone is a zone kind again and the converter part leaves the list); a saved converter part still works (below) */;
 const s=mk();s.parts.push({id:3,k:'hdis',c:[60,40,0],d:30,room:[30,30,30],autoFit:false});s.nextId=4;
 assert.ok(C.computeStats(s).heat.disCap>C.computeStats(mk()).heat.disCap,'the converter converts heat');
});
// Physics review (2026-12-06): empty and crew zones add no density beyond the hull material, so how the interior is split into them does not change the mass.
test('an undivided design and two empty zones weigh the same',()=>{
 /* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する」, 「区画整理が格納と貯蔵だけになってないのか」): the crew-zone cases are gone with the kind (a saved crew zone loads as empty, so it weighs the same by construction) */
 const a=mk(),b=mk();C.zoneSplit(b,1,0,150);const c=mk();c.zones={version:1,nextId:2,root:{id:1,kind:'crew'}};
 const m=C.computeStats(a).mass;for(const [s,name] of [[b,'two empty'],[c,'saved crew, now empty']])near(C.computeStats(s).mass,m,1e-9,name);
});
// 2026-12-06 (user「ダメージモデル上は各区画に必要乗員数が乗る形」, then「乗員区画にも乗員を置く」): in battle every part carries the crew it needs,
// whatever the living space; a crew zone is a compartment of its own (quarters) where a hit kills crew off duty. A ship with no crew zone fights
// with its full crew and has no quarters to lose; with one it has quarters modules.
test('in battle the needed crew is aboard; the quarters compartments are the decks\' quarters (#135)',()=>{
 /* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する」, 「区画整理が格納と貯蔵だけになってないのか」): a design had no living space and no quarters without a crew zone; now every ship's crew live on its decks, so both units have
    living space and quarters modules (crewAft is a no-op). What is still tested: the needed crew is aboard and fights. */
 const unit=crew=>{const s=mk();if(crew)crewAft(s);const S=C.computeStats(s),P=JSON.parse(JSON.stringify(C.fleetProfile(S,'z',s)));delete P.grid;delete P.energyModel;
  const u=C.fleetUnit('z','z',P,0);u.order={...u.order,type:'hold',fire:false};const b=C.fleetBattle([u],true);C.fleetTick(b,.25,{collide:false});return {u,S,P};};
 const a=unit(false),c=unit(true);
 assert.ok(a.S.crew>0&&a.S.crewCapacity>=a.S.crew,'the decks house the crew needed '+a.S.crew);
 assert.equal(a.P.crewMax,a.S.crew,'the needed crew is aboard');assert.ok(!a.u.out,'it fights: '+a.u.out);assert.ok(Math.abs(a.u.crew-a.S.crew)<1e-9);
 assert.ok(a.P.modules.some(m=>m.k==='quarters'&&m.deck>=1),'the decks\' quarters are compartments');assert.ok(c.P.modules.some(m=>m.k==='quarters'));
 assert.equal(c.P.crewMax,c.S.crew);assert.ok(!c.u.out);
 assert.equal(a.S.warnings.find(w=>w.code==='habitation'),undefined,'#135: everyone is housed, so no living-space warning');
});
/* 2026-12-06 physics review of the battle-crew rule (finding 1): the craft profile follows the same rule as fleetProfile (it was still crewAboard). */
test('the craft profile carries the needed crew too, with the housed crew kept apart',()=>{
 const s=mk(),S=C.computeStats(s),p=C.craftPowerProfile(s,S);assert.ok(S.crew>0);assert.equal(p.crewMax,S.crew);assert.equal(p.crewCapacity,S.crew);
 assert.equal(p.crewHoused,Math.max(0,S.crewAboard??S.crew));assert.ok(p.crewHoused<=p.crewMax,'housed no more than needed')/* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する」, 「区画整理が格納と貯蔵だけになってないのか」): was 'no living space, fewer housed than needed'; the decks now house everyone */;
});
/* finding 2: a hit on the quarters kills off-duty crew who live there; the loss is bounded by the housed crew (crewHoused), not the whole
   needed crew, so a small crew zone does not lose more people than it houses. */
test('losing the quarters kills at most the crew they house',()=>{
 const s=mk();crewAft(s);const S=C.computeStats(s),P=JSON.parse(JSON.stringify(C.fleetProfile(S,'z',s)));delete P.grid;delete P.energyModel;
 const q=P.modules.map((m,i)=>[m,i]).filter(([m])=>m.k==='quarters');assert.ok(q.length>0);
 const run=housed=>{const p={...P,crewHoused:housed};const u=C.fleetUnit('z','z',p,0);const b=C.fleetBattle([u],true);const ctx={ev(){},out(){},rand:()=>1/* no fire, no detonation */};const c0=u.crew;
  for(const [m,i] of q){const crewIn=u.crewIn||(u.crewIn=p.modules.map(()=>1));crewIn[i]=0;/* only the off-duty loss, not the station crew */C.combatModuleDamage(ctx,u,i,1e30,{},'blast');}
  return c0-u.crew;};
 /* physics re-review: fleetProfile gives the crew living in the living space (no seats here, so crewAboard) */
 assert.equal(P.crewHoused,Math.max(0,S.crewInLiving));assert.equal(S.crewInLiving,S.crewAboard);
 const full=run(S.crew),small=run(S.crew*.05),own=run(P.crewHoused);
 near(own,.3*P.crewHoused,1e-9,'losing every quarters module kills 0.3 of the housed crew (third physics review: the profile\'s own crewHoused)');
 assert.ok(full>0,'losing the quarters kills crew');assert.ok(Math.abs(small/full-.05)<1e-6,`the loss scales with the housed crew: ${small} vs ${full}`);
});
/* finding 5: crewShortOut still fires for a unit whose crew is already short (strategic map after losses). */
test('a unit already short of crew is out of action at the start of the battle',()=>{
 const s=mk(),S=C.computeStats(s),P=JSON.parse(JSON.stringify(C.fleetProfile(S,'z',s)));delete P.grid;delete P.energyModel;
 const u=C.fleetUnit('z','z',P,0);u.crew=S.crew*.2;u.order={...u.order,type:'hold',fire:false};const b=C.fleetBattle([u],true);C.fleetTick(b,.25,{collide:false});
 assert.equal(u.out,'乗員不足');
});
/* physics re-review finding 1: the saved craft profile keeps the housed crew (cleanCraftPowerProfile kept a fixed list of fields) */
test('a saved craft profile keeps the crew fields, with or without the blueprint',()=>{
 const s=mk();crewAft(s);const S=C.computeStats(s),p=JSON.parse(JSON.stringify(C.craftPowerProfile(s,S)));
 for(const q of [C.cleanCraftPowerProfile(JSON.parse(JSON.stringify(p))),C.cleanCraftPowerProfile(JSON.parse(JSON.stringify(p)),C.serialize(s))]){
  assert.ok(q,'cleaned');assert.equal(q.crewHoused,p.crewHoused);assert.equal(q.crewMax,S.crew);assert.equal(q.crewNeed,S.crew);}
 /* third physics review: with the blueprint the crew fields are rebuilt from it; without it the saved values stay */
 const forged={...JSON.parse(JSON.stringify(p)),crewHoused:1,crewMax:1};
 const withBp=C.cleanCraftPowerProfile(JSON.parse(JSON.stringify(forged)),C.serialize(s)),without=C.cleanCraftPowerProfile(JSON.parse(JSON.stringify(forged)));
 assert.equal(withBp.crewHoused,S.crewInLiving);assert.equal(withBp.crewMax,S.crew);assert.equal(without.crewHoused,1);assert.equal(without.crewMax,1);
});
/* third physics review: the housed crew leaves out the crew in cockpit seats (they are not off duty in the living space) */
test('the housed crew is the crew aboard less the seated crew',()=>{
 const s=mk();s.parts.push({id:3,k:'cockpit',d:.97,room:[1.1,.7,1.2],c:[60,40,0],seats:1},{id:4,k:'cockpit',d:.97,room:[1.1,.7,1.2],c:[60,40,5],seats:1});s.nextId=5;crewAft(s);
 const S=C.computeStats(s),P=C.fleetProfile(S,'z',s);assert.equal(S.seats,2);assert.equal(S.crewInLiving,S.crewAboard-S.seats);assert.equal(P.crewHoused,S.crewInLiving);
});
/* 2026-12-06 save-format review (Opus/high): a kind named after an Object.prototype member loaded a function as the kind; the zone ids
   and kinds survive a save and a second save unchanged, the retired heat kind included. */
test('zone kinds load from own keys only, and a save round trip keeps ids and kinds stable',()=>{
 const s=mk();s.zones={version:1,nextId:9,root:{id:1,axis:0,at:150,a:{id:2,axis:0,at:80,a:{id:3,kind:'heat'},b:{id:4,kind:'constructor'}},b:{id:5,axis:0,at:220,a:{id:6,kind:'toString'},b:{id:7,kind:'storage'}}}};
 const once=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s)))),twice=C.deserialize(JSON.parse(JSON.stringify(C.serialize(once))));
 const leaves=sh=>JSON.parse(JSON.stringify(C.zoneReport(sh).zones.map(z=>[z.id,z.kind])))/* plain arrays: Core runs in its own context */;
 assert.deepEqual(leaves(once),[[3,'empty'],[4,'empty'],[6,'empty'],[7,'storage']]/* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する」, 「区画整理が格納と貯蔵だけになってないのか」): the saved heat zone loads as empty again (#117 had it load as heat) */);assert.deepEqual(leaves(twice),leaves(once));
 for(const [,k] of leaves(once))assert.equal(typeof k,'string');assert.ok(Number.isFinite(C.computeStats(once).zones.total.empty));
});
