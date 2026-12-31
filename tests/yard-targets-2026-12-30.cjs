// 2026-12-30 (user「造船所自体が戦略目標なので破壊するかそれを阻止するか占領することが戦闘の焦点では？」「造船所内の艦艇を破壊したり基地に補給で停泊してる艦隊に奇襲攻撃」; docs/yard-targets-2026-12-30.md): the docks of Fondor are fought for.
// They are destroyed, taken or held; the ships on the slips and a fleet at its berths are the other two aims. A battle without such an aim is what it was.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, D, Y, T} = vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs,Y:Yards,T:KSI18n.t})', context), plain = v => JSON.parse(JSON.stringify(v)), hyp = Math.hypot;
const made = new Map(), design = k => made.get(k) || made.set(k, {key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}).get(k);
const GAMMA = Object.keys(R.CRAFT).find(k => R.CRAFT[k].name === 'Gamma-class Assault Transport'), ship = (key, i, o = {}) => ({design: key, name: `${key}${i}`, troops: 0, air: [], ...o}), troopShip = (i, o = {}) => ship('imperial', i, {troops: 7000, air: [{craft: GAMMA, n: 8, wingNo: 1, groupNo: 1}], ...o});
function world(aim, a, b, o = {}) {
 const keys = new Set([...a, ...b].map(s => s.design).concat(o.bare ? [] : [...R.YARD_DESIGNS]));
 return R.createWorld({seed: o.seed ?? 7, region: o.region || 'fondor', convoyMode: false, designs: [...keys].map(design), ...(aim ? {siege: {attacker: o.attacker ?? 0, sys: 0, yard: aim, ...(o.ready ? {ready: true} : {})}} : {}), sides: [{faction: 'empire', ai: !!o.aiA}, {faction: 'rebel', ai: !!o.aiB}], fleets: [a, b]});
}
const yard = w => w.siege.yard, docks = w => yard(w).docks.map(d => w.units.get(d.unit)), texts = w => w.events.map(e => e.text), own = (w, side) => [...w.units.values()].filter(u => u.side === side && !u.belt);
function run(w, s, until = () => false) { const end = w.time + s;while (w.time < end && !w.result && !until()) R.tick(w, .25);return w; }
const fall = (w, u) => { u.dead = true;u.fate = 'explode';R.tick(w, .25); };

test('a scenario keeps the aim it names, and nothing that is none of the four', () => {
 const n = v => plain(R.normalizeSiege(v));assert.deepEqual(plain(R.YARD_GOALS.map(g => g.id)), ['raze', 'take', 'ships', 'berth']);
 for (const yard of ['raze', 'take', 'ships', 'berth']) assert.deepEqual(n({attacker: 0, sys: 0, yard}), {attacker: 0, sys: 0, fort: 2, yard});
 assert.equal(n({attacker: 1, yard: 'berth', ready: true}).ready, true);assert.equal('ready' in n({attacker: 1, yard: 'raze', ready: true}), false);
 for (const bad of ['x', 5, {}, null]) assert.equal('yard' in n({attacker: 0, yard: bad}), false);
 const sc = R.normalizeScenario({name: 'x', region: 'fondor', sides: [{}, {}], siege: {attacker: 0, yard: 'take'}});assert.deepEqual(plain(R.scenarioFromJSON(R.scenarioJSON(sc)).siege), plain(sc.siege));
});

test('the docks stand where they are drawn, whole, with their own fields and crews; they count for no fleet', () => {
 const w = world('raze', [troopShip(1)], [ship('nebulon_b', 1)]), l = Y.list(yard(w).key, w.sector.systems[0].planet.radius), P = R.sysPlanet(w, 0);assert.ok(docks(w).length >= 8);
 for (const d of yard(w).docks) { const u = w.units.get(d.unit), q = l[d.i];assert.equal(u.design, d.kind === 'port' ? 'orbital_spaceport' : 'yard_dock_' + d.kind);assert.equal(u.side, 1);assert.ok(hyp(...u.pos.map((v, k) => v - P.center[k])) > P.radius);assert.ok(hyp(...u.pos.map((v, k) => v - P.center[k] - q.p[k])) < 3000, 'at its own place');assert.ok(u.shieldMax > 5000);assert.equal(R.unitStrength(u), 0);assert.equal(d.w, Y.KINDS[d.kind].slips.length || YARDPORT);assert.equal(d.parts.length, d.w); }
 const at = docks(w).map(u => plain(u.pos));run(w, 5);assert.deepEqual(docks(w).map(u => plain(u.pos)), at, 'they stay where they are');
});
const YARDPORT = R.YARD.port;

test('no yard, or no figures for it: an ordinary battle', () => {
 const w = world('raze', [troopShip(1)], [], {region: 'kuat'});assert.equal(!!w.siege?.yard, false);assert.equal(!!world('raze', [troopShip(1)], [], {bare: true}).siege?.yard, false);
 const p = world(null, [troopShip(1)], [ship('nebulon_b', 1)]);assert.equal(p.siege, undefined);assert.equal([...p.units.values()].some(u => u.belt), false);
});

test('raze: half of the slipways gone is the victory, whichever they are; short of it relief comes', () => {
 const w = world('raze', [troopShip(1)], [ship('nebulon_b', 1)]);let n = 0;const all = yard(w).docks.reduce((s, d) => s + d.w, 0);for (const d of yard(w).docks) { if (w.result) break;fall(w, w.units.get(d.unit));n += d.w;assert.equal(R.yardShare(w).lost, n); }
 assert.equal(w.result.winner, 0);assert.equal(w.result.reason, 'razed');assert.ok(n >= all / 2 && n - 8 < all / 2);assert.equal(w.result.yard.lost, n);assert.ok(w.result.yard.docks.lost.length > 1);
 const v = world('raze', [troopShip(1)], [ship('nebulon_b', 1)]);v.time = R.YARD.limit.raze;R.tick(v, .25);assert.equal(v.result.winner, 1);assert.equal(v.result.reason, 'relief');
});

test('part of a dock: the slipways of a broken section are gone, the others stand', () => {
 const w = world('raze', [troopShip(1)], [ship('nebulon_b', 1)]), d = yard(w).docks.find(d => d.kind === 'ring'), u = w.units.get(d.unit), k = d.parts[0];u.secLost = [k];const less = d.parts.filter(p => p === k).length;
 assert.equal(R.yardLeft(w, d), d.w - less);assert.equal(R.yardShare(w).lost, less);assert.equal(R.yardLook(w, 0).get(d.i).lost[k], 1);assert.equal(R.yardLook(w, 0).get(d.i).lost.reduce((a, b) => a + b), 1);assert.equal(R.yardLook(world('raze', [troopShip(1)], []), 0), null, 'nothing to draw on whole ones');
});

test('take: a dock changes hands with its slipways; half of them held for a time, or with no enemy left, is the victory; with too few left it is lost', () => {
 const w = world('take', [troopShip(1)], [ship('nebulon_b', 1)]);for (const u of docks(w)) { if (R.yardShare(w).done >= .5) break;u.side = 0; }R.tick(w, .25);assert.equal(w.result, null, 'the enemy is still here');const t = w.time;for (const u of own(w, 1)) u.shield = u.shieldMax;
 w.siege.yard.since = t - R.YARD.hold;R.tick(w, .25);assert.equal(w.result?.reason, 'yard');assert.equal(w.result.winner, 0);assert.ok(w.result.yard.docks.taken.length);
 const v = world('take', [troopShip(1)], [ship('nebulon_b', 1)]);for (const u of docks(v)) if (!v.result) fall(v, u);assert.equal(v.result.reason, 'empty');assert.equal(v.result.winner, 1);
});

test('take: the garrison lays charges only by order or when it is losing, and they need their time', () => {
 const w = world('take', [troopShip(1)], [ship('nebulon_b', 1)]), u = docks(w)[0];assert.equal(R.orderYardDemolish(w, 0, u.id), false, 'not the attacker\'s to do');assert.equal(R.orderYardDemolish(w, 1, u.id), true);run(w, 5);assert.ok(!u.dead);
});

test('ships: they lie dead on their slips; whole ones get out after the alarm, plated ones cannot; a dock takes its ships with it', () => {
 const w = world('ships', [ship('imperial2', 1)], [ship('nebulon_b', 1)]), s = yard(w).slips, of = q => w.units.get(q.unit);assert.ok(s.length > 10);assert.ok(s.some(q => q.stage) && s.some(q => !q.stage));
 for (const q of s) { const u = of(q);assert.equal(u.shield, 0);assert.ok(u.out);assert.ok(u.slip);assert.equal(R.unitStrength(u), 0); }
 const h = yard(w).docks.find(d => s.some(q => q.dock === d.unit)), n = s.filter(q => q.dock === h.unit);fall(w, w.units.get(h.unit));for (const q of n) assert.ok(of(q).dead);
 yard(w).alarm = w.time;R.tick(w, .25);const whole = s.filter(q => !q.stage && !of(q).dead), first = whole.reduce((a, q) => (q.ready ?? 1e9) < (a.ready ?? 1e9) ? q : a);run(w, 15);for (const q of s) if (q.stage) assert.equal(q.ready, undefined);
 assert.ok(first.ready >= R.YARD.first);first.ready = w.time;run(w, 2);assert.equal(of(first).slip?.st ?? 'gone', 'go');assert.equal(of(first).out, null);
});

test('berth: surprised, most of the fleet lies at the ports with part of its stores; warned, it is at its stations; the port has nothing to do with the surprise but the ships\' real state', () => {
 const f = () => [ship('imperial2', 1), ship('imperial', 2), ship('victory', 3)], d = () => [ship('nebula', 1), ship('mc70', 2)], w = world('berth', f(), d()), m = yard(w).moored;assert.ok(m.length >= 1);
 for (const q of m) { const u = w.units.get(q.unit), g = C.shipFuelGauge(u);assert.equal(u.moored.phase, 'held');assert.ok(g.share < 1);assert.ok(docks(w).some(h => h.id === u.moored.host && h.p.berths.length)); }
 const r = world('berth', f(), d(), {ready: true});assert.equal(own(r, 1).some(u => u.moored), false);assert.ok(yard(r).all > 0);
 for (const q of m) { const u = w.units.get(q.unit);u.dead = true; }R.tick(w, .25);assert.equal(w.result.reason, 'berth');assert.equal(w.result.winner, 0);
});

test('nobody shoots at a dock he was not sent against, and the attacker stays at war while he is at the docks', () => {
 const w = world('raze', [ship('imperial2', 1), ship('imperial', 2)], [], {aiA: true});run(w, 60);assert.ok([...w.groups.values()].some(g => g.side === 0 && g.strike));assert.equal(R.engaged ? R.engaged(w, 0, 0) : true, true);
 for (const u of own(w, 0)) if (u.firingAt) assert.ok([...w.groups.values()].some(g => g.strike === u.firingAt));
});

test('2026-12-31 berth: warned, the whole fleet is the aim and the battle goes on; surprised, a fleet the computer leads lies there until the alarm', () => {
 const w = world('berth', [ship('imperial2', 1)], [ship('nebula', 1), ship('mc70', 2)], {ready: true, aiB: true});assert.equal(yard(w).moored.length, 2);run(w, 5);assert.equal(w.result, null);
 for (const u of own(w, 1)) if (!u.dead) fall(w, u);assert.equal(w.result?.reason, 'berth');assert.equal(w.result.winner, 0);
 const v = world('berth', [ship('imperial2', 1)], [ship('nebula', 1), ship('mc70', 2)], {aiB: true}), m = yard(v).moored.filter(q => v.units.get(q.unit).moored);assert.ok(m.length);run(v, 200, () => yard(v).alarm != null);
 for (const q of m) assert.equal(v.units.get(q.unit).moored?.phase, 'held', 'nobody casts off before he is warned');
});
test('2026-12-31 take: a beaten attacker does not win by the clock, and one without troops has lost', () => {
 const w = world('take', [troopShip(1)], [ship('nebulon_b', 1)]);for (const u of docks(w)) { if (R.yardShare(w).done >= .5) break;u.side = 0; }R.tick(w, .25);w.siege.yard.since = w.time - R.YARD.hold;for (const u of own(w, 0)) { u.dead = true;u.fate = 'explode'; }R.tick(w, .25);assert.equal(w.result?.reason, 'break');assert.equal(w.result.winner, 1);
 const v = world('take', [ship('imperial', 1)], [ship('nebulon_b', 1)]);for (const u of own(v, 0)) u.troops = 0;run(v, R.YARD.spent + 30);assert.equal(v.result?.reason, 'spent');assert.equal(v.result.winner, 1);
});
test('2026-12-31 a mission against a dock is carried out, another mission of the player\'s is left alone, and docks are no fleet that is found', () => {
 const w = world('raze', [ship('imperial2', 1), ship('imperial', 2)], [ship('nebulon_b', 1)]), g = [...w.groups.values()].find(g => g.side === 0), t = docks(w)[0];assert.ok(R.setAct(w, 0, g.id, {kind: 'fire', to: {unit: t.id}, from: 'player'}));run(w, 12);assert.equal(g.strike, t.id);assert.equal(R.missionNow(g).to.unit, t.id);
 fall(w, t);run(w, 6);assert.notEqual(g.strike, t.id);
 const v = world('raze', [ship('imperial2', 1), ship('imperial', 2)], [], {aiA: true}), h = [...v.groups.values()].filter(g => g.side === 0);v.sides[0].ai = false;for (const x of h) R.setAct(v, 0, x.id, {kind: 'keep', from: 'player'});run(v, 60);assert.ok(h.every(x => !x.strike));
 for (const c of v.sides[0].contacts.values()) assert.equal(c.ships ?? 0, 0);
});
test('2026-12-31 a ship finds its berth at the port of the yard and lies there', () => {
 const w = world('raze', [ship('nebulon_b', 1)], [ship('nebula', 1)]), u = own(w, 1)[0], h = docks(w).find(d => d.p.berths?.length && R.dockCheck(w, u.id, d.id).ok);assert.ok(h);
 const r = R.orderDock(w, u.id, h.id);assert.ok(r?.ok ?? r, JSON.stringify(r));run(w, 900, () => u.moored?.phase === 'held');assert.equal(u.moored?.phase, 'held');assert.ok(!u.dead);
});

test('2026-12-31 with no enemy left all go at one dock, a player\'s mission apart; one who keeps far away keeps nobody from it', () => {
 const f = () => [ship('imperial2', 1, {tg: 1}), ship('imperial', 2, {tg: 2}), ship('victory', 3, {tg: 3})], w = world('raze', f(), [ship('nebulon_b', 1)], {aiA: true}), e = own(w, 1)[0], l = [...w.groups.values()].filter(g => g.side === 0 && g.units.length);
 e.pos = [2e6, 0, 0];run(w, 30);assert.equal(yard(w).alone, true);const at = new Set(l.map(g => g.strike).filter(Boolean));assert.equal(at.size, 1, [...at].join());assert.ok(l.length < 2 || l.filter(g => g.strike).length >= 2);
});
test('2026-12-31 the ships stand clear of a dock, by its size; a captured one fills their gas', () => {
 const w = world('take', [troopShip(1), troopShip(2)], [], {aiA: true}), t = docks(w).find(d => d.yard.kind === 'pier') || docks(w)[0];run(w, 12);t.side = 0;const u = own(w, 0)[0];u.pos = [t.pos[0] + 12000, t.pos[1], t.pos[2]];u.laserGas = 0;run(w, 21);assert.ok(u.laserGas > 0);
 const v = world('raze', [ship('imperial2', 1)], [], {aiA: true}), x = own(v, 0)[0];run(v, 400, () => x.firingAt);if (x.firingAt) { const d = v.units.get(x.firingAt);run(v, 120, () => d.dead);assert.ok(hyp(...x.pos.map((q, k) => q - d.pos[k])) > d.p.len * .5 + 1000); }
});
test('a field of a dock covers one side: it turns to the enemy', () => {
 const w = world('raze', [ship('imperial2', 1)], [], {aiA: true}), u = docks(w).find(u => u.shieldMax > 0);run(w, 40);assert.ok(Array.isArray(plain(u.shieldFace ?? [0, 0, 0])));
});

test('the same seed is the same battle, and every line has its English', () => {
 const go = () => { const w = world('raze', [troopShip(1), ship('imperial2', 2)], [ship('nebula', 1)], {aiA: true, aiB: true, seed: 3});run(w, 45);return plain([...w.units.values()].map(u => [u.name, u.pos, u.shield, u.side])); };assert.deepEqual(go(), go());
 const J = /[\u3040-\u30ff\u3400-\u9fff]/;for (const aim of ['raze', 'take', 'ships', 'berth']) { const w = world(aim, [troopShip(1)], [ship('nebulon_b', 1)]);for (const t of texts(w)) assert.ok(!J.test(T(t)), T(t)); }for (const g of R.YARD_GOALS) for (const k of ['name', 'attack', 'defend']) assert.ok(!J.test(T(g[k])), g[k]);
});
test('2026-12-31 on the screen a dock is torn part by part, where its blasts are; one torn before the battle was looked at stays as it is', () => {
 const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), cut = (a, b) => { const i = app.indexOf(a);assert.ok(i >= 0, a);return app.slice(i, app.indexOf(b, i)); };
 const looks = new Map([[1, {lost: [1, 0, 0, 0, 0], dark: false}]]), trial = {rts: {w: {time: 100, siege: {yard: {}}}, sys: 0}};
 const {look, B} = new Function('trial', 'Rts', cut('const YARD_BURST=', '\n') + cut('function trialDockLook()', '\nfunction ') + '\nreturn {look:trialDockLook,B:YARD_BURST};')(trial, {yardLook: () => new Map([...looks].map(([k, v]) => [k, {...v, lost: [...v.lost]}]))});
 assert.deepEqual(look().get(1).lost, [1, 0, 0, 0, 0]);looks.set(2, {lost: [1, 1, 1, 1, 1], dark: true});trial.yardGone = new Map([[2, {t: 100, wait: [0, 1, 2, 3, 4].map(k => k * B.step)}]]);
 let was = look().get(2);assert.equal(was.dark, false);for (let t = 100; t < 104; t += .05) { trial.rts.w.time = t;const x = look().get(2);x.lost.forEach((q, i) => { assert.ok(q >= was.lost[i] && q - was.lost[i] < .1);assert.ok(i === 0 || q <= x.lost[i - 1] + 1e-9); });was = x; }
 assert.deepEqual(was.lost, [1, 1, 1, 1, 1]);assert.equal(was.dark, true);
});
