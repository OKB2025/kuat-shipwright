// 2026-12-28 (user「連動させるのではなく実質的に同じ空間で戦わせて」「むしろ大規模基地の対艦装備は砲撃だけじゃなく基地航空隊も居るはずだ」; docs/one-space-2026-12-28.md): the landing craft fly through the space of the fleets and are shot down there;
// a great fortress has an air wing of its own, whose craft fly from the ground up to the ships, at the landing craft and at the troops.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'ja'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, D} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs})', context), K = {...R.exampleCraftKeys, walker_landing_craft: require('./helpers/test-lander.cjs')(R)/* 2026-12-29 the game's own is gone; the tests keep its figures */}, far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info});
function force(faction, n) { const out = [];while (n > 0) { const r = R.makeRegiment(faction, `第${out.length + 1}連隊`);r.battalions = r.battalions.map(b => ({...b, companies: b.companies.filter(() => n-- > 0)})).filter(b => b.companies.length);out.push(r); }return out; }
const ship = (key, name, o = {}) => ({design: key, name, air: o.air || [], ground: o.ground || [], troops: 0, landers: []}), troops = (name, n = 8, craft = 4) => ship('procursator', name, {ground: force('empire', n), air: [{craft: K.walker_landing_craft, n: craft}]});
function world(a, b, o = {}) {
 const fleet = (l, n) => ({ctgs: [{name: n, tgs: [{name: n, ships: l}]}]}), w = R.createWorld({region: 'kuat', seed: o.seed ?? 7, designs: [...new Set([...a, ...b].map(s => s.design))].map(design), siege: {attacker: 0, fort: o.fort ?? 1, ...(o.shield ? {shield: true} : {})}, sides: [{faction: 'empire', ai: false}, {faction: o.fb || 'cis', ai: !!o.aiB}], fleets: [fleet(a, '甲'), fleet(b, '乙')]});
 for (const u of w.units.values()) delete u.warp;return w;
}
const mine = w => [...w.groups.values()].find(g => g.side === 0).id, up = (w, p, sys = w.siege.sys) => { const P = R.sysPlanet(w, sys);return far(p, P.center) - P.radius; }, fly = w => R.groundHooks.landers(w, w.siege.sys);
const alone = o => world([troops('P1')], [ship('munificent', 'M')], o), quiet = w => { for (const u of w.units.values()) if (u.side === 1) { u.pos = [9e5, 0, 0];u.out = '電源喪失'; }return w; }, hush = w => { for (const u of w.units.values()) if (u.side === 0) u.order = {...u.order, fire: false};return w; };/* hush: its ships do not shell the ground */

test('a landing craft leaves its ship, flies all the way to its place on the ground, and back again', () => {
 const w = quiet(alone()), L = G.orderLanding(w, mine(w)).landing, b = L.b, home = [...w.units.values()].find(u => u.name === 'P1');assert.ok(L.place);G.landNow(b, 0);let l = null, last = null, top = 0, first = null, gap = 0, down = null, back = null, hs = [];
 for (let i = 0; i < 4 * 900 && !(l && b.time > l.home + 2); i++) { R.step(w, .25);l ||= b.landers[0];if (!l) continue;const q = fly(w).find(x => x.l === l);if (q) { if (last && b.time < l.t1) { const v = far(q.pos, last) / .25;top = Math.max(top, v);assert.ok(v < 5000, `${v} m/s at ${b.time}`); }if (!first) { first = q.pos;gap = far(q.pos, home.pos); }if (b.time < l.t1) { down = q.pos;hs.push(up(w, q.pos)); }else back = q.pos;last = q.pos; }else last = null; }
 assert.ok(l && l.leave != null && l.t1 - l.leave > 60, `${l?.t1 - l?.leave} s on its way`);assert.ok(gap < 5000, `from its ship: ${gap}`);assert.ok(up(w, first) > 150000);assert.ok(up(w, down) < 3000, `${up(w, down)}`);const at = R.groundHooks && L.place;assert.ok(far(down, vm.runInContext('Globe', context).at(at, l.at[0], l.at[1], b.map.height(...l.at))) < 700, 'at the very place on the ground');
 assert.ok(top > 1500, 'fast in space');for (let i = 1; i < hs.length; i++) assert.ok(hs[i] <= hs[i - 1] + 60, 'down all the way');assert.ok(back && far(back, home.pos) < 9000, 'and home again');assert.equal(l.lost, null);
});
test('it is shot at up there as any craft is: by a wing beside it, and by nothing in a quiet sky', () => {
 const run = foe => { const w = alone(), down = new Set();for (const u of w.units.values()) if (u.side === 1) u.pos = [9e5, 0, 0];const M = [...w.units.values()].find(u => u.name === 'M'), L = G.orderLanding(w, mine(w)).landing;G.landNow(L.b, 0);const S = [];if (foe) for (let i = 0; i < 4; i++) { const s = R.addSquad(w, M, {craft: K.vulture_droid_remodel, n: 12, wingNo: i + 1, groupNo: 1});s.state = 'out';S.push(s); }for (const x of w.wings.values()) if (x.home === M.id) x.order = {type: 'cap', point: [0, -1e5, 0], radius: 1e6};
  for (let i = 0; i < 4 * 200; i++) { const q = fly(w)[0];if (q) for (const s of S) if (s.n > 0) { s.state = 'out';s.ops = null;s.pos = q.pos.map((v, k) => v - q.h[k] * 900);s.h = q.h.slice();s.vel = q.vel.slice();if (s.drive) C.shipFuelFill(s.drive); }R.step(w, .25);for (const l of L.b.landers) if (l.lost != null) down.add(l.id); }/* (with the last of them the landing is over, and its list cleared) */
  return {w, L, lost: down.size, kills: S.reduce((n, s) => n + (s.kills || 0), 0)}; };
 const a = run(false), z = run(true), again = run(true);assert.equal(a.lost, 0);assert.ok(z.lost > 0, `${z.lost}`);assert.equal(z.kills, z.lost, 'each is put down to the wing that did it');assert.equal(again.lost, z.lost, 'the same again with the same seed');
 assert.ok(z.L.b.sides[0].lost.troops + Object.values(z.L.b.sides[0].lost.vehicles).reduce((n, v) => n + v, 0) > 0, 'with who was aboard');assert.equal(z.L.b.sky, undefined, 'no chance a second any more');
});
test('whoever looks at them changes nothing; a ship beside their way fires at them', () => {
 const run = look => { const w = quiet(alone({seed: 9})), L = G.orderLanding(w, mine(w)).landing;G.landNow(L.b, 0);for (let i = 0; i < 4 * 150; i++) { R.step(w, .25);if (look) fly(w); }return JSON.stringify(L.b.landers.map(l => [l.id, l.from, l.t1, l.lost])); };assert.equal(run(true), run(false));
 { const w = alone(), M = [...w.units.values()].find(u => u.name === 'M'), L = G.orderLanding(w, mine(w)).landing;G.landNow(L.b, 0);for (let i = 0; i < 4 * 200; i++) { const q = fly(w)[0];if (q) M.pos = [q.pos[0] + 3000, q.pos[1], q.pos[2]];R.step(w, .25); }assert.ok(L.b.landers.some(l => l.hurt > 0 || l.lost != null), 'its point defence'); }
});
test('only a great fortress has an air wing: 72 craft of its own side, two hangars beside the fortress', () => {
 for (const fort of [1, 2]) { const w = alone({fort});assert.equal(w.airBases, undefined);assert.ok(!w.siege.force.some(q => q.site === 'hangar')); }
 for (const [fb, k] of [['cis', 'vulture_droid_remodel'], ['republic', 'v_wing_remodel'], ['rebel', 'x_wing_remodel'], ['empire', 'tie_ln_remodel']]) {
  const w = alone({fort: 3, fb}), b = w.airBases[0], sq = b.squads.map(id => w.squads.get(id));assert.equal(sq.reduce((n, s) => n + s.n, 0), 72, fb);assert.equal(sq[0].craft, K[k]);assert.ok(sq.filter(s => R.CRAFT[s.craft].role === 'bomber').length === 2, fb);assert.equal(w.siege.force.filter(q => q.site === 'hangar').length, 2);
  assert.ok(!w.units.has(b.id), 'a base is no ship');assert.ok(Math.abs(up(w, b.pos)) < 6000, 'on the ground');const q = R.siegeInfo(w).wing;assert.deepEqual([q.n, q.out, q.doors, q.down], [72, 0, 2, false]); }
});
test('its fighters wait on the ground for the landing craft, meet them on their way down, and are back before their fuel is out', () => {
 const w = hush(quiet(alone({fort: 3, aiB: true})));w.skyGuns = [];const b = w.airBases[0], L = G.orderLanding(w, mine(w)).landing;G.landNow(L.b, 0);let high = 0, off = null, away = null;
 for (let i = 0; i < 4 * 420; i++) { R.step(w, .25);const q = fly(w);if (q.length) away ??= w.time;for (const id of b.squads) { const s = w.squads.get(id);if (s.state !== 'out' || s.ops) continue;off ??= w.time;high = Math.max(high, up(w, s.pos)); } }
 assert.ok(away != null && off > away + 20, `they take off at ${off}, the craft had left at ${away}`);assert.ok(high > 1000 && high < 60000, `${high}`);assert.ok(L.b.landers.concat().some(l => l.lost != null) || b.squads.some(id => (w.squads.get(id).kills || 0) > 0), 'and shoot some of them down');
 assert.ok(b.squads.every(id => w.squads.get(id).n > 0));const last = new Map(), home = () => b.squads.some(id => w.squads.get(id).state === 'docked' && w.squads.get(id).nOut > 0);let jump = 0;
 for (let i = 0; i < 4 * 600 && !(i > 4 * 200 && home()); i++) { R.step(w, .25);for (const id of b.squads) { const s = w.squads.get(id), p = last.get(id);if (p && s.state === 'return' && p[1] === 'return') jump = Math.max(jump, far(p[0], s.pos) / .25);last.set(id, [s.pos.slice(), s.state]); } }assert.ok(home(), 'home again');assert.ok(jump < 6000, `they fly all the way: ${jump} m/s`);
});
test('its bombers climb to a ship whose field is down, let go of their torpedoes at it and come home; at a field that stands they do not go', () => {
 const w = world([ship('imperial2', 'I'), troops('P1')/* they may sink the first: the siege goes on */], [ship('munificent', 'M')], {fort: 3, aiB: true});w.skyGuns[0].wait = 1e9;/* the gun keeps its field up, and does not fire */hush(quiet(w));const I = [...w.units.values()].find(u => u.name === 'I'), b = w.airBases[0], bombers = b.squads.map(id => w.squads.get(id)).filter(s => R.CRAFT[s.craft].role === 'bomber'), full = bombers.map(s => s.ldg ? s.ammo.reduce((n, x) => n + x, 0) : 0);
 for (let i = 0; i < 4 * 60; i++) R.step(w, .25);assert.ok(bombers.every(s => s.state === 'docked'), 'not at a field that stands');
 let near = Infinity, shots = 0;for (let i = 0; i < 4 * 330; i++) { I.shield = 0;R.step(w, .25);for (const s of bombers) if (s.state === 'out') near = Math.min(near, far(s.pos, I.pos));shots = Math.max(shots, w.missiles.filter(m => m.target === I.id && m.craft).reduce((n, m) => n + m.n, 0)); }
 assert.ok(near < 6000, `${near}`);assert.ok(shots > 0);for (let i = 0; i < 4 * 500 && !bombers.every(s => s.state === 'docked' || !(s.n > 0)); i++) R.step(w, .25);assert.ok(bombers.some(s => s.state === 'docked' && s.n > 0));
});
test('2026-12-29 they let a ship that draws away fast over the ground go, while they still have the fuel to come down at their base', () => {
 const w = world([ship('imperial2', 'I'), troops('P1')], [ship('munificent', 'M')], {fort: 3, aiB: true});w.skyGuns[0].wait = 1e9;hush(quiet(w));const I = [...w.units.values()].find(u => u.name === 'I'), bombers = w.airBases[0].squads.map(id => w.squads.get(id)).filter(s => R.CRAFT[s.craft].role === 'bomber');let near = Infinity, out = false, t = 0;I.pos = [0, 0, 0];
 for (; t < 1200 && !(out && bombers.every(s => s.state === 'docked')); t += .25) { I.shield = 0;I.velocity = [900, 0, 0];R.step(w, .25);for (const s of bombers) if (s.state === 'out') { out = true;near = Math.min(near, far(s.pos, I.pos)); } }
 assert.ok(out && near > 22000, `${near}`);assert.ok(bombers.every(s => s.state === 'docked' && s.n === 12), `${t} ${bombers.map(s => s.state + s.n)}`);
});
test('nothing leaves it while the planet’s shield is up', () => {
 const w = world([ship('imperial2', 'I')], [ship('munificent', 'M')], {fort: 3, aiB: true, shield: true});w.skyGuns = [];quiet(w);const b = w.airBases[0], I = [...w.units.values()].find(u => u.name === 'I');assert.equal(R.airBaseOpen(w, b), false);
 for (let i = 0; i < 4 * 60; i++) { I.shield = 0;R.step(w, .25); }assert.ok(b.squads.every(id => w.squads.get(id).state === 'docked'));
});
test('with a hangar it loses a launching way and what stood there, with the last or the place taken its base; its bombers fly at the troops from the same hangars', () => {
 const w = quiet(alone({fort: 3, aiB: true}));w.skyGuns = [];const b = w.airBases[0], n = () => b.squads.reduce((k, id) => k + w.squads.get(id).n, 0);assert.ok(R.airBaseHit(w, b.id));assert.equal(b.doors, 1);assert.equal(n(), 36);assert.ok(!b.dead);assert.ok(R.airBaseHit(w, b.id, 9, 'taken'));assert.ok(b.dead && n() === 0 && !R.airBaseHit(w, b.id));assert.ok(R.siegeInfo(w).wing.down);
 const v = hush(quiet(alone({fort: 3, aiB: true, seed: 8})));v.skyGuns = [];const q = v.airBases[0];for (const id of q.squads) if (R.CRAFT[v.squads.get(id).craft].role !== 'bomber') v.squads.get(id).n = 0;/* only the bombers */const L = G.orderLanding(v, mine(v)).landing;G.landNow(L.b, 0);let raids = 0, kept = false;
 for (let i = 0; i < 4 * 700 && !L.b.result; i++) { R.step(v, .25);for (const a of L.b.airs) if (a.side === 1 - L.att && a.sq) { raids++;kept ||= v.squads.get(a.sq).keep === true; } }
 assert.ok(raids > 0 && kept, 'a flight of a squadron of the base');const h = L.b.units.filter(u => u.site === 'hangar');assert.equal(h.length, 2);assert.ok(Math.hypot(h[0].pos[0] - h[1].pos[0], h[0].pos[1] - h[1].pos[1]) > 100, 'each in a place of its own');h[0].n = 0;if (!L.b.result) { for (let i = 0; i < 12; i++) R.step(v, .25);assert.equal(q.doors, 1); }
});
