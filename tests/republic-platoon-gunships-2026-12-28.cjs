'use strict';
/* 2026-12-28 (user「共和国はむしろ一個分隊あたり一機のLAAT/iでもいいかも」「3個分隊なら1個小隊で」; docs/republic-platoon-gunships-2026-12-28.md): a platoon of 27 clones has a gunship of its own: it comes down in it, is taken up again by it, and what is lost with it is that platoon. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {G, X, I} = vm.runInContext('({G:Ground,X:Gfx,I:globalThis.KSI18n})', x), jp = /[぀-ヿ㐀-鿿]/, SPOTS = {2: [17600, 3300], 5: [-6600, 27500]}, LANDS = {};
const landOf = kind => { const [u0, v0] = SPOTS[kind], got = LANDS[kind] ||= new Map(), sea = X.LAND.kinds[kind].sea > -5 ? 0 : -1e4;return {at(p, q) { const k = p * 1e4 + q;if (!got.has(k)) { const h = X.landAt(kind, u0 + p - 1500, v0 + q - 1000, 16), w = Math.max(sea, Math.abs(X.landAt.river) < 1.4 ? X.landAt.water : -1e4);got.set(k, [h, w > h ? w : null]); }return got.get(k); }}; };
const clash = (d, mission, seed, kind = 2, more = {}) => G.createBattle(G.clashConfig('republic', d, {seed, kind, land: landOf(kind), mission, ...more}));
const own = b => b.units.filter(u => u.side === 0), men = b => own(b).filter(u => u.kind === 'inf'), heads = us => us.reduce((n, u) => n + u.n + u.pending, 0);
const loadsOf = b => { const m = new Map();for (const u of men(b)) if (u.load != null) m.set(u.load, [...(m.get(u.load) || []), u]);return [...m.values()]; };
const each = (b, L) => L.cargo.map(c => b.units.find(u => u.id === c.u)).filter(u => u?.kind === 'inf');

test('a company is four platoons of 27; a battle group is as strong as before and has eighteen gunships for its men', () => {
 for (const [k, all] of [['republic', 469], ['republicClones', 468]]) {
  const f = G.forcesFromRegiments([G.makeArmy('republic', k)], 'republic').filter(q => q.kind === 'inf');assert.equal(f.reduce((n, q) => n + q.troops, 0), all, k);assert.equal(G.birdsOf(k), 18, k);
  const c1 = f.filter(q => /第1空挺中隊/.test(q.name));assert.equal(c1.map(q => q.troops + q.name.split(' ').pop()).join(), '27第1小隊,27第2小隊,27第3小隊,27第4小隊');assert.equal(G.BIRD.men, 27);
 }
 for (const k of ['empire', 'empireArmy', 'empireEarly', 'cis']) assert.equal(G.birdsOf(k), 0, k);
});

test('in an attack each load has a craft to itself, nobody else is in it, and all the men of two battle groups come down in the first wave', () => {
 for (const armies of [null, ['republicClones', 'empireArmy']]) {
  const b = clash('empire', 'assault', 15, 2, armies ? {armies} : {}), L = loadsOf(b), craft = b.sides[0].lift.craft;assert.equal(craft.filter(c => c.ref === 'laat_i_gunship').length, 40);assert.equal(L.length, 36);
  assert.equal(new Set(L.map(us => us[0].bird)).size, 36, 'one craft to a load');for (const us of L) { assert.ok(heads(us) <= 27);assert.equal(new Set(us.map(u => u.bird)).size, 1);assert.equal(craft[us[0].bird].ref, 'laat_i_gunship'); }
  const all = heads(men(b));G.start(b);while (!b.landers.length && b.time < 300) G.step(b, 1);let down = 0;
  for (const q of b.landers) { const us = each(b, q);if (!us.length) continue;down += q.cargo.reduce((n, c) => n + c.m, 0);assert.equal(q.cargo.length, us.length, 'men and vehicles do not share it');for (const u of us) { assert.equal(u.bird, q.craft);assert.equal(u.load, us[0].load); } }
  assert.equal(down, all);
 }
});

test('a craft shot down takes one load with it and no more; whoever is left without one gets another', () => {
 let shot = 0, anew = 0;for (const [s, k] of [[15, 2], [16, 2], [18, 5]]) {
  const b = clash('empire', 'assault', s, k), all = heads(men(b)), had = new Map(), seen = new Set();G.start(b);
  while (!b.result && b.time < 900) { for (const u of men(b)) had.set(u.id, u.pending);G.step(b, 1);
   for (const q of b.landers) if (q.side === 0 && q.lost != null && !seen.has(q.id)) { seen.add(q.id);const us = each(b, q);if (!us.length) continue;shot++;assert.equal(new Set(us.map(u => u.load)).size, 1);assert.ok(us.reduce((n, u) => n + (had.get(u.id) || 0), 0) <= 27); }
   if (!b.result && b.time > 1) for (const u of men(b)) if (u.n + u.pending > 0 && u.landed === false && u.pending > 0 && !b.landers.some(q => q.cargo.some(c => c.u === u.id) || q.pick)) assert.ok(u.bird == null || b.sides[0].lift.craft[u.bird].lost == null || b.landers.some(q => q.craft === u.bird), `${u.name} at ${b.time}`); }
  anew += b.log.filter(l => /に代わりの/.test(l.text)).length;assert.equal(heads(men(b)) + b.sides[0].lost.troops, all, 'every man is accounted for');
  for (const us of loadsOf(b)) if (us.some(u => u.n + u.pending > 0) && us[0].bird != null) assert.ok(us.every(u => !(u.n + u.pending > 0) || u.bird === us[0].bird));
 }
 assert.ok(shot >= 3, `${shot} shot down`);assert.ok(anew >= 1, `${anew} assigned anew`);
});

test('in a sweep a platoon is taken up and set down again by its own gunship', () => {
 let hops = 0;for (const [s, k] of [[15, 2], [18, 2]]) {
  const b = clash('cis', 'sweep', s, k);G.start(b);const seen = new Set();
  while (!b.result && b.time < 2400) { G.step(b, 1);for (const q of b.landers) if (q.side === 0 && q.pick && !seen.has(q.id)) { seen.add(q.id);const us = q.pick.map(p => b.units.find(u => u.id === p.u)), inf = us.filter(u => u.kind === 'inf');if (!inf.length) continue;hops++;assert.equal(inf.length, us.length);for (const u of inf) { assert.equal(u.bird, q.craft, u.name);assert.equal(u.load, inf[0].load); } }
   for (const q of b.landers) if (q.side === 0 && !q.pick && b.time < q.t1) for (const u of each(b, q)) assert.equal(u.bird, q.craft); }
 }
 assert.ok(hops >= 5, `${hops} flights`);
});

test('with fewer gunships than platoons they fly by turns; a craft that would hold two is no platoon\'s own; without any the men go as ever', () => {
 const A = G.armiesOf('republic')[0];assert.equal(A, 'republic');
 const few = clash('empire', 'assault', 15, 2, {guard: .1, craft: [[vm.runInContext("Object.keys(Rts.CRAFT).find(k=>Rts.CRAFT[k].example==='laat_i_gunship')", x), 6], [vm.runInContext("Object.keys(Rts.CRAFT).find(k=>Rts.CRAFT[k].example==='laat_c_carrier')", x), 4]]}), n = new Map();
 for (const us of loadsOf(few)) n.set(us[0].bird, (n.get(us[0].bird) || 0) + 1);assert.deepEqual([...n.values()], Array(6).fill(6));G.start(few);const came = new Set();while (!few.result && few.time < 1500) { G.step(few, 1);for (const q of few.landers) if (q.side === 0) { const us = each(few, q);if (us.length) { came.add(us[0].load);assert.equal(new Set(us.map(u => u.load)).size, 1); } } }assert.ok(came.size > 6, `${came.size} loads`);
 const big = clash('empire', 'assault', 15, 2, {guard: .03, air: {flak: 'none'}, craft: [['sentinel', 12]]});assert.ok(men(big).length && men(big).every(u => u.bird == null));G.start(big);while (!big.result && big.time < 600 && !men(big).some(u => u.n > 0)) G.step(big, 1);assert.ok(men(big).some(u => u.n > 0));
});

test('what the screen says of it', () => {
 const b = clash('empire', 'assault', 15), u = men(b)[0], q = G.birdOf(b, u);assert.deepEqual([q.no, q.state, q.mates], [1, 'ready', 1]);G.start(b);const seen = new Set();while (!b.result && b.time < 900) { G.step(b, 1);for (const m of men(b)) { const s = G.birdOf(b, m);if (s) seen.add(s.state); } }
 for (const s of ['ready', 'fly', 'down', 'back']) assert.ok(seen.has(s), s);assert.equal(G.birdOf(b, b.units.find(m => m.side === 1)), null);
 for (const t of ['乗機 3番機（艦で待機）', '乗機 12番機（帰艦中）', '乗機 3番機（飛行中）', '乗機 3番機（着陸中）', '空から攻める時は、27名の小隊に専用のガンシップが1機ずつ付く（1個戦闘団で 18 機）', ...b.log.map(l => l.text), ...b.units.map(m => m.name)]) assert.doesNotMatch(I.t(t), jp, t + ' => ' + I.t(t));
 const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');assert.match(app, /乗機 \$\{q\.no\}番機/);assert.match(app, /GD\.birdsOf\(k\)/);
});
