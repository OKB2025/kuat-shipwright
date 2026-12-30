// 2026-12-28 (user「連動させるのではなく実質的に同じ空間で戦わせて」; docs/one-space-2026-12-28.md): ships, the planet and those on its ground see each other in one space.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'ja'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, D} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs})', context), K = {...R.exampleCraftKeys, walker_landing_craft: require('./helpers/test-lander.cjs')(R)/* 2026-12-29 the game's own is gone; the tests keep its figures */};
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info});
function force(faction, n) { const out = [];while (n > 0) { const r = R.makeRegiment(faction, `第${out.length + 1}連隊`);r.battalions = r.battalions.map(b => ({...b, companies: b.companies.filter(() => n-- > 0)})).filter(b => b.companies.length);out.push(r); }return out; }
const ship = (key, name, o = {}) => ({design: key, name, air: o.air || [], ground: o.ground || [], troops: 0, landers: []});
function world(a, b, o = {}) {
 const fleet = (l, n) => ({ctgs: [{name: n, tgs: [{name: n, ships: l}]}]}), w = R.createWorld({region: 'kuat', seed: 7, designs: [...new Set([...a, ...b].map(s => s.design))].map(design), ...(o.siege === false ? {} : {siege: {attacker: 0, fort: 1}}), sides: [{faction: 'empire', ai: false}, {faction: 'cis', ai: false}], fleets: [fleet(a, '甲'), fleet(b, '乙')]});
 for (const u of w.units.values()) delete u.warp;return w;
}
const unit = (w, n) => [...w.units.values()].find(u => u.name === n), at = (P, deg, h) => { const a = deg * Math.PI / 180, r = P.radius + h;return [P.center[0] + Math.sin(a) * r, P.center[1] + Math.cos(a) * r, P.center[2]]; };
// Both ships held where they are for s seconds; a system of the battle's kind, whoever is there.
const hold = (w, places, s) => { for (let i = 0; i < s * 4; i++) { for (const [u, p] of places) { u.pos = p.slice();u.velocity = [0, 0, 0]; }R.step(w, .25); } };
const got = (w, side, u) => { const c = w.sides[side].tc?.get(u.id);return c ? {...c.snr, st: c.st} : null; };

test('a ship behind the planet is not seen, by light, heat or radar; one as far off beside it is', () => {
 const w = world([ship('imperial2', 'I')], [ship('imperial2', 'E')]), I = unit(w, 'I'), E = unit(w, 'E'), P = R.sysPlanet(w, I.sys);w.siege = null;w.groups.get(E.group).order = {type: 'move', point: [0, 15000, 0]};/* 2026-12-30 its drive runs, as it did when every fleet was told of an enemy in the system and went to look: at 4,200 km only the heat of a drive at work is found */
 const far = at(P, 35, 2e5), back = far, d = Math.hypot(...back.map((v, i) => v - at(P, 0, 2e5)[i])), clear = [at(P, 0, 2e5)[0] + d, at(P, 0, 2e5)[1] + 1e5, 0];
 assert.equal(R.sightFree(P, at(P, 0, 2e5), at(P, 20, 2e5)), true, 'over the horizon');assert.equal(R.sightFree(P, at(P, 0, 2e5), far), false);assert.equal(R.sightFree(P, at(P, 0, 2e5), clear), true);
 hold(w, [[I, at(P, 0, 2e5)], [E, clear]], 30);const open = got(w, 0, E);assert.ok(open && open.em + open.ir + open.rad > 0, JSON.stringify(open));
 hold(w, [[I, at(P, 0, 2e5)], [E, back]], 40);const hid = got(w, 0, E);assert.ok(!hid || hid.em === 0 && hid.ir === 0 && hid.rad === 0, JSON.stringify(hid));
});
test('the planet under siege looks for its own side: with its fleet gone behind the planet it still finds the ships over it, and only those over its horizon', () => {
 const w = world([ship('imperial2', 'I')], [ship('munificent', 'M')]), I = unit(w, 'I'), M = unit(w, 'M'), P = R.sysPlanet(w, I.sys), e = R.skyEye(w, I.sys);assert.equal(e.side, 1);assert.ok(Math.abs(Math.hypot(...e.pos.map((v, i) => v - P.center[i])) - P.radius) < 6000, 'on the ground');
 hold(w, [[I, at(P, 0, 2e5)], [M, at(P, 175, 2e5)]], 30);assert.ok(got(w, 1, I)?.st >= 2, 'found from the ground');assert.ok(!(got(w, 0, M)?.st >= 2), 'and he is not');
 hold(w, [[I, at(P, 60, 2e5)], [M, at(P, 240, 2e5)]], 60);const c = got(w, 1, I);assert.ok(!c || c.em === 0 && c.rad === 0, JSON.stringify(c));w.siege = null;assert.equal(R.skyEye(w, I.sys), null);
});
test('ships over the field see vehicles that move in the open, and nothing of what stands or of men; from behind the horizon nothing', () => {
 const w = world([ship('procursator', 'P', {ground: force('empire', 8), air: [{craft: K.walker_landing_craft, n: 4}]})], [ship('munificent', 'M')]), M = unit(w, 'M'), p = unit(w, 'P'), L = G.orderLanding(w, p.group).landing, b = L.b;M.pos = [9e5, 0, 0];M.out = '電源喪失';G.landNow(b, 0);R.step(w, .25);
 for (let i = 0; i < 12; i++) R.step(w, .25);assert.deepEqual([...b.above], [true, false]);const foes = b.units.filter(u => u.side === 1 && u.kind === 'veh' && u.n > 0), men = b.units.filter(u => u.side === 1 && u.kind === 'inf' && u.n > 0);assert.ok(foes.length > 0);
 const far = b.units.filter(u => u.side === 0 && u.n > 0).length;assert.equal(far, 0, 'nobody is down yet');const seen = b.sides[0].vis;assert.ok(men.every(u => !seen.has(u.id)));assert.ok(foes.filter(u => !u.moving).every(u => !seen.has(u.id)));
 const v = foes.find(u => b.map.t[Math.floor(u.pos[1] / 100) * (b.map.W / 100) + Math.floor(u.pos[0] / 100)] !== 1);assert.ok(v, 'one that stands in the open');let saw = false;for (let i = 0; i < 40 && !saw; i++) { v.moving = true;v.order = {type: 'move', to: [v.pos[0] + 400, v.pos[1]]};R.step(w, .25);saw = b.sides[0].vis.has(v.id); }assert.ok(saw, 'one on the move');
 const P = R.sysPlanet(w, p.sys);p.pos = at(P, 60, 2e5);for (let i = 0; i < 8; i++) { p.pos = at(P, 60, 2e5);R.step(w, .25); }assert.equal(b.above[0], false);
});
test('ships behind the planet take no place of those that see: with a dozen of them nearer than those that do, a side sees as well as without', () => {
 const run = more => { const many = [...Array(12)].map((_, i) => 'B' + i), w = world([...[0, 1, 2, 3].map(i => ship('imperial2', 'A' + i)), ...(more ? many.map(n => ship('munificent', n)) : [])], [ship('imperial2', 'E')]), P = R.sysPlanet(w, unit(w, 'E').sys);w.siege = null;
  const e = at(P, 0, 2e5), d = Math.hypot(...at(P, 34, 5e4).map((v, k) => v - e[k])), places = [[unit(w, 'E'), e], ...[0, 1, 2, 3].map(i => [unit(w, 'A' + i), [e[0] + i * 4000, e[1] + d * 1.02, e[2]]])];if (more) many.forEach((n, i) => { const p = at(P, 32 + i * .1, 5e4);assert.ok(Math.hypot(...p.map((v, k) => v - e[k])) < d * 1.02 && !R.sightFree(P, e, p), n);places.push([unit(w, n), p]); });
  hold(w, places, 30);return got(w, 0, unit(w, 'E')); };
 const a = run(false), b = run(true);assert.ok(a.em > 0 && a.st >= 2, JSON.stringify(a));for (const k of ['ir', 'em', 'rad']) assert.ok(b[k] >= a[k] * .999, `${k}: ${a[k]} ${b[k]}`);assert.ok(b.st >= a.st);
});
test('the gun and the wing of a fortress go for what their side has found, also with no ship of theirs left; once the planet is taken its station is silent', () => {
 const fleet = (l, n) => ({ctgs: [{name: n, tgs: [{name: n, ships: l}]}]}), w = R.createWorld({region: 'kuat', seed: 7, designs: ['imperial2', 'munificent'].map(design), siege: {attacker: 0, fort: 3}, sides: [{faction: 'empire', ai: false}, {faction: 'cis', ai: false}], fleets: [fleet([ship('imperial2', 'I')], '甲'), fleet([ship('munificent', 'M')], '乙')]});for (const u of w.units.values()) delete u.warp;
 const I = unit(w, 'I'), M = unit(w, 'M'), g = w.skyGuns[0];M.dead = true;for (const sd of w.sides) sd.tc?.clear();assert.equal(R.skyGunMarks(w, g).length, 0, 'not found yet');
 for (let i = 0; i < 4 * 40; i++) { I.shield = I.p.shield || I.shield;R.step(w, .25); }assert.ok(got(w, 1, I)?.st >= 3, JSON.stringify(got(w, 1, I)));assert.ok(g.shots > 0, 'it fires');w.siege.state = 'taken';assert.equal(R.skyEye(w, I.sys), null);
});
