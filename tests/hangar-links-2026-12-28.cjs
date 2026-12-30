'use strict';
// 2026-12-28 (user「もしかして装甲板で区切られてても格納庫が作動するようになってる？」「装甲で区切られててどこの運用甲板にも繋がってない格納区画とどこの格納区画にも繋がってない運用甲板がある」
// 「内部装甲を反応炉の前に移し格納区画を突き抜ける形でT字型に運用甲板を作る」): docs/hangar-links-2026-12-28.md.
const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m||''} ${a} vs ${b}`);
// A plain hull: a deck x 250-350 with a mouth forward, and from x 330 on a hangar zone about it.
function made(){
 const s=C.newShip({L:600,W:200,H:120},'t');s.parts=[];s.fits=[];s.hatches=[];const y=C.sectionBase(s.hull,300).ybot;
 C.placePart(s,'hangar',[300,y+6,0],30,{room:[100,60,12]},false);const p=s.parts.find(q=>q.k==='hangar');
 s.solidCuts.push(C.normalizeSolidCut({id:s.nextId++,shape:'box',c:[379.5,y+2,0],s:[60,70,30],rotation:[0,0,0],mirror:false,structures:false}));C.setAviationSurfaceMode(s,p,'fore','open');
 return {s,p,y};
}
const zone=(s,from,to)=>{C.zoneSplit(s,1,0,from);C.zoneSetKind(s,to?2:3,'hangar');};
const code=(S,c)=>S.warnings.find(w=>w.code===c);

test('a hangar zone against a deck feeds it; the same with an armored partition across the zone keeps only the near side',()=>{
 const {s,p}=made();C.zoneSplit(s,1,0,330);C.zoneSetKind(s,2,'hangar');let S=C.computeStats(s);
 assert.ok(S.decks[p.id].contact>0);assert.ok(!S.decks[p.id].cut);assert.ok(!code(S,'hangar-cut')&&!code(S,'deck-feed'));near(S.aviation.rawConnectedCapacity,S.aviation.rawCapacity,1e-9);const whole=S.aviation.rawCapacity,launch=S.launch,feed=S.deckFeed;assert.ok(launch>0);
 const L=C.zoneState(s).leaves.find(l=>l.kind==='hangar');C.zoneSplit(s,L.id,0,430);S=C.computeStats(s);near(S.aviation.rawConnectedCapacity,S.aviation.rawCapacity,1e-9,'a partition without armor shuts nothing');assert.ok(!code(S,'hangar-cut'));
 C.zoneSetCutArmor(s,C.zoneState(s).splits.find(q=>q.at===430).id,1,7.8);S=C.computeStats(s);
 near(S.aviation.rawCapacity,whole,whole*.02);assert.ok(S.aviation.rawConnectedCapacity<.9*whole&&S.aviation.rawConnectedCapacity>.4*whole,`${S.aviation.rawConnectedCapacity} of ${whole}`);
 near(S.launch,launch,1e-9,'the near side goes on sending craft out');near(S.deckFeed,feed,1e-9);
 const w=code(S,'hangar-cut');assert.ok(w&&/どの発着口にもつながらない格納区画/.test(w.text));assert.ok(!S.warnings.some(q=>q.text==='ハッチに通じていない格納庫があります。'));assert.equal(JSON.stringify(C.inspectionTargets(s,S,w)),JSON.stringify([{tab:'zones'}]));
});

test('a deck with a mouth that no hangar zone reaches sends nothing out, holds no craft standing ready, and is named',()=>{
 const {s,p}=made();C.zoneSplit(s,1,0,480);C.zoneSetKind(s,C.zoneState(s).leaves.find(l=>l.kind==='empty'&&C.zoneAt(s,[520,0,0])?.id===l.id)?.id??3,'hangar');const S=C.computeStats(s);
 assert.equal(S.decks[p.id].contact,0);assert.equal(S.info[p.id].cut,true);assert.equal(S.decks[p.id].cut,true);assert.equal(S.launch,0);assert.equal(S.deckReady,0);assert.equal(S.deckFeed,0);
 const h=s.hatches.find(h=>h.bay===p.id);assert.equal(S.hatchInfo[h.id].connected,false);assert.equal(S.hatchInfo[h.id].cut,true);const w=code(S,'deck-feed');assert.ok(w&&w.text.includes(C.partLabel(p)),w?.text);
 assert.equal(JSON.stringify(w.targets),JSON.stringify([{list:'parts',id:p.id}]));assert.equal(S.aviation.rawConnectedCapacity,0);
});

test('a structure thin enough to be a plate shuts what it stands across, a thicker one is a room; a design without hangar zones is as before',()=>{
 const {s,p,y}=made();C.zoneSplit(s,1,0,330);C.zoneSetKind(s,2,'hangar');const open=C.hangarLinks(s).contact.get(p.id);
 for(const t of [1,3,4.5,8]){const q=structuredClone(s);C.addStruct?.(q);q.parts.push({id:q.nextId++,k:'struct',form:'box',c:[300,y+12+t/2+.02,0],s:[110,80,t],yaw:0,pitch:0,roll:0,zoneFill:'none',placement:undefined});const L=C.hangarLinks(q);if(t>=5){near(L.contact.get(p.id),open,1e-6);continue;}assert.ok(L.contact.get(p.id)<open,`${t} m: ${L.contact.get(p.id)} of ${open}`);assert.ok(L.shut.get(p.id)>0,`${t} m`);}
 const {s:none,p:d}=made();assert.equal(C.hangarLinks(none),null);const S=C.computeStats(none);assert.ok(S.launch>0,'its mouth counts');assert.ok(!S.decks[d.id].cut);
});

test('a plate far from the deck cuts the zone however small the part left with the deck; a structure filled as a hangar is no plate',()=>{
 const {s,p,y}=made();C.zoneSplit(s,1,0,330);C.zoneSetKind(s,2,'hangar');const L=C.zoneState(s).leaves.find(l=>l.kind==='hangar');C.zoneSplit(s,L.id,0,356);C.zoneSetCutArmor(s,C.zoneState(s).splits.find(q=>q.at===356).id,1,7.8);
 const H=C.hangarLinks(s),g=H.group.get(p.id);let fed=0,all=0;for(const r of C.zoneRooms(s).filter(r=>r.k==='hangar'))for(const q of H.pieces.get(r.id)){const v=q.share*C.hangarCapacity(r);all+=v;if(q.group===g)fed+=v;}
 assert.ok(fed<.35*all,`${fed} of ${all}`);
 const {s:n,p:d}=made();C.zoneSplit(n,1,0,330);C.zoneSetKind(n,2,'hangar');const open=C.hangarLinks(n).contact.get(d.id);n.parts.push({id:n.nextId++,k:'struct',form:'box',c:[300,y+12+1.52,0],s:[110,80,3],yaw:0,pitch:0,roll:0,zoneFill:'hangar'});const M=C.hangarLinks(n);assert.ok(M.contact.get(d.id)>=open*.99,`${M.contact.get(d.id)} of ${open}`);for(const r of C.zoneRooms(n).filter(r=>r.k==='hangar'))assert.ok(M.pieces.get(r.id).every(q=>q.group===M.group.get(d.id)||q.share<.03),r.label);
});

test('a hangar zone\'s room is read as length, beam and height, so a craft finds its place in a low, broad zone',()=>{
 const {s}=made();C.zoneSplit(s,1,0,330);C.zoneSetKind(s,2,'hangar');const r=C.zoneRooms(s).find(r=>r.k==='hangar'),b=r._zone.b;[0,2,1].forEach((a,i)=>near(r.room[i],b[a+3]-b[a],1e-9));
 // 60 m broad and 12 m high: a box of 10 by 50 by 10 m goes in only the right way round
 const low={...r,room:[80,60,12],c:[0,0,0],_zone:{...r._zone,contains:q=>Math.abs(q[0])<=40&&Math.abs(q[1])<=6&&Math.abs(q[2])<=30}};assert.equal(C.aircraftFitsBay(low,1,[10,50,10]),true);assert.equal(C.aircraftFitsBay({...low},1,[10,10,50]),false);
});

test('the Arquitens: the plate stands just before the reactor, and one T of decks runs through the hangar zone from the side mouths to the bow',()=>{
 const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/arquitens_546/design.json.gz'))))),decks=s.parts.filter(p=>p.k==='hangar'),by=t=>decks.find(p=>(p.label||'').includes(t)),stem=by('縦棒'),bar=by('横棒'),hall=by('昇降路'),B=p=>C.partAABB(p);
 assert.equal(decks.length,3);const fore=C.zoneArmorSlabs(s).find(q=>q.id==='cit:fore').box,main=s.parts.find(p=>C.isReactor(p)&&p.k!=='aux');assert.ok(fore[0]<B(bar)[0]&&fore[0]>=B(main)[3]-.5,`the plate at ${fore[0]}`);
 near(B(hall)[0],B(bar)[0],.1);near(B(hall)[3],B(stem)[0],.1);near(B(hall)[1],B(bar)[4],.21/* .2, and what single precision adds */,'the hall stands on the bar');near(B(hall)[4],B(stem)[4],.1);
 const L=C.hangarLinks(s),z=C.zoneRooms(s).filter(r=>r.k==='hangar');assert.equal(z.length,4,'the hull\'s three (one before the fuel, one between it and the store on each side: docs/coarse-zones-2026-12-30.md; one before), and the bay about the bar under it');for(const q of z)assert.equal(L.pieces.get(q.id).length,1,`${q.label} is one`);const g=L.pieces.get(z[0].id)[0].group;for(const q of z)assert.equal(L.pieces.get(q.id)[0].group,g,'all hang together');for(const p of decks){assert.equal(L.group.get(p.id),g,p.label);assert.ok(L.contact.get(p.id)>300,`${p.label}: ${L.contact.get(p.id)} m²`);}/* the side deck's ends lie under the plates over the two mouths: that part of its roof is shut */
 assert.deepEqual([...C.zoneIntruders(s)],[]);
 const S=C.computeStats(s);for(const p of decks){assert.equal(S.info[p.id].doors.length,3,p.label);assert.ok(!S.decks[p.id].cut);}assert.ok(!code(S,'hangar-cut')&&!code(S,'deck-feed'));
 near(S.launch,.1704,.0005);/* 2026-12-30 .2136 before the hull was made again: its side mouths are lower, with their corners cut, as the pictures have them (docs/arquitens-smooth-2026-12-29.md) */const W=Object.fromEntries(S.plannedAviation.wings.map(w=>[w.name,[w.embarked,w.deployable]]));assert.deepEqual(Object.values(W),[[4,4],[1,1]]);near(S.aviation.rawConnectedCapacity,S.aviation.rawCapacity,1e-9);
});

// 2026-12-30 (user「11両に直してマージ」): with the rooms' sides told right, two of the C-9979's 11 MTT had no place; the holds at the front wing's roots are 27 m wide now, two abreast.
test('the C-9979 stows the load it lands: 11 MTT, two abreast in each root of the front wing, and 103 AAT',()=>{
 const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/c9979_lander/design.json.gz'))))),S=C.computeStats(s),V=S.plannedAviation.vehicles,load=C.CRAFT_TYPES.c9979.carry.holds;
 assert.deepEqual(Array.from(V,v=>[v.count,v.embarked,v.deployable]),[[load.mtt,load.mtt,load.mtt],[load.aat,load.aat,load.aat]]);
 const boxes=s.parts.filter(p=>p.zoneFill==='hangar'&&/付け根のMTT/.test(p.label||''))/* structures of the boxes' own measures since 2026-12-30 (docs/zone-by-structure-2026-12-30.md) */;assert.equal(boxes.length,2);for(const b of boxes)assert.equal(V[0].placed.find(([id])=>C.zoneRooms(s).find(r=>r.id===id).c[2]*b.c[2]>0&&Math.abs(C.zoneRooms(s).find(r=>r.id===id).c[2])<30)?.[1],2,b.label);
 assert.equal(S.coreRate,1);assert.ok(S.weaponBudget>0);assert.ok(!code(S,'ground-vehicles')&&!code(S,'hangar-cut'));
});
