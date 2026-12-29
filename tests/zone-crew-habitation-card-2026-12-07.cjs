// 2026-12-07 (user「乗員は乗員区画に入るのでこの表示、計算機能はおかしいのでは」, the zone editor's lower card): since the zone model of
// 2026-12-06 people live in the crew zones and the living quarters (Core layoutStats: S.habitableVolume is the crew zones' free space and the
// quarters, less the conduits' share; an undivided design is one empty zone and houses nobody). The card under the zone editor still said
// 「機器や格納庫などの区画を除いた空き容積を、乗員・兵員の居住と共用部に使います」, headed its figure 「居住に使える空き容積」 and offered
// 「空き容積を透視」, green points over every free cell. The card now speaks of the crew zones, says so when there is none, and the free-volume
// points are gone (the see-through view draws the zones themselves).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}},performance,navigator:{language:'en-US'}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js','js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const run=code=>vm.runInContext(code,cx),C=run('Core'),G=run('Gfx'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js');
const section=(start,end)=>{const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);return app.slice(a,b);};
// The card, with the page's number formatting stubbed.
run(`const C=Core,st={};let S=null,ship=null;const ja=v=>String(Math.round(v)),num=v=>String(v),fW=v=>v+' W',fLen=v=>v+' m',esc=s=>String(s);`+section('function feedSrc(','function habitationHTML(')+section('function habitationHTML(','function compartmentWeaponsPanel('));
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'ellipse',plan:'taper'},'Crew zone fixture');s.parts=[];s.fits=[];s.nextId=1;return s;};
const card=(s,S)=>{run('(a,b)=>{ship=a;S=b;}')(s,S);return run('habitationHTML()');};

// 2026-12-16 #135 (docs/deck-management-2026-12-16.md): the crew zones are gone. The crew are housed in quarters given out automatically
// over each deck's free floor (S.habitableVolume is the quarters given out, less the conduits' share), so an undivided design houses its
// crew. The card is headed 居住区画と乗員 and speaks of the decks. Every changed expectation below is a review item and says so where it changed
// (user spec「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て…）」「何故乗員区画などが残ってるのか」).
const gen=()=>{const s=mk();s.parts=[{id:1,k:'gen',c:[150,0,0],d:10}];s.nextId=2;return s;};

test('the living space is the quarters given out over the decks (an undivided design houses its crew)',()=>{
 /* 2026-12-16 #135 expectation changed (review item): was 'the crew zones'; an undivided design housed nobody and zoneSetKind(…,'crew') made the living space */
 const none=mk(),S0=C.computeStats(none);assert.equal(S0.crew,0);assert.equal(S0.habitableVolume,0,'no crew: no quarters given out');assert.equal(S0.personCapacity,0);
 const s=gen(),a=C.zoneSplit(s,1,0,150);assert.ok(a.ok);assert.equal(C.zoneSetKind(s,a.ids[0],'crew').ok,false,'no crew kind any more');const S=C.computeStats(s);
 assert.ok(S.crew>0,'the generator needs operators');assert.ok(!(S.feedVolume>0),'no conduits on this hull');
 assert.ok(S.habitableVolume>0&&S.crewCapacity>=S.crew,`the decks house the crew: ${S.crewCapacity} of ${S.crew}, ${S.habitableVolume} m³`);
 assert.ok(S.habitableVolume<S.interiorVolume,'not the whole free interior');assert.equal(S.personCapacity,Math.floor(S.habitableVolume/S.personVolume));
});

test('the card speaks of the quarters on the decks',()=>{
 /* 2026-12-16 #135 expectation changed (review item): was 乗員区画と乗員 / 乗員区画の容積 / 乗員区画も座席もありません */
 const none=mk(),S0=C.computeStats(none),h0=card(none,S0);
 assert.match(h0,/<h4>居住区画と乗員<\/h4>/);assert.match(h0,/<dt>甲板の居住区画（給電路を除く）<\/dt><dd>0 m³<\/dd>/);assert.match(h0,/<dt>乗員の数（居住区画＋座席）<\/dt><dd>0 名<small>居住区画 0 名・座席 0 席<\/small><\/dd>/);
 assert.doesNotMatch(h0,/data-no-crew-zone/,'no crew, nothing missing');assert.match(h0,/乗員は、甲板に自動で割り当てた居住区画と座席（要員区画）に乗ります。/);assert.equal(S0.crew,0,'a bare hull needs no operators (2026-12-11 #111: crew by parts and fits only, docs/crew-model-2026-12-11.md; was > 0 by the hull\'s volume)');assert.match(h0,new RegExp(`定員（操作要員） ${S0.crew} 名`));assert.match(h0,/定員は、部品を動かす操作要員の数です。戦闘では、操作要員は各区画に散らばっています。/);
 const s=gen(),S=C.computeStats(s),h=card(s,S);
 assert.match(h,new RegExp(`<dt>甲板の居住区画（給電路を除く）</dt><dd>${Math.round(S.habitableVolume)} m³</dd>`));assert.match(h,new RegExp(`<dt>乗員の数（居住区画＋座席）</dt><dd>${S.crewCapacity} 名<small>居住区画 ${Math.floor(S.habitableVolume/S.personVolume)} 名・座席 0 席</small></dd>`));assert.doesNotMatch(h,/data-no-crew-zone/);
 for(const html of [h0,h]){assert.doesNotMatch(html,/空き容積/,'no free-volume wording');assert.doesNotMatch(html,/data-habitation-view/,'no free-volume X-ray button');assert.doesNotMatch(html,/緑の点/);assert.doesNotMatch(html,/乗員区画/,'#135: no crew-zone wording');}
});

test('the free-volume X-ray is gone from the page, the worker and the renderer',()=>{
 /* 2026-12-16 #135 expectation changed (review item): the menu button reads 居住区画と乗員 (was 乗員区画と乗員) */
 assert.doesNotMatch(app,/showHabitation|habitationView|data-habitation-view|'空き容積を透視'|'空き容積の表示を隠す'/);assert.match(app,/data-habitation-menu>居住区画と乗員</);
 assert.match(app,/view: \{coded: st\.coded, deferSurfaces: true, structureFirst: true, plates: st\.view === 'xray'\/\* 2026-12-24 #205 \*\/, wire: YardEngineClient\.mode === 'worker'/);/* 2026-12-25 #205 (user「透視で見える装甲は区画の装甲だけじゃなく船体の装甲も」): the X-ray asks for the hull's plates too; still nothing about free volume */
 const engine=read('js/engine.js');assert.doesNotMatch(engine,/view\.habitation|habitation: false/);assert.doesNotMatch(read('js/gfx.js'),/opt\.habitation&&/);
 // Asked for anyway, the renderer adds nothing to the interior. (#135 fixture: the split stays; the crew kind it set is gone.)
 const s=mk(),a=C.zoneSplit(s,1,0,150);assert.ok(a.ok);s.parts=[{id:1,k:'gen',c:[150,0,0],d:10}];s.nextId=2;C.computeStats(s);
 const plain=G.meshParts(s,{coded:false}),asked=G.meshParts(s,{coded:false,habitation:true});assert.equal(asked.g.interior.ni,plain.g.interior.ni);
});

test('the card reads in English',()=>{
 /* 2026-12-16 #135 expectation changed (review item): the strings are the deck card's (were the crew-zone card's) */
 const t=s=>run('KSI18n').t(s);
 assert.equal(t('居住区画と乗員'),'Quarters and Crew');assert.equal(t('甲板の居住区画（給電路を除く）'),'Quarters on the decks (less power conduits)');assert.equal(t('乗員の数（居住区画＋座席）'),'Crew capacity (quarters + seats)');
 assert.match(t('甲板に居住区画を割り当てる空きも座席もありません。部品を減らすか、船体を大きくしてください。'),/^No free deck floor for quarters/);
 assert.match(t('定員は、部品を動かす操作要員の数です。戦闘では、操作要員は各区画に散らばっています。兵員は、居住区画の残りと兵員室に乗ります。'),/^Complement is the operators/);
 assert.equal(t('区画化しない設計の乗員は座席に乗ります。'),'In a design without decks, the crew sit in its seats.');/* wording changed 2026-12-22 (user「区画割は小型機かどうかで決めるのではなく区画ありか無しで選べるというだけで小型機専用の設計モードではないはず」) */
});
