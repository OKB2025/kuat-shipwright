const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {test} = require('node:test');
const root = path.resolve(__dirname, '..');
const {C, R} = require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const plain = value => JSON.parse(JSON.stringify(value));
const near = (a, b) => assert.ok(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(1e-10, Math.abs(b) * 1e-8), `${a} != ${b}`);

// Actual saved-shape geometry, real reactor/fuel, real conduits and shared
// charging volume. No profile power or weapon coefficient is invented here.
function design(counts = [{kind: 'monCal34', count: 100}], height = 80, {marks = false/* the profile as Core makes it */} = {}) {
  const ship = C.newShip({L: 8000, W: 2000, H: 1000, plan: 'rect', sec: 'rect', bowW: 1, bowH: 1, stern: 1}, 'Compact trench combat');
  ship.autoHabitation = false; ship.detail = 0;
  ship.parts = [{id: 1, k: 'gen', c: [4000, 500, 0], d: 1000}, {id: 2, k: 'fuel', c: [6000, 500, 0], d: 500}, {id: 3, k: 'pump', c: [4000, 500, 620], d: 205}];
  /* 2026-12-05 fixture changed (parts consolidation, decision 11; docs/parts-consolidation-2026-12-05.md): every gun now runs on laser gas, so the
     rows were silent with no tank (no outgoing packet in 480 steps). A 10^6 m³ tank (4.9e5 TT) holds far more than any test here fires. */
  ship.fits = []; ship.hatches = []; ship.nextId = 5;/* 2026-12-08 #82 (user「レーザーガスを貯蔵区画に統合」): the laser-gas device is retired; the same 1000000 m³ of gas is held by a storage zone */require('./helpers/store-gas.cjs').loadGas(C,ship,1000000);
  const configured = C.configureTrenchArmament(ship, {hostId: 'hull', newTrench: {side: 'both', from: .1, to: .9, level: .5, height, depth: 100, mode: 'split'}, counts});
  assert.equal(configured.ok, true, configured.error);
  const stats = C.computeStats(ship), profile = C.fleetProfile(stats, ship.name, ship);
  if (marks) return {ship, stats, profile};
  /* 2026-11-29 fixture changed (gun stage 2, docs/gun-power-heat-spec-2026-11-28.md): a ship directs one turret unless it has more fire control, and
     a battery of N guns counts N; a row not directed fires by eye out to 2 km only. These fixtures test the rows' geometry and ledger at 4 km, so their rows are directed. */
  for (const m of profile.surface?.mounts || []) delete m.controlled;/* 2026-12-25 (user「主砲管制枠の機能を無くす」, docs/main-gun-choice-2026-12-25.md): the count is retired and a row fires by eye alone whatever its mark says, so the mark is taken off here: a mount without one is held by no gate */
  /* 2026-12-04 fixture changed (G-5, docs/judgment-audit-2026-12-04.md; user「古い判定、誤った判定を全て作り直して」): a ship in battle now counts its
     directed guns again from what stands (Core fireControlSlotsNow over p.fireControlSlots/p.fireControlOrder), and the marks above no longer decide.
     This hull has no bridge or fire-control room, so its 50-gun rows fell outside the count and stopped firing at 4 km. The record is taken off so the
     marks decide again, as for a profile made before G-5; the recount itself is tested in tests/fire-control-battle.cjs. */
  /* 2026-12-25: the count is retired; there is no record left to take off */
  /* 2026-12-07 fixture changed (Q-9, docs/judgment-audit-2026-12-04.md): the fleet table (gun bands and rule rows, a row fired by eye carrying the 2 km
     eye range) is now built from the mounts when the profile is made. The marks above are set after that, so the table is built again from them
     (Core fleetFireTable), or the rows kept the eye range and the decision paths saw no fire at 4 km. */
  C.fleetFireTable(profile, stats);
  /* 2026-12-06 fixture changed (user「ロック可能なのはチャンネル枠数」, docs/gun-control-lock-2026-12-06.md): a gun lock now takes a tracking slot. This hull has
     no tracking sensor (0 slots), so its directed rows could not lock and fell silent at 4 km. One ISD-72x-sized dome is added to the profile, as
     tests/fleet-missiles-arrive.cjs does. 2026-12-25: a lock needs no slot any more; the dome stays in the fixture so that its other figures stay as they were. */
  profile.modules = [...profile.modules, {k: 'sensor', name: 'ISD-72x-sized dome (test fixture)', size: 31527, trackVol: 30340, share: 1, at: .5, domain: 'main'}];
  return {ship, stats, profile};
}
let small, large, mixed;
function fixtures() {
  small ||= design(); large ||= design([{kind: 'monCal34', count: 10000}], 120/* 2026-12-17 R24 turret swap (user「モンカラマリの砲と40TTの８連装は何故変わってないのか」→ 55A replaced by the R24 model): old 80 m trench, now 120 m for this fixture only, because the R24 monCal34 seat is 14.76 × 8.08 m (was 8.55 × 6 m) and 10,000 of them no longer fit an 80 m opening (configureTrenchArmament: 砲座の幅と高さを保った列をトレンチ開口に収容できません); the small and mixed fixtures still fit and keep 80 m */);
  mixed ||= design([{kind: 'monCal34', count: 11}, {kind: 'pd', count: 1001}]);
  return {small, large, mixed};
}
function unit(profile, id = 'attacker', team = 0) {
  const u = C.fleetUnit(id, id, profile, team);
  u.pos = [0, 0, 0]; u.yaw = 0; u.crew = profile.crewNeed;
  u.order = {...u.order, type: 'hold', power: 'weapons', fire: true};
  // 2026-12-06 gun control (docs/gun-control-lock-2026-12-06.md, user「主砲管制砲撃にはロックが必要」): a directed gun fires past 2 km only with its lock
  // held. These rows are directed and their targets stand 4 km off, so a firing unit holds its lock on 'target' (the steps below call the power
  // step directly, which never locks); this helper first set none (expectation change, reviewed with the gun-control PR).
  if (id !== 'target') u.gunLock = {target: 'target', since: -C.GUN_LOCK.acquireS, at: 0};
  return u;
}
// 2026-11-24 gun rules: each gun reaches its own range. The 34 TT ball gun of these rows holds its bolt to 4.4 km and is gone at
// 7.4 km (its 10.3 m barrel is barely over its least coil), so the targets stand 4 km off the centre line (they stood at 8 km,
// inside the old 40 km band) and the bow target, which tests the arc and not the range, at 7 km.
const RANGE = 4000, BOW_RANGE = 7000;
function target(profile, z = RANGE) {const t = unit(profile, 'target', 1); t.pos = [0, 0, z]; t.order.fire = false; return t;}

test('100 to 10000 mounts retain bounded groups, physical rows and runtime modules while totals scale exactly once', () => {
  const {small: a, large: b} = fixtures();
  for (const x of [a, b]) {
    assert.equal(x.ship.parts.length, 3/* 2026-12-08 #82 was 4: the fixture's laser gas tank part is retired, its gas is held by a storage zone (no part) */); assert.equal(x.ship.fits.length, 2);
    assert.equal(C.weaponCapacitors(x.ship).filter(p => p.trenchChargeRow).length, 2);
    assert.equal(x.profile.surface.mounts.length, 2);
    assert.ok(x.profile.surface.mounts.every(m => m.muzzles.length <= 8 && m.trenchAggregate));
  }
  // 2026-12-16 #135 expectation changed: the crew's quarters are deck rooms (one module a deck and quarter of the length that houses anyone), so the larger
  // crew of 10,000 mounts lives on more of them. Those are bounded by the decks, not by the mounts: the other modules stay equal, the quarters at most 4 a deck.
  const noQ = x => x.profile.modules.filter(m => m.k !== 'quarters');
  assert.equal(noQ(a).length, noQ(b).length);
  for (const x of [a, b]) assert.ok(x.profile.modules.filter(m => m.k === 'quarters').length <= 4 * C.deckFrame(x.ship).n);
  for (let i = 0; i < a.profile.surface.mounts.length; i++) {
    const m = a.profile.surface.mounts[i], n = b.profile.surface.mounts[i];
    for (const k of ['gun', 'power', 'capacity', 'barrels', 'aggregateCount']) near(n[k], m[k] * 100);
    near(n.boltTT, m.boltTT);
  }
  const f = b.ship.fits[0], base = C.fitSpec({k: f.k});
  near(C.fitSpec(f).tt, base.tt * f.aggregateCount);
  near(C.fitSpec(f).power, base.power * f.aggregateCount);
  assert.equal(b.profile.profileVersion, C.FLEET_PROFILE_VERSION);
});

test('2026-12-25: a trench row of a real design fires by eye alone, as far as the ship sees; its own ordinary gun fires to its range (user 2026-12-04「砲列は自動攻撃に限定」)', () => {
  const {profile} = design(undefined, undefined, {marks: true}), rows = profile.surface.mounts.filter(m => m.trenchAggregate);
  assert.equal(rows.length, 2); assert.deepEqual(plain(rows.map(m => m.controlled)), [false, false], 'marked by Core itself');
  const u = C.fleetUnit('a', 'Row', plain(profile), 0), foe = C.fleetUnit('b', 'Row', plain(profile), 1), sees = C.shipEyeM(u); assert.ok(sees >= 1000 && sees <= 2000, String(sees));
  const fire = Object.values(profile.gunBandRules).flatMap(q => Object.values(q)).filter(q => q.w > 0 || q.w?.some?.(v => v > 0)); assert.ok(fire.length > 0); assert.ok(fire.every(q => q.eyeM > 0 && q.eyeM <= 2000), JSON.stringify(fire));
  const gun = {id: 'gun', k: 'triple40', gun: 1, ion: 0, controlled: true};
  for (const [d, seen, row] of [[4000, 1, 0], [sees * .99, 1, 1]]) { foe.pos = [d, 0, 0]; u.gunLock = {target: 'b', since: 0, at: 10}; assert.equal(C.mountFireGate(u, foe, rows[0], d) > 0 ? 1 : 0, row, `the row at ${d} m`); assert.equal(C.mountFireGate(u, foe, gun, d) > 0 ? 1 : 0, seen, `an ordinary gun at ${d} m`); }
});
test('odd mixed totals share one actual capacitor per side without duplicating its stored energy', () => {
  const {mixed: x} = fixtures(), caps = C.weaponCapacitors(x.ship).filter(p => p.trenchChargeRow);
  assert.equal(x.ship.fits.length, 4); assert.equal(caps.length, 2);
  for (const kind of ['monCal34', 'pd']) {
    const rows = x.ship.fits.filter(f => f.k === kind), wanted = kind === 'pd' ? 1001 : 11;
    assert.equal(rows.reduce((n, f) => n + f.aggregateCount, 0), wanted);
    assert.equal(rows[0].aggregateCount - rows[1].aggregateCount, 1);
  }
  // 2026-11-25 a laser has no feed compartment (user decision): the charge rows hold the turbolasers' volleys alone, and a point
  // defence group's capacity is its own volley, with no room behind it.
  { const fed = new Set(x.ship.fits.filter(f => C.needsCapacitor(f)).map(f => f.id)), cap = keep => x.profile.surface.mounts.filter(m => fed.has(m.id) === keep).reduce((n, m) => n + m.capacity, 0);
    near(cap(true), caps.reduce((n, p) => n + C.partVolume(p), 0) * C.CHARGE_TT_M3); near(cap(false), x.ship.fits.filter(f => !fed.has(f.id)).reduce((n, f) => n + C.fitSpec(f).tt, 0)); for (const p of caps) assert.equal(p.weaponIds.length, 1); }
  const capModules = x.profile.modules.filter(m => m.k === 'capacitor');
  assert.equal(capModules.length, 2);
  /* 2026-11-25 each row is linked to the one group it feeds (the turbolasers of its side) */assert.ok(capModules.every(m => m.links.length === 1));
  assert.equal(new Set(capModules.flatMap(m => m.links)).size, 2);
});

test('port and starboard rows use the real opening, range and bounded per-muzzle obstruction rather than one center ray', () => {
  const {small: x} = fixtures(), u = unit(x.profile), mounts = x.profile.surface.mounts;
  const port = target(x.profile, -RANGE), stbd = target(x.profile, RANGE), fore = target(x.profile); fore.pos = [BOW_RANGE, 0, 0];
  /* 2026-12-17 R24 turret swap (user「最低口径と最低コイル長もなくして、PDFの式のみで」, answer「R まで（推奨）」): old 4 km < holdM and 7 km < rangeM < 8 km (beyond-range probes at 8 km and 100 km), now holdM is gone (0) and rangeM is the PDF's R = 5 s × v (monCal34 1,467 km), so the beyond-range probes stand just past R and at 2 R */
  const R = C.FITS.monCal34.gunRule.rangeM;
  for (const kind of ['monCal34']) {const r = C.FITS[kind].gunRule; assert.ok(r.holdM === 0 && BOW_RANGE < r.rangeM, kind + ' reach'); near(r.rangeM, C.GUN_RULES.r24.tlHalfS * r.boltMps);}
  assert.ok(C.fleetFire(u, port, RANGE).gun > 0); assert.ok(C.fleetFire(u, stbd, RANGE).gun > 0); const E = C.gunReachM(C.FITS.monCal34.gunRule);/* 2026-12-29 (expectation changed; user「ターボレーザーが実際に届いてる距離まで射程を広げて」, docs/turbolaser-reach-2026-12-29.md): nothing was fired past R; now the guns fire on out to where a tenth of a bolt is left, while it is worth it */assert.ok(E > 3 * R);assert.equal(C.fleetFire(u, target(x.profile, E * 1.01), E * 1.01).gun, 0, 'beyond the gun\'s own range nothing is fired');
  assert.equal(C.fleetFire(u, fore, BOW_RANGE).gun, 0);
  assert.equal(C.fleetFire(u, target(x.profile, 2 * E), 2 * E).gun, 0);
  const mount = mounts.find(m => m.normal[2] > 0), probe = {...u, p: {...x.profile, surface: {...x.profile.surface, mounts: [mount]}}}, open = C.fleetFire(probe, stbd, RANGE).gun;
  assert.ok(open > 0);
  // Four sample bins are moved inside the opposite wall. Their integer
  // populations differ because eight bins represent fifty actual mounts.
  const obstructed = {...mount, muzzles: mount.muzzles.map((p, i) => i % 2 ? [p[0], p[1], -1100] : p)};
  probe.p = {...probe.p, surface: {...probe.p.surface, mounts: [obstructed]}};
  const totalWeight = mount.muzzleWeights.reduce((n, weight) => n + weight, 0);
  const openWeight = mount.muzzleWeights.reduce((n, weight, i) => n + (i % 2 ? 0 : weight), 0);
  near(totalWeight, 1); near(mount.aggregateCount, 50); near(openWeight * mount.aggregateCount, 24);
  const reduced = C.fleetFire(probe, stbd, RANGE); near(reduced.gun, open * openWeight / totalWeight);
  C.fleetPowerStep(probe, C.fleetSystems(probe), stbd, reduced.cost, .25);
  const fired = probe.surfaceLastFire.gun; assert.ok(fired > 0);
  for (let serial = 0; serial < 8; serial++) {
    probe.trenchShotSerial = serial;
    const packets = C.fleetWeaponPackets(probe, fired, 0, stbd);
    near(packets.reduce((n, p) => n + p.gun, 0), fired);
    assert.ok(packets.every(p => p.sourceMuzzle[2] > 0), 'blocked samples never become the actual emitted packet origin');
  }
});

test('actual reactor input charges empty shared banks and funds firing and weapon waste heat through one ledger', () => {
  const {small: x} = fixtures(), u = unit(x.profile), t = target(x.profile), dt = .25;
  u.energy = 0; u.surfaceBanks = Object.fromEntries(x.profile.surface.mounts.map(m => [m.id, 0]));
  const beforeFuel = C.shipFuelAvailableEnergyJ(u), F = C.fleetFire(u, t, RANGE);
  assert.ok(F.gun > 0 && F.runtime); let energyBefore = 0;/* 2026-11-28 expectation changed (docs/gun-power-heat-spec-2026-11-28.md): a gun now charges at the rated power of its turret, so a big shot takes seconds to fill from empty and a single 0.25 s step may fire nothing; the step is repeated until a shot is made (at most two minutes) and the same ledger is then checked on that step */
  for (let i = 0; i < 480; i++) {energyBefore = u.energy; u.ht && (u.ht.e.weapon = 0); C.fleetPowerStep(u, C.fleetSystems(u), t, F.cost, dt); if (u.surfaceLastFire?.spent > 0) break;}
  assert.ok(u.pw.wpn > 0); assert.ok(u.surfaceLastFire.spent > 0); assert.ok(u.surfaceLastFire.charged > 0);
  near(u.surfaceLastFire.charged * C.weaponInputFactor(x.profile) * C.TT / dt, u.pw.wpn);
  /* 2026-11-29 expectation changed (gun stage 1b): a turret takes w(f) of its input as heat, so the banks gain what is stored (surfaceLastFire.storedTT), no more than the input */
  near(u.energy, energyBefore + u.surfaceLastFire.storedTT - u.surfaceLastFire.spent); assert.ok(u.surfaceLastFire.storedTT <= u.surfaceLastFire.charged * (1 + 1e-9));
  // 2026-11-24 (user「艦内に行く熱は圧縮分のエネルギーの5%で」): a turbolaser's firing heat is 5% of the confinement's share of its
  // input, 0.05 x c / (1 + c) with c = barrel / 19 m, carried by the profile as weaponWaste (was HEAT.waste.weapon, 5% of the input).
  {const r = C.FITS.monCal34.gunRule; near(r.chargeHeat, C.GUN_RULES.r24.tlHeat); near(r.heatFrac, r.chargeHeat / (1 + r.chargeHeat))/* 2026-12-17 R24 turret swap (user「充電の圧縮率も無くして、発熱量の損失分のみの追加」): old heatFrac = 2 × 5 % × o / (1 + o) with o = (1 + barrel ÷ 19 m) × feedK × compression − 1, now the PDF's charging heat loss of a TL, 3 % of the stored shot: heatFrac = 0.03 ÷ 1.03 *//* 2026-11-28 expectation changed (docs/gun-power-heat-spec-2026-11-28.md): the shot carries the compression for its range (gunRule.compression) and the heat share is the loss at the rated power, twice the cold loss */; near(x.profile.weaponWaste, r.heatFrac); assert.ok(x.profile.weaponWaste < C.HEAT.waste.weapon);}
  /* 2026-11-29 expectation changed (gun stage 1b): the ship's weapon heat of the step is what the turrets shed (their stores take w(f) of the input) and the lasers' heat share; the stores keep the rest */
  near(u.ht.e.weapon, u.surfaceLastFire.turretHeatJ + u.surfaceLastFire.laserHeatJ); assert.ok(u.ht.e.weapon <= Math.max(x.profile.weaponWaste, C.GUN_HEAT.wMax) * u.pw.wpn * dt * (1 + 1e-9) + Object.values(u.surfaceTurretHeatJ || {}).reduce((n, J) => n + J, 0));
  assert.ok(C.shipFuelAvailableEnergyJ(u) < beforeFuel);
  const depleted = unit(x.profile); depleted.energy = 0; depleted.surfaceBanks = Object.fromEntries(x.profile.surface.mounts.map(m => [m.id, 0]));
  for (const fuel of depleted.fuel?.sources || []) fuel.remainingJ = 0;
  // Physical source destruction must deny the existing power route even when
  // the compact count still advertises a nonzero rated weapon demand.
  x.profile.modules.forEach((m, i) => {if (m.k === 'reactor') depleted.mods[i] = 0;});
  C.fleetPowerStep(depleted, C.fleetSystems(depleted), t, F.cost, dt);
  assert.equal(depleted.surfaceLastFire.spent, 0); assert.equal(depleted.surfaceLastFire.charged, 0);
});

test('one shared-row hit reduces both weapon shares once, while weapon destruction remains local to that group', () => {
  const {mixed: x} = fixtures(), u = unit(x.profile), mounts = x.profile.surface.mounts;
  C.surfaceMountEnergy(u, mounts[0].id); const ci = x.profile.modules.findIndex(m => m.k === 'capacitor'), cap = x.profile.modules[ci];
  const affected = mounts.filter(m => cap.links.includes(m.module)), other = mounts.filter(m => !cap.links.includes(m.module));
  /* 2026-11-25 the row serves the turbolasers of its side alone (a laser has no feed compartment): one group is affected, and the point defence groups keep their charge with the others. Two fed kinds sharing a row is checked in tests/trench-armament-core.cjs (monCal34 with monCal80). */assert.equal(affected.length, 1); assert.ok(affected.every(m => C.needsCapacitor(x.ship.fits.find(f => f.id === m.id)))); assert.ok(other.some(m => !C.needsCapacitor(x.ship.fits.find(f => f.id === m.id)))); const lost = affected.reduce((n, m) => n + m.capacity / 2, 0);
  u.mods[ci] = .5; C.surfacePowerStep(u, null, null, 0, 0, 0);
  for (const m of affected) near(C.surfaceMountEnergy(u, m.id), m.capacity / 2);
  for (const m of other) near(C.surfaceMountEnergy(u, m.id), m.capacity);
  near(u.surfaceReleasedTT, lost); C.surfacePowerStep(u, null, null, 0, 0, 0); near(u.surfaceReleasedTT, lost);
  u.mods[ci] = 0; C.surfacePowerStep(u, null, null, 0, 0, 0);
  for (const m of affected) assert.equal(C.surfaceSpend(u, m.id, m.boltTT).ok, false);
  assert.ok(other.every(m => C.surfaceSpend(u, m.id, m.boltTT).ok));
  const damaged = other[0], intact = other[1]; u.mods[damaged.module] = 0;
  assert.equal(C.surfaceSpend(u, damaged.id, damaged.boltTT).ok, false); assert.ok(C.surfaceSpend(u, intact.id, intact.boltTT).ok);
});

test('actual trench patch hits damage its shared logical weapon module without a visible gun mesh', () => {
  const {mixed: x} = fixtures(), profile = plain(x.profile), u = unit(profile);
  for (const patch of profile.surface.patches) patch.armor.thickness = 0;
  const device = profile.surface.devices.find(d => d.embedded), untouched = profile.surface.mounts.find(m => m.module !== device.module && m.normal[2] * device.normal[2] < 0);
  assert.ok(device && untouched); const ctx = {time: 1, rand: () => 1, ev() {}, sunk() {}, out() {}};
  C.surfaceHit(ctx, u, device.wallPoint || device.center, profile.hp * .1);
  assert.ok(u.mods[device.module] < 1); assert.equal(u.mods[untouched.module], 1);
});

test('bounded actual trench-origin packets conserve gun and ion totals in direct damage routing and fleet combat', () => {
  const {small: x} = fixtures(), u = unit(x.profile), t = target(x.profile), F = C.fleetFire(u, t, RANGE), dt = .25;
  C.fleetPowerStep(u, C.fleetSystems(u), t, F.cost, dt);
  const packets = C.fleetWeaponPackets(u, 17, 3);
  assert.ok(packets.length <= x.profile.surface.mounts.length + 1);
  near(packets.reduce((n, p) => n + p.gun, 0), 17); near(packets.reduce((n, p) => n + p.ion, 0), 3);
  const physical = packets.filter(p => p.trenchAggregate); assert.ok(physical.length > 0);
  for (const p of physical) {assert.ok(p.sourceMuzzle[2] > 0); assert.deepEqual(plain(p.point), plain(C.add(u.pos, p.sourceMuzzle)));}
  const inc = C.combatIncoming(), amount = {sf: 20 * dt, hull: 17 * dt, ion: 3 * dt, direct: 4};
  C.combatAddWeapons(inc, t, u, amount, 17, 3, dt, null);
  for (const k of ['sf', 'hull', 'ion', 'direct']) near(inc[k], amount[k]);
  assert.ok(inc.hits.length > 0 && inc.hits.length <= packets.length + 1);
  const a = unit(x.profile, 'A'), b = target(x.profile), battle = C.fleetBattle([a, b], true), before = b.hp;
  let outgoing = [];/* 2026-11-28 expectation changed (docs/gun-power-heat-spec-2026-11-28.md): a gun now charges at the rated power of its turret, so a big shot takes seconds to fill from empty and a single 0.25 s step may fire nothing; the step is repeated until a shot is made (at most two minutes) and the same ledger is then checked on that step */
  for (let i = 0; i < 480 && !outgoing.length; i++) outgoing = C.fleetTick(battle, dt, {collide: false}).filter(s => s.from === a.id && s.trenchAggregate);
  assert.ok(outgoing.length > 0 && outgoing.length <= x.profile.surface.mounts.length);
  assert.ok(outgoing.every(s => s.sourceMuzzle[2] > 0 && s.gun > 0 && typeof s.ion === 'boolean'));
  assert.ok(b.hp < before || b.surfaceLastHit, 'the actual target receives resolved damage');
  const ordinary = {p: {surface: {mounts: [{id: 1}]}}, surfaceLastFire: {cells: [{fit: 1, gun: 2}]}};
  assert.equal(C.fleetWeaponPackets(ordinary, 2, 0), null, 'ordinary weapons retain the existing center-origin route');
});

test('RTS battle uses the same compact firing and profile-local muzzle packets as fleet combat', () => {
  const {small: x} = fixtures(), designOf = key => ({key, p: x.profile, info: {mass: x.stats.mass, hyper: null, capital: true, sensor: 0}});
  const a = designOf('trench-a'), b = designOf('trench-b'), w = R.createWorld({mode: 'test', sensors: false, convoyMode: false, designs: [a, b], sides: [{faction: 'empire', ai: false}, {faction: 'rebel', ai: false}], fleets: [[{design: a.key}], [{design: b.key}]]});
  const u = [...w.units.values()].find(q => q.side === 0), t = [...w.units.values()].find(q => q.side === 1);
  t.sys = u.sys; w.groups.get(t.group).sys = u.sys; u.pos = [0, 0, 0]; t.pos = [0, 0, RANGE]; u.yaw = 0;
  u.crew = x.profile.crewNeed; t.crew = x.profile.crewNeed;
  u.order = {...u.order, type: 'attack', target: t.id, power: 'weapons'}; t.order = {...t.order, type: 'hold', fire: false};
  /* 2026-11-28 expectation changed (docs/gun-power-heat-spec-2026-11-28.md): a gun now charges at the rated power of its turret, so a big shot takes seconds to fill from empty and a single 0.25 s step may fire nothing; the step is repeated until a shot is made (at most two minutes) and the same ledger is then checked on that step */for (let i = 0; i < 480 && !(u.lastShot?.packets?.length > 0); i++) {w.time += .25; R.battleTick(w, u.sys, .25);}/* 2026-12-06 gun control: the clock moves as R.tick moves it, so the ship's lock is held after GUN_LOCK.acquireS (battleTick alone never moved it; expectation change reviewed with the gun-control PR) */
  assert.ok(u.lastShot?.packets?.length > 0); assert.ok(u.lastShot.packets.length <= x.profile.surface.mounts.length + 1);
  assert.ok(u.lastShot.packets.filter(p => p.trenchAggregate).every(p => p.sourceMuzzle[2] > 0));
  near(u.lastShot.packets.reduce((n, p) => n + p.gun, 0), u.lastShot.gun);
});

test('actual strict Worker configuration and final cache packets preserve shared rows on the client without public fallback', async () => {
  const {mixed: x} = fixtures(), context = vm.createContext({Core: C, console, setTimeout, clearTimeout, structuredClone});
  vm.runInContext(fs.readFileSync(path.join(root, 'js/gfx.js'), 'utf8'), context);
  // Expose the unchanged production disk-cache restorer only to this test.
  const source = fs.readFileSync(path.join(root, 'js/engine.js'), 'utf8').replace('return {listenWorker, connectInline, packCaches, disk: DISK};', 'return {listenWorker, connectInline, packCaches, restoreCaches, disk: DISK};');
  assert.ok(source.includes('packCaches, restoreCaches, disk: DISK'));
  vm.runInContext(source, context); const messages = [];
  context.scope = {postMessage(message) {messages.push(structuredClone(message));}};
  vm.runInContext('YardEngine.listenWorker(scope)', context);
  context.scope.onmessage({data: {type: 'update', gen: 1, designId: 'trench-cache', reset: true, what: ['all'], state: C.publicJSON(x.ship), statsDelay: 0}});
  for (let i = 0; i < 2000 && !messages.some(m => m.type === 'stats'); i++) await new Promise(resolve => setTimeout(resolve, 2));
  const error = messages.find(m => m.type === 'error'); assert.equal(error, undefined, error?.message);
  const geometry = messages.findLast(m => m.type === 'geometry' && m.caches), stats = messages.find(m => m.type === 'stats');
  assert.ok(geometry && stats); assert.ok(geometry.caches.ship._trenchRows);
  const client = JSON.parse(geometry.state); for (const f of client.fits) delete f.trenchCharge;
  context.client = client; context.packed = geometry.caches;
  assert.equal(vm.runInContext('YardEngine.restoreCaches(client, packed)', context), true);
  client._client = true;
  assert.equal(C.weaponCapacitors(client).filter(p => p.trenchChargeRow).length, 2);
  assert.equal(C.bulkTrenchGroups(client).filter(g => g.valid).length, 4);
  near(stats.profile.surface.mounts.reduce((n, m) => n + m.capacity, 0), x.profile.surface.mounts.reduce((n, m) => n + m.capacity, 0));
  const counts = [{kind: 'pd', count: 102}], before = C.publicJSON(x.ship);
  context.scope.onmessage({data: {type: 'trenchArmament', id: 9, gen: 1, designId: 'trench-cache', operationId: 'change', state: before, request: {hostId: 'hull', trenchId: x.ship.trenches[0].id, counts}}});
  for (let i = 0; i < 1000 && !messages.some(m => m.type === 'trenchArmament'); i++) await new Promise(resolve => setTimeout(resolve, 2));
  const strict = messages.find(m => m.type === 'trenchArmament'); assert.equal(strict?.result?.ok, true, strict?.result?.error);
  assert.equal(C.publicJSON(x.ship), before); assert.equal(JSON.parse(strict.state).fits.length, 2);
});
