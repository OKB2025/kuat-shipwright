// 2026-12-30 The moment to win, and the pursuit (docs/pursuit-2026-12-30.md), user「勝てるタイミングは全力砲撃していいし、敵が引くタイミングで進めるなら進んでそして並行追撃で退路を断つ動きもしていい。」
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, performance});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {C, R, D} = vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})', x), plain = v => JSON.parse(JSON.stringify(v)), len = v => Math.hypot(...v), sub = (a, b) => a.map((v, i) => v - b[i]);
const P = R.PURSUE, V = n => Array(n).fill('venator');
function battle(A, B, km = 40, o = {}) {
  const S = [A, B], fac = o.fac || ['republic', 'republic'];
  const w = R.createWorld({region: 'kuat', sensors: false, seed: o.seed || 7, designs: [...new Set(S.flat(2))].map(k => plain(D[k])), sides: fac.map((faction, i) => ({faction, ai: o.ai?.[i] ?? true})),
    fleets: S.map(gs => ({ctgs: [{name: 'c', tgs: gs.map((l, i) => ({name: 'g' + (i + 1), role: gs.length > 1 && i === gs.length - 1 && !o.line ? 'reserve' : 'line', deploy: {sys: 8}, ships: l.map(design => ({design}))}))}]}))});
  const G = s => [...w.groups.values()].filter(g => g.side === s), us = s => [...w.units.values()].filter(u => u.side === s), of = g => g.units.map(id => w.units.get(id));
  for (const s of [0, 1]) G(s).forEach((g, i) => of(g).forEach((u, j, l) => { u.pos = [(s ? 1 : -1) * (km * 500 + (g.role === 'reserve' ? 15000 : 0)), 0, (j - (l.length - 1) / 2) * 3500];u.yaw = s ? Math.PI : 0;u.velocity = [0, 0, 0];u.order = {...u.order, stow: 'deploy'};delete u.stowed;u.shieldRefill = null;u.shield = u.shieldMax; }));
  return {w, G, us, of, B: () => w.battles.get(8)};
}
const run = (w, s, f) => { for (let i = 0; i < s * 4 && !w.result; i++) { R.tick(w, .25);if (f?.()) return true; } return false; }, said = (w, re) => w.events.some(e => re.test(e.text));

test('full fire is a decision, not a distance: near an equal whose field is whole a ship fires at the pace of its gas, and with three to one it fires all it has', () => {
  const b = battle([V(1)], [V(1)], 14), [a] = b.us(0), [z] = b.us(1);run(b.w, 40);assert.ok(a.firingAt === z.id);const steady = a.steady;assert.ok(steady < 1);
  a.pos = [-2200, 0, 0];z.pos = [2200, 0, 0];a.velocity = [0, 0, 0];z.velocity = [0, 0, 0];z.shield = z.shieldMax;a.shield = a.shieldMax;run(b.w, 3);assert.ok(a.steady < 1, 'at 4.4 km');
  z.shield = z.shieldMax * .2;R.tick(b.w, .25);assert.equal(a.steady, 1, 'its field all but gone');
  const c = battle([V(3)], [V(1)], 14);let full = 0, his = 0;run(c.w, 60, () => { const o = c.B()?.open || {};full += !!o[0]?.[c.us(1)[0].id] && c.us(0).some(u => u.firingAt && u.steady === 1);his += Object.keys(o[1] || {}).length; });assert.ok(full > 0, 'an opening, and all they have');assert.equal(his, 0, 'none for the one');
});
test('it spends no more on an opening than leaves it something to fight on with', () => {
  const c = battle([V(3)], [V(1)], 14);run(c.w, 40);const l = c.us(0), t = c.us(1)[0];for (const u of l) u.laserGas = u.p.systems.laserGasSeconds * P.keep * .8;t.shield = t.shieldMax;run(c.w, 2.5);assert.ok(l.filter(u => u.firingAt).every(u => u.steady < 1));
});
// He turns away: the ships of a side set going away from the other, as fast as they go under the holding force.
const flees = (b, s, v = 900) => { for (const u of b.us(s)) if (!u.dead) u.velocity = [(s ? 1 : -1) * v, 0, 0]; };
test('an enemy who gives way is followed at once, and the reserve goes round him, its shields stowed, outside the reach of his guns, and stands before him', () => {
  const b = battle([V(3), V(3)], [V(4)], 18);run(b.w, 30);const res = b.G(0).find(g => g.role === 'reserve'), foe = b.us(1);assert.equal(R.reliefOn(b.w, res)?.st, 'wait');
  let near = Infinity, cut = false;const went = run(b.w, 200, () => { flees(b, 1);for (const u of foe) { u.shield = u.shieldMax;u.yaw = Math.PI; }const st = R.reliefOn(b.w, res)?.st;if (st === 'cut') { cut = true;for (const u of b.of(res)) if (u.stowed) near = Math.min(near, ...foe.map(q => len(sub(q.pos, u.pos)))); }return said(b.w, /退路を断った/); });
  assert.ok(said(b.w, /間を空けずに追う/) && cut && went, 'it goes round');assert.ok(near > 11000, `no nearer than ${near | 0} m with its shields stowed`);const m = l => l.reduce((n, u) => n + u.pos[0], 0) / l.length;assert.ok(m(b.of(res)) > m(foe) + 5000, 'before him');
});
test('no pursuit by a side whose doctrine is not to follow, by one that is spent, nor by a group the player has given an order', () => {
  const go = (f, o) => { const b = battle([V(3)], [V(3)], 18, o);run(b.w, 30);f(b);run(b.w, 30, () => { flees(b, 1); });return b; };
  assert.ok(go(() => {}).B().chase[0].on, 'as a rule it follows');assert.ok(!go(() => {}, {fac: ['rebel', 'republic']}).B().chase[0].on, 'the doctrine');
  assert.ok(!go(b => { for (const u of b.us(0)) u.laserGas = u.p.systems.laserGasSeconds * .2; }).B().chase[0].on, 'no gas');
  const c = battle([V(3), V(3)], [V(4)], 18, {ai: [false, true]});run(c.w, 30);const res = c.G(0).find(g => g.role === 'reserve');R.orderGroup(c.w, res.id, {type: 'move', point: [-40000, 0, 0]});let cut = false;run(c.w, 60, () => { flees(c, 1);cut ||= R.reliefOn(c.w, res)?.st === 'cut'; });assert.ok(!cut, 'his order stands');
});
test('those who withdraw turn on a pursuer that has left his own behind, and go on their way afterwards', () => {
  const b = battle([V(2), V(2)], [V(1), V(5)], 24, {line: true});run(b.w, 6);const [h, t] = b.G(1), [g1, g2] = b.G(0), B = b.B();
  b.of(t).forEach((u, i) => { u.pos = [60000, 0, (i - 2) * 3500]; });b.of(h).forEach(u => { u.pos = [6000, 0, 0]; });[g1, g2].forEach((g, k) => b.of(g).forEach((u, i) => { u.pos = [-6000, 0, (k * 2 + i - 1.5) * 3500];u.velocity = [0, 0, 0]; }));
  for (const g of [g1, g2]) g.relief = {sys: 8, b: B.t0, st: 'leave', t: b.w.time};
  assert.ok(run(b.w, 8, () => said(b.w, /突出した敵に逆襲/)), 'they strike');assert.equal(R.reliefOn(b.w, g1).st, 'cover');assert.ok(run(b.w, P.hitS + 20, () => [g1, g2].every(g => R.reliefOn(b.w, g)?.st === 'leave')), 'and go');
  const c = battle([V(2), V(2)], [V(1), V(5)], 24, {line: true});run(c.w, 6);c.G(0).forEach(g => { g.relief = {sys: 8, b: c.B().t0, st: 'leave', t: c.w.time}; });run(c.w, 10);assert.ok(!said(c.w, /逆襲/), 'not on one whose own are with him');
});
