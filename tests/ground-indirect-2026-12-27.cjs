'use strict';
// 2026-12-27 (user「J-1やHAGをこっちで作る」; docs/ground-indirect-2026-12-27.md) A gun whose design throws its shells fires at what others of its side see, over what is in the way; the Separatists' line has a place for artillery, filled from the designs there are.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const context = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(read(f), context, {filename: f});
const {C, R, G, F} = vm.runInContext('({C:Core,R:Rts,G:Ground,F:YardFleetData})', context), plain = v => JSON.parse(JSON.stringify(v));
// A howitzer 0.3 m wide and 6.6 m long (docs/railcannon-shells-2026-12-27.md) on the hull of an AAT.
const GUN = {name: '重砲', kt: 1.79e6, cycle: 10, range: 5184, n: 1, pen: 400, dmg: 347, mps: 864, lob: [76200, 1525]}, body = F.blueprints.aat.ground, design = (ref, o = {}, faction = 'cis') => R.registerDesignVehicle({ref, name: ref, faction, ground: {...plain(body), guns: [{...GUN, ...o}]}});
const RIDGE = {at: (x, y) => [y > 900 && y < 1100 ? 160 : 0, null]}, FLAT = {at: () => [0, null]};
const field = (land, near, far, more = {}) => { const b = G.createBattle({seed: 9, planet: {kind: 6}, land, field: [3000, 4000], sides: [{faction: 'cis', role: 'attack', forces: near.map((f, i) => ({name: 'n' + i, ...f}))}, {faction: 'empire', role: 'defend', forces: far.map((f, i) => ({name: 'f' + i, obj: 0, ...f}))}], ...more});for (const s of b.sides) s.ai = false;G.start(b);for (const u of b.units) { u.landed = true;u.n = u.n || u.pending;u.pending = 0; }return b; };

test('how a shell flies: it comes down where it is aimed, steeper the nearer; neither too near nor too far', () => {
 const w = {lob: GUN.lob, mps: GUN.mps, size: [.3, 1.2], shell: 'proton'}, q = C.shellBySize(w.size, w.shell), far = C.shellReach(q, w.mps, null, 75 * Math.PI / 180).D;/* 2026-12-30 through the air, over a round world (docs/railgun-reach-2026-12-30.md) */
 for (const d of [1530, 2000, 5000, .5 * far, .97 * far]) { const p = G.lobWay(w, d);assert.ok(p, String(d));const f = C.shellFly(q, p.v, p.th);assert.ok(Math.abs(f.D - d) < d * .01 && p.v <= GUN.mps * 1.001, `${d}: ${f.D}`);assert.ok(Math.abs(p.T - f.T) < .02 * f.T); }
 assert.equal(G.lobWay(w, .4 * w.lob[1]), null);assert.equal(G.lobWay(w, 1.02 * far), null);assert.ok(G.lobWay(w, 1600).th >= G.lobWay(w, 5000).th);assert.equal(G.lobWay({mps: 800}, 3000), null);
 const low = {...w, elev: 30};assert.ok(G.lobWay(low, .5 * far).th <= Math.PI / 6 + 1e-9);assert.equal(G.lobWay(low, .97 * far), null, 'its mount does not turn up so far');
});

test('a gun that throws hits what another of its side sees over a ridge; without anyone to see it, or with a gun that does not throw, nothing is fired', () => {
 const lob = design('t_gun'), flat = design('t_flat', {lob: undefined, mps: undefined}), run = (key, eyes) => { const b = field(RIDGE, [{kind: 'veh', key, n: 2}, ...(eyes ? [{kind: 'inf', troops: 40}] : [])], [{kind: 'inf', troops: 144}, {kind: 'inf', troops: 144}]), gun = b.units.find(u => u.key === key), foes = b.units.filter(u => u.side === 1), eye = b.units.find(u => u.side === 0 && u.kind === 'inf');
   gun.pos = [1500, 3400];gun.heading = -Math.PI / 2;foes.forEach((u, i) => { u.pos = [1450 + i * 60, 600];u.order = {type: 'hold'}; });if (eye) { eye.pos = [1500, 880];eye.P = {...eye.P, range: 0, at: {...eye.P.at, range: 0}}; }
   for (const u of [gun, eye]) if (u) { u.order = {type: 'hold'};for (const q of u.line || []) { q.x = u.pos[0];q.y = u.pos[1]; } }assert.equal(G.los(b, gun.pos, foes[0].pos, gun.eye, foes[0].eye), false, 'the ridge is in the way');
   const was = foes.reduce((n, u) => n + u.n, 0);let shells = 0;const seen = new Set();for (let i = 0; i < 400 && !b.result; i++) { G.step(b, 1);if (eye) eye.n = Math.max(eye.n, 20);for (const s of b.shells || []) if (!seen.has(s)) { seen.add(s);shells++;assert.equal(s.by, gun.id);assert.ok(s.t - s.t0 > 10); } }return {shells, lost: was - foes.reduce((n, u) => n + Math.max(0, u.n), 0), kills: gun.kills}; };
 const a = run(lob, true);assert.ok(a.shells > 4, JSON.stringify(a));assert.ok(a.lost > 20, JSON.stringify(a));assert.ok(a.kills > 0);
 assert.equal(run(lob, false).shells, 0, 'nobody sees them');assert.equal(run(flat, true).shells, 0);
});

test('it does not fire at an enemy with friends about him, and with an order to attack it stays where it stands when it reaches him', () => {
 const lob = design('t_gun'), set = close => { const b = field(RIDGE, [{kind: 'veh', key: lob, n: 1}, {kind: 'inf', troops: 40}], [{kind: 'inf', troops: 144}]), gun = b.units.find(u => u.key === lob), eye = b.units.find(u => u.side === 0 && u.kind === 'inf'), foe = b.units.find(u => u.side === 1);gun.pos = [1500, 3400];gun.heading = -Math.PI / 2;for (const q of gun.line) { q.x = 1500;q.y = 3400; }foe.pos = [1500, 600];eye.pos = close ? [1500, 660] : [1500, 890];for (const u of [eye, foe]) { u.order = {type: 'hold'};u.P = {...u.P, range: 0, at: {...u.P.at, range: 0}}; }return {b, gun, foe}; };
 const near = set(true);for (let i = 0; i < 120; i++) G.step(near.b, 1);assert.equal((near.b.shells || []).length, 0);
 const far = set(false);G.step(far.b, 2);G.order(far.b, [far.gun.id], {type: 'attack', target: far.foe.id});const at = [...far.gun.pos];let n = 0;for (let i = 0; i < 90; i++) { G.step(far.b, 1);n = Math.max(n, (far.b.shells || []).length); }assert.ok(n > 0);assert.ok(Math.hypot(far.gun.pos[0] - at[0], far.gun.pos[1] - at[1]) < 5, 'it does not drive up to him');
});

test('the line of the Separatists has a place for artillery: empty while there is no such design, then a piece to a regiment, and the AI keeps them behind', () => {
 for (const k of Object.keys(R.VEHICLES)) if (/^dv_t_/.test(k)) delete R.VEHICLES[k];R.groundHooks.vehicles();
 const pieces = () => plain(G.makeArmy('cis').battalions.flatMap(b => b.companies).filter(c => c.name === '連隊砲兵隊').map(c => c.vehicles)), had = plain(G.artilleryOf('cis'));if (!had.length) assert.deepEqual(pieces(), []);
 design('t_mine', {}, 'empire');assert.deepEqual(plain(G.artilleryOf('cis')), had, 'another side\'s');const key = design('t_gun');assert.ok(G.artilleryOf('cis').includes(key));if (!had.length) assert.deepEqual(pieces(), [{[key]: 1}]);
 const b = G.createBattle(G.clashConfig('empire', 'cis', {seed: 4, kind: 6, land: FLAT, mission: 'front'}));G.start(b);const guns = b.units.filter(u => u.key === key);assert.ok(guns.length && guns.every(G.artillery));let fired = 0;for (let i = 0; i < 420 && !b.result; i++) { G.step(b, 1);fired += (b.shells || []).filter(s => s.t0 === b.time && s.lob).length; }
 for (const u of guns) if (u.n > 0) assert.ok(u.pos[1] < 500, `behind: ${u.pos}`);assert.ok(fired > 0);
});

test('without a gun that throws a battle goes on as before: no shells, no draw of chance', () => {
 for (const k of Object.keys(R.VEHICLES)) if (/^dv_t_/.test(k)) delete R.VEHICLES[k];R.groundHooks.vehicles();
 const b = G.createBattle(G.clashConfig('republic', 'cis'/* 2026-12-27 the Empire has howitzers of its own now (ground-deep-fires) */, {seed: 4, kind: 6, land: FLAT, mission: 'front'}));G.start(b);G.step(b, 200);if (!G.artilleryOf('cis').length) assert.ok(!(b.shells || []).some(s => s.lob));
});
