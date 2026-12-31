'use strict';
/* 2026-12-27 (user「ウォーカーのストームトルーパー部隊は強力な要塞などに守られた宇宙港インフラや惑星シールド発生装置、軌道砲を撃破する強襲部隊／リパルサーの陸軍部隊は惑星でその後の戦闘を行う／共和国グランドアーミーは…空中機動で強襲しまくり制圧していく／分離主義は戦列歩兵的に波で押し潰す」;
   docs/army-doctrine-2026-12-27.md): the fortress and what it guards, gunships that take their men up again, regiments that come on in waves. Who wins how often is in the document. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {R, G, X, I} = vm.runInContext('({R:Rts,G:Ground,X:Gfx,I:globalThis.KSI18n})', x), app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), jp = /[぀-ヿ㐀-鿿]/, SPOTS = {2: [17600, 3300], 5: [-6600, 27500], 6: [-28600, 14300]}, LANDS = {};
const landOf = kind => { const [u0, v0] = SPOTS[kind], got = LANDS[kind] ||= new Map(), sea = X.LAND.kinds[kind].sea > -5 ? 0 : -1e4;return {at(p, q) { const k = p * 1e4 + q;if (!got.has(k)) { const h = X.landAt(kind, u0 + p - 1500, v0 + q - 1000, 16), w = Math.max(sea, Math.abs(X.landAt.river) < 1.4 ? X.landAt.water : -1e4);got.set(k, [h, w > h ? w : null]); }return got.get(k); }}; };
const clash = (a, d, mission, seed = 15, kind = 2, more = {}) => G.createBattle(G.clashConfig(a, d, {seed, kind, land: landOf(kind), ...(mission ? {mission} : {}), ...more}));
function play(b, see, end = 3700) { G.start(b);while (!b.result && b.time < end) { G.step(b, 1);see?.(b); }return b; }
const heads = (b, s) => b.units.filter(u => u.side === s && u.kind !== 'fort').reduce((n, u) => { n[u.kind] += u.n + u.pending;return n; }, {inf: 0, veh: 0});
const fell = r => [r.troopsLost, Object.values(r.vehiclesLost).reduce((n, v) => n + v, 0)];

test('the walkers storm fortresses and the Army\'s repulsors fight the rest, unless another group is chosen', () => {
 for (const m of Object.keys(G.MISSIONS)) assert.equal(G.armyFor(m, 'empire'), ['stronghold', 'assault', 'behead'].includes(m) ? 'empire' : 'empireArmy', m); /* 2026-12-30 expectation changed (user「強襲するのはウォーカー部隊のストームトルーパー兵団では？ 陸軍はすでに上陸して拠点化した状態から進むのでは？」): who comes down in the face of the enemy; was the stronghold alone */
 assert.equal(G.armyFor('front', 'cis'), 'cis');assert.equal(G.armyFor('', 'republic'), 'republic');
 const f = (o = {}) => G.clashConfig('empire', 'cis', {seed: 1, kind: 2, ...o}).sides[0].forces, has = (l, k) => l.some(q => q.key === k);
 assert.ok(has(f({mission: 'stronghold'}), 'atat') && !has(f({mission: 'front'}), 'atat') && has(f({mission: 'front'}), 'dv_sabre_tank') && has(f({mission: 'front', armies: ['empire', 'cis']}), 'atat'));
});

test('a stronghold: what it guards is out of reach until the keep falls, nobody comes by air, and then it is destroyed or held', () => {
 let won = 0;for (const [site, s, k] of [['gun', 15, 2], ['shield', 28, 2], ['gun', 18, 5], ['port', 15, 2]]) {
  const b = clash('empire', 'republic', 'stronghold', s, k, {site}), at = () => b.units.find(u => u.key === 'site'), keep = b.units.find(u => u.key === 'keep'), raze = G.SITES[site].goal === 'raze';
  assert.ok(keep && !b.sides[0].lift && b.sides[0].air.sorties === 0);assert.equal(b.goal.kind, G.SITES[site].goal);assert.equal(!!at(), raze, site);assert.equal(b.units.filter(u => u.key === 'battery').length, 4);
  play(b, () => { if (raze && keep.n > 0) { assert.ok(at().sealed && !at().landed);assert.equal(at().hp, G.SITES[site].hp, 'nothing gets through its shield'); } });
  if (b.result.winner === 0) { won++;if (b.result.reason === 'razed') assert.ok(keep.n <= 0 && !(at()?.n > 0)); }
 }
 assert.ok(won >= 2, `${won} of 4`);
});

test('the Separatists come on regiment behind regiment: all count from the beginning, and no more are on the field than there is room for', () => {
 const b = clash('cis', 'empire', 'push', 15, 2), all = heads(b, 0);assert.ok(b.sides[0].column.length >= 4 && !b.sides[0].stranded.length);const first = b.units.filter(u => u.side === 0 && u.n > 0).length;assert.ok(first < b.units.filter(u => u.side === 0).length / 3);
 const from = b.sides[0].initial;assert.ok(from > 0);let most = 0;play(b, () => { most = Math.max(most, b.units.filter(u => u.side === 0 && u.n > 0 && u.landed && !u.in).length); });
 assert.ok(most <= G.RULES.maxUnits, `${most} at once`);assert.ok(b.log.some(l => /第2波の戦列が前進/.test(l.text)));const left = heads(b, 0), [t, v] = fell(b.result.sides[0]);assert.equal(left.inf + t, all.inf, 'every droid is accounted for');assert.equal(left.veh + v, all.veh);
});

test('the Republic comes by gunship, and those who have done their work are flown on to the next objective', () => {
 let hops = 0;for (const [s, k] of [[15, 2], [16, 2], [17, 2]]/* 2026-12-31 the gunships stay and fight, and at 18 and 19 the battle is over in ten minutes, before a team is picked up; of seeds 13 to 24 teams are flown on in 5 (docs/gunships-stay-2026-12-31.md). the battle is sometimes over before a team is picked up, so seeds have been changed before (41 and 18 on 2026-12-27). 2026-12-28: with the railguns' heat, recoil and high throw nobody is flown on at [42, 2] and [19, 5]. Of 160 such battles (seeds 1 to 80, both planets) teams are flown on in 88, 109 before, and the Republic wins 62, 85 before: more than chance, and the user has seen the wins and accepted them (「このままマージ」; docs/railgun-heat-recoil-2026-12-28.md). 2026-12-28, a gunship to a platoon: nobody is flown on at 20 and 23 any more, but over the same 160 battles there are flights in 99, 87 before, and the Republic wins 70, 62 before (docs/republic-platoon-gunships-2026-12-28.md) */) {
  const b = clash('republic', 'cis', 'sweep', s, k), all = heads(b, 0), names = new Set(b.sides[0].lift.craft.map(c => c.ref)), picks = new Map();assert.deepEqual([...names].sort(), ['laat_c_carrier', 'laat_i_gunship']);assert.ok(b.sides[0].lift.craft.length > 10, 'a swarm, not one hold');assert.equal(b.sides[0].stranded.length, 0, 'its guns too go under a LAAT/c');
  play(b, () => { for (const L of b.landers) if (L.pick) for (const q of L.pick) if (q.up) picks.set(L.id + q.u, q.u); });
  if (picks.size) hops++;const left = heads(b, 0), [t, v] = fell(b.result.sides[0]);assert.equal(left.inf + t, all.inf, `${s}: every man is accounted for`);assert.equal(left.veh + v, all.veh, `${s}: every vehicle`);for (const u of b.units) assert.ok(!u.lift || b.landers.some(L => L.id === u.lift || L.grp === u.lift/* 2026-12-31 in several at once */), 'nobody waits for a craft that is gone');
 }
 assert.ok(hops >= 2, `${hops} of 3`);
});

test('a battle with waves and flights comes out the same each time', () => {
 for (const [a, d, m] of [['cis', 'empire', 'front'], ['republic', 'cis', 'sweep'], ['empire', 'cis', 'stronghold']]) { const one = () => JSON.stringify(G.summary(play(clash(a, d, m, 41, 2))));assert.equal(one(), one(), m); }
});

test('its installation and guns have pictures, and the words are there in English', () => {
 const ok = t => { const o = I.t(t);assert.doesNotMatch(o, jp, t + ' => ' + o); }, forts = vm.runInNewContext('(' + /const GS_FORTS = (\{.*?\}), gsFortKey/.exec(app)[1] + ')');
 for (const k of ['keep', 'battery', 'gun', 'shield']) assert.ok(X.FIGURES[forts[k][0]], k);
 for (const s of Object.values(G.SITES)) { ok(s.name);ok(`壊す：${s.name}`);ok(`壊す：${s.name}（シールドの中。先に要塞を落とす）`); }for (const t of ['攻める施設', '制圧作戦', '要塞攻略', G.REASONS.razed]) ok(t);
 for (const [a, d, m] of [['empire', 'cis', 'stronghold'], ['republic', 'empire', 'sweep']]) for (const l of play(clash(a, d, m)).log) ok(l.text);
});

test('an installation stands beside its fortress on ground that nobody crosses, with the way to every objective open; near by it is drawn as its design', () => {
 for (const site of ['gun', 'shield']) for (const [s, k] of [[15, 2], [18, 5], [3, 6]]) {
  const b = clash('empire', 'cis', 'stronghold', s, k, {site}), S = G.SITES[site], u = b.units.find(q => q.key === 'site'), keep = b.units.find(q => q.key === 'keep'), d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  assert.ok(Math.abs(d(u.pos, keep.pos) - S.ring) < 30, `${site} ${s}: ${d(u.pos, keep.pos)}`);for (const q of b.units) if (q !== u && q.landed) assert.ok(d(q.pos, u.pos) > S.r - 40, q.name);
  G.start(b);for (let i = 0; i < 600 && !b.result; i++) { G.step(b, 1);for (const q of b.units) if (q !== u && q.n > 0 && q.landed && !q.in) assert.ok(d(q.pos, u.pos) > S.r - 40, `${q.name} at ${b.time}`); }
 }
 const zlib = require('node:zlib'), sha = b => require('node:crypto').createHash('sha256').update(b).digest('hex'), models = vm.runInNewContext('(' + /const GS_SITE_MODELS = (\{.*?\}), gsSiteKept/.exec(app)[1] + ')'), C = vm.runInContext('Core', x);
 for (const [k, q] of Object.entries(models)) { const bytes = fs.readFileSync(path.join(root, q.url));assert.equal(sha(bytes), q.sha256, k);const ship = C.deserialize(vm.runInContext('JSON.parse', x)(zlib.gunzipSync(bytes).toString()));assert.ok(ship.parts.every(p => p.k === 'struct') && !ship.fits.length);
  let hi = 0, n = 0;for (const m of Object.values(X.fleetGeometry(ship).meshes)) if (m.geo?.ni) { n += m.geo.ni / 3;for (let i = 1; i < m.geo.pos.length; i += 3) hi = Math.max(hi, m.geo.pos[i]); }assert.ok(n > 5000 && n < 60000, `${k}: ${n} triangles`);assert.ok(Math.abs(hi - {gun: 202, shield: 276}[k]) < 3, `${k}: ${hi} m high`); }
});
