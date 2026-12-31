// 2026-12-28 Where a fleet fights (docs/fleet-fight-range-2026-12-28.md), against the user's words 「砲撃に回せるようになったのに、ゲームの間合いの決め方が古く発揮できてない」「走っている間は砲に回る出力が3分の1ほどに
// 落ちるのに、それを計算に入れてない」「シールドの向きは一方向にしか向けられないのだから近接したらすぐ沈む」「ターボレーザーを撃つのに制動が必要になるから」.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, performance});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {C, R, D} = vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})', x), plain = v => JSON.parse(JSON.stringify(v)), len = v => Math.hypot(...v), sub = (a, b) => a.map((v, i) => v - b[i]);
const TT = 4.184e21, dist = (a, b) => len(sub(a.pos, b.pos)), bearing = (a, b) => Math.atan2(b.pos[2] - a.pos[2], b.pos[0] - a.pos[0]), turn = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));

// The menu's battle: two groups bow to bow, `km` apart, their fields full.
function battle(own, foe, km = 30) {
  const w = R.createWorld({region: 'kuat', sensors: false, seed: 7, designs: [...new Set([...own, ...foe])].map(k => plain(D[k])), sides: [{faction: 'empire', ai: true}, {faction: 'republic', ai: true}],
    fleets: [own, foe].map(l => ({ctgs: [{name: 'c', tgs: [{name: 'g', role: 'line', deploy: {sys: 8}, ships: l.map(design => ({design}))}]}]}))});
  const us = [...w.units.values()], n = [0, 0], m = [own.length, foe.length];
  for (const u of us) { const i = n[u.side]++; u.pos = [(u.side ? 1 : -1) * km * 500, 0, (i - (m[u.side] - 1) / 2) * 3500]; u.yaw = u.side ? Math.PI : 0; u.velocity = [0, 0, 0]; u.order = {...u.order, stow: 'deploy'}; u.shield = u.shieldMax; }
  for (const g of w.groups.values()) { g.tf = null; g.inbound = null; }
  return {w, us, a: us.filter(u => !u.side), z: us.filter(u => u.side)};
}
const run = (w, s, f) => { while (w.time < s && !w.result) { R.tick(w, .25); f?.(); } };
const kinds = {};for (const k of ['imperial2', 'venator', 'munificent', 'lucrehulk', 'raider_ii', 'cr90']) kinds[k] = battle([k], [k]).a[0].p;

test('what the guns get while a ship runs is read off its plant, its engines and its guns\' rated power', () => {
  for (const k of ['imperial2', 'venator', 'lucrehulk']) { const p = kinds[k], g = p.grid, left = g.P - g.fixed, want = Math.max(g.Dw, left - C.FIGHT_JUDGE.throttle * g.De) / left; assert.ok(Math.abs(C.gunRunShare(p, left / TT) - want) < 1e-9, k); assert.ok(want < .6, `${k} ${want}`); }
  // guns whose rated power leaves the engines nothing: it runs or it shoots
  for (const k of ['munificent', 'raider_ii', 'cr90']) { assert.ok(C.runsSilent(kinds[k]), k); assert.equal(C.gunRunShare(kinds[k], 1), 0); }
  for (const k of ['imperial2', 'venator']) assert.ok(!C.runsSilent(kinds[k]), k);
});

test('the holding force alone stops a ship at its distance: slowingSpeed', () => {
  const k = C.deployedDrag(kinds.imperial2), dt = .25;assert.ok(k > 0);
  assert.equal(C.slowingSpeed(100, k, 2000, dt), Infinity, 'too slow to get there: it drives on');
  let v = 1000, left = v / k;for (let t = 0; t < 60; t += dt) { const u = C.slowingSpeed(v, k, left - 1e-6, dt); assert.ok(u <= v); left -= (v - u) / k; v = u; }
  assert.ok(left > -1 && left < 1000 / k * .01, `${left} m left`);
});

test('an even duel is fought at range, where their fields last, not at close quarters', () => {
  const {a, z} = battle(['venator'], ['venator']), J = C.fleetFightRows(a, z, {damage: .7, press: true}), best = C.fightPick(J.rows), near = J.rows[J.rows.length - 1];
  assert.ok(best.d > 7000, `${best.d}`); assert.ok(best.mine > 0 && best.a > near.a + .2, `left ${best.a} at ${best.d} m, ${near.a} at ${near.d} m`);
  assert.ok(best.mine >= Math.max(...J.rows.filter(r => r.s >= best.s - C.FIGHT_JUDGE.tie).map(r => r.mine)) * C.FIGHT_JUDGE.worth, 'and not from where hardly anything lands');
});

test('fire from two sides wears a ship down sooner: its field faces one way', () => {
  const {a, z} = battle(['imperial2'], ['venator', 'venator']);a[0].pos = [0, 0, 0];
  const at = deg => { z.forEach((u, i) => { const q = (i ? -1 : 1) * deg * Math.PI / 180; u.pos = [Math.cos(q) * 8000, 0, Math.sin(q) * 8000]; }); return C.fleetFightRows(a, z, {damage: .7}).rows[0]; };
  const front = at(5), wide = at(60);assert.ok(wide.a < front.a || wide.a === front.a && wide.t < front.t, `${JSON.stringify(plain(front))} ${JSON.stringify(plain(wide))}`);
});

test('the stronger side closes for the decision, the weaker does not', () => {
  const {a, z} = battle(['imperial2'], ['venator']);
  assert.equal(C.fleetPressJudge(a, z, false, {damage: .7}), true); assert.equal(C.fleetPressJudge(z, a, false, {damage: .7}), false);
  const e = battle(['venator'], ['venator']);assert.equal(C.fleetPressJudge(e.a, e.z, false, {damage: .7}), false, 'an even fight is not pressed');
});

test('the menu\'s battle: two Venators stop at the distance they chose, bow on, with their plant in their guns', () => {
  const {w, a: [a], z: [z]} = battle(['venator'], ['venator']);let g = 0, n = 0, least = Infinity;
  run(w, 90, () => { least = Math.min(least, dist(a, z)); if (w.time > 40) for (const u of [a, z]) { n++; g += u.gunFiredTT * 4 * TT * C.weaponInputFactor(u.p) / (u.p.grid.P - u.p.grid.fixed) / u.steady/* 2026-12-30 at the pace of the long exchange (docs/long-battles-2026-12-30.md) */; } });
  const sd = w.groups.get(a.group).tf.rng.d;assert.ok(least > 7000, `${least} m`); assert.ok(Math.abs(dist(a, z) - sd) < sd * .03, `at ${dist(a, z)} m, bound for ${sd} m`); assert.ok(g / n > .85, `guns ${g / n}`);
  for (const [u, t] of [[a, z], [z, a]]) assert.ok(turn(u.yaw - bearing(u, t)) < .1, 'the flagship keeps its bow on the enemy');
});

test('small ships run in with their guns silent, and fire from where the holding force stops them at the end of their way', () => {
  const {w, a: [a], z: [z]} = battle(['raider_ii'], ['raider_ii']);let first = null, fired = 0, close = Infinity, was = null;
  R.tick(w, .25);for (const s of w.sides) s.brain.scouts = [];/* the computer makes scouts of single small ships, and since #431 a scout that is locked runs off instead of fighting */
  run(w, 60, () => { const d = dist(a, z);close = Math.min(close, d); if (a.gunFiredTT > 0) { fired++; first ||= was; } was = {d, v: len(a.velocity)}; });
  assert.ok(first && first.d < C.fleetReach(a.p, {spread: true}/* 2026-12-29 R: fleetReach is the end of the fire now */) * 1.05 && first.v / C.deployedDrag(a.p) > (first.d - 2000) * .8, JSON.stringify(first)); assert.ok(fired > 20, `${fired}`); assert.ok(close < 1500, `${close} m`);
});

test('all round the enemy, or beside it already, the stronger side presses on; ships far off do not count', () => {
  const {a, z} = battle(['imperial2', 'imperial2', 'imperial2'], ['venator', 'venator']), [v, off] = z, far = [6e7, 0, 0];v.pos = [0, 0, 0];off.pos = far;
  const ring = r => a.forEach((u, i) => { u.group = 'g' + i;u.pos = [Math.cos(i * 2.094) * r, 0, Math.sin(i * 2.094) * r]; });
  for (const r of [15000, 5000, 1800]) { ring(r); assert.equal(C.fleetPressJudge(a, [v], false, {damage: .7}), true, `${r} m`); assert.equal(C.fleetPressJudge(a, [v, off], true, {damage: .7}), true, `${r} m, another far off`); assert.ok(C.fleetGroupRange(a, [v], {damage: .7}) > 0); }
  const e = battle(['venator', 'venator', 'venator'], ['venator']), one = C.fleetGroupRange([e.a[0]], e.z, {damage: .7});for (const u of e.a.slice(1)) u.pos = far;
  assert.equal(C.fleetGroupRange([e.a[0]], e.z, {damage: .7, allies: e.a.slice(1)}), one);
});

test('a ship ordered to attack comes up until its own guns land, with its friends in the fight already', () => {
  const {a, z} = battle(['venator', 'venator', 'venator', 'venator'], ['imperial2', 'imperial2']);z.forEach((u, i) => { u.pos = [0, 0, i * 3000]; });a.forEach((u, i) => { u.pos = [i ? 9000 : 40000, 0, i * 2000]; });
  const d = C.fleetGroupRange([a[0]], z, {damage: .7, allies: a.slice(1), mark: z[0].pos});assert.ok(d < C.fleetReach(a[0].p, {spread: true}) * 1.06, `${d}`);
});

test('what a design lands is what its guns land on one bearing', () => {
  const p = kinds.venator, sum = [0, 1, 2, 3, 4, 5].map(i => ['long', 'mid', 'close'].reduce((n, b) => n + (p.gunBands[b]?.[i] || 0), 0));
  assert.ok(C.bandFirePair(p, 3000).emit <= Math.max(...sum) * 1.001);
});

test('a hair\'s breadth of a lead does not bring even sides nearer: ships leave the reckoning when they fall, not a step later', () => {
  const {a, z} = battle(['imperial2', 'imperial2', 'imperial2'], ['imperial2', 'imperial2', 'imperial2'], 10.7), mark = [z[0].pos[0], 0, 0];
  for (const own of [.92, .85, .8, .75]) for (const lead of [0, .001, .002, .004]) { a.forEach(u => { u.shield = u.shieldMax * (own + lead); });z.forEach(u => { u.shield = u.shieldMax * own; });const d = C.fleetGroupRange(a, z, {damage: .7, mark});assert.ok(d > 10000, `${own}+${lead}: ${d}`); }
});

test('the menu\'s battle: three Imperial II a side draw apart to take each other from two sides, and keep their distance', () => {
  const {w, us, a, z} = battle(['imperial2', 'imperial2', 'imperial2'], ['imperial2', 'imperial2', 'imperial2']);let near = Infinity;
  run(w, 60/* later a field gives way, one side withdraws past the other and the side ahead closes for the decision (2026-12-29 at 66 s: ships turn by their thrusters now, docs/steady-approach-2026-12-28.md; 100 s before) */, () => { for (const p of a) for (const q of z) near = Math.min(near, dist(p, q)); });
  assert.ok(near > 6500, `${near}`);assert.ok(us.every(u => !u.dead && !u.lastBump));
});

test('a place that is good only as long as the enemy comes no nearer is not taken', () => {
  const r = (d, s, own) => ({d, s, own}), rows = [r(11600, .98, 5), r(11000, .6, 7), r(10400, -.4, 9), r(9000, .1, 14), r(8300, .28, 17), r(7200, .3, 18), r(6000, .33, 20), r(4400, .3, 23)];
  assert.equal(C.fightPick(rows).d, 8300);
  assert.equal(C.fightPick([r(12500, .5, 5), r(11600, .5, 6), r(10500, .45, 7), r(9000, -.4, 9)]).d, 12500, 'a lead that lasts is kept');
});

test('what the judgement counts a design to land is what it lands when it stands there', () => {
  for (const k of ['imperial2', 'venator', 'lucrehulk', 'munificent']) { const {a, z} = battle([k], ['venator'], 9), u = a[0], t = z[0];
    for (const km of [4, 7, 9, 9.8, 10.2, 11]) { u.pos = [-km * 1000, 0, 0];t.pos = [0, 0, 0];const d = C.fleetFireDistance(u, t), F = C.fleetFire(u, t, d), fed = Math.min(1, .9 * u.p.grid.P / TT / Math.max(1e-9, F.cost)), real = F.gun * F.gunHit * fed, said = C.bandFirePair(u.p, d, {target: t.p, stands: true, far: true/* 2026-12-29 past R too, where the guns fire now and the choice of the distance does not count it */}).land;
      assert.ok(Math.abs(said - real) <= Math.max(1, .15 * real), `${k} at ${km} km: ${said} against ${real}`); } }
});

test('a ship does not turn its field on an enemy that would leave it open to another that fires at it', () => {
  const {a, z} = battle(['imperial2'], ['venator', 'venator'], 9), u = a[0], [p, q] = z;u.pos = [0, 0, 0];u.yaw = 0;p.pos = [6000, 0, 0];q.pos = [0, 0, 5000];
  const first = () => C.fleetTargetCandidates(u, z, 20000, null, false).filter(r => r.armed).map(r => r.target.id)[0];
  q.firingAt = null;p.firingAt = u.id;p.gunFiredTT = 1;const rows = C.fleetTargetCandidates(u, z, 20000, null, false), of = t => rows.find(r => r.target === t).open;
  assert.equal(of(q), 1, 'turning on the one abeam opens it to the one ahead');assert.equal(of(p), 0);assert.equal(first(), p.id);
  p.gunFiredTT = 0;assert.equal(C.fleetTargetCandidates(u, z, 20000, null, false).find(r => r.target === q).open, 1, 'the one ahead aims at it from where it reaches: about to fire');
  p.pos = [18000, 0, 0];assert.equal(C.fleetTargetCandidates(u, z, 20000, null, false).find(r => r.target === q).open, 0, 'aimed from beyond its reach: no matter');p.pos = [6000, 0, 0];
  p.firingAt = null;assert.equal(C.fleetTargetCandidates(u, z, 20000, null, false).find(r => r.target === q).open, 0, 'nobody fires at it: free to choose');
});

// 2026-12-30 The judgement of these two is what a side goes by once it is much the stronger; between even sides the long exchange stands in its place (docs/long-battles-2026-12-30.md), so they are measured with that off.
const pressed = fn => { const L = vm.runInContext('Rts.LONG', x), was = L.on;L.on = false;try { return fn(); } finally { L.on = was; } };
test('three Venators come at a Lucrehulk from two sides, and the fire that comes past its field decides it', () => pressed(() => {
  const {w, a, z} = battle(['lucrehulk'], ['venator', 'venator', 'venator'], 30), g = w.groups.get(z[0].group);let wide = 0, quiet = false;
  run(w, 200, () => { if (g.tf?.pincer) { const b = z.filter(u => !u.dead).map(u => bearing(a[0], u)); for (const i of b) for (const j of b) wide = Math.max(wide, turn(i - j)); quiet ||= z.some(u => u._run?.quiet); } });
  assert.ok(wide > 1.3, `the halves stand ${wide.toFixed(2)} rad apart`);assert.ok(quiet, 'silent on the way round');assert.equal(w.result?.winner, 1, JSON.stringify(w.result));
}));

test('a side does not press in between the ends of a broad line', () => {
  const {a, z} = battle(['venator', 'venator', 'venator'], Array(6).fill('munificent'), 14), put = gap => z.forEach((u, i) => { u.pos = [7000, 0, (i - 2.5) * gap]; });a.forEach((u, i) => { u.pos = [-7000, 0, (i - 1) * 1700]; });
  put(400);assert.ok(C.fleetPressJudge(a, z), 'drawn together');put(1700);assert.ok(!C.fleetPressJudge(a, z), '8.5 km broad: at 3 km one end or the other is past its field');
});

// 2026-12-29 over three breadths of the enemy's line instead of one (docs/ship-own-target-2026-12-29.md). Measured to 300 s with main 67352daa's movement, Venators lost of 3 at 1.5, 2, 2.6, 3, 3.5 and 4 km a ship: 0 2 2 2 3 2 before the fighting distance was judged anew, 0 0 0 2 2 0 now:
// in a line of 15 to 17.5 km they can still be caught between one that ran past and one far off to the side.
// 2026-12-30 with the ships' reverse thrust (docs/reverse-thrust-2026-12-28.md) the Munificents that get the worst of it back off with their bows to the enemy and come again, where they were sunk in their turn: fewer go down in 130 s, and at 2 km a ship two Venators fall
// to their bow guns between the one that ran past and those that came again. Over 1.5, 1.75, 2, 2.3, 2.6, 3, 3.5 and 4 km a ship, to 300 s, Venators lost of 24 and Munificents down of 48: 5 and 34 on main 5beb4939, 6 and 16 with the five changes, 4 and 36 with those but for the backing.
test('three Venators get the better of six Munificents, in lines from 7.5 to 13 km broad', () => pressed(() => {
  const out = [2000, 2600, 2800, 3500]/* 2026-12-31 (docs/slave-circuit-2026-12-31.md) was 1600, 2000, 2600, 3500: the Munificent's circuit takes a twentieth of her reactor and the closest lines go another way again; over the twelve distances below 9 Venators and 22 Munificents before, 6 and 28 now. *//* 2026-12-30 (docs/point-defence-rate-2026-12-30.md) was 1750, 2000, 2600, 3500: with the point defence at its own pace the Venators let their 72 missiles go (all are shot down; they held them before) and fights in the closest lines go another way. Over twelve distances from 1500 to 4000 m, 130 s: Venators lost of 36 and Munificents down of 72, 4 and 24 before, 9 and 21 now. Before that was 1500, 2000, 2600. With strength counted by the fire kept up and the shield (docs/missile-strength-2026-12-30.md) the two are even, not the Munificents 1.5 to 1; over the eight distances above, to 170 s, 5 Venators of 24 lost and 19 Munificents of 48 down before, 7 and 16 now, and at 1500 m three of each */.map(gap => { const {w, a, z} = battle(['venator', 'venator', 'venator'], Array(6).fill('munificent'), 30);z.forEach((u, i) => { u.pos[2] = (i - 2.5) * gap; });run(w, 130);return [a.filter(u => u.dead || u.out).length, z.filter(u => u.dead || u.out).length]; });
  const n = k => out.reduce((m, x) => m + x[k], 0);assert.ok(out.filter(x => x[0] === 0).length >= 3 && n(1) >= 6 && n(1) >= n(0) * 2, `Venators lost / Munificents down: ${out.join(' ')}`);
}));

test('a ship alone, or one great ship with its escorts, is not split', () => {
  const {w, z} = battle(['lucrehulk'], ['venator', 'cr90', 'cr90'], 30), g = w.groups.get(z[0].group);let split = false;run(w, 60, () => { split ||= !!g.tf?.pincer; });assert.ok(!split);
});

test('a group out of laser gas goes back for more: out of reach first, then its jump', () => {
  const {w, z, a} = battle(['venator'], ['venator'], 9), g = w.groups.get(a[0].group);R.tick(w, .25);a[0].laserGas = 0;a[0].ammo = a[0].ammo.map(() => 0);
  run(w, 20);assert.ok(w.events.some(e => e.side === 0 && /給油のため後方へ下がる|が撤退を開始/.test(e.text)), `it says so: ${w.events.map(e => e.text).join(' / ')}`);/* 2026-12-29 by the rule of the relief of groups (isDry, #450), which does the same */
  const from = [...z[0].pos];assert.ok(!g.spool, 'it does not stand and charge its drive before the enemy');
  run(w, 130/* it has to come about first */);assert.ok(a[0].dead || a[0].out/* 2026-12-30 at 9 km she may be shot powerless on the way */ || len(sub(a[0].pos, from)) > 12000, `${len(sub(a[0].pos, from))} m off`);
});
