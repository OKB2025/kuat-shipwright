'use strict';
// 2026-12-31 (user 「ガンシップはもう少し大事に使う感じに。撃墜されたらその部隊の移動力自体が減る」; docs/gunships-care-2026-12-31.md) Gunships that stay stand by their troops and go out from there, keep away from the guns they know of, go home when hit; a platoon flies in its own and goes on foot when it is lost.
const {test} = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), {run} = require('./helpers/trial-page.cjs')(root);
run('voyEnsureExamples()');const G = run('Ground'), hyp = Math.hypot, FLAT = {free: true, at: () => [0, null]}, dist = (p, q) => hyp(p[0] - q[0], p[1] - q[1]);
const clash = (a, d, o = {}) => { const b = G.createBattle(G.clashConfig(a, d, {seed: 4, kind: 6, land: FLAT, mission: 'assault', ...o}));for (const s of b.sides) s.ai = true;G.start(b);return b; };
const men = b => b.units.filter(u => u.side === 0 && u.kind === 'inf' && u.flies);

const b = clash('republic', 'empire'), S = {stood: 0, flown: 0, near: [], leaps: new Map(), own: true, foot: true};
for (let i = 0; i < 620 && !b.result; i++) {
 G.step(b, 1);const T = b.time, mine = b.units.filter(u => u.side === 0 && u.n > 0 && u.landed);
 if (T % 10 === 0) for (const L of b.landers) if (L.watch && L.lost == null && T > L.watch.t + 30) { const p = G.craftWay(L, T, () => 0);if (p.z < 1) { S.stood++;S.near.push(Math.min(...mine.map(u => dist(u.pos, [p.x, p.y])))); }else S.flown++; }
 for (const u of men(b)) { if (u.leap && u.lift) S.leaps.set(u.id, {bird: u.bird, d: dist(u.pos, b.map.objectives[b.goal.obj].pos)});if (u.lift) { const L = b.landers.find(l => l.id === u.lift);if (L && L.craft !== u.bird) S.own = false; }if (u.afoot && u.lift) S.foot = false; }
}
test('between two runs they stand on the ground by the troops', () => { assert.ok(S.stood > S.flown * .7, `${S.stood} ${S.flown}`);S.near.sort((p, q) => p - q);assert.ok(S.near[S.near.length >> 1] < 400, String(S.near[S.near.length >> 1])); });
test('platoons fly on in their own craft, and only in that', () => { assert.ok(S.leaps.size >= 6, String(S.leaps.size));assert.ok(S.own);assert.ok(S.foot);const l = [...S.leaps].map(([id, q]) => [b.units.find(u => u.id === id), q]).filter(([u]) => u && u.n > 0 && !u.lift && !(u.pending > 0));assert.ok(l.filter(([u, q]) => dist(u.pos, b.map.objectives[b.goal.obj].pos) < q.d - 200).length >= l.length * .7, 'nearer than before'); });

test('who has lost his goes on foot, until a craft is left without an owner', () => {
 const c = clash('republic', 'empire');while (men(c).filter(u => u.landed && !(u.pending > 0) && !u.lift).length < 12 && c.time < 420) G.step(c, 1);const sd = c.sides[0], all = sd.lift.craft, l = men(c).filter(u => u.landed && !(u.pending > 0) && !u.lift && u.bird != null), u = l[0], v = l.find(q => q.bird !== u.bird);
 assert.ok(u && v);const own = u.bird;all[own].lost = c.time;c.landers = c.landers.filter(L => L.craft !== own);G.step(c, 1);assert.equal(u.bird, null);assert.ok(u.afoot);assert.equal(G.birdOf(c, u), null);assert.ok(c.log.some(q => q.text.includes('乗機を失い、徒歩で進む')));
 for (let i = 0; i < 60; i++) { G.step(c, 1);if (!(u.n > 0)) break;assert.ok(!u.lift, 'nobody else\'s takes it'); }
 for (const q of c.units) if (q.side === 0 && q.bird === v.bird && q !== u) { q.n = 0;q.pending = 0; }if (all[v.bird].lost == null) { G.step(c, 1);assert.ok(men(c).some(q => q.bird === v.bird && !q.afoot), 'the one without an owner has been given to somebody'); }
});
test('one that is hit goes home', () => {
 const c = clash('republic', 'empire');let L = null;while (!(L = c.landers.find(l => l.watch && l.lost == null)) && c.time < 420) G.step(c, 1);L.hurt = .5;G.step(c, 1);assert.ok(!L.watch && L.t4 < c.time + 200);assert.ok(c.sides[0].lift.craft[L.craft].back > c.time + 240, 'it is mended first');assert.ok(c.log.some(q => q.text.includes('艦へ下がる')));
});
test('the danger of a place is that of the guns they know of, and is less behind a hill', () => {
 const c = clash('republic', 'empire'), sd = c.sides[0], D = [18, 19, 6], e = c.units.find(u => u.side === 1 && /_aa$/.test(u.key || '')) || c.units.find(u => u.side === 1 && u.kind === 'flak');assert.ok(e);sd.vis.clear();sd.seen.clear();const at = [e.pos[0] + 700, e.pos[1]];
 const none = G.dread(c, sd, D, ...at, 40);sd.vis.add(e.id);sd.seen.set(e.id, {t: c.time + 5, pos: [...e.pos]});c.time += 5;const seen = G.dread(c, sd, D, ...at, 40), far = G.dread(c, sd, D, e.pos[0] + 6000, e.pos[1], 40);assert.ok(seen > none, `${seen} ${none}`);assert.ok(far < seen);
});
test('the words on the screen are there in English', () => {
 const x = vm.createContext({console, navigator: {language: 'en'}});for (const f of ['js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});const I = vm.runInContext('globalThis.KSI18n', x), jp = /[぀-ヿ㐀-鿿]/;for (const t of ['乗機なし・徒歩', '乗機 3番機（上空で援護中）', '乗機 3番機（近くで待機）', ...b.log.map(l => l.text)]) assert.doesNotMatch(I.t(t), jp, t + ' => ' + I.t(t));assert.match(fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), /乗機なし・徒歩/);
});
