// 2026-12-27 (user「またまだ行ってない部分など並列的に実装を進めて」; docs/sensing-ai-2026-12-27.md): the menu's fleet battle. The computer judges by what its side has found, not by the true state of the enemy,
// and ships are found by the gravity waves of their mass.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, D, T} = vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs,T:KSI18n.t})', context), plain = v => JSON.parse(JSON.stringify(v)), near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info});
const TIE = R.exampleCraftKeys.tie_ln_remodel, VULTURE = R.exampleCraftKeys.vulture_droid_remodel, ship = (key, name, air = []) => ({design: key, name, air, ground: [], troops: 0, landers: []});
// An imperial force about the middle of a system and a separatist one put at `at`, 3 km between its ships, both under the computer unless told otherwise.
function world(at, o = {}) {
 const fleet = (n, ships) => ({ctgs: [{name: n, tgs: [{name: n, ships}]}]}), keys = ['imperial', 'procursator', 'recusant', 'munificent', 'providence'];
 const w = R.createWorld({region: 'kuat', seed: 7, designs: keys.map(design), sides: [{faction: 'empire', ai: o.ai ?? true, start: 3}, {faction: 'cis', ai: o.ai ?? true, start: 3}], fleets: [fleet('甲', [ship('imperial', 'I', [{craft: TIE, n: 24}]), ship('procursator', 'P', [{craft: TIE, n: 12}])]), fleet('乙', [ship('recusant', 'R', [{craft: VULTURE, n: 24}]), ship('munificent', 'M'), ship('providence', 'V')])]});
 let i = 0;for (const u of w.units.values()) { delete u.warp;if (u.side === 1) { u.pos = at.map((v, k) => v + (k ? 0 : i++ * 3000));u.velocity = [0, 0, 0]; } }
 if (o.edit) for (const u of w.units.values()) if (u.side === 1) o.edit(u);return w;
}
const units = (w, side) => [...w.units.values()].filter(u => u.side === side), f = v => typeof v === 'number' ? +v.toPrecision(7) : Array.isArray(v) ? v.map(f) : v;
// What a side has decided: its groups' and ships' orders and places, its wings, what its map says of the enemy.
const decided = (w, side) => JSON.stringify([[...w.groups.values()].filter(g => g.side === side).map(g => [g.order, g.auto, g.spool?.dest ?? null, g.tf && [f(g.tf.ref), g.tf.form, f(g.tf.hdg)]]), units(w, side).map(u => [f(u.pos), u.auto, !!u.press]), [...w.wings.values()].filter(x => x.side === side).map(x => [x.order, x.auto, x.phase]), [...w.sides[side].contacts.values()].map(c => [c.sys, c.ships, f(c.strength), c.capital])]);
const stage = (w, side) => Math.max(0, ...units(w, 1 - side).map(u => R.contactStage(w, side, u)));
// A contact set by hand: what `side` holds of u, at stage st, d metres off its true place.
function hold(w, side, u, st, d = 0) { u.side === side || w.sides[side].tc.set(u.id, {id: u.id, sys: u.sys, st, since: w.time, next: Infinity, snr: {nu: 0, ir: 0, em: 0, rad: 0, gw: 0}, est: [u.pos[0] + d, u.pos[1], u.pos[2]], err: d, low: 0, at: w.time, idd: st >= 5, seen: w.time, observed: true});return u; }

test('an enemy nobody has found changes nothing the computer decides: neither where it is nor how strong it is', () => {
 const a = world([3e9, 0, 0]), b = world([0, 0, -3e9], {edit: u => { u.shield = 0;u.troops = 5000;u.bank = 0; }});
 for (let t = 1; t <= 40; t++) { R.step(a, 1);R.step(b, 1);assert.equal(stage(a, 0) + stage(b, 0) + stage(a, 1) + stage(b, 1), 0, 'they are out of each other’s sensors');assert.equal(decided(a, 0), decided(b, 0), `after ${t} s`); }
 assert.equal(a.sides[0].contacts.size, 0, 'the map shows none');
 assert.ok([...a.wings.values()].every(x => x.auto?.type !== 'strike'), 'no wing is sent at a ship not found');
});

test('what a side makes of an enemy ship follows the stage of its contact', () => {
 const w = world([6e4, 0, 0], {ai: false}), [u] = units(w, 1);w.sides[0].tc = w.sides[0].tc || new Map();
 assert.equal(R.seenAt(w, 0, u), null);assert.equal(R.seenForce(w, 0, u), 0);assert.equal(R.seenAt(w, 1, u), u.pos, 'its own side knows');near(R.seenForce(w, 1, u), R.unitStrength(u));
 hold(w, 0, u, 3, 7000);assert.deepEqual(plain(R.seenAt(w, 0, u)), [u.pos[0] + 7000, u.pos[1], u.pos[2]]);const rough = R.seenForce(w, 0, u);assert.ok(rough > 0);
 const hurt = u.shield;u.shield = 0;u.crew = 1;assert.equal(R.seenForce(w, 0, u), rough, 'its state does not show');assert.equal(R.seenShield(w, 0, u), 1);u.shield = hurt;
 u.out = 'power';assert.equal(R.seenDown(w, 0, u), false);hold(w, 0, u, 4);assert.equal(R.seenDown(w, 0, u), true);assert.equal(R.seenForce(w, 0, u), 0);u.out = null;assert.equal(R.seenAt(w, 0, u), u.pos, 'tracked: its place');
 hold(w, 0, u, 5);near(R.seenForce(w, 0, u), R.unitStrength(u));u.shield = u.shieldMax * .25;near(R.seenShield(w, 0, u), .25);
 assert.ok(R.seenForce(w, 0, hold(w, 0, u, 2), true) < R.seenForce(w, 0, u), 'what it breaks off for is the least the ship may be');
 w.sensors = false;w.sides[0].tc.clear();assert.equal(R.seenAt(w, 0, u), u.pos, 'with the sensor rules off everything is known');near(R.seenForce(w, 0, u), R.unitStrength(u));
});

test('a hunter and a ship that keeps to the rear go by what their side knows of the enemy, too', () => {
 const w = world([6e4, 0, 0], {ai: false}), [F, u] = units(w, 0), [r, m, v] = units(w, 1), us = [...w.units.values()];w.sides[0].tc = new Map();const pick = () => R.huntTarget(w, us, u, F);
 assert.equal(pick(), null, 'nobody found, nobody hunted');
 for (const x of [r, m, v]) hold(w, 0, x, 3);const first = pick();assert.ok(first);
 for (const x of [r, m, v]) if (x !== first) { x.shield = 0;for (const q of x.sec) q.s = q.max * .4; }
 assert.equal(pick(), first, 'the damage of a ship not identified does not show');first.out = 'power';assert.equal(pick(), first, 'nor that it is out of action');first.out = null;
 const hurt = [r, m, v].find(x => x !== first);for (const x of [r, m, v]) { hold(w, 0, x, 5);x.pos = [6e4, 0, 0];x.shield = x === hurt ? 0 : x.shieldMax;for (const q of x.sec) q.s = q.max * (x === hurt ? .1 : 1); }assert.equal(pick(), hurt, 'once identified it shows');
 // The rear is away from where the enemy is held, not from where he is.
 u.info = R.withDoctrine(u.info, {roles: ['carrier']});u.order = {type: 'group'};w.groups.get(u.group).order = {type: 'auto'};for (const x of [r, m, v]) hold(w, 0, x, 3, -2e5);R.dutyPosts(w, us);assert.ok(u.post?.rear);assert.ok(u.post.point[0] > F.pos[0], 'held on the other side of the flagship');
 for (const x of [r, m, v]) hold(w, 0, x, 4);R.dutyPosts(w, us);assert.ok(u.post.point[0] < F.pos[0]);
});

test('a squadron is seen by radar or by eye, and lost again', () => {
 const w = world([4e6, 0, 0], {ai: false}), s = [...w.squads.values()].find(q => q.side === 1), [me] = units(w, 0);s.state = 'out';s.sys = me.sys;s.n = 12;s.vel = [0, 0, 0];
 s.pos = [me.pos[0] + 3e6, 0, 0];assert.equal(R.squadSeen(w, 0, s), 0);assert.equal(R.squadSeen(w, 1, s), 2, 'its own side');
 w.time += 5;s.pos = [me.pos[0] + 3000, 0, 0];assert.equal(R.squadSeen(w, 0, s), 2);w.time += 5;s.pos = [me.pos[0] + 3e6, 0, 0];assert.equal(R.squadSeen(w, 0, s), 2, 'held for a while');w.time += 20;assert.equal(R.squadSeen(w, 0, s), 0);
});

test('the map says how good a report is', () => {
 const w = world([9e4, 0, 0]);for (let t = 0; t < 40 && stage(w, 0) < 5; t++) R.step(w, 1);R.step(w, 3);const c = [...w.sides[0].contacts.values()];assert.ok(c.length);
 for (const k of c) { const g = w.groups.get(k.gid), us = g.units.map(id => w.units.get(id));assert.ok(k.ships <= us.length);if (k.exact) assert.equal(k.names.length, k.ships); }
 assert.ok(w.events.some(e => /以上）$/.test(e.text) && e.side === 0));assert.equal(T('敵艦隊を探知：X（約 3 隻）'), 'Enemy fleet detected: X (about 3 ships)');assert.equal(T('敵艦隊を探知：X（3 隻以上）'), 'Enemy fleet detected: X (at least 3 ships)');
});

test('gravity waves: by mass, with the inverse square of the distance, and never better than a rough place', () => {
 near(C.gwSNR(C.SENS.gwRef.q, 1, C.SENS.gwRef.r), 1);near(C.gwSNR(1e14, 1, 2e6) * 4, C.gwSNR(1e14, 1, 1e6));near(C.gwSNR(2e14, .5, 1e6), C.gwSNR(1e14, 1, 1e6));assert.ok(C.gwClutter(6e6, 7e6) > C.gwClutter(6e6, 6e7) && C.gwClutter(0, 1) === 1, 'the noise near a planet');
 assert.equal(C.sensStageCap({nu: 0, ir: 0, em: 0, rad: 0, gw: 1e9}), C.sensStageCap({nu: 1e9, ir: 0, em: 0, rad: 0}));
 const w = world([9e4, 0, 0], {ai: false}), [u] = units(w, 1), rest = (u.maneuver = 0, R.gravitySource(u));near(rest, u.p.propulsion.massKg * C.SENS.gwRef.g);u.maneuver = 1;near(R.gravitySource(u), rest * 2);
 assert.ok(!('gw' in C.sensSNR({nu: 1, ir: 1, em: 1}, 1, {nu: 1, ir: 1, em: 1, rad: 1}, 1, 1)), 'a source without mass is what it was');
});

test('a gravity-wave sensor is a band of any sensor on the parts list; designs without one are what they were', () => {
 assert.equal(C.SENSOR_BANDS.gw, '重力波');assert.equal(T('重力波'), 'Gravity waves');near(C.gwAperture({nu: 2}), .5);assert.equal(C.gwAperture({nu: 2, gw: 5}), 5);assert.equal(C.gwAperture(null), 0);
 for (const k of Object.keys(D)) assert.ok(!D[k].p.sens || !('gw' in D[k].p.sens), k);
});

test('a dedicated gravity-wave set is better at it than a neutrino set, and never makes a suite worse', () => {
 const V = C.AA_CHANNELS.podRef, d = Math.cbrt(V), set = (band, k = 1) => ({id: band + k, k: 'sensor', shape: 'box', w: d * k, h: d * k, d: d * k, s: [d * k, d * k, d * k], band}), suite = (...parts) => plain(C.sensorSuite({parts}, {sensor: 1, info: {}}).sens);
 const nu = suite(set('nu')), gw = suite(set('gw')), both = suite(set('nu'), set('gw', .3));assert.ok(nu.nu > 1, 'the set counts');assert.ok(!('gw' in nu));assert.ok(gw.gw > 2 * C.gwAperture(nu));assert.ok(C.gwAperture(both) > C.gwAperture(nu));assert.equal(both.nu, nu.nu);
});

test('losing sight of a fleet, or meeting one ship of a fleet reported, does not make it small', () => {
 const w = world([9e4, 0, 0], {ai: false}), sd = w.sides[0], foes = units(w, 1), g = w.groups.get(foes[0].group);sd.tc = new Map();assert.ok(foes.every(u => u.group === g.id));
 for (const u of foes) hold(w, 0, u, 5);R.noteContact(w, 0, g, {sys: g.sys, src: 'own'});const full = plain({...sd.contacts.get(g.id), by: 0});assert.equal(full.ships, 3);assert.equal(full.exact, true);
 w.time += 60;sd.tc.clear();hold(w, 0, foes[0], 1);R.noteContact(w, 0, g, {sys: g.sys, src: 'own'});let c = sd.contacts.get(g.id);assert.equal(c.ships, 3);near(c.strength, full.strength);
 foes[1].dead = true;R.noteContact(w, 0, g, {sys: g.sys, src: 'own'});assert.equal(sd.contacts.get(g.id).ships, 2, 'one sunk is gone');foes[1].dead = false;
 w.time += R.GUESS.keep + 1;hold(w, 0, foes[0], 1);R.noteContact(w, 0, g, {sys: g.sys, src: 'own'});assert.equal(sd.contacts.get(g.id).ships, 1, 'in time it is forgotten');
 sd.contacts.clear();R.noteContact(w, 0, g, {sys: g.sys, src: 'report'});const told = sd.contacts.get(g.id);assert.equal(told.exact, false);R.noteContact(w, 0, g, {sys: g.sys, src: 'own'});c = sd.contacts.get(g.id);assert.ok(c.ships >= Math.floor(told.ships * Math.exp(-R.GUESS.from.report.n)) && c.ships > 1);assert.equal(c.exact, false);
});

test('a trail is followed to its newest end, not taken for a ship, and left when there is nothing at it', () => {
 const w = world([9e4, 0, 0], {ai: false}), [me, mate] = units(w, 0), [u, ...others] = units(w, 1), sd = w.sides[0], tick = () => { for (let i = 0; i < 6; i++) { w.time += 1;R.sensorTick(w, me.sys, [me, mate, u]); } };
 for (const o of others) o.sys = 99;u.pos = [me.pos[0] + 5e10, 0, 0];u.gwWake = {sys: u.sys, m: [{t: 0, p: [me.pos[0] + 6e4, 0, 0], q: 1e14}, {t: 100, p: [me.pos[0] + 1.2e5, 0, 0], q: 1e14}]};w.time = 200;tick();
 const c = sd.tc.get(u.id);assert.equal(c?.trail, true);assert.equal(c.st, 1);assert.ok(Math.abs(c.est[0] - me.pos[0] - 1.2e5) <= c.err, 'the newest mark');assert.equal(R.departureFoe(w, me, [1, 0, 0], 0), null, 'nothing in the way');
 me.pos = [me.pos[0] + 1.2e5, 0, 0];tick();assert.ok(!sd.tc.get(u.id)?.trail, 'come up to it, nothing there: neither that mark nor the older one is heard again');
});

test('a ship that has moved leaves a trail: found where it was, at the faintest stage, until it fades', () => {
 const w = world([9e4, 0, 0], {ai: false}), [u] = units(w, 1), K = C.SENS.wake;u.velocity = [500, 0, 0];R.wakeMarks(w);const M = u.gwWake?.m;assert.equal(M?.length, 1);assert.deepEqual(plain(M[0].p), plain(u.pos));
 w.time += 1;R.wakeMarks(w);assert.equal(u.gwWake.m.length, 1, 'not every step');w.time += K.every;u.pos = [u.pos[0] + 500 * K.every, 0, 0];R.wakeMarks(w);assert.equal(u.gwWake.m.length, 2);
 w.time += K.life + 1;u.velocity = [0, 0, 0];R.wakeMarks(w);assert.ok(!u.gwWake?.m.length, 'gone');
});
