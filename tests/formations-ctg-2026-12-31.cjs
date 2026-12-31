// The combined task group of 編成, made of task groups, and the ships' list that scrolls by itself: docs/formations-ctg-2026-12-31.md
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), {run} = require('./helpers/trial-page.cjs')(root), J = s => JSON.parse(run(`JSON.stringify(${s})`));
run(`voy.store[CADRE_KEY] = {version: 1, list: []}; voyStoreSave = (k, o) => { voy.store[k] = o; return Promise.resolve(true); }; voyEnsureExamples(); globalThis.els = {voyUnits: {querySelectorAll: () => [], querySelector: () => null, set innerHTML(v) { globalThis.lastHTML = v; }}, voySheet: {hidden: true, set innerHTML(v) { globalThis.sheetHTML = v; }}}; globalThis.qs = document.querySelector; document.querySelector = q => q === '#voyUnits' ? els.voyUnits : q === '#voySheet' ? els.voySheet : qs.call(document, q);`);
const NAVIES = ['empire', 'republic', 'cis', 'rebel'];
const fresh = () => run(`voy.store[CADRE_KEY] = {version: 1, list: []}; voy.orbat = {version: 1, factions: {}}; voy.draft = null; voy.msn = null; vfm.edit = null; voy.setup = voySetupFix({own: 'empire', foe: 'rebel', foeMode: 'match', scale: 'small', region: 'kuat', tab: 'sortie', sel: {}, editing: null, sheetTab: 'air', seed: 5}); voy.setup.ownOb = {ctgs: [], next: 1}; 1`);
// two task groups of the player's own and a combined group of both and a standard one
const own = () => { fresh(); run(`for (const [id, name, of] of [['a1', '甲群', 'screen-1'], ['b1', '乙群', 'recon-1']]) voyCadreSave({...cadreCopyOf(voyCadreGet('std:empire:tg:' + of)), id, name}); voyCadreSave({id: 'c1', kind: 'ctg', name: '第1打撃部隊', faction: 'empire', body: {formation: 'wedge', tgs: ['a1', 'b1', 'std:empire:tg:line-1'].map(id => cadreTgOf(voyCadreGet(id)))}}); 1`); };
const ships = s => J(`${s}.tgs.map(t => t.ships.map(x => x.src))`);

test('every navy has combined groups from the start, of its own task groups', () => {
 for (const f of NAVIES) { const l = J(`voyStdCadres('${f}').filter(u => u.kind === 'ctg').map(u => ({id: u.id, name: u.name, tgs: u.body.tgs.map(t => [t.name, t.ships.length, t.cadre?.id || null])}))`);
  assert.ok(l.length >= 1, f); for (const u of l) { assert.ok(u.tgs.length > 1); assert.ok(u.tgs.some(t => t[2])); assert.ok(u.tgs.every(t => t[0] && t[1] > 0)); for (const [, , id] of u.tgs) if (id) assert.ok(run(`!!voyCadreGet('${id}')`), id); } }
});

test('kept and read again: the same groups, in their order, with their names, links and formation', () => {
 own(); const was = J(`voyCadreGet('c1')`); assert.deepEqual(was.body.tgs.map(t => t.name), ['甲群', '乙群', was.body.tgs[2].name]); assert.deepEqual(was.body.tgs.map(t => t.cadre.id), ['a1', 'b1', 'std:empire:tg:line-1']);
 run(`globalThis.text = JSON.stringify(voy.store[CADRE_KEY]); voy.store[CADRE_KEY] = JSON.parse(text); voy.store[CADRE_KEY].list = voyLibRead(CADRE_KEY).map(R.normalizeCadre).filter(Boolean); 1`);
 assert.deepEqual(J(`voyCadreGet('c1')`), was); assert.ok(!was.body.tgs.some(t => t.id || t.ships.some(s => s.id)), 'no ids of a fleet are kept');
 assert.equal(J(`R.normalizeCadre({id: 'x', kind: 'ctg', name: 'x', body: null}).body.tgs.length`), 0); assert.equal(J(`R.normalizeCadre({id: 'x', kind: 'ctg', name: 'x', body: {formation: 'nonsense', tgs: [null, {ships: []}, {ships: [{src: 'victory'}]}]}}).body`).tgs.length, 1);
 assert.equal(J(`R.normalizeCadre({id: 'x', kind: 'ctg', name: 'x', body: {tgs: Array.from({length: 30}, () => ({ships: [{src: 'victory'}]}))}}).body.tgs.length`), run('R.CADRE_TGS'));
});

test('one press puts the whole of it into the battle, and it is kept with the fleet', () => {
 own(); run(`voyCadreJoin(voy.setup, 0, voyCadreGet('a1')); globalThis.c = voyCadreJoin(voy.setup, 0, voyCadreGet('c1')); globalThis.t = voyCadreJoin(voy.setup, 0, voyCadreGet('b1')); 1`);
 assert.equal(J('voy.setup.ownOb.ctgs.length'), 2); assert.equal(J('c.name'), '第1打撃部隊'); assert.equal(J('c.formation'), 'wedge'); assert.deepEqual(ships('c'), ships(`voyCadreGet('c1').body`));
 const ids = J('voy.setup.ownOb.ctgs.flatMap(c => [c.id, ...c.tgs.flatMap(t => [t.id, ...t.ships.map(s => s.id)])])'), names = J('voyObShips(voy.setup.ownOb).map(s => s.name)'); assert.equal(new Set(ids).size, ids.length); assert.equal(new Set(names).size, names.length); assert.ok(names.every(Boolean));
 assert.ok(run('voy.setup.ownOb.ctgs[0].tgs.includes(t)'), 'a task group added later does not go into the combined one'); assert.deepEqual(J('c.tgs.map(t => t.cadre.id)'), ['a1', 'b1', 'std:empire:tg:line-1']);
 const back = J(`R.normalizeFleet(JSON.parse(JSON.stringify(voy.setup.ownOb)))`); assert.deepEqual(back.ctgs[1].cadre, J('c.cadre')); assert.equal(run('voyCadreSync()'), 0);
 run('globalThis.free = R.freeCadres(R.normalizeFleet(JSON.parse(JSON.stringify(voy.setup.ownOb)))); 1'); assert.ok(!JSON.stringify(J('free')).includes('"cadre"')); assert.deepEqual(ships('free.ctgs[1]'), ships('c'));
});

test('changed in 編成, it changes the battle that uses it; the groups and ships that stay keep their names', () => {
 own(); run(`globalThis.c = voyCadreJoin(voy.setup, 0, voyCadreGet('c1')); globalThis.w = R.cadreCopy(voyCadreGet('c1')); w.name = '第2打撃部隊'; w.body.formation = 'ring'; w.body.tgs = [w.body.tgs[1], w.body.tgs[0], cadreTgOf(voyCadreGet('std:empire:tg:line-2'))]; 1`);
 const a = J('c.tgs.slice(0, 2).map(t => [t.id, t.ships.map(s => [s.id, s.name])])'); assert.equal(run('voyCadreSave(w).n'), 1);
 assert.equal(J('c.name'), '第2打撃部隊'); assert.equal(J('c.formation'), 'ring'); assert.deepEqual(J('c.tgs.slice(0, 2).map(t => [t.id, t.ships.map(s => [s.id, s.name])])'), [a[1], a[0]]); assert.equal(J('c.tgs[2].cadre.id'), 'std:empire:tg:line-2');
});

test('a task group changed by itself changes in the combined groups that hold it, and in the battle; its own wings too', () => {
 own(); run(`globalThis.c = voyCadreJoin(voy.setup, 0, voyCadreGet('c1')); globalThis.w = R.cadreCopy(voyCadreGet('a1')); w.name = '丙群'; w.body.ships.push({src: 'victory', key: 'victory', air: [], ground: [], carried: []}); voyCadreSave(w); 1`);
 for (const s of [`voyCadreGet('c1').body`, 'c']) { assert.equal(J(`${s}.tgs[0].name`), '丙群', s); assert.equal(J(`${s}.tgs[0].ships.at(-1).src`), 'victory', s); } assert.ok(J('c.cadre && c.tgs[0].cadre')); assert.ok(J('c.tgs[0].ships.at(-1).name'));
 run(`voyCadreSave({...cadreCopyOf(voyCadreGet('std:empire:air:mixed')), id: 'w1', name: '第1航空団'}); w = R.cadreCopy(voyCadreGet('b1')); w.body.ships[0].air = []; R.putShipCadre(w.body.ships[0], voyCadreGet('w1')); voyCadreSave(w); w = R.cadreCopy(voyCadreGet('w1')); w.body = [{...w.body[0], n: 5}]; voyCadreSave(w); 1`);
 for (const s of [`voyCadreGet('b1').body`, `voyCadreGet('c1').body.tgs[1]`, 'c.tgs[1]']) assert.equal(J(`${s}.ships[0].air.reduce((n, q) => n + q.n, 0)`), 5, s);
});

test('changed by hand in the battle, it stays as it was made there, and its untouched groups still follow', () => {
 own(); run(`globalThis.c = voyCadreJoin(voy.setup, 0, voyCadreGet('c1')); c.tgs[1].ships.pop(); globalThis.n1 = c.tgs[1].ships.length; globalThis.w = R.cadreCopy(voyCadreGet('a1')); w.body.ships.pop(); voyCadreSave(w); 1`);
 assert.equal(J('c.cadre || null'), null); assert.equal(J('c.tgs[1].ships.length'), J('n1')); assert.equal(J('c.tgs[1].cadre || null'), null); assert.equal(J('c.tgs[0].ships.length'), J(`voyCadreGet('a1').body.ships.length`));
});

test('a deleted one leaves its ships: a task group in the combined one, a combined one in the battle', () => {
 own(); run(`globalThis.c = voyCadreJoin(voy.setup, 0, voyCadreGet('c1')); 1`); const n = ships('c'); run(`voyCadreDrop('a1')`); assert.deepEqual(ships(`voyCadreGet('c1').body`), n); assert.equal(J(`voyCadreGet('c1').body.tgs[0].cadre || null`), null); assert.ok(J('c.cadre')); assert.deepEqual(ships('c'), n);
 run(`voyCadreDrop('c1')`); assert.equal(J('c.cadre || null'), null); assert.deepEqual(ships('c'), n);
});

test('the enemy takes one too, and no more ships than a side may have', () => {
 own(); run(`voyCadreJoin(voy.setup, 1, voyCadreGet('std:rebel:ctg:1')); 1`); assert.equal(J('voy.setup.foeMode'), 'manual'); assert.equal(J('voy.setup.foeOb.ctgs.at(-1).cadre.id'), 'std:rebel:ctg:1');
 let n = 0; while (run(`!!voyCadreJoin(voy.setup, 0, voyCadreGet('c1'))`)) assert.ok(++n < 40); assert.ok(J('voySortieShips(voy.setup).length') <= run('VOY_SHIP_CAP')); assert.ok(n > 1);
});

test('the screen: groups are added, moved, changed and taken out, and what is changed on the way is a task group like any other', async () => {
 own(); run(`vfm.kind = 'ctg'; vfm.fac = 'empire'; vfm.sel = {ctg: 'c1'}; voyUnitsRender()`); let h = run('lastHTML'); for (const x of ['kind:ctg', 'use', 'copy', 'del', 'edit', 'new']) assert.ok(h.includes(`data-fm="${x}"`), x); assert.ok(h.indexOf('kind:ctg') < h.indexOf('kind:tg'));
 const P = k => run(`voyUnitsPress(${JSON.stringify(k)})`); await P('edit'); h = run('lastHTML'); for (const k of ['grps', 'tgs']) assert.match(h, new RegExp(`fm-scroll" data-keep="${k}"`)); assert.ok(h.includes('gadd:a1') && h.includes('ctgform'));
 await P('gadd:b1'); assert.equal(J('vfm.edit.u.body.tgs.length'), 4); await P('grp:3'); await P('gup'); assert.equal(J('vfm.edit.u.body.tgs[2].cadre.id'), 'b1'); await P('gdel'); assert.equal(J('vfm.edit.u.body.tgs.length'), 3); await P('grp:0'); await P('gdup'); assert.equal(J('vfm.edit.u.body.tgs.length'), 4);
 // the player's own group: changed itself, so in both places
 await P('gedit'); assert.equal(J('vfm.edit.u.id'), 'a1'); run('vfm.edit.u.body.ships.pop(); 1'); const left = J('vfm.edit.u.body.ships.length'); await P('save'); assert.equal(J('vfm.edit.u.id'), 'c1'); assert.equal(J('vfm.kind'), 'ctg'); assert.deepEqual(J('vfm.edit.u.body.tgs.slice(0, 2).map(t => t.ships.length)'), [left, left]);
 // a standard one: a copy, in its place
 await P('grp:3'); assert.equal(J('vfm.edit.u.body.tgs[3].cadre.id'), 'std:empire:tg:line-1'); await P('gedit'); assert.ok(!J('vfm.edit.u.id').startsWith('std:')); await P('save'); assert.equal(J('vfm.edit.u.body.tgs[3].cadre.id'), J(`voyCadreList()[0].id`));
 // a new one, given up and made
 await P('gnew'); await P('back'); assert.equal(J('vfm.edit.u.body.tgs.length'), 4); await P('gnew'); run(`vfm.edit.u.body.ships.push({src: 'victory', key: 'victory', air: [], ground: [], carried: []}); 1`); await P('save'); assert.equal(J('vfm.edit.u.body.tgs.length'), 5);
 await P('back'); assert.ok(J('vfm.edit.sure'), 'asks before it is thrown away'); await P('save'); assert.equal(J('vfm.edit'), null); assert.equal(J(`voyCadreGet('c1').body.tgs.length`), 5);
 run(`voyUnitsEdit(cadreNew('ctg', 'empire'))`); await P('save'); assert.ok(J('!!vfm.edit'), 'an empty one is not kept'); run('vfm.edit = null');
});

test('in the battle: listed first in 編成を足す, shown under its name, opened and taken out whole', async () => {
 own(); run(`fmJoinSheet(0); globalThis.sh = sheetHTML; voyCadreJoin(voy.setup, 0, voyCadreGet('a1')); globalThis.c = voyCadreJoin(voy.setup, 0, voyCadreGet('c1')); 1`); const h = run('sh'); assert.ok(h.indexOf('join:c1') > 0 && h.indexOf('join:c1') < h.indexOf('join:a1'));
 const cards = () => run(`vqCards(voy.setup, 0, voySortieTgs(voy.setup))`); assert.ok(cards().includes(`openc:0:${J('c.id')}`)); assert.ok(cards().includes(`outc:0:${J('c.id')}`));
 run(`globalThis.keepRender = voyRenderSetup; voyRenderSetup = () => {}; 1`); try { await run(`voyJoinPress('outc:0:' + c.id)`); } finally { run('voyRenderSetup = keepRender; 1'); } assert.equal(J('voy.setup.ownOb.ctgs.length'), 1); assert.ok(!cards().includes('outc:'));
});

test('the fleet battle\'s editor: ships and fleet scroll each by itself, and the two ways to add stand below, always in view', () => {
 own(); run(`voyCadreJoin(voy.setup, 0, voyCadreGet('c1')); globalThis.own2 = null; 1`); const app = read('js/app.js'), css = read('js/design-ui.css'), q = app.slice(app.indexOf('function voyOrbQuickHTML'), app.indexOf('const OBQ_GEAR')); assert.match(q, /<div class="obq-side"><div class="obq-tgs" data-keep="obq-tgs">/); assert.match(q, /<\/div>\s*<div class="obq-ft"><button type="button" class="fm-b" data-voy="ctgadd">/);
 assert.ok(!run(`obq.more = false; vpr.lib = false; own2 = voySideOb(voy.setup, 0); voyOrbatHTML(voy.setup, own2)`).includes('obq-deal')); for (const x of ['data-obq="deal:', 'data-voy="auto"', 'data-vpr="lib"']) assert.ok(run(`obq.more = true; voyOrbatHTML(voy.setup, own2)`).includes(x), x); run('obq.more = false');
 assert.match(css, /\.obq-side\{display:flex;flex-direction:column/); assert.match(app, /obq\.tg = t\.id; obq\.ship = null; voyObChanged\(\); voyObShow\(t\)/, 'a new combined group is the one the ships go into');
});

test('the new words have English', () => {
 own(); const c = vm.createContext({navigator: {language: 'en-US'}, localStorage: {getItem: () => null, setItem() {}}, CustomEvent: class {}, dispatchEvent() {}}); for (const f of ['js/lang-en.js', 'js/i18n.js']) vm.runInContext(read(f), c);
 const words = new Set(), add = h => { for (const x of h.replace(/<svg.*?<\/svg>/gs, '').replace(/<(span|input)[^>]*(data-l10n-skip|translate="no")[^>]*>[^<]*(<\/span>)?/g, '').split(/<[^>]*>/)) { const t = x.trim(); if (/[ぁ-んァ-ヶ一-龠]/.test(t)) words.add(t.replace(/&amp;/g, '&')); } for (const m of h.matchAll(/aria-label="([^"]+)"/g)) if (!/pic/.test(m[1])) words.add(m[1]); };
 run(`voyCadreJoin(voy.setup, 0, voyCadreGet('c1')); 1`); add(run('vqCards(voy.setup, 0, voySortieTgs(voy.setup))')); run('fmJoinSheet(0)'); add(run('sheetHTML'));
 for (const f of NAVIES) { run(`vfm.edit = null; vfm.kind = 'ctg'; vfm.fac = '${f}'; vfm.use = false`); add(run('fmListHTML()')); run(`voyUnitsEdit(cadreCopyOf(voyStdCadres('${f}').find(u => u.kind === 'ctg'))); vfm.edit.grp = 1; voyUnitsRender()`); add(run('lastHTML')); } run('voyUnitsEdit(cadreNew("ctg", "empire"))'); add(run('lastHTML')); run('vfm.edit = null');
 for (const w of ['任務群を1つ以上入れてください', '合同任務群は8個任務群までです', '合同任務群は60隻までです', '第3合同任務群', '＋ 合同任務群を追加', '編成から足す', '1個任務群']) words.add(w);
 const bad = [...words].filter(w => /[ぁ-んァ-ヶ一-龠]/.test(c.KSI18n.t(w))); assert.deepEqual(bad, []);
});
