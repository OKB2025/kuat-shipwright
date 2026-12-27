'use strict';
/* 2026-12-27 (user「空中機動なので制空権の有無と防空網制圧や奇襲性そのものが確率になるのでは？」; docs/air-assault-2026-12-27.md): what an attack from the air hangs on (Ground.AIR): the fighters over the place, the anti-air
   positions that are left, and when it was noticed. How often it succeeds with each is in the document; here is what each of them does in the battle. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {G, R, X, I} = vm.runInContext('({G:Ground,R:Rts,X:Gfx,I:globalThis.KSI18n})', x), hyp = Math.hypot, SPOTS = {2: [17600, 3300], 5: [-6600, 27500]}, LANDS = {};
const landOf = kind => { const [u0, v0] = SPOTS[kind], got = LANDS[kind] ||= new Map(), sea = X.LAND.kinds[kind].sea > -5 ? 0 : -1e4;return {at(a, b) { const k = a * 1e4 + b;if (!got.has(k)) { const h = X.landAt(kind, u0 + a - 1500, v0 + b - 1000, 16), w = Math.max(sea, Math.abs(X.landAt.river) < 1.4 ? X.landAt.water : -1e4);got.set(k, [h, w > h ? w : null]); }return got.get(k); }}; };
const clash = (a, d, mission, air, seed = 15, kind = 2, more = {}) => G.createBattle(G.clashConfig(a, d, {seed, kind, land: landOf(kind), mission, air, ...more}));
const play = (b, see, end = 2000) => { G.start(b);while (!b.result && b.time < end) { G.step(b, 1);if (see?.(b)) break; }return b; }, flak = b => b.units.filter(u => u.key === 'flak' && u.n > 0), lost = b => b.sides[0].lift.craft.filter(c => c.lost != null).length;

test('only an attack that comes by air has the three, whoever leads it, and what is not chosen is as usual', () => {
 for (const m of Object.keys(G.MISSIONS)) { const b = clash('cis', 'empire', m, {});assert.equal(!!b.cond, G.byAir(G.MISSIONS[m]), m);if (b.cond) assert.deepEqual({...b.cond}, {...G.AIR.usual});else assert.equal(flak(b).length, 0); }
 for (const f of ['empire', 'cis', 'republic']) assert.equal(flak(clash(f, 'republic', 'assault', {flak: 'full'})).length, 3/* 2026-12-27 (6 before) of a division's battalion against aircraft, what falls to so many of its men (docs/dual-use-guns-2026-12-27.md) */, f);
 assert.deepEqual({...G.airOf({sky: 'nothing', flak: 'none', alert: 'toString'})}, {sky: G.AIR.usual.sky, post: 'division', flak: 'none', alert: G.AIR.usual.alert, beam: 'post'});assert.equal(clash('republic', 'cis', null, {}).cond, undefined);
});

test('the sky: with it lost, craft are shot down on their way and no aircraft strike', () => {
 let own = 0, gone = 0;for (const s of [15, 28, 41]) for (const [sky, add] of [['own', n => { own += n; }], ['lost', n => { gone += n; }]]) { const b = clash('republic', 'cis', 'assault', {sky, flak: 'none'}, s);if (sky === 'lost') assert.equal(b.sides[0].air.sorties, 0);play(b);add(lost(b)); }
 assert.ok(gone > 20 && gone > 1.5 * own/* 2026-12-27 (2 before): what stands on the ground fires at them too, whoever has the sky (docs/dual-use-guns-2026-12-27.md) */, `${gone} lost without the sky, ${own} with it`);
 const c = clash('republic', 'cis', 'assault', {sky: 'torn'}), d = clash('republic', 'cis', 'assault', {sky: 'own'});assert.equal(c.sides[0].air.sorties, Math.floor(d.sides[0].air.sorties / 2));
});

test('the anti-air positions are struck before the craft come down, and what is left of them costs craft', () => {
 const b = clash('republic', 'empire', 'assault', {flak: 'full', alert: 'seen'}), n = flak(b).length;let first = null, struck = 0;assert.equal(n, 3);
 play(b, b => { if (first == null && b.landers.length) first = b.time;if (first == null && b.airs.some(a => a.side === 0)) struck++;/* 2026-12-27 on their way: they may be shot down before they drop */return first != null; });
 assert.ok(struck >= 1, 'an air strike came first');assert.ok(first > 40 && first <= G.AIR.prep + 1, `the craft waited until ${first}`);assert.ok(b.log.some(l => /防空網の制圧を開始/.test(l.text)));
 const c = clash('republic', 'empire', 'assault', {flak: 'none'});c.units = c.units.filter(u => !(u.side === 1 && u.kind === 'veh'))/* 2026-12-27 nor vehicles with missiles, which the aircraft go for too (docs/dual-use-guns-2026-12-27.md) */;let at = null;play(c, c => { if (c.landers.length) at = c.time;return at != null; });assert.ok(at < 5, 'with none there they come at once');
 const alone = (flak, s) => { const b = clash('republic', 'empire', 'assault', {flak}, s);b.units = b.units.filter(u => !(u.side === 1 && u.kind === 'veh'));b.sides[0].air.sorties = 0;return lost(play(b)); };/* 2026-12-28 the positions by themselves, with no aircraft to strike them first: the guns of all the vehicles fire at the craft too and bring down about as many with the positions as without (over twelve seeds 154 and 150) */let some = 0, none = 0;for (const s of [15, 28, 41]) { some += alone('full', s);none += alone('none', s); }assert.ok(some > none + 2, `${some} craft lost to them, ${none} without`);
 // Without an aircraft to strike with nobody waits for one.
 const d = clash('republic', 'empire', 'assault', {sky: 'lost', flak: 'full'});let t = null;play(d, d => { if (d.landers.length) t = d.time;return t != null; });assert.ok(t < 5);
});

test('surprise: the later it is noticed the fewer are there and the longer they stay where they were', () => {
 const men = b => b.units.filter(u => u.side === 1 && u.kind !== 'fort').reduce((n, u) => n + u.n0, 0), of = {};for (const alert of ['caught', 'seen', 'ready']) of[alert] = men(clash('republic', 'cis', 'assault', {alert, flak: 'none'}));
 assert.ok(of.caught < of.seen && of.seen < of.ready, JSON.stringify(of));
 const leave = alert => { const b = clash('republic', 'cis', 'assault', {alert, flak: 'none'});const was = new Map(b.units.filter(u => u.side === 1).map(u => [u.id, [...u.pos]])), g = b.map.objectives[b.goal.obj].pos;let t = null;
  play(b, b => { if (b.units.some(u => u.side === 1 && was.has(u.id) && hyp(was.get(u.id)[0] - g[0], was.get(u.id)[1] - g[1]) > 450 && hyp(u.pos[0] - was.get(u.id)[0], u.pos[1] - was.get(u.id)[1]) > 60)) t = b.time;return t != null; }, 1200);return t ?? 1200; };
 const early = leave('ready'), mid = leave('seen'), late = leave('caught');assert.ok(early < mid && mid < late, `${early} < ${mid} < ${late}`);
});

test('the same seed is the same battle, every man is accounted for, and what is new reads in English and has its figure', () => {
 const one = () => JSON.stringify(G.summary(play(clash('republic', 'cis', 'behead', {sky: 'torn', flak: 'full', alert: 'ready'}))));assert.equal(one(), one());
 const ok = s => assert.doesNotMatch(I.english(String(s)), /[぀-ヿ㐀-鿿]/, String(s));for (const k of Object.keys(G.AIR.usual)) for (const q of Object.values(G.AIR[k])) ok(q.name);
 for (const s of ['制空権', '敵の防空網', '奇襲', '広域防空', '対空', '対地', '充填まで 12 秒', '充填済み']) ok(s);for (const f of ['none', 'full']) { const b = play(clash('republic', 'empire', 'assault', {flak: f, sky: f === 'full' ? 'torn' : 'own', beam: f === 'full' ? 'two' : 'one'}));for (const l of b.log) ok(l.text);for (const u of b.units) ok(u.name); }
 const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), note = /const GD_AIR = '([^']+)'/.exec(app);assert.ok(note);ok(note[1]);assert.ok(X.FIGURES[/flak: \['(\w+)'/.exec(app)[1]]);
});
