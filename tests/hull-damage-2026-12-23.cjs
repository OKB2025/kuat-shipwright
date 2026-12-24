// 2026-12-23 what a hit does to a hull (docs/compressed-armor-2026-12-21.md「穴の大きさ」, docs/damage-penetration.md「2026-12-23」).
// User「cで」 (the third of the three rules put to them): a shot's hole is a thousandth in armour (outer plating, partitions, the box round the
// vital parts, the reactor's own plating) and the size it had before 2026-12-21 in the frames and the parts inside; a craft is struck by the
// same rule as a ship (the rule by which a shot took a craft's section whole is gone).
// #188: the strength of a hull's sections is the exterior's own weight (hull, structures, wings, framing), so it does not rise with the weight of the
// equipment, the armour, the tanks or the load.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..'));
const { C } = require(path.join(root, 'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near = (a, b, rel = 1e-9, msg = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel + 1e-30, `${msg} ${a} != ${b}`);
const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const ctxOf = seed => ({ rand: rng(seed), time: 0, damage: 1, ev() {}, sunk() {}, out() {}, hit() {} });
const BOLT = 118.28e-9;/* TT: a fighter's fixed laser */
const block = (more = {}) => {
  const s = C.newShip({ L: 300, W: 200, H: 160, assembly: true }, 'sections'); s.parts = []; s.fits = []; s.nextId = 1; s.armor = { hull: more.armor || 0, cit: 0 };
  C.placePart(s, 'struct', [100, 100, 0], [100, 60, 60], { form: 'box' }, false);
  s.parts.push({ id: s.nextId++, k: 'fuel', c: [200, 100, 0], d: 20, length: 20, capsule: true, ...(more.compress > 1 ? { compress: more.compress } : {}) });
  s.parts.push({ id: s.nextId++, k: 'gen', c: [240, 100, 0], d: 10 }); if (more.gen) s.parts.push({ id: s.nextId++, k: 'gen', c: [100, 100, 0], d: 30 });
  return s;
};
/* a bare hull of a given exterior weight, for the hole alone */
const bare = (over = {}) => ({ name: 'bare', hp: 1, len: 50, width: 20, height: 10, structureT: 400, modules: [], propulsion: { massKg: 5e6 }, ...over });

test('the armour is bored by PEN.c (a thousandth), what lies inside by PEN.inner (the hole of before 2026-12-21)', () => {
  assert.equal(C.PEN.c, .001); assert.equal(C.PEN.inner, 1);
  const square = Math.pow(BOLT / C.PEN.eps, 2 / 3); near(C.holeArea(BOLT), .001 * square); near(C.holeArea(BOLT, C.PEN.inner), square); assert.ok(square > 24 && square < 24.2, 'about 24 m² for a fighter\'s bolt: ' + square);
  // the frames of a section without parts: the hole × the way through × the density, at most what the section holds
  const p = bare(), st = C.hullStructure(p).sec[0]; near(st.mass, 80); near(st.vol, 50 * 20 * 10 * .5 / 5); near(st.dens, 80 / 1000);
  const u = C.fleetUnit('u', 'u', p, 0), rec = C.combatPenetrate(ctxOf(1), u, 0, 2/* the port face: across the beam, 20 m */, BOLT, null, 1, BOLT);
  near(rec.frame, C.PEN.eps * st.dens * square * 20, 1e-9, 'frames'); near(u.sec[0].max - u.sec[0].s, rec.frame, 1e-9);
  // the outer plating of the same hull: a thousandth of that hole
  const plate = C.armorBore({ integrity: 1 }, 1e4, .1, 100, BOLT, BOLT); near(plate.absorbed, C.PEN.eps * 100 * .001 * square * .1, 1e-9, 'plating');
});

test('a part inside is bored by the wide hole, the plating on a reactor by the narrow one', () => {
  const square = Math.pow(BOLT / C.PEN.eps, 2 / 3), gen = wall => ({ k: 'reactor', name: 'r', at: .1, y: 0, z: 0, w: 1, size: 1e6, share: 1, ...(wall ? { wall: { t: .5, A: 1e5, dens: 100 } } : {}) });
  for (const wall of [false, true]) {
    const p = bare({ modules: [gen(wall)] }), u = C.fleetUnit('u', 'u', p, 0), rec = C.combatPenetrate(ctxOf(2), u, 0, 2, BOLT, null, 1, BOLT), m = p.modules[0], V = C.modVol(p, m);
    assert.equal(rec.path.length, 1, 'the shot meets the reactor'); const left = rec.path[0].enter, want = C.PEN.eps * C.modDens(m) * Math.min(square * Math.cbrt(V), V);
    near(rec.path[0].dmg, Math.min(left, want), 1e-6, 'the reactor'); if (wall) near(rec.citadel, C.PEN.eps * 100 * .001 * square * .5, 1e-6, 'its plating'); else assert.equal(rec.citadel, undefined);
  }
});

test('one rule for every hull: the same fire does the same to a craft and to a ship of the same make', () => {
  const run = craft => { const u = C.fleetUnit('u', 'u', bare({ modules: [{ k: 'hyper', name: 'h', at: .5, y: 0, z: 0, w: 1, size: 40, share: 1 }], cls: craft ? { name: 'x', role: '戦闘機', craft: true } : { name: 'x', role: '砲戦' } }), 0), ctx = ctxOf(3);
    u.shield = 0; u.pos = [0, 0, 0]; u.velocity = [0, 0, 0]; const inc = C.combatIncoming(); C.combatAdd(inc, u, [0, 0, 1000], { sf: BOLT, hull: BOLT, shot: BOLT }); C.combatResolve(ctx, u, inc, .25, C.fleetSystems(u));
    return { sec: u.sec.map(x => x.s / x.max), mods: [...u.mods], lost: [...u.secLost] }; };
  const a = run(true), b = run(false); assert.deepEqual(a, b); assert.ok(a.sec.some(v => v < 1), 'the bolt did damage'); assert.deepEqual(a.lost, [], 'and took no section whole');
});

test('the sections carry the exterior\'s own weight: a denser tank, equipment and armour make the ship heavier, not stronger', () => {
  const of = s => { const S = C.computeStats(s), p = C.fleetProfile(S, s.name, s); return { S, p, total: C.hullBreakTT(p) }; };
  const A = of(block()); near(A.p.structureT, A.S.exteriorOwnMass); near(A.S.exteriorOwnMass, 360000 * C.K.structDens, 1e-9, 'the box at its tabled weight');
  near(A.total, C.PEN.eps * A.S.exteriorOwnMass * C.PEN.destroyed, 1e-9, 'half of it broken breaks it');
  for (const [name, B] of [['a denser tank', of(block({ compress: 20 }))], ['another reactor', of(block({ gen: true }))], ['armour', of(block({ armor: .5 }))]]) {
    assert.ok(B.S.mass > A.S.mass * 1.05, name + ': heavier ' + B.S.mass / A.S.mass); near(B.total, A.total, 1e-9, name + ': the same strength');
  }
  const more = block(); C.placePart(more, 'struct', [200, 20, 0], [100, 40, 60], { form: 'box' }, false); const M = of(more); assert.ok(M.total > A.total * 1.3, 'more structure is stronger');
  // a profile saved before 2026-12-23 does not carry the weight: it keeps the rule it was made by (mass less what the parts weigh, at least PEN.minStructShare of it)
  const old = { ...A.p }; delete old.structureT; const h = C.hullStructure(old), parts = old.modules.reduce((n, m) => n + C.modDens(m) * C.modVol(old, m), 0);
  near(h.total, C.PEN.eps * Math.max(h.massT * C.PEN.minStructShare, h.massT - parts) * C.PEN.destroyed, 1e-9);
});

test('a design\'s weight before the 8 times stands beside its mass (plainMass), and a craft\'s map toughness goes by it', () => {
  const S = C.computeStats(block()), gen = C.partVolume({ k: 'gen', d: 10 }) * C.PARTS.gen.dens;
  near(S.mass - S.repulsorlift.mass - (S.plainMass - S.repulsorlift.mass * S.plainMass / S.mass), gen * (C.STRUCTURE_MASS_FACTOR - 1) + (S.exteriorMass - S.exteriorOwnMass), 1e-3, 'what the two factors add');
  const s = C.newShip({ L: 12, W: 8, H: 4 }, 'craft'); s.shipClass = 'starfighter'; const T = C.computeStats(s), at = x => C.craftCombat(s, { ...T, ...x }, { summaryOnly: true }).armor;
  assert.equal(at({ mass: 1000, plainMass: 20 }), at({ mass: 20, plainMass: 20 }), 'the heavier equipment adds no toughness'); assert.ok(at({ mass: 20, plainMass: 60 }) > at({ mass: 20, plainMass: 20 }), 'a bigger craft is tougher');
});

test('each of the 18 bundled craft, its field gone, falls to a few of a fighter\'s bolts', async () => {
  const { EXAMPLE } = require('./helpers/bundled-craft.cjs'), H = require('./helpers/engine-inline.cjs'), X = H(root), shots = {}, keys = [...Object.values(EXAMPLE), 'tie_d', 'tie_avenger_prototype'];
  assert.equal(new Set(keys).size, 18);
  for (const key of keys) {
    const p = (await H.bundled(root, key, X)).profile; assert.ok(p.cls.craft, key); const n = [];
    for (let seed = 1; seed <= 13; seed++) { const ctx = ctxOf(seed * 97), u = C.fleetUnit('u', key, p, 0); u.pos = [0, 0, 0]; u.velocity = [0, 0, 0]; let i = 0;
      while (!u.dead && !u.out && i < 40) { const a = ctx.rand() * 2 * Math.PI, b = (ctx.rand() - .5) * 1.2, from = [Math.cos(a) * Math.cos(b) * 1000, Math.sin(b) * 1000, Math.sin(a) * Math.cos(b) * 1000], inc = C.combatIncoming(); u.shield = 0;
        C.combatAdd(inc, u, from, { sf: BOLT, hull: BOLT, shot: BOLT }); ctx.time += .25; C.combatResolve(ctx, u, inc, .25, C.fleetSystems(u)); i++; }
      n.push(i); }
    shots[key] = n.sort((a, b) => a - b)[6];
  }
  for (const [key, n] of Object.entries(shots)) assert.ok(n >= 1 && n <= 6, `${key}: ${n} (${JSON.stringify(shots)})`);
});
