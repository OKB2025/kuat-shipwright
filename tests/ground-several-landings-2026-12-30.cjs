'use strict';
// 2026-12-30 (docs/ground-several-landings-2026-12-30.md) Troops of a siege come down anywhere on the planet, at several places at one time; the garrison of the fortress is one for all of them and sends help.
// Run: node --test tests/ground-several-landings-2026-12-30.cjs
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, D, I, World, Globe} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs,I:globalThis.KSI18n,World,Globe})', context), plain = v => JSON.parse(JSON.stringify(v)), hyp = Math.hypot;
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}), WLC = require('./helpers/test-lander.cjs')(R), FREE = {free: true, at: () => [0, null]};
const ship = (key, name, o = {}) => ({design: key, name, air: o.air || [], ground: o.ground || [], troops: 0, landers: []}), men = n => Array.from({length: n}, (_, i) => R.makeRegiment('empire', `第${i + 1}連隊`, {...R.STORM_REGIMENT})), big = (name, n = 1) => ship('procursator', name, {ground: men(n), air: [{craft: WLC, n: 6}]});
R.groundHooks.land = (w, sys, seed, at) => ({kind: 2, land: FREE, biome: at?.biome || 'plain'});
function siege(come = [big('P'), big('Q'), big('S'), big('T')], o = {}) {
 const w = R.createWorld({region: 'kuat', seed: 7, designs: ['procursator', 'munificent'].map(design), siege: {attacker: 0, fort: 1, shield: false, ...o.siege}, sides: ['empire', 'cis'].map(faction => ({faction, ai: false})), fleets: [{ctgs: come.map((s, i) => ({name: `A${i}`, tgs: [{name: `A${i}`, ships: [s]}]}))}, {ctgs: [{name: '乙', tgs: [{name: '乙群', ships: [ship('munificent', 'M')]}]}]}]});
 for (const u of w.units.values()) delete u.warp;for (const g of w.groups.values()) if (g.side === 0) { g.transit = null;g.sys = w.siege.sys;for (const id of g.units) w.units.get(id).sys = w.siege.sys; }unit(w, 'M').sys = null;return w;
}
const unit = (w, n) => [...w.units.values()].find(u => u.name === n);
// A place m metres from the fortress on dry land.
function far(w, m, from = 0) {
 const n = World.unit(w.over[w.siege.sys]), A = Globe.axes(n), P = World.planetOf(w.sector.systems[w.siege.sys]), W = World.of(P), t = m / P.radius;for (let i = from; i < 72; i++) { const a = i * Math.PI / 36, d = World.unit(n.map((v, j) => v * Math.cos(t) + (A.a[j] * Math.cos(a) + A.b[j] * Math.sin(a)) * Math.sin(t)));if (World.feel(W, d).e > .02) return d; }return null;
}
const land = (w, name, o = {}) => G.orderLanding(w, unit(w, name).group, {assist: true, ...o}), run = (w, s, ok = () => false) => { for (let i = 0; i < s / 2 && !w.result && !ok(); i++) { w.time += 2;R.groundHooks.landing(w, 2);R.checkResult?.(w); }return ok(); };
module.exports = {siege, unit, far, land, run, G, R, World, Globe};

test('three places at one time, each its own battle, and the fortress stays the one that counts', () => {
 const w = siege(), a = far(w, 3e5), b = far(w, 8e5);assert.ok(a && b);const A = land(w, 'P', {goal: 'front', place: a}), B = land(w, 'Q', {goal: 'front', place: b}), F = land(w, 'S');assert.ok(A.ok && B.ok && F.ok, [A, B, F].map(q => q.why).join());
 assert.equal(w.siege.landing, F.landing);assert.ok(A.landing.front && B.landing.front && !F.landing.front);assert.ok(Math.abs(A.landing.front.d - 3e5) < 100 && Math.abs(B.landing.front.d - 8e5) < 100);
 const p = L => Globe.at(L.place, 1500, 1000), d = (x, y) => hyp(...p(x).map((v, i) => v - p(y)[i]));assert.ok(d(A.landing, F.landing) > 2.8e5 && d(B.landing, F.landing) > 7e5);
 assert.equal(G.landingCheck(w, unit(w, 'T').group, 'front', {place: far(w, 1.5e6)}).why, 'many');assert.equal(land(w, 'T').joined > 0, true, 'more may come to the fortress');
 const i = R.siegeInfo(w);assert.equal(i.fronts.length, 2);assert.equal(i.landing, F.landing);assert.equal(R.bdzCheck(w, 0).ok, false);
 const men = () => { const q = R.siegeInfo(w);return q.ashore.troops + q.aboard.troops; }, all = men();run(w, 1200);for (const L of [A, B, F]) assert.ok(L.landing.b.units.some(u => u.side === 0 && u.n > 0) || L.landing.done, L.landing.front?.d + ' somebody is down');
 const q = R.siegeInfo(w);assert.ok(q.ashore.troops > 0 && q.aboard.troops < all && men() <= all && men() > .8 * all, `${all}: ${q.ashore.troops} down, ${q.aboard.troops} aboard`);
});
test('where it cannot be: at sea, on no planet, beside the fortress it is the fortress', () => {
 const w = siege(), g = unit(w, 'P').group, W = World.of(World.planetOf(w.sector.systems[w.siege.sys])), sea = Array.from({length: 400}, (_, i) => World.unit([Math.sin(i * 2.4), Math.cos(i * 1.7), Math.sin(i * .9)])).find(n => World.feel(W, n).e < -.05);
 assert.ok(sea);assert.equal(G.landingCheck(w, g, 'front', {place: sea}).why, 'sea');assert.equal(G.landingCheck(w, g, 'front', {place: null}).why, 'planet');const c = G.landingCheck(w, g, 'front', {place: [...w.over[w.siege.sys]]});assert.ok(c.ok && !c.front, c.why);
 for (const k of ['sea', 'many', 'far', 'busy']) assert.ok(G.LANDING_WHY[k]);
});
test('the fortress sends help to where nobody attacks it: it counts from the start, comes up behind, and what is left goes back', () => {
 const w = siege([big('P'), big('Q')]), n0 = w.siege.force.length, L = land(w, 'P', {goal: 'front', place: far(w, 3e5)}).landing, b = L.b, was = b.units.filter(u => u.side === 1).length;assert.ok(run(w, 1500, () => L.front.help));
 assert.ok(w.siege.force.length < n0 && w.siege.force.some(q => q.key === 'keep') && L.front.help.forces.every(q => q.kind !== 'fort') && w.siege.force.some(q => q.kind === 'inf'), 'men and vehicles alone, and not all of them');
 const help = b.units.filter(u => u.help);assert.ok(help.length && help.every(u => u.pending > 0 && !(u.n > 0)));assert.ok(Math.abs(L.front.help.at - b.time - 300 - 3e5 / 250) < 3);b.map.objectives.forEach(o => { o.owner = 0; });G.step(b, 60);assert.equal(b.holdT, 0, 'not won while they are on their way');
 assert.ok(run(w, 2400, () => help.every(u => u.landed && u.n > 0)) || b.result);assert.ok(b.units.filter(u => u.side === 1).length > was);const all = help.filter(u => u.n > 0).length;
 G.withdraw(b, 0);run(w, 4);assert.ok(L.done && w.siege.back.length === 1 && w.siege.back[0].forces.length >= Math.min(1, all));assert.ok(w.siege.places[0].force.length && !w.siege.places[0].held);assert.equal(w.sector.systems[w.siege.sys].held, 1);assert.equal(w.siege.state, 'open');
 const m = w.siege.force.length;run(w, 300 + 1200 + 10);assert.ok(w.siege.force.length > m && !w.siege.back.length, 'home again');
 const again = land(w, 'Q', {goal: 'front', place: L.front.n});assert.ok(again.ok);const left = again.landing.b.units.filter(u => u.side === 1).reduce((k, u) => k + u.n, 0), first = b.units.filter(u => u.side === 1 && !u.help).reduce((k, u) => k + u.n, 0);assert.ok(Math.abs(left - first) <= 2, `${left} ${first}: the dead stay dead`);
});
test('an attack on the fortress keeps its garrison there: no help goes, and help on its way turns round', () => {
 const w = siege([big('P'), big('Q')]), L = land(w, 'P', {goal: 'front', place: far(w, 6e5)}).landing;assert.ok(run(w, 1800, () => L.front.help));const n = L.front.help.forces.length;run(w, 400);const F = land(w, 'Q').landing;assert.ok(F);assert.ok(!L.b.units.some(u => u.help) && !L.b.sides[1].help.length);assert.equal(w.siege.back[0].forces.length, n);
 const k = F.b.units.filter(u => u.side === 1).length;run(w, 440);assert.ok(F.b.units.filter(u => u.side === 1).length > k, 'they are there for the rest of it');
 const o = siege([big('P'), big('Q')]);land(o, 'Q');const X = land(o, 'P', {goal: 'front', place: far(o, 3e5)}).landing;run(o, 1500);assert.ok(!X.front.help);
});
test('a place that is held does not win the planet; a regiment is in one place, and can be chosen', () => {
 const w = siege([big('P', 3)]), u = unit(w, 'P'), L = land(w, 'P', {goal: 'front', place: far(w, 3e5), who: [{ship: u.id, ri: 1}]}).landing, of = L => new Set(L.b.units.filter(u => u.side === 0).map(u => u.src.ri));assert.deepEqual([...of(L)], [1]);
 u.landers = [{craft: WLC, n: 6}];const F = land(w, 'P');assert.ok(F.ok, F.why);assert.ok(!of(F.landing).has(1) && of(F.landing).size === 2);
 for (const q of L.b.units) if (q.side === 1) { q.n = 0;q.pending = 0;if (q.line) q.line = []; }run(w, 1200, () => L.done);assert.ok(L.done && L.b.result.winner === 0, L.b.result?.reason);assert.equal(w.result, null);assert.equal(w.siege.landing, F.landing);assert.equal(w.siege.places[0].held, true);assert.notEqual(w.sector.systems[w.siege.sys].held, 0);
});
test('landing craft go round the planet, not through it, and not farther than they are down in an hour', () => {
 const w = siege([big('P')]), P = R.sysPlanet(w, w.siege.sys), a = far(w, 5e6), L = land(w, 'P', {goal: 'front', place: a}).landing;assert.ok(L);const rows = L.b.sides[0].lift.craft;assert.ok(rows.every(c => c.km > 2400), 'by the way round: ' + rows[0].km);let low = Infinity, seen = 0;
 for (let i = 0; i < 400; i++) { w.time += 5;R.groundHooks.landing(w, 5);for (const q of R.groundHooks.landers(w, w.siege.sys)) { seen++;low = Math.min(low, Globe.height(P, q.pos)); } }assert.ok(seen > 100 && low > -200, `${seen} ${low}`);
 assert.ok(!L.b.support?.ships.length && !L.b.support?.strike, 'the ship is not there');
});
test('what is said of a place before: how far, how long the craft need, when help could be there, whose guns reach it', () => {
 const w = siege([big('P')]), u = unit(w, 'P'), a = G.frontLook(w, far(w, 1.5e5), [u]), b = G.frontLook(w, far(w, 3e6), [u]), f = G.frontLook(w, w.over[w.siege.sys], [u]);assert.ok(a.name && Math.abs(a.d - 1.5e5) < 100 && a.way.P !== 0);assert.equal(a.help, G.FRONT.look + G.FRONT.load + a.d / G.FRONT.air);assert.equal(b.help, null);assert.ok(b.way[u.id] > a.way[u.id] && a.way[u.id] > 60);assert.ok(f.fort && f.help === null && f.by.includes(u.id) && !b.by.length);
 assert.equal(G.frontLook(w, null).why, 'planet');const L = land(w, 'P', {goal: 'front', place: a.n}).landing;assert.ok(G.frontDown(w).has(u.ground[0]));assert.equal(G.frontLook(w, far(w, 1.6e5), [u]).on, L);
});
test('the globe is on the page, for whoever attacks', () => {
 const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');assert.match(app, /if \(where === 'globe'\) \{ sgOpen\(\); return; \}/);assert.match(app, /if \(c === 'globe'\) \{ sgOpen\(\); return; \}/);assert.match(app, /const sgCan = w => [^;]*w\.siege\.attacker === 0/);
 const block = app.slice(app.indexOf('// ---------- the globe of a siege'), app.indexOf('// 2026-12-28 Base Delta Zero (R.orderBdz)')), said = new Set();for (const m of block.matchAll(/'([^'<>\n]*[ぁ-んァ-ヶ一-龠][^'<>\n]*)'|aria-label="([^"$]*[ぁ-んァ-ヶ一-龠][^"$]*)"|>([^<>$`]*[ぁ-んァ-ヶ一-龠][^<>$`]*)</g)) { const t = m[1] || m[2] || m[3];if (!/[?;=]/.test(t)) said.add(t); }assert.ok(said.size > 10, String(said.size));
 for (const t of [...said, 'ベルオスの降下地点', '要塞から 940 km', '最初の揚陸艇は約6分で着く', '要塞の援軍が来るなら、上陸から約28分後', '上空の 2 隻が艦砲で支援できる', '9,216 名を降ろす', 'ここへ降ろす', '降下地点を選ぶ ▸', '降下地点 ▸']) { const e = I.t(t);assert.ok(!/[ぁ-んァ-ヶ一-龠]/.test(e), `${t} → ${e}`); }
});
test('the globe is a page like the ground exercise\'s: the same frame, the same pins, the same land; nothing of it runs before the page is there', () => {
 const {run} = require('./helpers/trial-page.cjs')(root), J = s => JSON.parse(run(`JSON.stringify(${s})`)), app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
 const h = app.slice(app.indexOf('function sgOpen() {'), app.indexOf('function sgClose() {'));for (const k of ['class="gds sg"', 'class="fm-hd"', 'class="gds-main"', 'class="gds-left"', 'gds-map sg-ball', 'class="gds-pin"', 'class="gds-at"', 'class="gds-set"', 'class="fm-b pr"']) assert.ok(h.includes(k), k);
 const q = J(`(() => { const W = World.of(gdWorld({planet: '', kind: 2})), m = gdMapBytes(W, 48, 24), [a, b, c] = gdWays(W), o = [0, 0, 0]; let off = 0; for (const [i, j] of [[5, 6], [20, 12], [33, 9], [40, 17]]) { const la = (.5 - (j + .5) / 24) * Math.PI, lo = ((i + .5) / 48 * 2 - 1) * Math.PI, n = [0, 1, 2].map(k => a[k] * Math.cos(la) * Math.cos(lo) + b[k] * Math.cos(la) * Math.sin(lo) + c[k] * Math.sin(la)), e = gdLand(W, n, o), at = (j * 48 + i) * 4; const l = o.map((v, k) => m[at + k] / gdInk(v, 1)); off = Math.max(off, Math.max(...l) - Math.min(...l)); } return off; })()`);assert.ok(q < .06, `one light for all three colours: ${q}`);
 const block = app.slice(app.indexOf('// ---------- the globe of a siege'), app.indexOf('// 2026-12-28 Base Delta Zero (R.orderBdz)'));assert.doesNotMatch(block, /^document\./m);assert.match(app, /function bindVoyage\(\) \{ bindUnits\(\); bindGlobe\(\);/);
});
test('what is told of it, in English too', () => {
 const w = siege([big('P')]), L = land(w, 'P', {goal: 'front', place: far(w, 3e5)}).landing, said = [];run(w, 1500, () => L.front.help);G.withdraw(L.b, 0);run(w, 4);said.push(...w.events.filter(q => /別の場所/.test(q.text)).map(q => q.text), ...['sea', 'many', 'far'].map(k => G.LANDING_WHY[k]), 'CIS：増援が到着');assert.ok(said.length >= 6, said.join());
 for (const t of said) { const e = I.t(t);assert.ok(!/[ぁ-んァ-ヶ一-龠]/.test(e), `${t} → ${e}`); }
});
