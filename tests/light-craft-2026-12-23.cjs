// 2026-12-23 #188 The bundled small craft with the reactors and engines their present weight needs. User: 「推力を変更してるので小型機は外装を軽くして反応炉を小さくすれば
// 軽量化されて速度も維持され、シールドも少なくなるのでは？」 and「1は小さく」. 2026-12-21 (#170) made structure and equipment 8 times as heavy and gave the engines about 6 times the thrust
// for the same watts; the craft kept their reactors. Now each makes the acceleration its design made when it was handed over (before #170), and the solar panels of the TIEs, which
// gained the same thrust without paying for it, give what they gave before. docs/light-craft-2026-12-23.md. Run: node --test tests/light-craft-2026-12-23.cjs
'use strict';
const assert = require('node:assert/strict'), path = require('node:path'), { test } = require('node:test');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), H = require('./helpers/engine-inline.cjs'), X = H(root), { C } = X;
// The delivered designs' acceleration (G), worked out by the version of 2026-12-20, before the weights rose.
const HANDED_OVER = { a_sf_01_b_wing: 2413, a_wing_remodel: 5159, arc_170: 2608, btl_a4: 2708, btl_b: 2719, clone_z_95_remodel: 3344, droid_tri_fighter: 3656, hyena_bomber_remodel: 2280, tie_avenger_prototype: 4531, tie_d: 4233, tie_in_remodel: 4214, tie_ln_remodel: 4001, tie_sa: 2393, u_wing: 2600, v_19_torrent_remodel: 4730, v_wing_remodel: 5201, vulture_droid_remodel: 4027, x_wing_remodel: 3722 };
// Their reactors' output (W) as handed over: the panels of the TIEs are not in it.
const REACTOR_WAS = { x_wing_remodel: 3.7526e17, tie_ln_remodel: 5.007e16, tie_sa: 3.3453e17, a_wing_remodel: 1.6704e17 };
test('every bundled small craft makes the acceleration of the design as it was handed over', async () => {
  for (const [key, G] of Object.entries(HANDED_OVER)) {
    const S = (await H.bundled(root, key, X)).displayStats;
    assert.ok(Math.abs(S.accelG / G - 1) < 5e-3, `${key}: ${S.accelG} G, handed over at ${G}`);
    assert.ok(S.MGLT > 250 && S.MGLT < 320, `${key}: ${S.MGLT} MGLT`);
  }
});
test('with a smaller reactor: the field is ten seconds of it, and the panels are a small part of a TIE\'s power', async () => {
  for (const [key, was] of Object.entries(REACTOR_WAS)) {
    const S = (await H.bundled(root, key, X)).displayStats, reactor = S.power - (S.solarPower || 0); assert.ok(reactor < was * .9, `${key}: ${reactor} W, was ${was}`);
  }
  const x = (await H.bundled(root, 'x_wing_remodel', X)).displayStats; assert.ok(Math.abs(x.shieldCapacity / (x.power * C.SHIELD_FIELD.capacityS) - 1) < 1e-9);
  const t = (await H.bundled(root, 'tie_ln_remodel', X)).displayStats; assert.ok(t.solarPower / t.power < .35, 'it was .56 of the power: ' + t.solarPower / t.power);
  assert.ok(Math.abs(C.SOLAR.W * C.THRUST_SCALE / (6e14 * 6.1184) - 1) < 1e-12, 'a panel gives the thrust it gave before the engines were raised');
});
