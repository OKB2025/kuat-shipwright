'use strict';
/* 2026-12-28 (user「戦闘能力を減らしてMTTを2倍搭載できるタイプとかは作れない？ 今のをルクレハルク・バトルシップとして輸送船タイプで」; docs/lucrehulk-transport-2026-12-28.md): the Lucrehulk of before is the Battleship; the LH-3210 Transport is the same hull with fewer guns and fighters, 3,000 MTT with 336,000 droids in them, and one hangar from the bow round to the fifth section of the ring. */
const {test} = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), zlib = require('node:zlib');
const vm = require('node:vm'), root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'ja-JP'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {C, R, G, D} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs})', x);
const file = k => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, `data/examples/${k}/design.json.gz`)))), load = (n, mtt) => { const g = R.canonGround([{kind: 'droids', count: mtt * R.VEHICLES.mtt.seats}, {kind: 'vehicle', type: 'mtt', count: mtt}, {kind: 'vehicle', type: 'aat', count: 6250}], 'cis', 0);return {n, g, s: k => R.shipStow(D[k].info, [{craft: 'c9979', n}], [], g)}; };
const guns = (d, k) => d.fits.filter(f => f.k === k).length;

test('twice the MTTs, and every C-9979 aboard gets out: 88 of 88; the Battleship puts out its 50', () => {
 const s = load(88, 3000).s('lucrehulk_transport'), b = load(50, 1500).s('lucrehulk');
 assert.deepEqual([s.wings[0].embarked, s.wings[0].deployable], [88, 88]);assert.equal(s.vehicles.map(v => v.embarked).join(), '3000,6250');
 assert.deepEqual([b.wings[0].embarked, b.wings[0].deployable], [50, 50], '2026-12-28 (docs/hangar-links-2026-12-28.md) its hangars join through one another to the two large doors; it was 28');
});
test('the same hull from outside: guns and their seats go, and the compartments are whole sections of the ring, not boxes', () => {
 const a = file('lucrehulk'), b = file('lucrehulk_transport'), A = new Map(a.parts.map(p => [p.id, p])), B = new Map(b.parts.map(p => [p.id, p])), box = p => /^zone/.test(p.k);
 assert.equal(a.name, 'Lucrehulk-class Battleship');assert.equal(b.name, 'Lucrehulk-class LH-3210 Transport');assert.equal(guns(a, 'quad1Rapid'), 42);assert.equal(guns(b, 'quad1Rapid'), 14);assert.equal(guns(a, 'pdQuad40'), guns(b, 'pdQuad40'));
 assert.equal([...a.parts, ...b.parts].filter(box).length, 0);const band = new Set([104, 105, 111, 112, 6100, 6102, 6104, 6105, 6107, 6109])/* 2026-12-30 (docs/zone-by-structure-2026-12-30.md) sections 4 and 5 are parted along the ring in both, each in its own way */;
 const gone = a.parts.filter(p => !band.has(p.id) && !B.has(p.id));assert.equal(gone.length, 28);for (const p of gone) assert.match(p.label, /円形砲座/);assert.deepEqual(b.parts.filter(p => !A.has(p.id)).map(p => p.id), []);
 for (const p of b.parts) if (!band.has(p.id)) { const q = A.get(p.id);assert.equal(p.k, q.k);for (const f of ['c', 's']) for (let i = 0; i < 3; i++) if (p[f]) assert.ok(Math.abs(p[f][i] - q[f][i]) < .01, `${p.id} ${p.label}`); }
 for (const n of [1, 2, 3, 4, 5]) for (const side of ['左舷', '右舷']) assert.equal(b.parts.find(p => p.label === `${side}・環状船体・第${n}区`).zoneFill, 'hangar');
 // section 5 is parted along the ring: the outer band holds the stores, and the parts together are the section as it is on the Battleship
 const box3 = (M, l) => [0, 1, 2].map(k => { const q = l.map(id => { const p = M.get(id), e = [p.s[0], p.s[2], p.s[1]][k];return [p.c[k] - e / 2, p.c[k] + e / 2]; });return [Math.min(...q.map(v => v[0])), Math.max(...q.map(v => v[1]))]; }).flat();
 for (const [his, mine] of [[[104, 6102, 6104], [104]], [[111, 6107, 6109], [111]], [[105, 6100], [105, 6104]], [[112, 6105], [112, 6109]]]) { const was = box3(A, his), now = box3(B, mine);was.forEach((v, i) => assert.ok(Math.abs(v - now[i]) < .02, `${his}: ${v} / ${now[i]}`)); }
 assert.deepEqual([6104, 6109].map(id => B.get(id).zoneFill), ['storage', 'storage']);
 // 2026-12-30 (user「ルクレハルクの運用甲板もハッチに並行になるように作り直して」): the same twelve decks along the inner wall, each square to its hatch
 const turned = M => [...M.values()].filter(p => p.id >= 4700 && p.id < 4712).map(p => p.yaw);assert.equal(turned(B).length, 12);assert.ok(turned(B).every(v => Math.abs(v) > 5));assert.deepEqual(turned(B), turned(A));
 const m = k => D[k].p.mouths.map(m => [m.n, m.o].join()).join(';');assert.equal(m('lucrehulk'), m('lucrehulk_transport'), 'the doors are the same');
});
test('the droids ride in the MTTs and ask no room of the ship; the landers weigh what they do empty', () => {
 const d = file('lucrehulk_transport'), g = d.plannedGround[0], a = (d.plannedAir || []).find(r => r.id === 'landers');assert.equal(g.count, 336000);assert.equal(g.folded, true);assert.equal(D.lucrehulk_transport.info.droidCap, D.lucrehulk.info.droidCap);assert.equal(R.troopRoom(D.lucrehulk_transport.info, 'cis'), 0);
 assert.ok(Math.abs(a.spec.massT - (D.c9979_lander.info.mass - D.c9979_lander.p.plannedLoadT)) < 1, 'its cargo is counted with the vehicles');
 const n = rows => C.normalizeGroundForces(rows)[0];assert.equal(n([{...g, folded: undefined}]).folded, undefined);assert.equal(n([{...g, kind: 'troops'}]).folded, undefined, 'living men need quarters');
});
test('it leads no fleet, though it is as long as any, and turns away from the enemy when it is left to itself', () => {
 const own = ['providence', 'lucrehulk_transport', 'recusant', 'munificent'], foe = ['venator', 'venator', 'victory'], ship = k => ({design: k, name: k, air: [], ground: [], troops: 0, landers: []}), side = l => ({ctgs: [{name: 'a', tgs: [{name: 'b', ships: l.map(ship)}]}]});
 const make = (role, own) => { const design = k => ({key: k, name: k, faction: D[k].faction, p: C.referenceSpeedProfile(D[k].p, k), info: C.EXAMPLE_DOCTRINES[k] ? R.withDoctrine(D[k].info, k === 'lucrehulk_transport' && role || C.EXAMPLE_DOCTRINES[k]) : D[k].info}), w = R.createWorld({mode: 'test', region: 'kuat', seed: 7, designs: [...new Set([...own, ...foe])].map(design), sides: [{faction: 'cis', ai: true}, {faction: 'republic', ai: true}], fleets: [side(own), side(foe)]});const U = [...w.units.values()], a = U.find(u => u.side === 0);for (const g of w.groups.values()) g.sys = a.sys;U.filter(u => u.side === 1).forEach((u, i) => { u.pos = C.add(a.pos, [200000, 0, i * 6000]);u.yaw = Math.PI; });for (const u of U) { delete u.warp;u.sys = a.sys;if (u.side === 0) u.yaw = 0; }return w; };
 const w = make(null, own), U = [...w.units.values()], t = U.find(u => u.design === 'lucrehulk_transport'), g = w.groups.get(t.group);assert.notEqual(g.flag, t.id);assert.equal(w.units.get(g.flag).design, 'recusant', 'the longest of the others leads');
 const x0 = t.pos[0], yaw0 = t.yaw;let on = 0;for (let i = 0; i < 120/* 2026-12-30 was 110: its side is no longer told of the enemy as the battle begins, and finds it some seconds later */; i++) { R.tick(w, .25);on = Math.max(on, t.pos[0] - x0); }assert.equal(t.fleeing, true);assert.ok(on < 1000, `it goes no nearer to the enemy: ${on | 0} m`);assert.ok(Math.abs(t.yaw - yaw0) > .2, 'and comes about, as slowly as so large a ship does');
 const alone = make(null, ['lucrehulk_transport']), q = [...alone.units.values()].find(u => u.side === 0);assert.equal(alone.groups.get(q.group).flag, q.id, 'with no other it has to');
});
test('more landers than the ground has places for: those that have one come down full, not all of them nearly empty', () => {
 const {n, g} = load(88, 3000), design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}), ship = (k, o = {}) => ({design: k, name: k, air: o.air || [], ground: o.ground || [], troops: 0, landers: []}), side = l => ({ctgs: [{name: 'a', tgs: [{name: 'b', ships: l}]}]});
 const w = R.createWorld({region: 'kuat', seed: 7, designs: ['lucrehulk_transport', 'venator'].map(design), siege: {attacker: 0, fort: 3}, sides: [{faction: 'cis', ai: true}, {faction: 'republic', ai: true}], fleets: [side([ship('lucrehulk_transport', {air: Array.from({length: 8}, (_, i) => ({craft: 'c9979', n: i < 7 ? 12 : 4}))/* a row holds 36 at most */, ground: g})]), side([ship('venator')])]});for (const u of w.units.values()) { delete u.warp;if (u.side === 1) u.sys = null; }
 const land = {at: (a, b) => [20 * Math.sin(a / 500) * Math.cos(b / 640), null]}, u = [...w.units.values()].find(u => u.side === 0), r = G.orderLanding(w, u.group, {land, kind: 2});assert.ok(r.ok, r.why);const b = r.landing.b, men0 = () => b.units.filter(u => u.side === 0 && u.kind === 'inf').reduce((k, u) => k + u.n, 0);let t1 = null, first = [];
 for (let i = 0; i < 900 && !b.result && !(t1 != null && b.time > t1 + 130); i++) { for (const x of w.units.values()) if (x.fireMission) Object.assign(x, {pos: [...x.fireMission.post], yaw: x.fireMission.yaw, velocity: [0, 0, 0], cruising: false});w.time++;R.groundHooks.landing(w, 1);
  for (const L of b.landers) if (L.side === 0 && L.wave === 1 && !first.includes(L)) { first.push(L);t1 ??= L.t1; } }
 const men = L => L.cargo.reduce((k, c) => k + c.m, 0);assert.ok(first.length >= 15 && first.length < 60, `${first.length} places`);assert.ok(first.reduce((k, L) => k + men(L), 0) > 8000, `what may be on the field comes in the first wave: ${first.map(men)}`);
 assert.ok(men0() > 6000, `the droids are down two minutes after the first wave: ${men0()}`);for (const u of b.units) assert.ok((u.aboard || 0) >= 0 && (u.aboard || 0) <= u.pending, u.id);assert.equal(n, 88);
});
