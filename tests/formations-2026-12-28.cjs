// 編成: task groups, air wings and ground forces made on their own, and the fleet battle put together from them: docs/formations-sandbox-2026-12-28.md
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), {run} = require('./helpers/trial-page.cjs')(root), J = s => JSON.parse(run(`JSON.stringify(${s})`));
run(`voy.store[CADRE_KEY] = {version: 1, list: []}; voyStoreSave = (k, o) => { voy.store[k] = o; return Promise.resolve(true); }; voyEnsureExamples();`);
const NAVIES = ['empire', 'republic', 'cis', 'rebel'];
const fresh = () => run(`voy.store[CADRE_KEY] = {version: 1, list: []}; voy.orbat = {version: 1, factions: {}}; voy.draft = null; voy.msn = null; voy.setup = voySetupFix({own: 'empire', foe: 'rebel', foeMode: 'match', scale: 'small', region: 'kuat', tab: 'sortie', sel: {}, editing: null, sheetTab: 'air', seed: 5}); voy.setup.ownOb = {ctgs: [], next: 1}; 1`);

test('every navy has its own units from the start, made from the tables the fleets are made from', () => {
 for (const f of NAVIES) {
  const u = J(`voyStdCadres('${f}').map(u => ({id: u.id, kind: u.kind, name: u.name, std: u.std, n: (u.body.ships || u.body).length}))`);
  for (const k of ['tg', 'air', 'ground']) assert.ok(u.some(x => x.kind === k && x.n > 0), f + ' ' + k); assert.ok(u.every(x => x.std)); assert.equal(new Set(u.map(x => x.id)).size, u.length); assert.equal(new Set(u.map(x => x.kind + x.name)).size, u.length, 'no name twice');
  assert.ok(u.filter(x => x.kind === 'tg').every(x => x.n >= 2 && x.n <= 8), 'task groups of a fleet battle'/* 2026-12-29 (was 4 to 8): a task group is ships of one class for one job, no longer a small fleet; docs/task-groups-by-mission-2026-12-29.md */);
  for (const [k, n] of J(`GD.armiesOf('${f}').filter(k => GD.ARMIES[k].base === '${f}').map(k => [k, R.regimentTotals(GD.makeArmy('${f}', k))])`)) assert.deepEqual(J(`R.regimentTotals(voyCadreGet('std:${f}:ground:${k}').body[0])`), n, 'the army as the ground battle has it');
  assert.ok(J(`voyCadreGet('std:${f}:air:mixed').body.map(q => q.craft)`).every(k => J(`R.CRAFT_MIX['${f}']`).includes(k)));
 }
});

test('the standard units do not follow the player\'s own choices or designs', () => {
 const before = J(`voyStdCadres('empire').map(u => R.cadreSig(u.kind, u.body))`);
 run(`cadreStd.clear(); globalThis.keepDoc = voyDoctrineOf; voyDoctrineOf = k => k === 'imperial' ? {roles: ['escort']} : keepDoc(k); globalThis.keepStore = voyDoctrineStore; voyDoctrineStore = () => ({imperial: {roles: ['escort']}});`);
 try { assert.deepEqual(J(`voyStdCadres('empire').map(u => R.cadreSig(u.kind, u.body))`), before); } finally { run('voyDoctrineOf = keepDoc; voyDoctrineStore = keepStore; cadreStd.clear(); 1'); }
});

// (2026-12-29: the scouting group these two copied is three ships now; the screen is the group of four. The group of the wing below was a mixed one the Empire no longer has.)
// (2026-12-29: the scouting group copied below has three ships now; the screen is the group of four. The reconnaissance in force of the wing on its way was a mixed group the Empire no longer has.)
test('a unit changed later changes the fleet battle that uses it; the ships keep their names', () => {
 fresh(); run(`globalThis.u1 = voyCadreSave({...cadreCopyOf(voyCadreGet('std:empire:tg:screen-1')), id: 'u1', name: '第1打撃群'}).unit; globalThis.t1 = voyCadreJoin(voy.setup, 0, u1); 1`);
 const was = J('t1.ships.map(x => [x.id, x.name, x.src])'); assert.equal(was.length, 4); assert.equal(J('t1.name'), '第1打撃群'); assert.ok(was.every(x => x[1]));
 run(`globalThis.u2 = JSON.parse(JSON.stringify(u1)); u2.name = '第1打撃隊'; u2.body.formation = 'wedge'; u2.body.ships.push({src: 'victory', key: 'victory', air: [], ground: [], carried: []}); globalThis.n = voyCadreSave(u2).n; 1`);
 assert.equal(run('n'), 1); assert.equal(J('t1.ships.length'), 5); assert.equal(J('t1.name'), '第1打撃隊'); assert.equal(J('t1.formation'), 'wedge'); assert.deepEqual(J('t1.ships.slice(0, 4).map(x => [x.id, x.name, x.src])'), was); assert.ok(J('t1.ships[4].name') && J('t1.ships[4].id'));
 assert.equal(run('voyCadreSync()'), 0, 'nothing more to do');
});

test('a group changed by hand in the battle keeps what was done there; a deleted unit leaves its ships', () => {
 fresh(); run(`voyCadreSave({...cadreCopyOf(voyCadreGet('std:empire:tg:screen-1')), id: 'u1'}); globalThis.a = voyCadreJoin(voy.setup, 0, voyCadreGet('u1')); globalThis.b = voyCadreJoin(voy.setup, 0, voyCadreGet('u1')); a.ships.pop(); globalThis.w = JSON.parse(JSON.stringify(voyCadreGet('u1'))); w.body.ships.splice(0, 2); voyCadreSave(w); 1`);
 assert.equal(J('a.ships.length'), 3); assert.equal(J('a.cadre || null'), null); assert.equal(J('b.ships.length'), 2); assert.equal(J('b.cadre.id'), 'u1');
 run(`voyCadreDrop('u1')`); assert.equal(J('b.ships.length'), 2); assert.equal(J('b.cadre || null'), null); assert.equal(J('voyCadreList().length'), 0);
});

test('a wing aboard: how many fit is told, only those that fit can be taken, and a changed wing reaches ship, task group and battle', () => {
 fresh(); run(`voyCadreSave({...cadreCopyOf(voyCadreGet('std:empire:air:mixed')), id: 'w1', name: '第1航空団'}); globalThis.sh = {src: 'vindicator', key: 'vindicator', air: [], ground: [], carried: []}; 1`);
 const t = J(`voyCadreTry(sh, voyCadreGet('w1'))`); assert.equal(t.n, 72); assert.ok(t.in > 0 && t.in < 72, JSON.stringify(t));
 run(`R.putShipCadre(sh, voyCadreGet('w1')); 1`); const l = J(`(({air}) => air)(voyCadreLoad(sh))`); assert.deepEqual(l, {n: 72, in: t.in});
 run(`fmCut(sh, 'air')`); const c = J(`(({air}) => air)(voyCadreLoad(sh))`); assert.equal(c.n, c.in); assert.ok(c.n >= t.in - 1 && c.n <= t.in, JSON.stringify([c, t])); assert.equal(J('sh.cadres[0].cut'), true);
 run(`voyCadreSave({id: 'g1', kind: 'tg', name: '航空群', faction: 'empire', body: {formation: 'column', role: 'line', ships: [sh]}}); globalThis.t1 = voyCadreJoin(voy.setup, 0, voyCadreGet('g1')); globalThis.w = JSON.parse(JSON.stringify(voyCadreGet('w1'))); w.body = w.body.slice(0, 1).map(q => ({...q, n: 5})); voyCadreSave(w); 1`);
 assert.equal(J(`voyCadreGet('g1').body.ships[0].air.reduce((n, q) => n + q.n, 0)`), 5, 'the task group'); assert.equal(J('t1.ships[0].air.reduce((n, q) => n + q.n, 0)'), 5, 'the battle'); assert.equal(J('t1.ships[0].air[0].wingName'), '第1航空団');
});

test('two wings on one ship are two wings; taking one off leaves the other and what the ship had', () => {
 fresh(); run(`globalThis.sh = {src: 'procursator', key: 'procursator', air: [{craft: Object.keys(R.CRAFT).find(k => R.CRAFT[k].example === 'tie_sa'), n: 4, name: 'x', wingNo: 1, groupNo: 1}], ground: [], carried: []}; globalThis.L1 = R.putShipCadre(sh, voyCadreGet('std:empire:air:mixed')); globalThis.L2 = R.putShipCadre(sh, voyCadreGet('std:empire:air:cap')); 1`);
 assert.deepEqual(J(`[...new Set(sh.air.map(q => q.wingNo))]`), [1, 2, 3]); run(`R.dropShipCadre(sh, L1.slot, true)`); assert.equal(J('sh.air.reduce((n, q) => n + q.n, 0)'), 76); assert.equal(J('sh.cadres.length'), 1);
});

test('a ground force: men by the quarters, vehicles by the hangar, and only whole companies are left ashore', () => {
 run(`globalThis.sh = {src: 'gozanti', key: 'gozanti', air: [], ground: [], carried: []}; globalThis.gu = voyCadreGet('std:empire:ground:regiment'); globalThis.tr = voyCadreTry(sh, gu); R.putShipCadre(sh, gu); fmCut(sh, 'ground'); 1`);
 const t = J('tr'), l = J('voyCadreLoad(sh)'); assert.ok(t.in < t.n); assert.equal(l.men.n, l.men.in); assert.equal(l.veh.n, l.veh.in);
});

test('the enemy made by itself becomes one edited by hand, with what it had, and the allowance grows with the fleet', () => {
 fresh(); run(`voyCadreJoin(voy.setup, 0, voyCadreGet('std:empire:tg:line-2')); globalThis.n0 = voyFoeTgs(voy.setup).length; voyCadreJoin(voy.setup, 1, voyCadreGet('std:rebel:tg:line-1')); 1`);
 assert.equal(J('voy.setup.foeMode'), 'manual'); assert.equal(J('voyFoeTgs(voy.setup).length'), run('n0') + 1); assert.notEqual(J('voy.setup.scale'), 'small');
 const cap = J('VOY_SCALES[voy.setup.scale]'), t = J('voyShipsTotals(voySortieShips(voy.setup))'); assert.ok(t.people <= cap.people && t.supply <= cap.supply);
});

test('the links are saved with the fleets and the scenario; a file for somebody else and a mission have the content alone', () => {
 fresh(); run(`globalThis.t1 = voyCadreJoin(voy.setup, 0, voyCadreGet('std:empire:tg:screen-1')); 1`);
 assert.equal(J(`voyScenarioOf(voy.setup).sides[0].fleet.ctgs[0].tgs[0].cadre.id`), 'std:empire:tg:screen-1');
 const back = J(`(() => { const d = {version: 1, factions: {empire: voy.setup.ownOb}}; return voyRestoreEmbarked(JSON.parse(voyOrbatJSON(d))).factions.empire.ctgs[0].tgs[0].cadre; })()`); assert.equal(back.id, 'std:empire:tg:screen-1');
 assert.ok(!/"cadres?"|"u":/.test(run('voyScenarioExport(voy.setup)')));
 run(`globalThis.ob = JSON.parse(JSON.stringify(voy.setup.ownOb)); R.putShipCadre(ob.ctgs[0].tgs[0].ships[0], voyCadreGet('std:empire:air:cap')); R.freeCadres(ob); 1`); assert.ok(!/"cadres?"|"u":/.test(run('JSON.stringify(ob)')));
});

test('fleets saved before this read as they did', () => {
 const ob = J(`voyAutoOrbat('republic', 'small', R.rng(3))`), n = JSON.parse(run(`JSON.stringify(R.normalizeFleet(${JSON.stringify(ob)}))`)); assert.ok(!/"cadres?"/.test(JSON.stringify(n))); assert.equal(n.ctgs[0].tgs.length, ob.ctgs[0].tgs.length);
 fresh(); run(`voy.orbat.factions.republic = ${JSON.stringify(ob)}; globalThis.s0 = JSON.stringify(voy.orbat); voyCadreSync(); 1`); assert.ok(run('s0 === JSON.stringify(voy.orbat)'), 'untouched');
});

// (from the review of 2026-12-28)
test('writing a file, or leaving a unit out, takes nothing from the fleet that is there', async () => {
 fresh(); run(`voyCadreSave({id: 'g1', kind: 'tg', name: 'ひみつの名前', faction: 'empire', body: {formation: 'column', role: 'line', ships: [{src: 'imperial', key: 'imperial', air: [], ground: [], carried: []}]}}); globalThis.t1 = voyCadreJoin(voy.setup, 0, voyCadreGet('g1')); globalThis.sh = t1.ships[0]; R.putShipCadre(sh, voyCadreGet('std:empire:ground:empireArmy')); R.putShipCadre(sh, voyCadreGet('std:empire:air:cap')); 1`);
 const n = J('sh.cadres.length'); run('voyScenarioExport(voy.setup)'); assert.equal(J('sh.ground.every(r => r.u > 0)'), true); run('delete t1.cadre; voyCadreSync()'); assert.equal(J('sh.cadres.length'), n);
 run(`t1.cadre = {id: 'g1', name: 'ひみつの名前', from: 'a', sig: 'b'}; 1`); const body = run(`JSON.stringify(R.challengeOf({name: 'x', faction: 'empire', ai: voy.setup.ai[0], formations: [], fleet: voy.setup.ownOb, designs: [], game: {}}))`); assert.ok(!/"cadres?":|ひみつの名前".*"from"/.test(body)); assert.equal(J('sh.cadres.length'), n);
 // a ship named by the player is not thrown away with ×
 run(`t1.ships.length = 1; delete t1.cadre; globalThis.t2 = voyCadreJoin(voy.setup, 0, voyCadreGet('std:empire:tg:screen-1')); t2.ships[0].customName = true; t2.ships[0].name = '私の艦'; voyRenderSetup = () => {}; voyDraftSave = () => {}; 1`); await run(`voyJoinPress('out:0:' + t2.id)`);
 assert.equal(J(`voyObTgs(voy.setup.ownOb).some(t => t.id === t2.id)`), true); assert.equal(J('voy.setup.sel[t2.id]'), false);
});

test('at most 60 ships a side, and an enemy made by hand before is kept in the saved fleets', () => {
 fresh(); run(`globalThis.told = []; toast = x => told.push(x); voy.store[FLEETLIB_KEY] = {version: 1, list: []}; for (let i = 0; i < 20; i++) voyCadreJoin(voy.setup, 0, voyCadreGet('std:cis:tg:line-1')); 1`);
 assert.ok(J('voySortieShips(voy.setup).length') <= 60); assert.match(J('told[0]'), /60隻まで/);
 fresh(); run(`voy.setup.foeOb = voyAutoOrbat('rebel', 'small', R.rng(2)); globalThis.k = voyObShips(voy.setup.foeOb).length; globalThis.w = voyFoeTgs(voy.setup)[0].id; voyCadreJoin(voy.setup, 0, voyCadreGet('std:empire:tg:screen-1')); voyFoeByHand(voy.setup); 1`); assert.equal(J('voyLibRead(FLEETLIB_KEY).length'), 1); assert.equal(J('voyLibRead(FLEETLIB_KEY)[0].n'), J('k')); assert.equal(J('voy.setup.foeMode'), 'manual');
});

test('a wing on its way to another ship stays where it was until that ship is chosen', async () => {
 fresh(); run(`voyUnitsRender = () => {}; vfm.kind = 'tg'; vfm.fac = 'empire'; voyUnitsEdit(cadreCopyOf(voyCadreGet('std:empire:tg:line-2'))); 1`); const press = k => run(`voyUnitsPress(${JSON.stringify(k)})`), n = i => J(`vfm.edit.u.body.ships[${i}].air.reduce((n, q) => n + q.n, 0)`);
 await press('ship:1'); const a = n(1), b = n(0); await press('load:std:empire:air:mixed'); assert.equal(n(1), a + 72); await press('move:air'); assert.equal(n(1), a + 72); await press('putx'); assert.equal(n(1), a + 72); assert.equal(J('vfm.edit.ship'), 1);
 await press('move:air'); await press('ship:0'); assert.equal(n(1), a); assert.equal(n(0), b + 72); run('vfm.edit = null; 1');
});

test('what fits is counted again only when the ship is known', () => {
 fresh(); run(`voyCadreSave({...cadreCopyOf(voyCadreGet('std:empire:air:mixed')), id: 'w1'}); globalThis.sh = {src: 'save:nowhere', key: 'save:nowhere', air: [], ground: [], carried: []}; R.putShipCadre(sh, voyCadreGet('w1'), {cut: true, fit: (x, k, r) => r.slice(0, 2)}); globalThis.w = R.cadreCopy(voyCadreGet('w1')); w.body.pop(); voyCadreSave(w); R.syncShipCadres([sh], voyCadreGet, voyCadreFit); 1`); assert.equal(J('sh.air.length'), 2); assert.equal(J('sh.cadres.length'), 1);
});

test('every ship, craft and vehicle of the four navies has a short name in English', () => {
 for (const f of NAVIES) {
  for (const n of J(`[...voyStockDesigns().filter(d => voyServes(d, '${f}')).map(d => cadreShipName(d)), ...Object.entries(R.CRAFT).filter(([, c]) => c.example && c.faction === '${f}').map(([k]) => cadreCraftName({craft: k})), ...Object.keys(R.VEHICLES).filter(k => R.vehicleServes(k, '${f}')).map(cadreVehName)]`).map(x => x.replace(/<[^>]*>/g, ''))) { assert.doesNotMatch(n, /[\u3040-\u30ff\u3400-\u9fff]|class/, n); assert.ok(n.length <= 24, 'short enough to stand whole: ' + n);/* 2026-12-30 (user「英語で揃えて」) was katakana of 15 letters or fewer; a letter of the alphabet is about half as wide */ }
 }
});

test('the screens draw for every kind and navy, and a press does what it says', async () => {
 fresh(); run(`globalThis.lastHTML = ''; voyUnitsRender = () => { lastHTML = vfm.edit ? ({tg: fmTgHTML, air: fmAirHTML, ground: fmGroundHTML})[vfm.edit.u.kind](vfm.edit) : fmListHTML(); }; 1`);
 for (const f of NAVIES) for (const k of ['tg', 'air', 'ground']) { run(`vfm.kind = '${k}'; vfm.fac = '${f}'; vfm.edit = null; voyUnitsRender()`); assert.match(run('lastHTML'), /写して改造/); assert.doesNotMatch(run('lastHTML'), /undefined|NaN/); assert.doesNotMatch(run('lastHTML'), /data-fm="(edit|del)"/, 'a standard unit is not changed'); }
 const press = k => run(`voyUnitsPress(${JSON.stringify(k)})`); await press('kind:air'); await press('fac:empire'); await press('pick:std:empire:air:mixed'); await press('copy'); await press('sq:2'); await press('n:-'); await press('save');
 assert.equal(J('voyCadreList().length'), 1); assert.equal(J('voyCadreList()[0].body[2].n'), 11); assert.equal(J(`voyCadreGet('std:empire:air:mixed').body[2].n`), 12);
 await press('edit'); await press('sqdel'); await press('back'); assert.ok(run('!!vfm.edit'), 'asked before it is thrown away'); await press('back'); assert.ok(run('!vfm.edit')); assert.equal(J('voyCadreList()[0].body.length'), 6);
 await press('kind:tg'); await press('pick:std:empire:tg:line-2'); await press('copy'); await press('ship:1'); await press('load:' + J('voyCadreList()[0].id')); assert.match(run('lastHTML'), /機が入りません/); await press('cut:air'); assert.doesNotMatch(run('lastHTML'), /機が入りません/); await press('save'); assert.equal(J('voyCadreList().length'), 2);
 await press('kind:ground'); await press('new'); await press('men:+'); await press('veh:atst:+'); await press('coadd'); await press('save'); const g = J(`voyCadreList().find(u => u.kind === 'ground').body[0].battalions[0].companies`); assert.equal(g.length, 2); assert.equal(g[1].vehicles.atst, 1); assert.equal(g[1].troops, 153);
});

test('the menu: 編成 and 艦隊戦 side by side in the sandbox', () => {
 const html = read('index.html'), g = html.slice(html.indexOf('data-tgroup="sandbox"'), html.indexOf('data-tgroup="learn"')); assert.ok(g.includes('data-title="units"') && g.includes('data-title="sortie"')); assert.ok(html.includes('data-title-mode="sandbox"')); assert.ok(html.includes('id="voyUnits"')); assert.match(html, /contains\('form-up'\)/);
});

test('the new words have English', () => {
 const c = vm.createContext({navigator: {language: 'en-US'}, localStorage: {getItem: () => null, setItem() {}}, CustomEvent: class {}, dispatchEvent() {}}); for (const f of ['js/lang-en.js', 'js/i18n.js']) vm.runInContext(read(f), c);
 const words = new Set(); run(`vfm.edit = null; 1`); const add = h => { for (const x of h.replace(/<svg.*?<\/svg>/gs, '').replace(/<(span|input)[^>]*data-l10n-skip[^>]*>[^<]*(<\/span>)?/g, '').split(/<[^>]*>/)) { const t = x.trim(); if (/[ぁ-んァ-ヶ一-龠]/.test(t)) words.add(t.replace(/&amp;/g, '&')); } };
 for (const f of NAVIES) for (const k of ['tg', 'air', 'ground']) { run(`vfm.kind = '${k}'; vfm.fac = '${f}'; vfm.use = false`); add(run('fmListHTML()')); run(`voyUnitsEdit(cadreCopyOf(voyStdCadres('${f}').find(u => u.kind === '${k}')))`); add(run('lastHTML')); if (k === 'tg') { run('vfm.edit.ship = 1; vfm.edit.panel = "air"; voyUnitsRender()'); add(run('lastHTML')); run('vfm.edit.panel = "ground"; voyUnitsRender()'); add(run('lastHTML')); run(`vfm.edit.put = 'std:${f}:air:mixed'; voyUnitsRender()`); add(run('lastHTML')); } run('vfm.edit = null'); }
 for (const w of ['サンドボックス', '任務群、航空隊、地上部隊を作る', '編成を組み合わせて戦う', '編成を足す', '編成から足す', '自動の敵に戻す', '自軍の任務群がありません', '敵の任務群がありません', '本当に消す', 'どの任務群の艦に載せますか', '自軍に編成を足す', '敵に編成を足す', '外してある任務群', '標準（写しを作って載せます）']) words.add(w);
 const bad = [...words].filter(w => /[ぁ-んァ-ヶ一-龠]/.test(c.KSI18n.t(w))); assert.deepEqual(bad, []);
});
