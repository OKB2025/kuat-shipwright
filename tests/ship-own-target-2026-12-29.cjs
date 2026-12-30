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

// 2026-12-29 (user 「任務群内でも各艦で移動と射撃があるはずだ」): docs/ship-own-target-2026-12-29.md
test('a ship that has come to rest turns to the enemy it fires at, not to the one the group is sent against', () => {
  const {w, a} = battle(Array(3).fill('venator'), Array(3).fill('venator'), 26);let n = 0, off = 0;
  run(w, 130, () => { for (const u of a) { const t = w.units.get(u.firingAt), v = u.velocity || [0, 0, 0];if (u.dead || !t || !(u.gunFiredTT > 0) || Math.hypot(v[0], v[2]) > 5) continue;off += turn(bearing(u, t) - u.yaw);n++; } });
  assert.ok(n > 600, `${n}`);assert.ok(off / n < .08, `${(off / n).toFixed(3)} rad off its own target on the average (.11 with every bow on the group's)`);
});
test('what a ship is doing: firing, moving, both or neither', () => {
  const {w, a} = battle(['imperial2'], ['venator'], 40), u = a[0], seen = new Set();run(w, 150, () => seen.add(R.shipDoes(w, u)));
  assert.ok(seen.has('move'), [...seen].join());assert.ok(seen.has('fire'), [...seen].join());assert.equal(R.shipDoes(w, null), null);u.dead = true;assert.equal(R.shipDoes(w, u), null);
});
test('a side reckons a fight won by how it goes from where the ships stand, not by adding up strength', () => {
  const {w, a, z} = battle(Array(3).fill('venator'), Array(6).fill('munificent'), 14), sum = l => l.reduce((n, u) => n + R.unitStrength(u), 0);
  a.forEach((u, i) => { u.pos = [-3500, 0, (i - 1) * 1700]; });z.forEach((u, i) => { u.pos = [3500, 0, (i - 2.5) * 1700]; });
  assert.ok(sum(a) < sum(z) * 1.1, 'no stronger to speak of by the sum');/* 2026-12-30 expectation changed (docs/missile-strength-2026-12-30.md): the sum took the six for the stronger by one volley of their great guns, 1.5 to 1; by the fire they keep up and their shields the two are about even */assert.ok(R.fightWon(w, 0, a[0].sys, [...w.units.values()]), 'their fields full, every enemy before them');
  const r = battle(Array(3).fill('venator'), Array(6).fill('munificent'), 14);r.a.forEach((u, i) => { u.pos = [-3500, 0, (i - 1) * 1700];u.shield = 0; });r.z.forEach((u, i) => { u.pos = [3500, 0, (i - 2.5) * 1700]; });
  assert.ok(!R.fightWon(r.w, 0, r.a[0].sys, r.us), 'their fields gone');
  const s = battle(Array(3).fill('venator'), Array(6).fill('munificent'), 14);s.a.forEach((u, i) => { u.pos = [0, 0, (i - 1) * 1700]; });s.z.forEach((u, i) => { u.pos = [i % 2 ? 4000 : -4000, 0, (i - 2.5) * 900]; });
  assert.ok(!R.fightWon(s.w, 0, s.a[0].sys, s.us), 'shot at from both sides');
});
