'use strict';
/* 2026-12-28 (user「1個分隊あたり一両の兵員輸送車を配当したい。ソ連みたいに」「操作要員は分隊員の中に含むのでは？／車長が分隊長」「これの動き方を参考にできない？」; docs/imperial-squads-2026-12-28.md): every squad of the
   Imperial Army has a carrier of its own, rides in it, gets out of it and fights on foot by halves, with the carrier firing from behind. Who wins how often is in the document. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {R, G, X, I} = vm.runInContext('({R:Rts,G:Ground,X:Gfx,I:globalThis.KSI18n})', x), app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), plain = v => JSON.parse(JSON.stringify(v)), jp = /[぀-ヿ㐀-鿿]/, hyp = Math.hypot, S = G.SQUAD, D = G.DRILL;
const SPOTS = {2: [17600, 3300], 5: [-6600, 27500]}, LANDS = {};
const landOf = kind => { const [u0, v0] = SPOTS[kind], got = LANDS[kind] ||= new Map(), sea = X.LAND.kinds[kind].sea > -5 ? 0 : -1e4;return {at(p, q) { const k = p * 1e4 + q;if (!got.has(k)) { const h = X.landAt(kind, u0 + p - 1500, v0 + q - 1000, 16), w = Math.max(sea, Math.abs(X.landAt.river) < 1.4 ? X.landAt.water : -1e4);got.set(k, [h, w > h ? w : null]); }return got.get(k); }}; };
const clash = (d, mission, seed, kind, more = {}) => G.createBattle(G.clashConfig('empire', d, {seed, kind, land: landOf(kind), mission, armies: ['empireArmy', null], ...more}));
const squads = b => b.units.filter(u => u.sq && u.n > 0 && u.landed), carOf = (b, u) => { for (const v of b.units) if (v.apc && v.n > 0) { const q = v.line.find(q => q.id === u.car);if (q) return {v, q}; }return null; };

test('a carrier to each squad of ten, its crew among them; the strength counts the crews of all vehicles', () => {
 for (const key of ['empireArmy', 'empireEarly']) {
  const r = G.makeArmy('empire', key), cs = r.battalions.flatMap(b => b.companies), with_ = cs.filter(c => c.squads);assert.ok(with_.length >= 3, key);
  for (const c of with_) assert.equal(c.vehicles[c.squads.car], c.squads.n, `${c.name}: as many carriers as squads`);assert.ok(R.VEHICLES[with_[0].squads.car].crew + R.VEHICLES[with_[0].squads.car].seats >= S.men, 'room for all ten');
  const crews = cs.reduce((n, c) => n + Object.entries(c.vehicles).reduce((m, [k, v]) => m + v * R.VEHICLES[k].crew, 0), 0), foot = cs.reduce((n, c) => n + c.troops, 0), cars = with_.reduce((n, c) => n + c.squads.n, 0);
  // The leader commands the carrier while they ride and gets out with the squad: he is in both numbers.
  const whole = foot + crews - cars * (R.VEHICLES[with_[0].squads.car].crew - S.stay), recon = cs.filter(c => !G.ARMIES[key].battalions.some(([, l]) => l.some(q => q[0] === c.name && q[1] > 0))).reduce((n, c) => n + Object.entries(c.vehicles).reduce((m, [k, v]) => m + v * R.VEHICLES[k].crew, 0), 0);
  assert.equal(whole - recon, G.wholeOf(key), key);assert.equal(G.wholeOf(key), key === 'empireArmy' ? 554/* 500, and the crews of the 18 Chariots with turrets */ : 666/* 500 on foot (user「足す」) */, key);
  const f = G.forcesFromRegiments([r], 'empire', 't'), sq = f.filter(q => q.sq);assert.equal(sq.length, cars);assert.ok(sq.every(q => q.troops === S.men - S.stay), 'eight on foot, two stay in the carrier');assert.equal(f.filter(q => q.apc).reduce((n, q) => n + q.n, 0), cars);
 }
 // The stormtroopers' walkers are as they were.
 assert.ok(G.makeArmy('empire', 'empire').battalions.every(b => b.companies.every(c => !c.squads)));
});

test('each squad rides in its own carrier, gets out behind it before his men, and the carrier fires from behind it', () => {
 let rode = 0, out = 0, behind = 0, covering = 0, rushed = 0, walked = 0;
 for (const [foe, mission, seed, kind] of [['cis', 'front', 15, 2], ['cis', 'front', 18, 5], ['republic', 'front', 7, 2]]) {
  const b = clash(foe, mission, seed, kind), was = new Map();G.start(b);
  { const own = squads(b).filter(u => u.car);assert.ok(own.length >= 6);assert.ok(b.units.filter(u => u.apc).every(v => v.line.length <= S.platoon), 'three carriers to a platoon');assert.equal(new Set(own.map(u => u.car)).size, own.length, 'no carrier has two'); }
  while (!b.result && b.time < 1500) {
   G.step(b, 1);const foes = b.units.filter(u => u.side === 1 && u.n > 0 && u.landed);
   for (const u of squads(b)) {
    if (u.in) { const c = carOf(b, u);if (!c) continue;/* it was hit in this very step */rode++;assert.equal(u.in, c.v.id, 'in the platoon of its own carrier');assert.ok(hyp(c.q.x - u.pos[0], c.q.y - u.pos[1]) < 40, 'where its carrier is'); }
    else if (was.get(u.id)) { const c = carOf(b, u);if (c) { out++;assert.ok(hyp(c.q.x - u.pos[0], c.q.y - u.pos[1]) < 60, 'gets out by its own'); } }
    if (!u.car && u.walks) walked++;if (u.rush) rushed++;was.set(u.id, !!u.in);
   }
   if (b.time % 10) continue;for (const v of b.units) { if (!v.apc || !(v.n > 0) || v.side) continue;const own = squads(b).filter(u => !u.in && u.order.type !== 'mount' && v.line.some(q => q.id === u.car) && hyp(u.pos[0] - v.pos[0], u.pos[1] - v.pos[1]) < 900);if (!own.length || !foes.length) continue;
    const m = [0, 1].map(i => own.reduce((n, u) => n + u.pos[i], 0) / own.length), e = foes.map(f => [f, hyp(f.pos[0] - m[0], f.pos[1] - m[1])]).sort((p, q) => p[1] - q[1])[0];if (e[1] > 700) continue;covering++;if (hyp(e[0].pos[0] - v.pos[0], e[0].pos[1] - v.pos[1]) > e[1]) behind++; }
  }
 }
 assert.ok(rode > 500 && out > 10, `${rode} looks at squads that ride, ${out} times out`);assert.ok(rushed > 100, 'by halves where he can be reached');assert.ok(walked > 0, 'those whose carrier is gone go on');
 assert.ok(covering > 30 && behind / covering > .6, `the carriers are farther from the enemy than their squads: ${behind} of ${covering}`);
});

test('a squad whose halves take turns goes at half its pace, and its losses go back to its company', () => {
 const reg = G.makeArmy('empire', 'empireArmy'), n0 = R.regimentTotals(reg).troops, cfg = G.clashConfig('empire', 'cis', {seed: 15, kind: 2, land: landOf(2), mission: 'front', armies: ['empireArmy', null]});cfg.sides[0].forces = G.forcesFromRegiments([reg], 'empire', 't');
 const b = G.createBattle(cfg);G.start(b);const go = [[], []];while (!b.result && b.time < 3000) { const at = new Map(squads(b).filter(u => !u.in && u.order.type === 'capture').map(u => [u, [...u.pos]]));G.step(b, 1);for (const [u, p] of at) if (!u.in && u.order.type === 'capture' && u.sup < .05 && u.n > 0) { const d = hyp(u.pos[0] - p[0], u.pos[1] - p[1]);if (d > .2) go[+!!u.rush].push(d); } }
 const top = l => l.sort((p, q) => p - q)[Math.floor(l.length * .9)];if (go[0].length > 20 && go[1].length > 20) assert.ok(top(go[1]) < top(go[0]) * .75, `${top(go[1])} against ${top(go[0])} m a second`);
 const lost = b.result.sides[0].troopsLost;G.applyLosses(b, 0, [reg], 't');assert.equal(R.regimentTotals(reg).troops, n0 - lost);
});

test('from orbit a squad comes down in its own carrier, and nobody loses it on the way', () => {
// 2026-12-28 (user「年代どおり」, #396) seed 14, not 15: the landing craft have their era's speed, and in 15 the Empire has won before its second wave is down. Over seeds 10 to 23 it was 14 squads a battle before and 12 after, and the Empire wins as often.
 let down = 0, lost = 0;for (const [foe, mission, seed, kind] of [['republic', 'behead', 31, 5], ['cis', 'assault', 14, 2]]) {
  const b = clash(foe, mission, seed, kind), was = new Set(), n0 = b.units.filter(u => u.sq).reduce((n, u) => n + u.n0, 0);G.start(b);assert.ok(b.sides[0].lift.craft.length);
  while (!b.result && b.time < 1300) {
   G.step(b, 1);for (const u of b.units) { if (!u.sq || was.has(u.id) || !(u.n > 0)) continue;was.add(u.id);if (u.walks) continue;/* his carrier went down before him */const c = carOf(b, u);assert.ok(u.in && c && u.in === c.v.id, 'he is in it when it leaves the craft');down++; }
   assert.ok(b.units.every(u => !u.sq || u.n >= 0 && u.pending >= 0 && (u.aboard || 0) <= u.pending));
   // One whose carrier is still aboard has not lost it.
   assert.ok(b.units.every(u => !u.sq || !u.walks || !b.units.some(v => v.apc && v.wait.some(q => q.id === u.car))));
  }
  const gone = b.units.filter(u => u.sq).reduce((n, u) => n + u.n0 - u.n - u.pending, 0);lost += gone;assert.ok(gone >= 0 && gone <= n0);
 }
 assert.ok(down >= 12, `${down} came down in their carriers`);
});

test('three squads are one platoon in what a side may bring, and a hand order ends the halves', () => {
 const r = G.makeArmy('empire', 'empireArmy'), one = r.battalions, reg = {...r, battalions: [1, 2, 3].flatMap(i => plain(one).map(b => ({...b, name: `${i} ${b.name}`})))}, cfg = G.clashConfig('empire', 'cis', {seed: 15, kind: 2, land: landOf(2), mission: 'front', armies: ['empireArmy', null]});
 cfg.sides[0].forces = G.forcesFromRegiments([reg], 'empire', 't');const b = G.createBattle(cfg);assert.equal(b.sides[0].stranded.length, 0, 'three battalions find room as before');assert.equal(b.units.filter(u => u.sq).length, 54);
 G.start(b);const sd = b.sides[0];G.command(b, 0, 'assist');const u = squads(b)[0];u.rush = true;if (u.in) u.in = null;G.order(b, [u.id], {type: 'move', to: [u.pos[0] + 50, u.pos[1]]});assert.equal(u.rush, false);u.rush = true;G.command(b, 0, 'hand');assert.equal(u.rush, false);assert.ok(sd);
});

test('the squads and the men with their crews are told in English too', () => {
 for (const s of ['第1突撃中隊 第3分隊', '乗員を含めて 554 名（徒歩で戦う兵 286 名）']) { const t = I.t(s);assert.ok(!jp.test(t), t); }
 assert.ok(app.includes('乗員を含めて ${num(GD.wholeOf(k))} 名'));
});
