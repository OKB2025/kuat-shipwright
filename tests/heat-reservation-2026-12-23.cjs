// 2026-12-23 The cooling reserved for the heat converters goes by what each can reject NOW: with its S-foils folded, or with converters lost to damage, a craft or a ship at rest
// does not read its own heat as too much. docs/heat-converters.md 第 4 決定:「変換装置そのものの損傷・停電・Sフォイルの収納は、従来どおり能力（cap）に反映される」; docs/traffic-control-2026-12-09.md
// 回答 b (user「直して」): the governor reads what the next heat solve will reject. Before, the reservation was shared over the converters' rating while every reader multiplied it by the
// present capacity: a craft that stood with its wings folded for six seconds had its engines cut to a tenth, and nothing raised them again.
// Run: node --test tests/heat-reservation-2026-12-23.cjs
'use strict';
const assert = require('node:assert/strict'), path = require('node:path'), { test } = require('node:test');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), H = require('./helpers/engine-inline.cjs'), X = H(root), { C } = X;
const stored = async key => JSON.parse(JSON.stringify((await H.bundled(root, key, X)).profile));
// One unit, an enemy 2,000 km off that never comes near: `rest` seconds at rest, then `secs` seconds ordered to a far point ahead; the heat state after the rest and the speed gained.
function flight(p, { fold = null, lost = 0, emit = null, rest = 6, secs = 5 } = {}) {
  const u = C.fleetUnit('a', p.name, structuredClone(p), 0), far = C.fleetUnit('z', p.name, structuredClone(p), 1);
  far.pos = [1.9e6, 0, 9e5];
  u.order = { ...u.order, type: 'hold', fire: false, ...(emit ? { emit } : {}) };
  far.order = { ...far.order, type: 'hold', fire: false };
  if (fold != null) u.fo = { d: u.p.foils.map(() => fold), jam: u.p.foils.map(() => false), want: u.p.foils.map(() => fold) };
  const rated = u.p.heat.dis.reduce((n, d) => n + d.cap, 0), B = C.fleetBattle([u, far], true);
  let gone = 0;
  for (const d of u.p.heat.dis) if (d.m >= 0 && gone < lost * rated) { u.mods[d.m] = 0; gone += d.cap; }
  B.seed = 1;
  const run = T => { for (let t = 0; t < T - 1e-9; t += .25) C.fleetTick(B, .25, {}); };
  run(rest);
  const at = { runK: u.ht.runK ?? 1, engine: u.heatGov.engine, emit: u.ht.emit, made: u.ht.madeW, qJ: u.ht.qJ }, v0 = C.len(u.velocity);
  u.order = { ...u.order, type: 'move', point: [1.5e6, 0, 0] };
  u.maneuver = 1;
  run(secs);
  return { u, at, gained: C.len(u.velocity) - v0, lost: gone / rated };
}
test('a craft that stood with its wings folded has its engines ready', async () => {
  // the speed gained in five seconds of full thrust, folded wings to open ones: an X-wing's and a U-wing's folded wings nearly carry it, a B-wing's do not (.31, .37 and .16 before)
  for (const [key, least] of [['x_wing_remodel', .98], ['u_wing', .98], ['a_sf_01_b_wing', .4]]) {
    const p = await stored(key), folded = flight(p, { fold: 0 }), open = flight(p, { fold: 1 });
    assert.ok(p.foils?.length && p.heat.dis.some(d => d.fo >= 0 && d.cs < 1), `${key}: folding wings carry its converters`);
    assert.equal(folded.at.runK, 1, `${key}: at rest its heat is well within what the folded wings reject`);
    assert.equal(folded.at.engine, open.at.engine, key);
    assert.ok(folded.gained > least * open.gained && folded.gained < 1.001 * open.gained, `${key}: ${folded.gained} m/s folded, ${open.gained} m/s open`);
  }
});
test('a ship that lost converters is held only by what the others can reject', async () => {
  for (const key of ['dreadnaught', 'venator']) {
    const p = await stored(key), hurt = flight(p, { lost: 1 / 3 }), whole = flight(p);
    assert.ok(hurt.lost > .3 && hurt.lost < .45, `${key}: ${hurt.lost} of its converters gone`);
    assert.equal(hurt.at.runK, 1, `${key}: at rest the converters left are enough`);
    assert.ok(hurt.gained < whole.gained * .9, `${key}: at full thrust they are not`);
    assert.ok(hurt.u.ht.online !== false && hurt.u.ht.qJ < .5 * hurt.u.ht.capacityJ, `${key}: the store holds`);
  }
});
test('low emission still keeps the heat in the ship: the mode\'s own share stays out of the reservation', async () => {
  const p = await stored('dreadnaught'), quiet = flight(p, { emit: 'low' }).at, usual = flight(p).at;
  assert.ok(Math.abs(usual.emit / usual.made - 1) < .05, `it rejects what it makes: ${usual.emit} of ${usual.made}`);
  assert.ok(quiet.emit < .25 * usual.emit, `${quiet.emit} W against ${usual.emit} W`);
  assert.ok(quiet.qJ > usual.qJ * 10, 'the rest goes to the store');
});
