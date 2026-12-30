'use strict';
/* 2026-12-30 (user「地上はシールドゲートステーションではなくシールド装置」「ゲートは出てこない」「ゴランも出現は低軌道固定でシールドを張ってる状態で出るように」; docs/shield-gate-2026-12-27.md): a gate station stands 200 km over a planet in every battle, its shield up and its gate shut from the first moment;
   a shield that only the ground keeps up has no gate, and is let down for the ships of its side that are under it. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance}), read = f => fs.readFileSync(path.join(root, f), 'utf8');
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(read(f), context, {filename: f});
const {C, R, D} = vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})', context), plain = v => JSON.parse(JSON.stringify(v)), design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info});
const ship = (key, name, o = {}) => ({design: key, name, air: [], ground: [], troops: 0, landers: [], ...o}), group = (n, l, deploy) => ({name: n, ships: l, ...(deploy ? {deploy} : {})}), side = (n, ...tgs) => ({ctgs: [{name: n, tgs}]});
function world(a, b, o = {}) { const keys = new Set([a, b].flatMap(f => f.ctgs.flatMap(c => c.tgs.flatMap(t => t.ships.map(s => s.design)))));const w = R.createWorld({region: o.region || 'kuat', seed: 7, designs: [...keys].map(design), ...(o.sector ? {sector: o.sector} : {}), siege: o.siege || null, sides: [{faction: 'empire', ai: false}, {faction: 'cis', ai: false}], fleets: [a, b]});for (const u of w.units.values()) delete u.warp;return w; }
const unit = (w, n) => [...w.units.values()].find(u => u.name === n), said = (w, re) => w.events.filter(e => re.test(e.text)).length;
// m over the planet's surface
const height = (w, u) => { const P = R.sysPlanet(w, u.sys);return Math.hypot(...u.pos.map((v, i) => v - P.center[i])) - P.radius; };

test('it stands 200 km up over whatever planet, the shield whole and the gate shut from the first moment; the fleets fight above it', () => {
 for (const region of Object.keys(R.REGIONS || {kuat: 1}).slice(0, 4)) {
  const w = world(side('甲', group('甲群', [ship('golan_m3185', '門'), ship('munificent', 'A')])), side('乙', group('乙群', [ship('munificent', 'B')])), {region}), u = unit(w, '門'), I = R.skyShieldInfo(w, u.sys);
  assert.ok(Math.abs(height(w, u) - C.GATE.altM) < 1, `${region} ${height(w, u)}`);assert.equal(C.GATE.altM, 200000);assert.deepEqual([I.state, I.tt === I.cap, I.gates.map(g => g.open)].map(plain), ['up', true, [0]]);assert.equal(R.sysHigh(w, u.sys), C.GATE.altM + C.GATE.below);
  for (let i = 0; i < 20; i++) R.step(w, 1);assert.equal(R.skyShieldInfo(w, u.sys).gates[0].open, 0, 'nobody has come to it');assert.equal(said(w, /シールドゲートを/), 0);assert.equal(w.groups.get(u.group).ctgFollow, false);
 }
 const none = world(side('甲', group('甲群', [ship('munificent', 'A')])), side('乙', group('乙群', [ship('munificent', 'B')])));for (const s of none.sector.systems) assert.equal(R.sysHigh(none, s.id), Math.max(200000, (s.planet?.radius || 6e6) * .04), 'elsewhere the height is what it was');
});
test('the same map again without the station is what it was', () => {
 const a = side('甲', group('甲群', [ship('golan_m3185', '門'), ship('munificent', 'A')])), b = side('乙', group('乙群', [ship('munificent', 'B')])), w = world(a, b), sys = unit(w, '門').sys;assert.ok(w.sector.systems[sys].high > 0);
 const z = world(side('甲', group('甲群', [ship('munificent', 'A')])), b, {sector: w.sector});assert.equal(z.sector.systems[sys].high, undefined);
});
test('the ships of its side stand where they stand without it: it is in no line of the fleet', () => {
 const l = () => [group('一', [ship('munificent', 'A')]), group('二', [ship('munificent', 'C')])], b = side('乙', group('乙群', [ship('munificent', 'B')])), w = world(side('甲', group('零', [ship('golan_m3185', '門')]), ...l()), b), z = world(side('甲', ...l()), b);
 for (const n of ['A', 'C']) { const d = C.sub(unit(w, n).pos, unit(z, n).pos);assert.ok(C.len(d) < 1000/* (their places vary a little by the number of the ship) */, `${n} ${d}`); }
});
test('it is put out over no field without a planet: it stands in the next system that has one, and that is said', () => {
 const w0 = world(side('甲', group('甲群', [ship('munificent', 'A')])), side('乙', group('乙群', [ship('munificent', 'B')]))), S = w0.sector, at = unit(w0, 'A').sys;delete S.systems[at].planet;
 const w = world(side('甲', group('甲群', [ship('golan_m3185', '門'), ship('munificent', 'A')])), side('乙', group('乙群', [ship('munificent', 'B')])), {sector: S}), u = unit(w, '門');assert.notEqual(u.sys, at);assert.ok(w.sector.systems[u.sys].planet);assert.equal(unit(w, 'A').sys, at);assert.equal(said(w, /の低軌道に配置/), 1);assert.ok(Math.abs(height(w, u) - 2e5) < 1);
 for (const s of S.systems) delete s.planet;const n = world(side('甲', group('甲群', [ship('golan_m3185', '門'), ship('munificent', 'A')])), side('乙', group('乙群', [ship('munificent', 'B')])), {sector: S});assert.equal(unit(n, '門'), undefined);assert.equal(said(n, /惑星がないため、ステーションは出せません/), 1);assert.ok(unit(n, 'A'));
});
test('a shield without a gate is let down for a ship of its side that is under it, and stands again when it is through; not while an enemy is known', () => {
 const w = world(side('甲', group('甲群', [ship('munificent', 'A')])), side('乙', group('乙群', [ship('munificent', 'B')]))), A = unit(w, 'A'), B = unit(w, 'B'), sys = A.sys;B.sys = w.groups.get(B.group).sys = (sys + 1) % w.sector.systems.length;assert.ok(R.skyShieldGround(w, sys, 0, {id: 'g', name: '地上', cap: 50000, feed: 86}));
 const s = w.skyShields[sys], y = R.skyShieldY(s), run = n => { for (let i = 0; i < n; i++) { w.time += 1;R.skyShieldTick(w, 1); } };run(30);assert.equal(R.skyShieldInfo(w, sys).state, 'up', 'nobody is under it');
 A.pos = [0, y - 3000, 0];run(11);assert.equal(R.skyShieldInfo(w, sys).state, 'up');run(2);assert.equal(R.skyShieldInfo(w, sys).state, 'low');assert.equal(R.skyShieldWall(w, sys), null);assert.equal(said(w, /味方を通すため惑星シールドを下ろした/), 1);assert.ok(R.skyShieldPasses(w, sys, {side: 0, kind: 'ship'}).ok);
 A.pos = [0, y + 3000, 0];run(13);assert.equal(R.skyShieldInfo(w, sys).state, 'up');assert.equal(s.tt, s.cap);assert.ok(R.skyShieldWall(w, sys));
 A.pos = [0, y - 3000, 0];B.sys = w.groups.get(B.group).sys = sys;B.pos = [20000, 0, 0];for (let i = 0; i < 12 && !w.sides[0].contacts.size; i++) R.step(w, 1);A.pos = [0, y - 3000, 0];run(20);assert.equal(R.skyShieldInfo(w, sys).state, 'up', 'an enemy is known');
 assert.ok(R.orderShield(w, sys, 0, 'open'));run(13);assert.equal(R.skyShieldInfo(w, sys).state, 'low', 'by order');assert.ok(R.orderShield(w, sys, 0, 'shut'));run(13);assert.equal(R.skyShieldInfo(w, sys).state, 'up');assert.equal(R.orderShield(w, sys, 1, 'open'), false);
});
test('in the trial it begins 200 km up with the shield up and the gate shut, from whatever start was chosen', () => {
 const app = read('js/app.js'), take = a => { const i = app.indexOf('\n' + a);assert.ok(i >= 0, a);return app.slice(i + 1, app.indexOf('\n', i + 1)); }, x = vm.createContext({console, Core: C});
 vm.runInContext(`const C=Core;let trial=null;const said=[],toast=t=>said.push(t),SYSTEMS={coruscant:{name:'コルサント',planet:{radius:6.12e6}},void:{name:'星雲',noBody:true,planet:{radius:0}}},trialSys=()=>SYSTEMS[trial.sysKey];${take('const tv=')}\n${/\nfunction trialFrame\([\s\S]*?\n(?=function|const|\/\/)/.exec(app)[0]}\n${take('const trialStands=')}\n${take('function trialStationPose(')}\n${take('function trialStationPlace(')}\nthis.go=(t,q)=>{trial=t;trialStationPlace();return {pose:trialStationPose(trialSys(),q),key:trial.sysKey,said};};`, x);
 const p = D.golan_m3185.p, r = 6.12e6, q = {P: [0, r + 9e6, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1]};const g = x.go({p, sysKey: 'coruscant'}, q);assert.ok(Math.abs(g.pose.P[1] - r - 2e5) < 1e-6);assert.equal(g.said.length, 0);
 assert.deepEqual(plain(x.go({p: D.munificent.p, sysKey: 'coruscant'}, q).pose), plain(q), 'no other ship is moved');const v = x.go({p, sysKey: 'void'}, q);assert.equal(v.key, 'coruscant');assert.equal(v.said.length, 1);assert.match(app, /open:0,want:'shut'\}\]:\[\]\}\)/);
});
