// 艦隊戦の準備, made again (docs/battle-prep-2026-12-30.md): four pages, one start button, and the craft and ground forces of a ship chosen by the unit, never by a number typed in.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), {run} = require('./helpers/trial-page.cjs')(root), J = s => JSON.parse(run(`JSON.stringify(${s})`)), app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
run(`voy.store[CADRE_KEY] = {version: 1, list: []}; voyStoreSave = (k, o) => { voy.store[k] = o; return Promise.resolve(true); }; voyRenderSetup = () => {}; voyDraftSave = () => {}; voyEnsureExamples();`);
const fresh = (own = 'empire', foe = 'rebel') => { run(`voy.store[CADRE_KEY] = {version: 1, list: []}; voy.orbat = {version: 1, factions: {}}; voy.draft = null; voy.msn = null; voy.setup = voySetupFix({own: '${own}', foe: '${foe}', foeMode: 'match', scale: 'small', region: 'kuat', tab: 'load', sel: {}, editing: null, seed: 5}); Object.assign(vpr, {cond: 'base', kind: 'air', view: 'main', ship: null, slot: 0, fac: null, mark: null}); 1`); };
const ship = `voyFindShip(vpr.ship).sh`, load = () => run('voyLoadHTML(voy.setup)'), said = f => run(`voy.setup.tab; ${f}`);
// A fleet with a carrier known by its key, so that what goes aboard can be counted.
const withShip = (key, own = 'empire') => { fresh(own); run(`voy.setup.ownOb = {ctgs: [], next: 1}; globalThis.t0 = voyCadreJoin(voy.setup, 0, {id: 'x', kind: 'tg', faction: '${own}', name: '群', body: {formation: 'abreast', role: 'line', ships: [0, 1].map(() => ({src: '${key}', key: '${key}', air: [], ground: [], carried: []}))}}); vpr.ship = t0.ships[0].id; 1`); };

test('the pages: nothing on any of them asks for a number of craft, men or vehicles', () => {
 fresh(); const pages = [said('voySortieHTML(voy.setup)'), said('voyOrbatHTML(voy.setup, voyEdOb(voy.setup))'), load(), ...['base', 'win', 'place', 'save'].map(c => run(`vpr.cond = '${c}'; voyCondHTML(voy.setup)`)), run('voySidesHTML(voy.setup)')];
 for (const [i, h] of pages.entries()) { assert.doesNotMatch(h, /data-(sq|sqk|embark|veh|troops|reg)=/, 'page ' + i); const n = [...h.matchAll(/<input[^>]*type="number"[^>]*>/g)].map(m => m[0]); assert.ok(n.every(x => /data-voyset="(seed|cost|value)|data-voyseed|data-voycost|seed|cost/i.test(x)), 'page ' + i + ': ' + n.join(' ')); }
 for (const gone of ['voySquadronsHTML', 'voyOrbatSheet', 'voyCopySquad', 'voyPickEmbarkedDesign', 'voyVehicleSelect']) assert.ok(!app.includes(gone), gone);
 assert.deepEqual(J('VPR_TABS.map(t => t[0])'), ['sortie', 'load', 'cond', 'side']);
});

test('one start button, at the top right of every page, and the four pages always at hand below', () => {
 const a = app.indexOf('function voyRenderSetup()'), s = app.slice(a, app.indexOf('\n}', a)); assert.equal((s.match(/data-voy="start"/g) || []).length, 1); assert.ok(s.indexOf('vpr-hd') < s.indexOf('data-voy="start"') && s.indexOf('data-voy="start"') < s.indexOf('vpr-tabs'));
});

test('a wing of the 編成 menu goes aboard whole, comes off whole, and 取消 brings back what was there', () => {
 withShip('imperial'); run('vpr.kind = "air"; vprPress("add")'); assert.equal(run('vpr.view'), 'pick'); const pick = load(); assert.match(pick, /data-vpr="put:std:empire:air:mixed"/); assert.match(pick, /すべて入る|が入る/);
 run('vprPress("put:std:empire:air:mixed")'); assert.equal(run('vpr.view'), 'main'); assert.equal(J(`${ship}.cadres.length`), 1);
 const craft = q => q.map(x => [x.craft, x.n]); assert.deepEqual(craft(J(`${ship}.air`)), craft(J(`voyCadreGet('std:empire:air:mixed').body`))); assert.match(load(), /data-vpr="cancel"/);
 run('vprPress("at:1")'); assert.match(load(), /data-vpr="off"/); run('vprPress("off")'); assert.equal(J(`${ship}.air.length`), 0);
 run('vprPress("add"); vprPress("put:std:empire:air:mixed"); vprPress("keep")'); assert.equal(run('vpr.mark'), null); run('vprPress("at:1"); vprPress("off"); vprPress("cancel")'); assert.deepEqual(craft(J(`${ship}.air`)), craft(J(`voyCadreGet('std:empire:air:mixed').body`)), '取消 goes back to the last 決定');
});

test('a unit put in another\'s place takes it, and another ship keeps its own', () => {
 withShip('imperial'); const other = J('t0.ships[1].air'); const ids = J(`voyCadresOf('empire', 'air').map(u => u.id)`); assert.ok(ids.length >= 2);
 run(`vprPress('add'); vprPress('put:${ids[0]}'); vprPress('at:1'); vprPress('swap'); vprPress('put:${ids[1]}')`); assert.deepEqual(J(`${ship}.cadres.map(x => x.id)`), [ids[1]]); assert.deepEqual(J('t0.ships[1].air'), other);
});

test('too much aboard is said in words, and 入る分だけ載せる leaves what fits', () => {
 withShip('imperial'); for (let i = 0; i < 4; i++) run(`vprPress('add'); vprPress('put:std:empire:air:mixed')`);
 assert.match(load(), /機が入りません/); assert.match(load(), /data-vpr="cut"/); run('vprPress("cut")'); const l = J(`(({air}) => air)(vprLoadOf(${ship}))`); assert.equal(l.in, l.n); assert.ok(l.n > 0); assert.doesNotMatch(load(), /機が入りません/);
});

test('ground forces go the same way, and one press gives every ship of the class the same load', () => {
 withShip('imperial'); run('vprPress("kind:ground"); vprPress("add")'); const id = J(`voyCadresOf('empire', 'ground')[0].id`); run(`vprPress('put:${id}')`); assert.equal(run('vprTwins(' + ship + ').length'), 1); assert.match(load(), /同じ級の1隻も同じにする/);
 run('vprPress("same")'); assert.equal(run('vprTwins(' + ship + ').length'), 0); const men = i => J(`t0.ships[${i}].ground.map(r => R.regimentTotals(r).troops)`); assert.deepEqual(men(1), men(0)); assert.ok(men(0)[0] > 0);
 run('vprPress("cancel")'); assert.deepEqual([men(0), men(1)], [[], []], '取消 takes it off both');
});

test('the allowance of the fight is kept unless the player lifts it, and the lift is saved with the setup', () => {
 fresh(); const over = f => run(`voy.setup.free = ${f}; !!voyOver(voy.setup, {tonnage: Infinity, n: 1e6, ships: 1e6, total: 1e6, cost: Infinity})`); assert.equal(over(true), false);
 run('vprPress("free:1")'); assert.equal(run('voy.setup.free'), true); const sc = J('R.normalizeScenario(voyScenarioOf(voy.setup))'); assert.equal(sc.free, true); run('vprPress("free:0")'); assert.ok(!J('voyScenarioOf(voy.setup)').free);
 run('vprPress("scale:medium")'); assert.equal(run('voy.setup.scale'), run('VOY_SCALES.medium ? "medium" : "small"'));
});

test('the reason a battle cannot start is told beside the button that would start it', () => {
 fresh(); run('for (const t of voyObTgs(voySideOb(voy.setup, 0))) voy.setup.sel[t.id] = false; 1'); assert.ok(run('voyWhyNot(voy.setup)'), 'no ship goes out');
});

test('the weapon load of a squadron is chosen in the 編成 menu, where the wing is made', () => {
 const k = run(`Object.keys(R.CRAFT).find(k => R.CRAFT[k].example && R.CRAFT[k].stations?.length && voyLoadPresets(R.CRAFT[k]).length > 1)`); assert.ok(k); const h = run(`fmStoresHTML({craft: '${k}', n: 12})`); assert.match(h, /data-fmset="load"/); assert.match(h, /お任せ（/); assert.equal((h.match(/ selected/g) || []).length, 1); assert.match(run(`fmStoresHTML({craft: '${k}', n: 12, load: voyLoadPresets(R.CRAFT['${k}']).find(p => p.id === 'none').load})`), /value="none" selected/);
});

test('the formation editor fills the screen, starts from any formation and gives it to the task group it was opened from', () => {
 withShip('imperial'); run(`globalThis.fe = {hidden: true, innerHTML: ''}; globalThis.wasQ = document.querySelector; document.querySelector = q => q === '#voyFed' ? fe : q === '#voySide' || q === '#fedCanvas' ? null : wasQ.call(document, q); voyFedOpen({tg: t0.id}); 1`);
 try {
  assert.equal(run('fe.hidden'), false); const h = run('fe.innerHTML'); assert.match(h, /data-fed="apply"/); assert.match(h, /id="fedCanvas"/); assert.equal((h.match(/data-fed="base:/g) || []).length, J('Object.keys(R.FORMATIONS).length')); assert.doesNotMatch(h, /data-fedf=/, 'no fields until a place is chosen');
  run(`voyFedAction('base:wedge'); fed.sel = new Set([0]); voyFedRender()`); assert.match(run('fe.innerHTML'), /data-fedf="role"/); run(`voyFedAction('apply')`); assert.match(run('t0.formation'), /^tpl:/);
 } finally { run('voyFedClose(); document.querySelector = wasQ; 1'); }
 assert.doesNotMatch(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /voy-side voy-fed/);
});

test('every word of the pages has its English', () => {
 fresh(); const jp = /[぀-ヿ㐀-鿿]/, miss = new Set(), v2 = require('node:vm');
 const c = v2.createContext({console, navigator: {language: 'en'}, localStorage: {getItem() { return null; }}}); for (const f of ['js/lang-en.js', 'js/i18n.js']) v2.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c); const t = s => c.KSI18n.t(s);
 const look = h => { h = h.replace(/[\d.,]+[億万] cr/g, '1 cr').replace(/<(svg|option)\b[\s\S]*?<\/\1>/g, '').replace(/<(\w+)[^>]*translate="no"[^>]*>[^<]*<\/\1>/g, ''); for (const x of [...h.split(/<[^>]*>/), ...[...h.matchAll(/(?:title|aria-label|placeholder)="([^"]*)"/g)].map(m => m[1])]) { const s = x.trim(); if (jp.test(s) && jp.test(t(s))) miss.add(s + ' => ' + t(s)); } };
 for (const f of ['voySortieHTML(voy.setup)', 'voyOrbatHTML(voy.setup, voyEdOb(voy.setup))', 'voyLoadHTML(voy.setup)', 'voySidesHTML(voy.setup)', 'voySideChips("side")', ...['base', 'win', 'place', 'save'].map(k => `(vpr.cond = '${k}', voyCondHTML(voy.setup))`), 'VPR_TABS.map(x => "<i>" + x[1] + "</i>").join("")', 'Object.values(VPR_TITLE).map(x => "<i>" + x + "</i>").join("")']) look(run(f));
 look(run(`voy.setup.siege = R.normalizeSiege({attacker: 0, fort: 2, shield: true}); vpr.cond = 'base'; voyCondHTML(voy.setup)`)); look(run(`voy.setup.siege = R.normalizeSiege({attacker: 1, base: R.BELT.design}); voyCondHTML(voy.setup)`)); look(run(`voy.setup.siege = null; voy.setup.rocks = {where: 'belt', density: 'sparse'}; voyCondHTML(voy.setup)`));
 withShip('imperial'); run('vprPress("add")'); look(load()); for (let i = 0; i < 3; i++) run(`vprPress('add'); vprPress('put:std:empire:air:mixed')`); look(load()); run('vprPress("at:1")'); look(load()); run('vprPress("kind:ground"); vprPress("add")'); look(load()); run('vprPress("kind:ship")'); look(load()); look(run(`voyOrbatHTML(voy.setup, voyEdOb(voy.setup))`));
 const {tg, ctg} = J(`(ob => ({tg: ob.ctgs[0].tgs[0].id, ctg: ob.ctgs[0].id}))(voyEdOb(voy.setup))`); for (const k of ['tg:' + tg, 'ctg:' + ctg]) look(run(`obq.set = '${k}'; voyOrbatHTML(voy.setup, voyEdOb(voy.setup))`)); run('obq.set = null; vpr.lib = true'); run(`globalThis.fe = {}; globalThis.wasQ = document.querySelector; document.querySelector = q => q === '#voyFed' ? fe : q === '#voySide' || q === '#fedCanvas' ? null : wasQ.call(document, q); voyFedOpen({tg: '${tg}'}); 1`); for (const n of ['', 'fed.sel = new Set([0]);', 'fed.sel = new Set([0, 1]); fed.json = true;']) look(run(`${n} voyFedRender(); fe.innerHTML`).replace(/<textarea[\s\S]*?<\/textarea>/g, '')); run('voyFedClose(); document.querySelector = wasQ; 1'); look(run(`voyOrbatHTML(voy.setup, voyEdOb(voy.setup))`)); look(run(`fmStoresHTML({craft: Object.keys(R.CRAFT).find(k => R.CRAFT[k].example && R.CRAFT[k].stations?.length), n: 12})`));
 assert.deepEqual([...miss], []);
});
