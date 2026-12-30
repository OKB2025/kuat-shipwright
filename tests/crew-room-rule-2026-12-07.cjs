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

// 2026-12-16 #135 (docs/deck-management-2026-12-16.md; user spec「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て…）」): the crew zones
// are gone. The rooms and corridors below are the quarters the decks give out to the crew that needs them (居住区画), counted the same way. The
// tests that used a crew zone use the decks; every changed expectation is a review item and says so where it changed.
const gen=s=>{s.parts.push({id:s.nextId++,k:'gen',c:[s.hull.L/3,0,0],d:20});return s;};
test('the decks house one person per 47.5 m³ (ships of 300 m and 1,600 m)',()=>{
 /* 2026-12-16 #135 expectation changed (review item): was 'the crew zone houses one person per 45 m³', the living space a crew zone over half the hull; the old
    length rule's comparison (1,195 m³ a head at 1,600 m) is gone with it, since the decks give out only what the crew need */
 for(const L of [300,1600]){
  const s=gen(mk(L)),S=C.computeStats(s);
  assert.equal(S.personVolume,47.5);assert.ok(S.crew>0&&S.habitableVolume>0);assert.equal(S.personCapacity,Math.floor(S.habitableVolume/47.5),`L ${L}`)/* 2026-12-16 #117 (user「1人あたりの容積に加算」: mess 1.5 m³ and recreation 1.0 m³ a head added); was 45 */;
  assert.ok(S.crewCapacity>=S.crew,`L ${L}: the decks house the crew`);
 }
 // The ground forces' room is the same m³ a head.
 const S=C.computeStats(gen(mk(300)));assert.equal(S.ground.personVolume,47.5)/* #117 was 45 */;
});

test('the card shows the room and the corridor, in Japanese and English',()=>{
 assert.match(app,/\['1名あたり',`\$\{ja\(K\)\} m³（部屋 \$\{num\(C\.CREW_LIVING_M3,1\)\}＋廊下 \$\{num\(Math\.max\(0,K-C\.CREW_LIVING_M3-\(C\.CREW_AMENITY_M3\|\|0\)\),1\)\}＋食堂・娯楽 \$\{num\(C\.CREW_AMENITY_M3\|\|0,1\)\}）`/)/* 2026-12-16 #117 expectation changed (user「1人あたりの容積に加算」: mess 1.5 m³ and recreation 1.0 m³ a head added): the card also shows the mess and recreation share */;assert.equal(run('KSI18n').t('47.5 m³（部屋 37.5＋廊下 7.5＋食堂・娯楽 2.5）'),'47.5 m³ (rooms 37.5 + corridors 7.5 + mess and recreation 2.5)');
 assert.match(app,/居住区画は、5×5×3 m の部屋（1 部屋 2 名）と、部屋どうしをつなぐ廊下として数えます。/)/* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する」): the rooms are the decks' quarters (居住区画), not a crew zone (乗員区画) */;
 const t=s=>run('KSI18n').t(s);assert.equal(t('45 m³（部屋 37.5＋廊下 7.5）'),'45 m³ (rooms 37.5 + corridors 7.5)');
});

// 2026-12-07 (user「そして乗員区画、要員区画以外では乗員数をカウントしないように」; asked, 「定数は操作要員、乗員数は乗員区画＋座席でそれ以外の
// 場所で乗員はカウントしない。戦闘は各区画に必要乗員が散らばる」): the crew aboard are the crew zones' and the seats' (要員区画（座席）) only.
// The old living-quarters part (居住設備区画, PARTS.habitat; a surface equipment kind) reserved its volume as living space wherever it stood,
// a storage zone included; it now houses nobody. The required crew (the parts' operators) and the battle's spread of them are unchanged.
test('a living-quarters part houses nobody: only the decks\' quarters and the seats count crew',()=>{
 /* 2026-12-16 #135 fixture and expectation changed (review item): the design has no zones (was a crew zone and a storage zone) and a reactor for crew to house;
    the quarters part stands in the empty interior. Was also: the crew zone is not enlarged by the quarters (there is no crew zone). */
 const base=()=>gen(mk(300));
 const s0=base(),S0=C.computeStats(s0);
 const s1=base(),r=C.placePart(s1,'habitat',[60,0,0],10,{room:[30,20,20]},false);assert.ok(r&&s1.parts.some(p=>p.k==='habitat'),'placed');const S1=C.computeStats(s1);
 assert.equal(S1.explicitHabitationVolume,0,'no living space reserved');assert.equal(S1.crewCapacity,S0.crewCapacity,'the crew aboard are the decks\' quarters\'');
 // The required crew are still the operators the parts need.
 assert.ok(Number.isFinite(S1.crew)&&S1.crew>=S0.crew,`required crew ${S0.crew} → ${S1.crew}`);
});

test('the shortage warning sends the user to the deck room and the seats, not to living quarters',()=>{
 /* 2026-12-16 #135 fixture and expectation changed (review item): a 300 m hull whose storage zone takes all but its last 60 m, with a reactor there, so the
    decks are short of floor (was a crew zone of a 10 m slice of the tail). The text speaks of the decks' quarters (was the crew zones) and its advice is to free
    deck floor or place seats (was to make or enlarge a crew zone). */
 const s=mk(300),a=C.zoneSplit(s,1,0,240);C.zoneSetKind(s,a.ids[0],'storage');s.parts.push({id:s.nextId++,k:'gen',c:[265,0,0],d:20});const S=C.computeStats(s),w=S.warnings.find(w=>w.code==='habitation');
 assert.ok(S.crewCapacity<S.crew&&w,'short of crew');
 assert.match(w.text,/^甲板に割り当てた居住区画の容積から武装の配電路 .* m³ を除いた居住容積に、必要な乗員 .* 名.*のうち .* 名分の居住スペースが不足しています.*士官 .* 名（個室 .* 室、1 名 92.5 m³）のうち .* 名、下士官兵 .* 名（2 人部屋 .* 室、1 名 .* m³）のうち .* 名分の居住スペースが不足しています。/);assert.match(w.text,/甲板の空きを増やす（部品・格納区画・貯蔵区画を減らす、船体を大きくする）か、座席を置くと乗れる人数が増えます。$/);
 assert.doesNotMatch(w.text,/居住区（|乗員区画/);
 assert.deepEqual(JSON.parse(JSON.stringify(w.targets)),[{tab:'zones'},{part:'automation'}],'the zone editor and the automation part, no living-quarters part');
 const en=run('KSI18n').t(w.text);assert.match(en,/^The deck quarters, less .* m³ of weapon power conduits, cannot house .* of the .* crew needed .*: of .* officers \(single cabins .*, 92\.5 m³ each\) .* are short, of .* ratings \(two-berth rooms .*, .* m³ each\) .* are short\. /);assert.match(en,/Freeing up deck floor \(fewer parts, hangar or storage zones, or a larger hull\) or adding seats houses more\.$/);
 assert.match(app,/if\(t\.tab==='zones'\)\{designUIOpen\('zones'\);return;\}/,'the link opens the zone editor');assert.match(app,/t\.tab==='zones'\?'区画割'/,'and is named for it');
});
