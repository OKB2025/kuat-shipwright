// 2026-12-23 #188 A strike wing on the strategic map runs in on its target at the speeds single craft use (Core.passRunSpeed), lines up again for its
// next run and comes home. With the thrust of 2026-12-21 (#170) a squadron in formation really reached its cruise speed: twelve X-wings crossed their target
// at 4 km/s, let 24 of their 72 torpedoes go, came about in circles that never lined up again and burned their fuel out there (the published version, and
// from above they let none go). Run: node --test tests/map-strike-runs-2026-12-23.cjs
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), { test } = require('node:test');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), D = require('./helpers/user-dreadnought.cjs');
const { C, R, data } = require('../scripts/update-ship-examples.cjs').loadRuntime(root), made = {};
// The craft as its design file gives it today, whatever version its stored figures have.
const craftKey = key => made[key] ||= (() => { const s = C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, 'data/examples', key, 'design.json.gz'))))); return R.registerDesignCraft(C.designCraftSnapshot(s, C.computeStats(s))); })();
function strike(key, approach, seconds) {
  const p = D.design(C).profile, info = { capital: false, sensor: 1, hyper: 1 }, own = (design, air = []) => ({ design, air, ground: [], troops: 0 });
  const w = R.createWorld({ region: 'kuat', seed: 13, sensors: false, designs: [{ key: 'own', name: 'Own', p, info }, { key: 'enemy', name: 'Enemy', p: JSON.parse(JSON.stringify(data.designs.venator.p)), info }], sides: [{ faction: 'rebel', ai: false }, { faction: 'empire', ai: false }], fleets: [[own('own', [{ craft: craftKey(key), n: 12 }])], [own('enemy')]] });
  const g = [...w.groups.values()].find(x => x.side === 0), h = [...w.groups.values()].find(x => x.side === 1), u = w.units.get(g.units[0]), e = w.units.get(h.units[0]);
  h.sys = e.sys = g.sys; e.pos = [u.pos[0] + 40000, u.pos[1], u.pos[2]]; e.yaw = Math.PI; for (const x of [g, h]) R.orderGroup(w, x.id, { type: 'hold' });
  const sq = u.squads.map(i => w.squads.get(i)), wing = w.wings.get(sq[0].wing), out = { rounds: 0, runs: 0, home: null, pass: Infinity, near: Infinity };
  R.orderWing(w, wing.id, { type: 'strike', target: e.id, approach }); const seen = new Set(); let last = '';
  while (w.time < seconds) {
    R.tick(w, .25); for (const m of w.missiles) if (m.craft && !seen.has(m.id)) { seen.add(m.id); out.rounds += m.n; }
    if (wing.phase !== last) { last = wing.phase; if (last === 'run') out.runs++; }
    for (const s of sq) if (s.state === 'out' && s.vel) { const d = C.len(C.sub(s.pos, e.pos)); if (d < out.near) { out.near = d; out.pass = C.len(s.vel); } }
    if (w.time > 60 && sq.every(s => s.state === 'docked' || !(s.n > 0))) { out.home = w.time; break; }
  }
  const f = sq[0].drive.fuelState; return { ...out, load: 12 * 6, n: sq.reduce((k, s) => k + s.n, 0), fuel: f.remainingKg / (f.capacityJ / f.specificEnergyJPerKg) };
}
for (const [approach, name] of [['bow', 'from the bow'], ['above', 'from above']]) test('twelve X-wings sent at a Venator ' + name + ' make three runs, let all their torpedoes go and come home', () => {
  const r = strike('x_wing_remodel', approach, 700);
  // 2026-12-23: every craft that comes home has let its six go. From above the point defence brings one down between its runs, with two still aboard (70 of 72).
  assert.ok(r.rounds >= 6 * r.n && r.rounds <= r.load, 'all six torpedoes of every craft that lived: ' + JSON.stringify(r)); if (approach === 'bow') assert.equal(r.rounds, r.load, 'and of all twelve from the bow'); assert.equal(r.runs, 3, 'two torpedoes a run');
  assert.ok(r.near < 2000 && r.pass < 1500, 'it passes close by, at the speed of a run: ' + Math.round(r.pass) + ' m/s at ' + Math.round(r.near) + ' m');
  assert.ok(r.home != null, 'the wing is back aboard: ' + JSON.stringify(r)); assert.ok(r.n >= 11, 'craft left ' + r.n); assert.ok(r.fuel > .2, 'fuel left ' + r.fuel);
});
