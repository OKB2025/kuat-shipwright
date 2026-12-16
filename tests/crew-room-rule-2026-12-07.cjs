// 2026-12-07 (user, with two cutaways of an Imperial-class whose quarters are rows of green box rooms):
// 「これの緑色の箱と箱同士を繋ぐ廊下みたいな感じに乗員区画を解釈する。箱は5×5×3で一部屋2人換算。」
// A crew zone holds rooms of 5 × 5 × 3 m for two people each, joined by corridors. The corridor is our choice (the user gave none): 2 m wide,
// a room high, rooms on both sides, so each room takes half of a 5 m length of it (15 m³): 90 m³ a room, 45 m³ a head on every ship and
// craft. Before, the volume a head grew with the ship's length (personVolume(L) ≥ 100 m³, 1,195 m³ at 1,600 m), fitted to the official
// complements. The count stays by volume (the zone is not packed room by room).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}},performance,navigator:{language:'en-US'}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const run=code=>vm.runInContext(code,cx),C=run('Core'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const mk=L=>{const s=C.newShip({L,W:L*.4,H:L*.27,sec:'ellipse',plan:'taper'},'Crew room fixture');s.parts=[];s.fits=[];s.nextId=1;return s;};

test('a room is 5 × 5 × 3 m for two, a head takes its share of the room and the corridor, whatever the length',()=>{
 assert.deepEqual({...C.CREW_ROOM},{w:5,d:5,h:3,people:2,corridor:2});
 assert.equal(C.CREW_ROOM_M3,75);assert.equal(C.CREW_CORRIDOR_M3,15);assert.equal(C.CREW_LIVING_M3,37.5);
 for(const L of [8,12,100,601,1600,19000,200000])assert.equal(C.personVolume(L),47.5/* 2026-12-16 #117 expectation changed (user「1人あたりの容積に加算」: mess 1.5 m³ and recreation 1.0 m³ a head added); was 45 */,`L ${L}`);
 assert.equal(C.personVolume(),47.5);assert.equal(C.personVolume()-C.CREW_AMENITY_M3,45,'the room and corridor share is unchanged');
});

test('the crew zone houses one person per 45 m³ (ships of 300 m and 1,600 m)',()=>{
 for(const L of [300,1600]){
  const s=mk(L),a=C.zoneSplit(s,1,0,L/2);assert.ok(a.ok);assert.ok(C.zoneSetKind(s,a.ids[0],'crew').ok);const S=C.computeStats(s);
  assert.equal(S.personVolume,47.5);assert.ok(S.habitableVolume>0);assert.equal(S.personCapacity,Math.floor(S.habitableVolume/47.5),`L ${L}`)/* 2026-12-16 #117 expectation changed (user「1人あたりの容積に加算」: mess 1.5 m³ and recreation 1.0 m³ a head added); was 45 */;
  // The old rule housed far fewer: 1,195 m³ a head at 1,600 m.
  if(L===1600)assert.ok(S.personCapacity>20*Math.floor(S.habitableVolume/1195));
 }
 // The ground forces' room is the same m³ a head.
 const s=mk(300),a=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,a.ids[0],'crew');const S=C.computeStats(s);assert.equal(S.ground.personVolume,47.5)/* #117 was 45 */;
});

test('the card shows the room and the corridor, in Japanese and English',()=>{
 assert.match(app,/\['1名あたり',`\$\{ja\(K\)\} m³（部屋 \$\{num\(C\.CREW_LIVING_M3,1\)\}＋廊下 \$\{num\(Math\.max\(0,K-C\.CREW_LIVING_M3-\(C\.CREW_AMENITY_M3\|\|0\)\),1\)\}＋食堂・娯楽 \$\{num\(C\.CREW_AMENITY_M3\|\|0,1\)\}）`/)/* 2026-12-16 #117 expectation changed (user「1人あたりの容積に加算」: mess 1.5 m³ and recreation 1.0 m³ a head added): the card also shows the mess and recreation share */;assert.equal(run('KSI18n').t('47.5 m³（部屋 37.5＋廊下 7.5＋食堂・娯楽 2.5）'),'47.5 m³ (rooms 37.5 + corridors 7.5 + mess and recreation 2.5)');
 assert.match(app,/乗員区画は、5×5×3 m の部屋（1 部屋 2 名）と、部屋どうしをつなぐ廊下として数えます。/);
 const t=s=>run('KSI18n').t(s);assert.equal(t('45 m³（部屋 37.5＋廊下 7.5）'),'45 m³ (rooms 37.5 + corridors 7.5)');
});

// 2026-12-07 (user「そして乗員区画、要員区画以外では乗員数をカウントしないように」; asked, 「定数は操作要員、乗員数は乗員区画＋座席でそれ以外の
// 場所で乗員はカウントしない。戦闘は各区画に必要乗員が散らばる」): the crew aboard are the crew zones' and the seats' (要員区画（座席）) only.
// The old living-quarters part (居住設備区画, PARTS.habitat; a surface equipment kind) reserved its volume as living space wherever it stood,
// a storage zone included; it now houses nobody. The required crew (the parts' operators) and the battle's spread of them are unchanged.
test('a living-quarters part houses nobody: only the crew zones and the seats count crew',()=>{
 const base=()=>{const s=mk(300),a=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,a.ids[0],'crew');C.zoneSetKind(s,a.ids[1],'storage');return s;};
 const s0=base(),S0=C.computeStats(s0);
 // A quarters part standing in the storage half (aft of the split at x 150).
 const s1=base(),r=C.placePart(s1,'habitat',[60,0,0],10,{room:[30,20,20]},false);assert.ok(r&&s1.parts.some(p=>p.k==='habitat'),'placed');const S1=C.computeStats(s1);
 assert.equal(S1.explicitHabitationVolume,0,'no living space reserved');assert.equal(S1.crewCapacity,S0.crewCapacity,'the crew aboard are the crew zone\'s');
 assert.ok(Math.abs(S1.zones.total.crew-S0.zones.total.crew)<=1e-6*S0.zones.total.crew,'the crew zone is not enlarged by the quarters');
 // The required crew are still the operators the parts need.
 assert.ok(Number.isFinite(S1.crew)&&S1.crew>=S0.crew,`required crew ${S0.crew} → ${S1.crew}`);
});

test('the shortage warning sends the user to the crew zones and the seats, not to living quarters',()=>{
 // A 300 m hull whose crew zone is a 10 m slice of its tail, with a reactor to run (2026-12-11 #111: the hull itself takes no crew,
 // the parts do — docs/crew-model-2026-12-11.md; was a bare hull's 234 operators by its volume).
 const s=mk(300),a=C.zoneSplit(s,1,0,290);C.zoneSetKind(s,a.ids[1],'crew');s.parts.push({id:s.nextId++,k:'gen',c:[100,0,0],d:20});const S=C.computeStats(s),w=S.warnings.find(w=>w.code==='habitation');
 assert.ok(S.crewCapacity<S.crew&&w,'short of crew');
 assert.match(w.text,/^乗員区画の容積から武装の配電路 .* m³ を除いた居住容積に、必要な乗員 .* 名.*のうち .* 名が住めません.*士官 .* 名（個室 .* 室、1 名 92.5 m³）のうち .* 名、下士官兵 .* 名（2 人部屋 .* 室、1 名 .* m³）のうち .* 名が不足。/)/* 2026-12-11 #111: a ship's shortfall is told by officers' single rooms and ratings' two-person rooms (was 「…居住容積と座席に乗れるのは」, now the text of a design with seats) */;assert.match(w.text,/区画割で乗員区画を作るか広げるか、座席を置くと乗れる人数が増えます（ほかの区画や部品では乗員を数えません）。$/);
 assert.doesNotMatch(w.text,/居住区/);
 assert.deepEqual(JSON.parse(JSON.stringify(w.targets)),[{tab:'zones'},{part:'automation'}],'the zone editor and the automation part, no living-quarters part');
 const en=run('KSI18n').t(w.text);assert.match(en,/^The living space of the crew zones less the weapons' conduits \(.* m³\) cannot house .* of the .* crew needed .*: .* of .* officers \(.* single rooms, 92.5 m³ a head\) and .* of .* ratings \(.* double rooms, .* m³ a head\) are short\. /)/* 2026-12-11 #111 the officers'/ratings' text (was the seats' 「After deducting …」) */;assert.match(en,/or placing seats, makes room for more crew \(no other zone or part houses crew\)\.$/);
 assert.match(app,/if\(t\.tab==='zones'\)\{designUIOpen\('zones'\);return;\}/,'the link opens the zone editor');assert.match(app,/t\.tab==='zones'\?'区画割'/,'and is named for it');
});
