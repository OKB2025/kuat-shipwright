// 2026-12-30 (user「小惑星帯内に宇宙基地を置く」; docs/belt-base-2026-12-30.md): Bothawui is held by a station in its ring of asteroids. Who has the base has the world; it is stormed by troops flown to its hatches, or shot to pieces.
// The computer attacks and defends by the same rules, and a battle without such a base is what it was.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, D, K, T} = vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs,K:Rocks,T:KSI18n.t})', context), plain = v => JSON.parse(JSON.stringify(v)), hyp = Math.hypot;
const made = new Map(), design = k => made.get(k) || made.set(k, {key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}).get(k);
const GAMMA = Object.keys(R.CRAFT).find(k => R.CRAFT[k].name === 'Gamma-class Assault Transport')/* its key follows from its figures, and those from the version of the calculation */, BASE = 'golan_m3185';
const ship = (key, i, o = {}) => ({design: key, name: `${key}${i}`, troops: 0, air: [], ...o}), troopShip = (i, o = {}) => ship('imperial', i, {troops: 7000, air: [{craft: GAMMA, n: 8, wingNo: 1, groupNo: 1}], ...o});
function world(a, b, o = {}) {
 const keys = new Set([...a, ...b].map(s => s.design).concat(o.noBase ? [] : BASE));
 return R.createWorld({seed: o.seed ?? 7, region: o.region || 'bothawui', convoyMode: false, designs: [...keys].map(design), ...('siege' in o ? o.siege ? {siege: o.siege} : {} : {siege: {attacker: 0, sys: 0, base: BASE}}), sides: [{faction: 'empire', ai: !!o.aiA}, {faction: 'rebel', ai: !!o.aiB}], fleets: [a, b]});
}
const base = w => R.beltBase(w), men = w => R.stormMen(w, 0), texts = w => w.events.map(e => e.text), of = (w, side) => [...w.units.values()].filter(u => u.side === side && !u.belt);
function place(w, u, pos) { u.warp = null;u.jump = null;u.velocity = [0, 0, 0];u.pos = pos.slice(); }
function run(w, s, until = () => false) { const end = w.time + s;while (w.time < end && !w.result && !until()) R.tick(w, .25);return w; }

test('a scenario keeps the base it names; one without is what it was', () => {
 const n = v => plain(R.normalizeSiege(v));
 assert.deepEqual(n({attacker: 0, sys: 0, base: BASE}), {attacker: 0, sys: 0, fort: 2, base: BASE});assert.deepEqual(n({attacker: 1}), {attacker: 1, sys: null, fort: 2});
 assert.equal(n({attacker: 0, base: 'save:ab12-1767060000000'}).base, 'save:ab12-1767060000000', 'a station of the player\'s own');
 for (const bad of [5, {}, '', '../x', null]) assert.equal('base' in n({attacker: 0, base: bad}), false, String(bad));
 const sc = R.normalizeScenario({name: 'x', region: 'bothawui', sides: [{}, {}], siege: {attacker: 0, base: BASE}});assert.deepEqual(plain(R.scenarioFromJSON(R.scenarioJSON(sc)).siege), plain(sc.siege));
});

test('the base stands in the middle of the battle, in the ring: rocks about it, the planet to one side, no gate and no shield over the planet', () => {
 const w = world([troopShip(1)], [ship('nebulon_b', 1)]), t = base(w), Z = w.siege, F = R.rocksOf(w, 0), P = R.sysPlanet(w, 0);
 assert.ok(t);assert.equal(t.design, BASE);assert.equal(t.side, 1);assert.deepEqual(plain(t.pos), [0, 0, 0]);assert.equal(Z.base.holder, 1);assert.equal(t.troops, D[BASE].info.troopCap);
 assert.equal(w.sector.systems[0].gal, 'bothawui');assert.ok(F.list.length > 1500);const heart = F.list.filter(k => String(k.id).startsWith('heart'));assert.ok(heart.length >= 20, String(heart.length));
 for (const k of F.list) assert.ok(hyp(...k.pos) - k.r > t.p.len * .5, 'no rock in the base');
 assert.equal(P.center[1], 0, 'the ring is the plane of the battle');assert.ok(Math.abs(P.center[2]) > P.radius * 1.2);assert.equal(!!w.skyShields?.[0], false);
 for (const x of w.sector.systems) if (x.id) assert.equal(!!R.rocksOf(w, x.id), false, 'rocks in that system alone');
});

test('Bothawui always has its base, another world only when it is asked for; without the design it is an ordinary siege', () => {
 assert.equal(world([troopShip(1)], [], {siege: {attacker: 0, sys: 0}}).siege.base.design, BASE);
 const w = world([troopShip(1)], [], {region: 'kuat', siege: {attacker: 0, fort: 1}});assert.equal(w.siege.base, undefined);assert.equal(base(w), null);
 assert.equal(world([troopShip(1)], [], {noBase: true, siege: {attacker: 0}}).siege?.base, undefined);
});

test('troops fly to the hatches, fight their way in and take the base: it changes sides with what is left of it, and the world with it', () => {
 const w = world([troopShip(1), troopShip(2)], []), t = base(w), before = men(w);of(w, 0).forEach((u, i) => { place(w, u, [-30000, 0, i * 4000 - 2000]);u.order = {...u.order, type: 'hold'}; });
 t.squads.forEach(id => { const q = w.squads.get(id);q.n = 0;q.state = 'lost'; });R.orderBelt(w, 0, 'take');
 const c = R.stormCheck(w, 0);assert.equal(c.ok, true, c.text);assert.ok(c.odds > 1);const r = R.orderStorm(w, 0);assert.equal(r.ok, true);assert.equal(R.stormCheck(w, 0).why, 'on');
 let most = 0;const seen = new Set();run(w, 1500, () => { most = Math.max(most, (w.boats || []).length);for (const b of w.boats || []) { seen.add(b.id);assert.ok(b.men >= 0 && b.men <= 40);assert.equal(K.near(R.rocksOf(w, 0), b.pos, -1).length, 0, 'a boat inside a rock'); }return false; });
 assert.ok(most > 4 && seen.size > 20, `${most} ${seen.size}`);assert.equal(w.result?.reason, 'taken', JSON.stringify(w.result));assert.equal(w.result.winner, 0);assert.equal(t.side, 0);assert.equal(t.dead, false);assert.equal(w.siege.base.holder, 0);assert.equal(w.sector.systems[0].held, 0);
 assert.ok(men(w) + t.troops < before + 1, 'nobody is made out of nothing');assert.ok(texts(w).some(s => /占領し/.test(s)));
});

test('a fortress that was asked for is fought on land; the world of the ring is taken for it only where it is named', () => {
 for (const seed of [1, 2, 3, 4, 5]) { const w = world([troopShip(1)], [], {seed, siege: {attacker: 0, fort: 2}});assert.equal(w.siege.base, undefined);assert.notEqual(w.sector.systems[w.siege.sys].gal, 'bothawui'); }
 const w = world([troopShip(1)], [], {siege: {attacker: 0, sys: 0, base: 'save:gone-1'}});assert.equal(w.siege.base.design, BASE, 'the usual one in place of a design that is not here');
});

test('the ship that sent the boats is lost: they still board, and the battle goes on', () => {
 const w = world([troopShip(1)], [ship('nebulon_b', 1)]), t = base(w), u = of(w, 0)[0], foe = of(w, 1)[0];place(w, u, [-25000, 0, 0]);place(w, foe, [44000, 0, 40000]);for (const g of w.groups.values()) g.order = {type: 'hold'};
 t.squads.forEach(id => { const q = w.squads.get(id);q.n = 0;q.state = 'lost'; });for (const x of w.units.values()) x.order = {...x.order, type: 'hold', fire: false, pd: false};w.victory.breakAt = 0;R.orderBelt(w, 0, 'take');R.orderStorm(w, 0);
 run(w, 200, () => (w.boats || []).length > 2);assert.ok(w.boats.length > 2);const out = w.boats.filter(b => b.leg === 'out');u.dead = true;const B = out[0];B.pos = [0, 0, 0];
 for (const b of out) { const m = t.p.mouths[b.no % t.p.mouths.length], at = C.dockLocalToWorld(t, [0, 1, 2].map(i => m.p[i] + m.n[i] * 20));b.pos = plain(at);b.vel = [0, 0, 0]; }
 R.stormTick(w, .25);assert.equal(t.boarding?.side, 0);assert.ok(t.boarding.aboard > 0);assert.ok(t.boarding.name === undefined);for (let i = 0; i < 40; i++) R.tick(w, .25);assert.ok(w.time > 0);
});

test('the ship that sent the boats was taken meanwhile: its men win the base for their own side, not for the ship\'s new one', () => {
 const w = world([troopShip(1)], [ship('nebulon_b', 1)]), t = base(w), u = of(w, 0)[0];u.side = 1;u.team = 1;
 t.boarding = {by: u.id, side: 0, goal: 'capture', crew: false, storm: true, aboard: 900, sent: 900, crossed: 900, lostA: 0, lostD: 0, dC: 0, dT: 0, dS: 0, d0: 1, qA: 1, qC: 1, qT: 1, path: [3], need: 1, comp: 1, prog: 1, held: 1e9, phase: 'fight', t0: 0, cut: false};
 for (let i = 0; i < 400 && t.boarding; i++) R.tick(w, .25);assert.equal(t.side, 0);assert.equal(t.team, 0);assert.equal(R.siegeInfo(w).base.side, 0);
});

test('the base stays where it is: it neither jumps, joins a group, is towed, sent to the rear nor scuttled', () => {
 const w = world([troopShip(1)], [troopShip(2)]), t = base(w), g = w.groups.get(t.group), other = [...w.groups.values()].find(h => h.side === 1 && h !== g), far = w.sector.systems.find(s => s.id).id;
 assert.equal(R.orderJump(w, g.id, far).ok, false);assert.equal(R.mergeGroups(w, other.id, g.id), false);t.out = '電源喪失';assert.equal(R.orderRecover(w, t.id).ok, false);assert.equal(R.orderScuttle(w, t.id).ok, false);
 R.aiDisposeDisabled(w, t);assert.equal(t.dead, false);assert.equal(t.sys, 0);t.pos = [500, 0, 0];t.velocity = [9, 0, 0];R.stormTick(w, .25);assert.deepEqual(plain(t.pos), [0, 0, 0]);
});

test('time up while the attacker has the base: it is settled by who holds it to the end; looking at it settles nothing', () => {
 const w = world([troopShip(1)], [ship('nebulon_b', 1)]), t = base(w);t.side = 0;w.time = w.siege.timeLimit - 10;R.checkResult(w);w.time += 20;R.checkResult(w);assert.equal(w.result ?? null, null);
 w.time += R.BELT.hold;R.checkResult(w);assert.equal(w.result?.reason, 'taken');
 const a = world([troopShip(1)], [ship('nebulon_b', 1)]);R.siegeInfo(a);assert.deepEqual(plain(a.siege.base._aim || {}), {});
});

test('the ring lies as far out as the planet is drawn with it', () => {
 const w = world([troopShip(1)], []), b = vm.runInContext("Galaxy.beltOf('bothawui')", context), P = R.sysPlanet(w, 0);assert.ok(b);assert.ok(Math.abs(P.center[2] - P.radius * (b[0] + b[1]) / 2) < 1);
});

test('while a side means to take it, no bolt that burns is laid on it; to raze it, all guns are', () => {
 const go = aim => { const w = world([ship('victory', 1), ship('victory', 2)], []), t = base(w);of(w, 0).forEach((u, i) => { place(w, u, [-9000, 0, i * 3000 - 1500]);R.orderUnit(w, u.id, {type: 'attack', target: t.id}); });R.orderBelt(w, 0, aim);run(w, 60, () => t.dead);return {w, t}; };
 const kept = go('take'), shot = go('raze');assert.equal(kept.t.dead, false);assert.ok(of(kept.w, 0).every(u => !(u.dmgDone > 0)));assert.equal(shot.t.dead, true);
 assert.equal(shot.w.siege.base.holder, 0);run(shot.w, 5);assert.equal(shot.w.result?.reason, 'razed');assert.equal(shot.w.result.winner, 0);
});

test('the base has to be held: with ships of the defender still fighting there the world is won after a while only, and the defender can take it back', () => {
 const w = world([troopShip(1)], [ship('nebulon_b', 1)]), t = base(w), foe = of(w, 1)[0];place(w, of(w, 0)[0], [-40000, 0, 0]);place(w, foe, [40000, 0, 30000]);
 for (const g of w.groups.values()) g.order = {type: 'hold'};for (const u of w.units.values()) u.order = {...u.order, fire: false};t.squads.forEach(id => { w.squads.get(id).n = 0; });
 R.captureShip ? R.captureShip(w, 0, of(w, 0)[0], t, 500) : (t.side = 0, t.team = 0, w.siege.base.holder = 0);t.side = 0;R.checkResult(w);assert.equal(w.result ?? null, null);const since = w.siege.base.since;assert.ok(since != null);
 w.time = since + R.BELT.hold - 1;R.checkResult(w);assert.equal(w.result ?? null, null);t.side = 1;R.checkResult(w);assert.equal(w.siege.base.since, null, 'taken back');t.side = 0;R.checkResult(w);w.time += R.BELT.hold + 1;R.checkResult(w);assert.equal(w.result?.winner, 0);
});

test('the defender wins when the time is up or the attacking fleet is broken', () => {
 const a = world([troopShip(1)], []);a.time = a.siege.timeLimit + 1;R.checkResult(a);assert.deepEqual([a.result?.winner, a.result?.reason], [1, 'held']);
 const b = world([troopShip(1)], []);for (const u of of(b, 0)) u.dead = true;R.checkResult(b);assert.deepEqual([b.result?.winner, b.result?.reason], [1, 'break']);
});

test('only craft that go in at its hatches carry troops over; the men it takes are reckoned with its crew', () => {
 const p = design(BASE).p;assert.equal(R.boatFits(p, GAMMA), true);assert.equal(R.boatFits(p, 'c9979'), false, 'a C-9979 is wider than the hatch');assert.equal(R.boatFits({mouths: []}, 'c9979'), true);
 const need = R.stormNeed(design(BASE), 'rebel', 'empire');assert.ok(need > D[BASE].info.troopCap * 2 && need < 20000, String(need));
});

test('the computer takes the base by itself when it is the stronger, and holds it by the same rules', () => {
 const w = world([troopShip(1), troopShip(2)], [], {aiA: true, aiB: true, seed: 3});run(w, 1500);assert.equal(w.result?.winner, 0, JSON.stringify(w.result));assert.ok(['taken', 'razed'].includes(w.result.reason));assert.ok(w.siege.base.storm?.[0]?.sent > 0);
});

test('a battle without a base has nothing of it', () => {
 const w = world([ship('imperial', 1)], [ship('nebulon_b', 1)], {siege: null});run(w, 5);assert.equal(base(w), null);assert.equal(w.boats, undefined);assert.equal(w.rockOpt ?? null, null);assert.equal(w.sector.systems.some(s => s.belt), false);
 const old = K.field({seed: 7, key: 'x'}), now = K.field({seed: 7, key: 'x', heart: null});assert.deepEqual(plain(now.list.map(k => k.pos)), plain(old.list.map(k => k.pos)));
});

test('what the battle says of it is translated', () => {
 for (const s of ['移乗部隊を送る', '小惑星帯の基地', '攻める相手', '占領する', '破壊する', '移乗部隊の派遣を中止', '基地の落とし方', '兵を乗せた艦が基地から遠すぎます']) assert.doesNotMatch(T(s), /[ぁ-んァ-ヶ一-龠]/, s);
});

test('the ring is drawn with rocks up to the battle\'s own, and leaves their place to them', () => {
 const gfx = fs.readFileSync(path.join(root, 'js/gfx.js'), 'utf8'), app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), fs1 = /const FS_BELT = `([\s\S]*?)`;/.exec(gfx)[1];
 // the squares are turned by true angles, and the renderer has the same ones as the program: side by side, their sides and their ways
 const ways = [...fs1.matchAll(/stones\(y,V,Z,uAt\[(\d)\],vec2\((-?[\d.]+),(-?[\d.]+)\),e1,e2,rd,L,([\d.]+),([\d.]+),([\d.]+)/g)].map(m => m.slice(1).map(Number)), own = vm.runInNewContext(/const BELT_SQUARES = (\[\[.*?\]\]);/.exec(gfx)[1]);assert.equal(ways.length, own.length);assert.match(fs1, new RegExp(`uniform vec4 uAt\\[${own.length}\\]`));
 for (const [i, x, y, side, r0, r1] of ways) { assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-6, `${x} ${y}`);assert.deepEqual([side, x, y], [...own[i]]);assert.ok(r0 < r1 && 1.17 * r1 < .46, 'a rock stands wholly over its square'); }
 assert.match(fs1, /uniform vec4 uHole/);assert.match(gfx, /gl\.uniform4f\(p\.u\.uHole/);assert.match(app, /hole:\[tv\.sub\(trial\.battle\.O,trial\.P\),Rocks\.RULES\.R\]/);assert.ok(K.RULES.R > 0);
 // the rims are smoothed only where rocks are in the picture
 assert.match(gfx, /gl\.uniform1f\(u\.uRim, opt\.rocks && this\.rocksDrawn \? 1 : 0\)/);
});
