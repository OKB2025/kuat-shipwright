// 2026-12-23 #188: figures that still stood on the weights of before 2026-12-21 (#170 made structure and equipment 8 times, armour up to 640 times as heavy, and the
// thrust to match). Each is put back to what it meant; docs/weight-leftovers-2026-12-23.md lists them with their figures before and after.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), vm = require('vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..'));
const { C, R } = require(path.join(root, 'scripts/update-ship-examples.cjs')).loadRuntime(root), app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
const near = (a, b, rel = 1e-9, msg = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel + 1e-9, `${msg} ${a} != ${b}`);
const DREADNAUGHT = { then: 62422289, now: 251027421 };/* t: the bundled Dreadnaught when the scales below were set, and since #170 and #187 */

test('a trench battery weighs its machinery 8 times and its shells once, gun for gun', () => {
  for (const k of ['pd', 'single200']) {
    const one = C.fitSpec({ k }), group = C.fitSpec({ k, trenchAggregate: true, aggregateCount: 40 }); assert.ok(one.shellArmor.mass > 0, k);
    near(group.mass, one.mass * 40); near(group.shellArmor.mass, one.shellArmor.mass * 40, 1e-9, k + ': the shells of all 40'); near(group.shellArmor.area, one.shellArmor.area * 40); near(group.machineryMass, one.machineryMass * 40);
    near(group.mass - group.shellArmor.mass, (one.mass - one.shellArmor.mass) * 40, 1e-9, k + ': what is counted 8 times is machinery alone');
  }
});

test('the stores a ship draws by tonnage: the Dreadnaught draws what it drew', () => {
  const then = Math.round(DREADNAUGHT.then * .0005); assert.ok(Math.abs(R.unitDemand({ crew: 0, mass: DREADNAUGHT.now }).supply - then) <= 1, 'stores ' + R.unitDemand({ crew: 0, mass: DREADNAUGHT.now }).supply + ' / ' + then);
  assert.equal(R.unitDemand({ crew: 1000, mass: 0 }).supply, 400, 'provisions go by the crew as before'); assert.equal(R.unitDemand({ crew: 1000, mass: 0 }).people, 1000);
  assert.ok(Math.abs(R.unitDemand({ crew: 0, mass: DREADNAUGHT.now / 2 }).supply - then / 2) <= 1, 'in proportion');
});

test('a craft known only from the table meets the resistance of its own plant\'s field when its field is up, not that of 1e25 J', () => {
  let seen = 0; for (const [key, c] of Object.entries(R.CRAFT)) { const p = R.craftPowerOf(c); if (!p?.estimated || !(p.grid?.P > 0)) continue; seen++;
    near(C.deployedShieldShare(p), C.SHIELD_FIELD.capacityS * p.grid.P / C.DEPLOYED_SHIELD_REF_J, 1e-9, key); }
  assert.ok(seen >= 6, 'table craft seen: ' + seen); const laat = R.craftPowerOf(R.CRAFT.laat), v = C.deployedEquilibriumSpeed(laat.propulsion.massKg, laat.propulsion.ratedAccelMps2 ?? laat.propulsion.accelerationLimitMps2, C.deployedShieldShare(laat));
  assert.ok(v > 1000, 'the LAAT/i flies with its field up: ' + v + ' m/s');
});

test('高速 and 迎撃機 go by the acceleration the design shows', () => {
  const s = C.newShip({ L: 200, W: 80, H: 60, plan: 'rect', sec: 'rect' }, 'role'); s.armor = { hull: 0, cit: 0 };
  s.parts = [{ id: 1, k: 'gen', c: [120, 30, 0], d: 12 }, { id: 2, k: 'engineCore', c: [30, 30, 0], d: 20, length: 30, dir: [-1, 0, 0], reactor: 1, ratedInputW: 1e20, propulsionModelVersion: 1, driveProfileId: 'standard', machineryGradeId: 'dense' }, { id: 3, k: 'engine', c: [2, 30, 0], d: 14, nozzleLength: 4, dir: [-1, 0, 0], machineryId: 2, propulsionModelVersion: 1 }, { id: 4, k: 'fuel', c: [160, 30, 0], d: 10 }];
  s.fits = [{ id: 5, k: 'single200', p: [100, 60, 0], a: 2, ped: 0, base: 0, low: 0 }]; s.nextId = 6;
  let last = null; for (const input of [1e18, 1e20, 3e21, 3e22]) { s.parts[1].ratedInputW = input; const S = C.computeStats(JSON.parse(JSON.stringify(s))); assert.equal(S.cls.role === '高速', S.accelG >= 3000, `${S.accelG} G reads ${S.cls.role}`); last = S; }
  assert.ok(last && last.cls.name, 'the class name stays');
});

test('the performance bars are of use again: 4,000 G fills 速力, and equal guns on the Dreadnaught\'s old and new weight fill 火力 alike', () => {
  const a = app.indexOf('const FIREPOWER_SCALE'), b = app.indexOf('function designAccelerationG', a); assert.ok(a > 0 && b > a);
  const cx = vm.createContext({ C, Math, Number }); vm.runInContext('function catalogStats(S){return S;}function launcherVolleyTT(){return 0;}' + app.slice(a, b), cx);
  const S = x => ({ mass: 1e6, alphaBest: 0, accelG: 0, shieldCapacity: 0, armorHull: 0, protectedFrac: 0, cls: { hangarFrac: 0 }, vuln: 0, ...x }), bar = (x, k) => vm.runInContext('scores', cx)(S(x)).find(r => r.k === k).v;
  near(bar({ accelG: 4000 }, '速力'), 100); near(bar({ accelG: 1000 }, '速力'), 25); near(bar({ accelG: 9000 }, '速力'), 100);
  near(bar({ alphaBest: 5000, mass: DREADNAUGHT.now }, '火力'), 100 * (1 - Math.exp(-5000 / (DREADNAUGHT.then / 1e6) / 100)), 1e-9, 'as it was at the old weight');
  const [fast, slow] = C.HYPER_CLASS_LIMITS; near(bar({ hyperClass: fast }, '超空間'), 100); near(bar({ hyperClass: slow }, '超空間'), 0); assert.equal(bar({ hyperClass: null }, '超空間'), 0, 'no drive');
  near(bar({ hyperClass: 2 }, '超空間') - bar({ hyperClass: 4 }, '超空間'), bar({ hyperClass: 6 }, '超空間') - bar({ hyperClass: 12 }, '超空間'), 1e-9, 'twice the class, the same step'); assert.ok(bar({ hyperClass: 11.2 }, '超空間') > 20, 'a TIE/D\'s drive shows');
});
