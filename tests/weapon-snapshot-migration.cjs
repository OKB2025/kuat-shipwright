const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {test} = require('node:test');

const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..'));
const context = vm.createContext({console, computeCalls:0});
for (const file of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) {
  let source = fs.readFileSync(path.join(root, file), 'utf8');
  if(file==='js/core.js'){
    const hook='function computeStats(ship){';
    assert.equal(source.split(hook).length,2,'the refresh counter wraps exactly one real engineering entry point');
    source=source.replace(hook,hook+'globalThis.computeCalls++;');
  }
  vm.runInContext(source, context, {filename: file});
}
const {C, R} = vm.runInContext('({C:Core,R:Rts})', context);
const plain = value => JSON.parse(JSON.stringify(value));

function legacySnapshot() {
  const ship = C.newShip({L: 600, W: 400, H: 120, plan: 'rect', sec: 'rect'}, 'Legacy gunboat');
  ship.parts = [];
  ship.fits = [];
  const blueprint = plain(C.serialize(ship));
  // User decision 2026-11-13 (b): a loaded blueprint keeps its fittings' saved poses (no seating, no one-time migration);
  // a pose off the surface is a floating warning. The legacy weapon therefore sits on the hull top (y 120) here, as the
  // seated save would have; before stage C it was stored 60 m inside the hull and seated by the rebuild.
  blueprint.fits = [{id: 1, k: 'refISDh', p: [300, 120, 0], a: 2, ped: 0, base: 0, low: 0, float: false}];
  blueprint.nextId = 2;
  return {ref: 'save:legacy-gunboat', name: 'Embarked gunboat', dims: [600, 400, 120], blueprint, craft: {
    role: 'fighter', speed: 1500, aa: 1.1, strike: 356, gun: 356, armor: 1.2, crew: 8,
    fireArcs: [{k: 'refISDh', fixed: false, dir: [1, 0, 0], up: [0, 1, 0], pos: [999, 999, 999], gun: 1, aa: 0, cycle: 2.5}]
  }};
}

function currentSnapshot(blueprint) {
  const ship = C.deserialize(blueprint);
  C.syncCompartments(ship);
  C.remount(ship);
  C.syncCompartments(ship);
  return C.designCraftSnapshot(ship, C.computeStats(ship), 'save:legacy-gunboat');
}

test('an embarked model refreshes cached combat output when its retired weapon changes', () => {
  const old = legacySnapshot(), before = plain(old), snapshot = C.cleanDesignCraft(old);
  assert.deepEqual(old, before, 'normalization leaves the saved source available');
  assert.equal(snapshot.blueprint.fits[0].k, 'oct40');
  // 2026-11-24 expectation changed 327 -> 328 (accepted): the anti-air rating is calibrated on the point defence twin (traverse x barrels /
  // cycle = 6), and that twin now fires once a second (was every 0.2 s), so the coefficient is five times larger and every gun that is not a
  // laser rates 2-5 times higher against craft (oct40 0.69 -> 2.18). Known side effect, recorded in expectation-changes.md.
  // 2026-12-05 expectation changed 326 -> 212 (parts consolidation, decision 12「大型艦と小型機の区別をなくす」; docs/parts-consolidation-2026-12-05.md):
  // every design now runs the craft systems check, and this gunboat has no fire-control device (targetRatio 0), so its fire takes
  // fireK = .65 + .35 x 0 = .65: round(326.08 x .65) = 212. FIRE_K is that factor; the base points, battery and anti-air are unchanged.
  const FIRE_K = .65, GUN = Math.round((6 + C.FITS.oct40.aa + 320) * FIRE_K);
  // 2026-11-25 expectation changed 328 -> 327 (user「点防御は1門0.1で約15秒間持続射撃でき、その後リチャージに30秒で」; expectation-changes-2026-11-25.md): the point
  // defence twin the anti-air rating is calibrated on (deriveAntiAir: traverse x barrels / cycle = 6) now has the mean period 0.3 s (was 1 s), so the
  // coefficient is 0.3 times what it was and oct40 rates 2.179405854 x 0.3 = 0.653821756 against craft (was 2.179405854): 6 + 0.65 + 320 rounds to 327.
  /* 2026-12-17 R24 turret swap (user「撃ち方は通常の砲の式の通り、それで持って自動戦闘を行う」): old pd cycle was the CIWS mean period .1 × 45 / 15 = 0.3 s, now pd fires by the normal gun rule (gunRule.cycle, 5.39 µs) */
  assert.equal(C.FITS.pd.cycle, C.FITS.pd.gunRule.cycle);
  /* 2026-11-26 expectation changed 327 -> 326 (user「1発ごとに基本は交換／充電にプラスする形で」; expectation-changes-2026-11-25.md): the octuple's cycle now includes its gas change (4.885 s), so it rates 0.211971605 against craft (was 0.653821756): 6 + 0.21 + 320 rounds to 326 *//* 2026-12-17 R24 turret swap (user「航空機も艦船も同じ式なのに対空だけ別物はおかしいのでは？」): old oct40.aa was the traverse-based anti-air rating calibrated on pd (.0919, 6 + 0.09 + 320 = 326, GUN 212); now aa is the gun's own output rate tt / cycle = 320 TT / 5.86 s = 54.605 TT/s (the cycle follows the rated power of the model's union volume), so 6 + 54.61 + 320 = 381 and GUN = round(380.61 × .65) = 247 */assert.equal(Math.round(6 + C.FITS.oct40.aa + 320), 381); assert.ok(Math.abs(C.FITS.oct40.aa - C.FITS.oct40.tt / C.FITS.oct40.cycle) < 1e-9); assert.ok(Math.abs(C.FITS.oct40.aa - 54.605464) < 1e-5); assert.equal(GUN, 247)/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): .08105469 -> .091924227. oct40 itself is unchanged, but the anti-air rating is calibrated on the point-defence twin (deriveAntiAir), whose R24 model is larger (swept radius 4.5 -> 4.957 m), so it traverses slower (56.61 -> 49.92 °/s) and every other gun rates 56.61/49.92 = 1.134 times higher; 6 + 0.09 + 320 still rounds to 326 *//* 2026-11-28 expectation changed .211971605 -> .08105469 (docs/gun-power-heat-spec-2026-11-28.md): the octuple's cycle is now its charge at the rated power of its turret (12.78 s, was 4.885 s with its gas change); 6 + 0.08 + 320 still rounds to 326 */;
  assert.equal(snapshot.craft.gun, GUN, 'six base points, the current octuple 320 TT battery and its anti-air output rate');
  assert.equal(snapshot.craft.strike, GUN);
  assert.equal(snapshot.craft.fireArcs[0].k, 'oct40');
  assert.notDeepEqual(plain(snapshot.craft.fireArcs[0].pos), [999, 999, 999], 'muzzles rebuild with the current model');
  assert.equal(snapshot.ref, old.ref);
  assert.equal(snapshot.name, old.name);
  assert.equal(snapshot.weaponProfileVersion, C.WEAPON_PROFILE_VERSION);
  const key = R.registerDesignCraft(old), craft = R.CRAFT[key];
  assert.equal(craft.gun, GUN, 'RTS registration uses the refreshed output');
  assert.equal(craft.strike, GUN);
  assert.equal(craft.fireArcs[0].k, 'oct40');
  assert.deepEqual(plain(C.cleanDesignCraft(snapshot)), plain(snapshot), 'the refreshed immutable snapshot is stable');
});

test('engine transport retains a pending combat refresh after weapon ids become canonical', () => {
  const old = legacySnapshot();
  const transported = JSON.parse(C.publicJSON({design: old})).design;
  assert.equal(transported.blueprint.fits[0].k, 'oct40');
  assert.equal(transported.weaponProfileVersion, 0, 'transport must retain evidence that cached stats need rebuilding');
  assert.equal(transported.craft.fireArcs[0].k, 'oct40');
  const snapshot = C.cleanDesignCraft(transported);
  assert.equal(snapshot.craft.gun, 247/* 2026-12-17 R24 turret swap (user「航空機も艦船も同じ式なのに対空だけ別物はおかしいのでは？」): 212 -> 247, oct40.aa is now its output rate 54.61 TT/s (see the first test). 2026-12-05 expectation changed 326 -> 212 (fireK .65 without a fire-control device; see the first test). 2026-11-26 expectation changed 327 -> 326 (the octuple's cycle includes its gas change; see the first test). 2026-11-25 expectation changed 328 -> 327 (point defence's mean period 0.3 s; see the first test). 2026-11-24: 327 -> 328 */);
  assert.equal(snapshot.weaponProfileVersion, C.WEAPON_PROFILE_VERSION);
  const saved = JSON.parse(C.publicJSON(snapshot));
  assert.equal(saved.weaponProfileVersion, C.WEAPON_PROFILE_VERSION);
  assert.deepEqual(plain(C.cleanDesignCraft(saved)), plain(snapshot));
});

test('performance-only legacy designs preserve numeric stats while canonicalizing weapon arc ids', () => {
  const old = legacySnapshot();
  delete old.blueprint;
  const snapshot = C.cleanDesignCraft(old), key = R.registerDesignCraft(old);
  assert.equal(snapshot.craft.gun, 356);
  assert.equal(snapshot.craft.strike, 356);
  assert.equal(snapshot.craft.aa, 1.1);
  assert.equal(snapshot.craft.fireArcs[0].k, 'oct40');
  assert.equal(snapshot.craft.fireArcs[0].cycle, 2.5);
  assert.equal(R.CRAFT[key].gun, 356);
  assert.equal(R.CRAFT[key].fireArcs[0].k, 'oct40');
});

test('old canonical heavy and multi-barrel snapshots refresh geometry to match the current model', () => {
  for (const kind of ['stl', 'oct40', 'ltl', 'mtl', 'htl', 'triple40', 'quad200']) {
    const old = legacySnapshot();
    old.blueprint.fits[0].k = kind;
    old.craft.fireArcs[0].k = kind;
    const fresh = currentSnapshot(old.blueprint), snapshot = C.cleanDesignCraft(old);
    assert.equal(fresh.weaponProfileVersion, C.WEAPON_PROFILE_VERSION, 'freshly computed design snapshots carry the current revision');
    assert.equal(snapshot.weaponProfileVersion, C.WEAPON_PROFILE_VERSION, kind);
    assert.deepEqual(plain(snapshot.craft), plain(fresh.craft), `${kind} recomputes its ratings and muzzle geometry`);
    assert.notDeepEqual(plain(snapshot.craft.fireArcs[0].pos), [999, 999, 999], kind);
    assert.deepEqual(plain(C.cleanDesignCraft(JSON.parse(C.publicJSON(snapshot)))), plain(snapshot), `${kind} does not refresh again after transport`);
  }
});

test('a saved canonical point-defense snapshot refreshes combat figures from the pre-20 GT profile', () => {
  const old = legacySnapshot();
  old.blueprint.fits[0].k = 'pd';
  old.weaponProfileVersion = 1;
  const fresh = currentSnapshot(old.blueprint);
  old.craft = {...plain(fresh.craft), gun:17, strike:17,
    powerProfile:{...plain(fresh.craft.powerProfile), profileVersion:8}};
  const before = plain(old), snapshot = C.cleanDesignCraft(old);
  assert.deepEqual(old, before, 'refresh leaves the saved input immutable');
  assert.equal(snapshot.craft.powerProfile.profileVersion, C.FLEET_PROFILE_VERSION);
  assert.equal(snapshot.craft.gun, fresh.craft.gun, 'the former 5 TT twin cannot retain its old anti-ship output');
  assert.equal(snapshot.craft.strike, fresh.craft.strike);
  assert.deepEqual(plain(snapshot.craft.fireArcs), plain(fresh.craft.fireArcs));
  const beforeValidation = context.computeCalls;
  assert.deepEqual(plain(C.cleanDesignCraft(JSON.parse(C.publicJSON(snapshot)))), plain(snapshot), 'the refreshed snapshot remains stable');
  assert.equal(context.computeCalls,beforeValidation,'a current revision never recomputes engineering on repeated validation');
});

test('retired surface batteries and retained ledgers refresh into zero-armor faces without ghost weapons', () => {
  const fixture=JSON.parse(fs.readFileSync(path.join(root,'tests/helpers/retired-surface-battery-v11.json'),'utf8'));
  assert.equal(fixture.profileVersion,11);assert.equal(fixture.snapshot.craft.gun,326);
  for (const retained of [false,true]) {
    const old=plain(fixture.snapshot);
    if(!retained)for(const patch of old.blueprint.surfaces.patches)delete patch.aggregate;
    const before=plain(old);
    const snapshot=C.cleanDesignCraft(old),fresh=currentSnapshot(old.blueprint);assert.ok(snapshot);
    assert.equal(snapshot.weaponProfileVersion,C.WEAPON_PROFILE_VERSION);assert.equal(snapshot.craft.gun,0,'the unarmed model has no cached surface gun output');assert.equal(snapshot.craft.strike,0);assert.equal(snapshot.craft.fireArcs.length,0);
    assert.equal(snapshot.blueprint.fits.length,0);assert.equal(snapshot.blueprint.surfaces.armorOnly,1);
    for(const patch of snapshot.blueprint.surfaces.patches){assert.equal(patch.functionMode,'armor');assert.equal(patch.battery.count,0);assert.ok(!patch.aggregate);}
    assert.equal(snapshot.craft.powerProfile.modules.some(m=>m.k==='weapon'||m.k==='launcher'),false,'cached virtual weapon modules are removed');
    const registered=R.CRAFT[R.registerDesignCraft(snapshot)];assert.equal(registered.gun,0);assert.equal(registered.fireArcs.length,0);
    assert.deepEqual(plain(snapshot.craft),plain(fresh.craft));assert.deepEqual(plain(C.cleanDesignCraft(JSON.parse(C.publicJSON(snapshot)))),plain(snapshot),'the migrated snapshot stays stable');
    assert.deepEqual(old,before,'migration does not mutate the saved source');
  }
});

test('unaffected and already-current snapshots retain their cached performance', () => {
  for (const kind of ['refVen', 'ion', 'claser']) {
    const current = legacySnapshot();
    current.blueprint.fits[0].k = kind;
    current.craft.fireArcs[0].k = kind;
    current.craft.powerProfile = plain(currentSnapshot(current.blueprint).craft.powerProfile);
    const snapshot = C.cleanDesignCraft(current);
    assert.equal(snapshot.craft.gun, 356, kind);
    assert.equal(snapshot.craft.strike, 356, kind);
    assert.deepEqual(plain(snapshot.craft.fireArcs[0].pos), [999, 999, 999], kind);
  }
  const current = legacySnapshot();
  current.blueprint.fits[0].k = 'oct40';
  current.craft.fireArcs[0].k = 'oct40';
  current.weaponProfileVersion = 1;
  current.craft.powerProfile = plain(currentSnapshot(current.blueprint).craft.powerProfile);
  assert.equal(C.cleanDesignCraft(current).craft.gun, 356, 'the current revision does not rebuild on each validation');
});
