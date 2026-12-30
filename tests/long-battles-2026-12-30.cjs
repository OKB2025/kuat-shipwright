// 2026-12-30 The long exchange (docs/long-battles-2026-12-30.md), user「戦闘を早く終わらせようとしないで。普通は数時間も掛かるはずだ」, 「案1で作る」: ordinary fire at two to five tenths of all a ship has, ships that fall back in time, groups that take turns, and nobody who gives up or charges in for what the first minute shows him.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, performance});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {C, R, D} = vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})', x), plain = v => JSON.parse(JSON.stringify(v)), len = v => Math.hypot(...v), sub = (a, b) => a.map((v, i) => v - b[i]);
const L = R.LONG;
// Two sides of groups, `km` apart, bow to bow, their fields up; the last of two or more groups is the reserve.
function battle(A, B, km = 40, o = {}) {
  const S = [A, B], fac = o.fac || ['republic', 'republic'];
  const w = R.createWorld({region: 'kuat', sensors: !!o.sensors, seed: o.seed || 7, designs: [...new Set(S.flat(2))].map(k => plain(D[k])), sides: fac.map((faction, i) => ({faction, ai: o.ai?.[i] ?? true})),
    fleets: S.map(gs => ({ctgs: [{name: 'c', tgs: gs.map((l, i) => ({name: 'g' + (i + 1), role: gs.length > 1 && i === gs.length - 1 ? 'reserve' : 'line', deploy: {sys: 8}, ships: l.map(design => ({design}))}))}]}))});
  const G = s => [...w.groups.values()].filter(g => g.side === s), us = s => [...w.units.values()].filter(u => u.side === s);
  for (const s of [0, 1]) G(s).forEach((g, i) => g.units.map(id => w.units.get(id)).forEach((u, j, l) => { u.pos = [(s ? 1 : -1) * (km * 500 + (g.role === 'reserve' ? 15000 : 0)), 0, (j - (l.length - 1) / 2) * 3500];u.yaw = s ? Math.PI : 0;u.velocity = [0, 0, 0];u.order = {...u.order, stow: 'deploy'};delete u.stowed;u.shieldRefill = null;u.shield = u.shieldMax; }));
  return {w, G, us, least: () => Math.min(...us(0).filter(u => !u.dead).flatMap(a => us(1).filter(u => !u.dead).map(b => len(sub(a.pos, b.pos)))))};
}
const run = (w, s, f) => { for (let i = 0; i < s * 4 && !w.result; i++) { R.tick(w, .25);f?.(); } }, down = l => l.filter(u => u.dead || u.out).length;

test('two even lines of Venators stand and fire for ten minutes, and nobody is lost', () => {
  const b = battle([Array(3).fill('venator')], [Array(3).fill('venator')]);let near = Infinity, fired = 0;run(b.w, 600, () => { near = Math.min(near, b.least());if (b.us(0).some(u => u.firingAt)) fired++; });
  assert.equal(down(b.us(0)) + down(b.us(1)), 0);assert.ok(near > 5000, `they never came nearer than ${near | 0} m`);assert.ok(fired / 2400 > .8, `${(fired / 24).toFixed(0)} % of the time in fire`);
});

test('the fire of a ship is what its gas gives for an hour; all it has at an enemy whose field is all but gone, not at one who is merely near, and when the player orders an attack', () => {
  const b = battle([['venator']], [['venator']], 40), [a] = b.us(0), [z] = b.us(1);run(b.w, 60);const g = a.p.systems.laserGasSeconds;assert.ok(a.firingAt === z.id, 'they fire');assert.ok(g > 0 && a.steady >= L.least && a.steady <= L.top, `${a.steady}`);
  const at = [...z.pos];z.pos = [a.pos[0] + 4500 * Math.sign(at[0] - a.pos[0]), at[1], a.pos[2]];R.tick(b.w, .25);assert.ok(a.steady < 1, 'he is near: that alone is no reason (docs/pursuit-2026-12-30.md)');z.pos = at;
  z.shield = z.shieldMax * .2;R.tick(b.w, .25);assert.equal(a.steady, 1, 'a field nearly gone: at once');z.shield = z.shieldMax;R.tick(b.w, .25);assert.ok(a.steady < 1);
  const c = battle([['venator']], [['venator']], 40, {ai: [false, true]}), [p] = c.us(0), [q] = c.us(1);run(c.w, 60);assert.ok(p.steady < 1, 'the player\'s own, left to itself');R.orderGroup(c.w, c.G(0)[0].id, {type: 'attack', target: q.id});run(c.w, 5);assert.ok(p.firingAt === q.id && p.steady === 1, 'sent at him');
  for (const k of ['imperial2', 'venator', 'victory', 'providence']) { const c = battle([[k, k]], [[k, k]]), u = c.us(0)[0];let q = 1;run(c.w, 120, () => { if (u.gunFiredTT > 0) q = Math.min(q, u.steady); });assert.ok(q >= .2 && q <= .5, `${k}: ${q}`); }
});

test('a ship falls back at half its field, bow to the enemy, beyond his longest guns, and comes again when it is full', () => {
  const b = battle([Array(3).fill('venator')], [Array(3).fill('venator')]), {w} = b;run(w, 60);const u = b.us(0)[0], x0 = u.pos[0];u.shield = u.shieldMax * .5;run(w, 30);assert.ok(u.drawn, 'it falls back');const foe = b.us(1)[0];
  assert.ok((foe.pos[0] - u.pos[0]) * Math.cos(u.yaw) + (foe.pos[2] - u.pos[2]) * Math.sin(u.yaw) > 0, 'its bow stays on him');assert.ok(Math.abs(u.pos[0]) > Math.abs(x0) - 200, 'it does not run toward him first');
  assert.equal(b.us(0).filter(v => v.drawn).length, 1);run(w, 300);assert.ok(u.shield > u.shieldMax * .9, `its field is up again: ${(u.shield / u.shieldMax).toFixed(2)}`);assert.ok(!u.dead);
});

test('a side does not take itself for the stronger by the first ships it sees, unless it is so many times over', () => {
  const b = battle([Array(3).fill('venator')], [['venator']], 60), {w} = b;run(w, 20);const F = () => w.battles.get(8).force[0];assert.equal(F().st, 'strong');assert.ok(w.time - F().since <= L.sure, 'not at once');assert.ok(!b.G(0)[0].tf.pincer, 'no halves sent round yet');
  const m = battle([Array(5).fill('venator')], [['venator']], 60);run(m.w, 5);assert.ok(m.w.time - m.w.battles.get(8).force[0].since > L.sure, 'five to one: at once');
});

test('what the first salvos did is not a judgement: after a few minutes nobody of equal strength breaks off for it', () => {
  const b = battle([['imperial2']], [Array(4).fill('venator')], 40, {fac: ['empire', 'republic']}), {w} = b;run(w, 240);assert.ok(w.time - w.battles.get(8).met[1] < L.judge);assert.notEqual(w.battles.get(8).force[1].st, 'weak');assert.ok(!w.events.some(e => /が撤退を開始/.test(e.text)), w.events.map(e => e.text).filter(t => /撤退/.test(t)).join());
});

test('a side a quarter the weaker accepts battle; one of a third the strength goes', () => {
  const left = (n, m) => { const b = battle([Array(n).fill('venator')], [Array(m).fill('venator')], 60);run(b.w, 150);return b.w.events.some(e => e.side === 1 && /が撤退を開始/.test(e.text)); };assert.equal(left(4, 3), false);assert.equal(left(6, 2), true);
});

const relief = (w, n = 1) => { for (let i = 0; i < n; i++) R.reliefTick(w, 8, [...w.units.values()].filter(v => v.sys === 8)); };
test('a group at the tankers turns to the enemy who comes on, and stays turned; not with its field down, nor when the player or its mission sent it back', () => {
  const at = (gas, field, more, gap = 28) => { const b = battle([['venator'], ['venator']], [['venator'], ['venator']], 60), {w} = b;run(w, 5);const g = b.G(0)[0], u = w.units.get(g.units[0]), e = b.us(1);
    b.us(0).forEach((v, i) => { v.pos = [i ? 15000 : 0, 0, i * 9000]; });e.forEach((v, i) => { v.pos = [gap * 1000 + i * 9000, 0, i * 9000]; });for (const v of b.us(0)) v.raised = w.battles.get(8).t0;
    u.laserGas = u.p.systems.laserGasSeconds * gas;u.shield = u.shieldMax * field;g.relief = {sys: 8, b: w.battles.get(8).t0, st: 'out', t: w.time, clear: true, ...more};const l = [];for (let i = 0; i < 4; i++) { relief(w);l.push(R.reliefOn(w, g)?.st); }return l.join(); };
  assert.equal(at(.5, 1), 'in,in,in,in');assert.equal(at(.5, 1, {}, 36), 'out,out,out,out', 'he is not near yet');assert.equal(at(0, 1), 'out,out,out,out', 'with no gas');assert.equal(at(.5, .05), 'out,out,out,out', 'with its field down');
  assert.equal(at(.5, 1, {held: true}), 'out,out,out,out');assert.equal(at(.5, 1, {asked: true}), 'out,out,out,out');
});

test('an order of the player\'s is carried out: a group sent at the enemy closes, spent or not', () => {
  const b = battle([['venator']], [['venator']], 40, {ai: [false, false]}), {w} = b, [p] = b.us(0), [q] = b.us(1);R.orderGroup(w, b.G(1)[0].id, {type: 'hold'});p.laserGas = p.p.systems.laserGasSeconds * .5;R.orderGroup(w, b.G(0)[0].id, {type: 'attack', target: q.id});run(w, 60);
  assert.ok(len(sub(p.pos, q.pos)) < 15000, `${len(sub(p.pos, q.pos)) | 0} m`);
});

test('spent on both sides, or with no field at all, they do not stand out of reach of each other for ever', () => {
  const b = battle([Array(2).fill('venator')], [Array(2).fill('venator')], 22);for (const u of b.w.units.values()) u.laserGas = u.p.systems.laserGasSeconds * .55;let fired = 0;run(b.w, 600, () => { if (b.us(0).some(u => u.firingAt)) fired += .25; });assert.ok(fired > 150 || b.w.events.some(e => /給油/.test(e.text)), `${fired} s of fire`);
  const c = battle([['venator']], [['venator']], 40, {ai: [false, false]});R.orderGroup(c.w, c.G(1)[0].id, {type: 'hold'});for (const u of c.us(0)) { u.shieldMax = 0;u.shield = 0; }run(c.w, 60);assert.ok(c.least() < 15000, `${c.least() | 0} m`);
});

// The figures above are the short ones of the list (data/fleet.js), without the guns' mounts. The menu's battles load the prepared ones, whose guns are fired one by one: the pace did not reach them, and no test saw it (2026-12-30).
test('the game\'s own ships, as the menu\'s battles load them, keep the pace too: two to five tenths of all they can fire', () => {
  const zlib = require('node:zlib');x.READ = u => zlib.gunzipSync(fs.readFileSync(path.join(root, u))).toString();
  const own = k => { x.K = k;return vm.runInContext(`(() => { const back = (k, v) => v && typeof v === 'object' && !Array.isArray(v) && typeof v.$num === 'string' ? ({NaN, Infinity, '-Infinity': -Infinity})[v.$num] : v, row = YardFleetData.designs[K], f = JSON.parse(READ(row.model.preparedFigures.url), back), p = Core.emptyDesignProfile(f.profile);return {...JSON.parse(JSON.stringify(row)), key: K, p, info: Rts.withDoctrine(Rts.designInfo(f.displayStats, p), row.info?.doctrine)}; })()`, x); };
  // What two of a kind fire at two others 9 km off from the 20th to the 80th second, in all; `free`: each told to stand and fight where it is, which holds nothing back. The main guns' store, which is gone in a minute or two, is left out.
  const fired = (k, free) => { const d = own(k);assert.ok(d.p.surface?.mounts?.length > 0, `${k} has its guns' mounts`);
    const w = R.createWorld({region: 'kuat', sensors: false, seed: 7, designs: [d], sides: [0, 1].map(() => ({faction: 'republic', ai: true})), fleets: [0, 1].map(() => ({ctgs: [{name: 'c', tgs: [{name: 'g', role: 'line', deploy: {sys: 8}, ships: [{design: k}, {design: k}]}]}]}))});
    const S = [0, 1].map(s => [...w.units.values()].filter(u => u.side === s)), at = [];S.forEach((l, s) => l.forEach((u, i) => { u.pos = [(s ? 1 : -1) * 4500, 0, (i - .5) * 3000];u.yaw = s ? Math.PI : 0;u.velocity = [0, 0, 0];u.order = {...u.order, stow: 'deploy', ...(free ? {type: 'hold'} : {})};delete u.stowed;u.shieldRefill = null;at.push([u, [...u.pos], u.yaw]); }));
    let n = 0, slow = 0, t = 0;
    for (let i = 0; i < 320; i++) { for (const [u, p, y] of at) { u.pos = [...p];u.yaw = y;u.velocity = [0, 0, 0];u.shield = u.shieldMax;if (u.mainStore) u.mainStore = 0; }R.tick(w, .25);if (i >= 80) for (const u of S[0]) { n += u.gunFiredTT || 0;t++;slow += u.steady < 1 ? 1 : 0; } }
    return {n, slow: slow / t}; };
  for (const k of ['imperial2', 'venator', 'victory']) { const all = fired(k, true), pace = fired(k, false), q = pace.n / all.n;assert.ok(all.n > 0 && all.slow === 0, `${k} without it: ${JSON.stringify(all)}`);assert.ok(pace.slow === 1 && q > .15 && q < .55, `${k} fires ${(q * 100).toFixed(0)} % of all it can`); }
});
