'use strict';
// 2026-12-27 (user「むしろ大隊砲や連隊砲、師団砲、軍団砲、航空攻撃、艦砲射撃で全縦深同時打撃できるように」; docs/ground-deep-fires-2026-12-27.md) The guns behind a battalion of the Empire's: the regiment's, the division's and the corps's open together with its own guns, the aircraft and the ships, each at its own part of the enemy's depth.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const context = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(read(f), context, {filename: f});
const {R, G, F} = vm.runInContext('({R:Rts,G:Ground,F:YardFleetData})', context), plain = v => JSON.parse(JSON.stringify(v)), FLAT = {at: () => [0, null]};
const clash = (a, d, o = {}) => { const b = G.createBattle(G.clashConfig(a, d, {seed: 4, kind: 6, land: FLAT, mission: 'front', ...o}));G.start(b);return b; };
const watch = (b, s) => { const seen = new Set();for (let i = 0; i < s && !b.result; i++) { G.step(b, 1);for (const q of b.shells || []) seen.add(q); }return [...seen]; };

test('the howitzer on the long-barrelled Broadsword is a design like any other, and four of them are in the battalion', () => {
 const g = F.blueprints.broadsword_mavr_howitzer.ground, gun = g.guns[0];assert.equal(gun.name, '重砲');assert.ok(gun.lob[1] < 1100 && gun.lob[0] > 2e4/* 2026-12-30 22 km through the air, 50 km without it (docs/railgun-reach-2026-12-30.md) */, String(gun.lob));assert.deepEqual(plain(g.dims), plain(F.blueprints.broadsword_mavr_rail.ground.dims), 'the same vehicle');
 const row = G.makeArmy('empire', 'empireArmy').battalions.flatMap(b => b.companies).find(c => c.name === '火力・支援中隊');assert.deepEqual(plain(row.vehicles), {dv_broadsword_mavr_howitzer: 4, dv_broadsword_mavr_missile: 2, dv_broadsword_mavr_aa: 2});assert.ok(G.artilleryOf('empire').includes('dv_broadsword_mavr_howitzer'));
});

test('all levels open together: their first shells come down at one time, an aircraft goes with them, and each has its own target', () => {
 const b = clash('empire', 'cis'), sd = b.sides[0];assert.deepEqual(plain(G.firesLeft(sd).map(g => g.level)), ['regiment', 'division', 'corps']);assert.equal(b.sides[1].fires.onCall, true, 'the Separatists have guns on call and no plan');assert.deepEqual(plain(b.sides[1].fires.plan), []);assert.equal(b.airs.length, 1);
 const kinds = {};for (const g of sd.fires.guns) kinds[g.level] = null;const shells = watch(b, 100).filter(s => s.from && s.side === 0), first = {};for (const s of shells) first[s.from] = Math.min(first[s.from] ?? Infinity, s.t);const t = Object.values(first);assert.equal(t.length, 3, JSON.stringify(first));assert.ok(Math.max(...t) - Math.min(...t) < 12, JSON.stringify(first));
 const c = clash('empire', 'cis'), aim = {};for (let i = 0; i < 90; i++) { G.step(c, 1);for (const g of c.sides[0].fires.guns) if (g.lay && !aim[g.level]) aim[g.level] = c.units.find(u => u.id === g.lay.id); }assert.ok(aim.corps?.hq, 'the corps goes for the headquarters');assert.equal(aim.division.kind, 'veh');assert.notEqual(aim.regiment.id, aim.corps.id);
 for (const s of shells) assert.ok(s.lob.a[1] > G.MAP.H + 2900, 'from behind the field');
});

test('those who attack wait for their guns, and the guns are silent for a while when the headquarters is lost', () => {
 const b = clash('empire', 'cis', {fires: [null, []]}), sd = b.sides[0];watch(b, 60);assert.ok(sd.fires.until > b.time && !sd.off);watch(b, 100);assert.ok(sd.off || b.result);
 const c = clash('empire', 'republic'), cd = c.sides[0];watch(c, 5);for (const u of c.units) if (u.side === 0 && u.hq) { u.n = 0;u.pending = 0; }cd.hadHq = true;G.step(c, 1);const was = cd.fires.shots || 0;watch(c, 60);assert.equal(cd.fires.shots || 0, was, 'nobody calls for fire');
});

test('nothing is thrown where friends are, and the player can point out a place for all of it', () => {
 const b = clash('empire', 'cis');for (let i = 0; i < 150 && !b.result; i++) { const had = new Set(b.shells || []);G.step(b, 1);for (const s of b.shells || []) if (s.from && s.side === 0 && !had.has(s)) { const q = b.sides[0].fires.guns.find(g => g.level === s.from).lay;assert.ok(q); } }
 const c = clash('empire', 'cis');c.sides[0].ai = false;assert.equal(G.fireAt(c, 0, [1500, 300]), true);const got = watch(c, 40).filter(s => s.from && s.side === 0);assert.ok(got.length > 5);const near = got.filter(s => Math.hypot(s.at[0] - 1500, s.at[1] - 300) < 450).length;assert.ok(near > got.length * .9, `${near} of ${got.length}`);const none = clash('empire', 'republic');assert.equal(G.fireAt(none, 1, [1500, 300]), false, 'he has none');
});

test('whoever comes from the sky has no guns behind him, and against him none are laid, or the regiment\'s where they are asked for, once he is seen', () => {
 for (const mission of ['assault', 'behead', 'sweep']) { const c = G.clashConfig('empire', 'republic', {seed: 4, kind: 6, land: FLAT, mission});assert.equal(!!c.sides[0].fires, mission === 'sweep', mission); /* 2026-12-30 expectation changed (user「強襲するのはウォーカー部隊のストームトルーパー兵団では？ 陸軍はすでに上陸して拠点化した状態から進むのでは？」): in the sweep the Army has its guns at its base; was none in all three */assert.equal(G.clashConfig('republic', 'empire', {seed: 4, kind: 6, land: FLAT, mission}).sides[1].fires, undefined, mission);const d = G.clashConfig('republic', 'empire', {seed: 4, kind: 6, land: FLAT, mission, fires: [null, ['regiment', 'corps']]});assert.deepEqual(plain(d.sides[1].fires.map(q => q.level)), ['regiment'], mission); }
 const b = clash('republic', 'empire', {mission: 'assault', fires: [null, ['regiment']]});assert.equal(b.sides[1].fires.open, false);
});

test('shells on their way down are shot at: fewer of many that come at once, and guns that look high get more of them', () => {
 const rate = (n, key) => { let met = 0, down = 0;for (let s = 1; s < 12; s++) { const b = G.createBattle({seed: s, planet: {kind: 6}, land: FLAT, sides: [{faction: 'empire', role: 'attack', forces: [{kind: 'inf', troops: 40}]}, {faction: 'cis', role: 'defend', forces: [{kind: 'veh', key, n: 4, obj: 0}]}]});for (const q of b.sides) q.ai = false;G.start(b);for (const u of b.units) { u.landed = true;u.n = u.n || u.pending;u.pending = 0; }const foe = b.units.find(u => u.side === 1);
    b.shells = Array.from({length: n}, () => ({side: 0, dir: 0, at: [foe.pos[0] + 250, foe.pos[1]], t0: 0, t: 1, wide: .3, shot: {pen: 1, dmg: 0, ion: false, tt: 1e-9}, way: [.5, -.86, 0], lob: {a: [0, 0], th: Math.PI / 3, v: 250, size: [.28, 1.12]}}));G.step(b, 2);met += b.shotDown[1][0];down += b.shotDown[1][1]; }return down / met; };
 const one = rate(1, 'aat'), many = rate(24, 'aat');assert.ok(one > many + .1, `${one} ${many}`);
});

test('ships over an exercise fire with the rest, and every new text reads in English', () => {
 const ship = G.supportShip({id: 'imperial', name: 'ISD', p: F.designs.imperial.p});assert.ok(ship/* 2026-12-28 expectation changed (user「上についてる砲は下向きには撃てなくない？」, 「地上支援力として数値を出さなくていい」): no count of guns any more, only whether one can be laid on the ground; was ship.guns > 5 */);const b = clash('empire', 'cis', {overhead: {side: 0, ships: [ship]}}), s = watch(b, 60);assert.ok(s.some(q => q.ship === 'imperial') && s.some(q => q.from === 'corps'));
 const x = vm.createContext({console, navigator: {language: 'en-US'}});for (const f of ['js/lang-en.js', 'js/i18n.js']) vm.runInContext(read(f), x, {filename: f});const jp = /[぀-ヿ㐀-鿿]/;
 for (const q of ['全縦深射撃', '後方の砲', '攻撃側の後方の砲', '防御側の後方の砲', '攻撃側の上空の艦', '軍団砲まで', '師団砲まで', '連隊砲まで', '大隊砲だけ', '主力艦 1 隻', '連隊砲', '師団砲', '軍団砲', '独立星系連合：師団砲が支援射撃を開始', '大型レールガン', '全縦深への同時射撃を始めました', '後方の砲の目標を指定しました（約1分間、ここを撃ちます）', '銀河帝国：後方の砲の目標を指定', '銀河帝国：全縦深への同時射撃を開始（連隊砲、師団砲、軍団砲）', '後方の砲の目標をタップ（味方も巻き込みます）。残り 連隊砲 6門×10回、軍団砲 2門×9回']) assert.doesNotMatch(x.KSI18n.t(q), jp, q + ' => ' + x.KSI18n.t(q));
});

// 2026-12-27 (the user's own designs, sent as files) The Separatists' artillery: shape and arms as they were sent; the two railcannon guns got a shell magazine in the room they had been left.
test('the Separatists\' guns are the player\'s three designs: two throw their shells, the laser does not, and the regiment has the one its landing ship takes', () => {
 const g = k => F.blueprints[k].ground, src = k => JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root, 'assets/source/examples', k + '.json.gz'))).toString()), mags = d => d.parts.filter(p => p.k === 'shellMag').length;
 for (const [k, rounds] of [['hag', 58], ['hag_m', 23/* user「10発に減らす」: ten by the gun, 13 in the magazine */]]) { const w = g(k).guns[0];assert.equal(w.name, 'レールキャノン');assert.equal(w.shell, 'proton');assert.equal(w.rounds, rounds, k);assert.ok(w.lob[0] > 6e4 && w.lob[1] < 1500 && w.at[0][5] >= 60, k + ' ' + w.lob);assert.ok(g(k).hover > 12.5/* 2026-12-28 (expectation changed; user「年代どおり」, docs/no-unset-generation-2026-12-28.md): 13 before; of the third generation the HAG does 12.75 m/s, was 13.67 */, k);assert.equal(mags(src(k)), 1, k); }
 const j = g('j_1');assert.equal(j.legs, 4);assert.equal(j.guns[0].lob, undefined);assert.equal(mags(src('j_1')), 0);assert.ok(j.guns[0].kt > 1700 && j.guns[0].kt < 1800);
 for (const k of ['broadsword_mavr_rail', 'scythe_havr_rail', 'at_te', 'at_ap']) assert.ok(g(k).guns.every(w => !w.lob), k + ' does not look up far enough');
 assert.deepEqual(plain(G.artilleryOf('cis')), ['dv_hag', 'dv_hag_m']);assert.equal(G.landable('cis', 'dv_hag'), false);assert.equal(G.landable('cis', 'dv_hag_m'), true);
 const row = G.makeArmy('cis').battalions.flatMap(b => b.companies).find(c => c.name === '連隊砲兵隊');assert.deepEqual(Object.keys(row.vehicles), ['dv_hag_m']);
 const b = clash('cis', 'empire');assert.equal(b.sides[0].stranded.length, 0);assert.ok(b.units.some(u => u.key === 'dv_hag_m' && G.artillery(u)));
});

test('the HAG stands where the division\'s artillery does and fires in support of the regiments, in attack and in defence, at what they see and at nothing else', () => {
 assert.equal(G.heaviest('cis'), 'dv_hag');assert.equal(G.heaviest('republic'), null);const w = G.vehicleProfile('dv_hag').weapons.find(v => v.lob), L = G.FIRES.levels.division;
 for (const d of [L.behind, L.behind + 4000/* the deepest field, of the manoeuvre */]) assert.ok(G.lobWay(w, d) && d > w.lob[1] * 2 && d < w.lob[0] / 2, 'the field is well within its range: ' + d);
 for (const [i, b] of [[0, clash('cis', 'empire')], [1, clash('empire', 'cis')]]) {
  const sd = b.sides[i], F = sd.fires;assert.deepEqual(plain(F.guns.map(g => [g.level, g.key])), [['division', 'dv_hag']]);assert.equal(F.until, 0, 'nobody waits for it');assert.equal(G.prepare(b, i), false, 'fire in depth is the Empire\'s');
  let n = 0;for (let t = 0; t < 200 && !b.result; t++) { const had = new Set(b.shells || []), saw = new Set([...sd.vis]);G.step(b, 1);for (const q of b.shells || []) if (q.from && q.side === i && !had.has(q)) { n++;const at = F.guns[0].lay;assert.ok(at.id && (saw.has(at.id) || sd.vis.has(at.id) || F.plan.some(p => p.id === at.id)), 'at what has been seen'); } }assert.ok(n > 0, 'side ' + i);
 }
 for (const mission of ['assault', 'behead', 'sweep']) for (const [a, d, i] of [['cis', 'empire', 0], ['republic', 'cis', 1]]) assert.equal(G.clashConfig(a, d, {seed: 4, kind: 6, land: FLAT, mission}).sides[i].fires, undefined, mission);
 const c = clash('cis', 'empire');c.sides[0].ai = false;assert.equal(G.fireAt(c, 0, [1500, 300]), true);assert.ok(watch(c, 30).some(q => q.from === 'division' && q.side === 0));
});

test('a self-propelled gun that has fallen back is still on the field: a hill between hides the sky from it as from any other', () => {
 const b = clash('empire', 'cis');watch(b, 40);const guns = b.units.filter(u => u.n > 0 && G.artillery(u)), back = guns.filter(u => u.fellBack);assert.ok(back.length, 'they went back');
 assert.ok(b.units.every(u => !u.rear), 'rear: how far behind the field a gun of the corps stands (dual-use-guns), never one of these');
 const hill = clash('empire', 'cis', {land: {at: (p, q) => [q > 900 && q < 1100 ? 120 : 0, null]}}), u = hill.units.find(u => G.artillery(u));u.pos = [1500, 1300];u.fellBack = true;const M = [1500, 1300, G.groundAt(hill, 1500, 1300) + 3], sees = z => { const P = [1500, 700, z];return G.skyFree(hill, M, P, Math.hypot(600, z - M[2]), u); };
 assert.equal(sees(60), false, 'behind the hill');assert.ok(sees(900), 'over it');
});
