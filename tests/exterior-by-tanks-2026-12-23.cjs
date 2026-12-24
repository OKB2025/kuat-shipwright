// 2026-12-23 #187 the exterior's weight follows the fuel tanks (docs/exterior-by-tanks-2026-12-23.md).
// User:「推力を変更してるので小型機は外装を軽くして反応炉を小さくすれば軽量化されて速度も維持され、シールドも少なくなるのでは？」,「燃料タンクの密度により外装の重量が変わるように」.
//  - the hull, structures, wings, panels and framing weigh their own tabled weight + EXTERIOR_TANK_SHARE × the weight of the hypermatter tanks (contents and shell);
//  - a tank's compression raises its weight for its size (its density), so it raises the exterior's; equipment stays 8 times;
//  - the share leaves the bundled Imperial's exterior at the 8 times settled on 2026-12-21, and the bundled craft (uncompressed tanks) near their own weight.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), zlib = require('zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..'));
const { C } = require(path.join(root, 'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near = (a, b, rel = 1e-9, msg = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel + 1e-9, `${msg} ${a} != ${b}`);
const dry = S => S.mass - S.repulsorlift.mass;/* the repulsorlift is carried for the mass, without a part */
const ship = compress => {
  const s = C.newShip({ L: 300, W: 200, H: 160, assembly: true }, 'tanks'); s.parts = []; s.fits = []; s.nextId = 1; s.armor = { hull: 0, cit: 0 };
  C.placePart(s, 'struct', [100, 100, 0], [100, 60, 60], { form: 'box' }, false);
  s.parts.push({ id: s.nextId++, k: 'fuel', c: [200, 100, 0], d: 20, length: 20, capsule: true, ...(compress > 1 ? { compress } : {}) });
  s.parts.push({ id: s.nextId++, k: 'gen', c: [240, 100, 0], d: 10 });
  return s;
};

test('the exterior weighs its own weight plus a share of the tanks', () => {
  assert.equal(C.exteriorMassFactor(100, 0), 1); assert.equal(C.exteriorMassFactor(0, 100), 1);
  near(C.exteriorMassFactor(100, 50), 1 + C.EXTERIOR_TANK_SHARE * .5);
  const S = C.computeStats(ship(1)), own = 360000 * C.K.structDens;
  assert.ok(S.tankMass > 0); near(S.exteriorMass, own + C.EXTERIOR_TANK_SHARE * S.tankMass, 1e-6);
  near(S.info[1].materialMass, S.exteriorMass, 1e-9, 'the part list shows the same weight');
  const gen = C.partVolume({ k: 'gen', d: 10 }) * C.PARTS.gen.dens * C.STRUCTURE_MASS_FACTOR;
  near(dry(S), S.exteriorMass + S.tankMass + gen, 1e-6, 'the ship: exterior, tank and the reactor at 8 times');
});

test('a denser (more compressed) tank of the same size makes the exterior heavier, and nothing else', () => {
  const A = C.computeStats(ship(1)), B = C.computeStats(ship(4)), D = C.computeStats(ship(20));
  assert.ok(A.tankMass < B.tankMass && B.tankMass < D.tankMass);
  assert.ok(A.exteriorMassFactor < B.exteriorMassFactor && B.exteriorMassFactor < D.exteriorMassFactor);
  for (const [P, Q] of [[A, B], [B, D]]) {
    near(Q.exteriorMass - P.exteriorMass, C.EXTERIOR_TANK_SHARE * (Q.tankMass - P.tankMass), 1e-6);
    near(dry(Q) - dry(P), (1 + C.EXTERIOR_TANK_SHARE) * (Q.tankMass - P.tankMass), 1e-6, 'mass: the tank and what carries it');
  }
  near(A.volume, D.volume); near(A.hp, B.hp, .2, 'the strength is counted on the tabled weight, not on this factor');
});

test('bundled designs: the Imperial keeps 8 times, craft are near their own weight', () => {
  const load = k => C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, 'data/examples', k, 'design.json.gz')))));
  const I = C.computeStats(load('imperial')); near(I.exteriorMassFactor, 8, 2e-3, 'Imperial');
  near(I.accelG, 2300, 1e-3, 'its acceleration does not change');
  for (const k of ['x_wing_remodel', 'tie_ln_remodel', 'vulture_droid_remodel']) { const S = C.computeStats(load(k)); assert.ok(S.exteriorMassFactor > 1 && S.exteriorMassFactor < 1.05, `${k} ${S.exteriorMassFactor}`); }
});
