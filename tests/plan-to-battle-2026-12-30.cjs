'use strict';
/* 2026-12-30 (user「段列がなければ補給がされない。損傷した兵器はそのまま。回収もない／指揮がなければ命令が更新されないので動けない」, 「互角なら有力な予備部隊を投入しつつ戦ってた艦艇を下げたりするべき」; docs/plan-to-battle-2026-12-30.md): the plan's roles, turns, supply point and command post at work in a siege's ground battle. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), onPost = require('./helpers/on-post.cjs'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, D, I} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs,I:globalThis.KSI18n})', context), plain = v => JSON.parse(JSON.stringify(v)), jp = /[぀-ヿ㐀-鿿]/;
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}), WLC = require('./helpers/test-lander.cjs')(R), HILLS = {at: (x, y) => [6 * Math.sin(x / 700) * Math.cos(y / 840), null]};
const ship = (key, name, o = {}) => ({design: key, name, air: o.air || [], ground: o.ground || [], troops: 0, landers: []}), big = name => ship('procursator', name, {ground: [R.makeRegiment('empire', '第1連隊', {...R.STORM_REGIMENT})], air: [{craft: WLC, n: 8}]});
// (nobody of the garrison is left to shoot, its works stand whatever comes, and the battle goes on)
const calm = b => { b.holdT = -1e9;b.sides[1].initial = 1e-6;for (const u of b.units) if (u.side === 1) { if (u.kind === 'fort') { u.hp = u.hpEach = 1e15;u.cd = u.cd.map(() => 1e9); }else u.n = u.kind === 'veh' && u.key === 'aat' ? u.n : 0;if (u.kind !== 'fort') u.cd = u.cd.map(() => 1e9); } };
// On the land of the game (gentle hills), over the planet, the enemy's ships gone and the shield down; a plan of the fortress alone.
function siege(edit = null, plan = true) {
 R.groundHooks.land = () => ({kind: 2, land: HILLS});const fleet = (l, n) => ({ctgs: [{name: n, tgs: [{name: n + '群', ships: l}]}]}), come = [big('P'), ship('imperial2', 'I')], hold = [ship('munificent', 'M')];
 const w = R.createWorld({region: 'kuat', seed: 7, designs: ['procursator', 'imperial2', 'munificent'].map(design), siege: {attacker: 0, fort: 1, shield: false}, sides: [{faction: 'empire', ai: false}, {faction: 'cis', ai: false}], fleets: [fleet(come, '甲'), fleet(hold, '乙')]});for (const u of w.units.values()) { delete u.warp;if (u.name === 'M') u.sys = null; }
 if (plan) { const P = plain(G.planDraft(w, 0)), cut = P.steps.filter(q => q.act === 'bombard');for (const q of P.steps) q.after = q.after.flatMap(id => cut.find(x => x.id === id)?.after || [id]);P.steps = P.steps.filter(q => q.act !== 'bombard');edit?.(P);assert.ok(G.planSet(w, 0, P)); }else G.orderLanding(w, [...w.groups.values()].find(g => g.side === 0).id, {assist: true});
 const L = () => w.siege.landing, go = (s, ok = () => false) => { for (let t = 0; t < s && !w.result && !ok(); t += 2) { w.time += 2;onPost(w);R.skyShieldTick(w, 2);R.groundHooks.plan(w, 2);if (L()?.b.support) L().b.support = null;/* the ships' guns are not the matter here */R.groundHooks.landing(w, 2); }return ok(); };
 assert.ok(go(200, () => L()?.b.sides[0].depth && L().b.time > 2));calm(L().b);return {w, go, get b() { return L().b; }, get sd() { return L().b.sides[0]; }, get D() { return L().b.sides[0].depth; }, info: () => G.planInfo(w, 0)};
}
const team = (s, bi) => [...s.D.teams.values()].find(t => t.k.endsWith('/' + bi)), said = (s, re) => s.b.log.some(e => re.test(e.text)), down = s => s.go(900, () => s.b.units.every(u => u.side !== 0 || u.post != null || !(u.pending > 0)));

test('the reserve of the plan waits behind those in front, goes in as they thin out, and goes on to their goal', () => {
 const s = siege();s.go(700, () => team(s, 3)?.us.length && s.sd.tasks && Object.values(s.sd.tasks).some(t => t.act === 'go'));assert.equal(team(s, 3).st, 'wait');assert.equal(s.info().units.find(u => u.bi === 3).duty, 'wait');assert.equal(s.sd.tasks[team(s, 3).k].act, 'stay');
 const hit = team(s, 0);for (const u of s.b.units) if (u.team === hit.k && u.kind === 'inf') { u.n = Math.floor((u.n + u.pending) * .1);u.pending = 0; }s.D.st = 'even';s.D.rules.set(hit.k, {act: 'stay'});/* (not relieved: the reserve is called for by the loss) */assert.ok(s.go(30, () => team(s, 3).st === 'fight'));s.go(6);const goal = s.sd.tasks[hit.k];assert.equal(s.sd.tasks[team(s, 3).k].act, 'go');assert.equal(s.sd.tasks[team(s, 3).k].obj, goal.obj);assert.ok(said(s, /予備を投入/));
});
test('a battalion that is worn is relieved by the one the plan names, and one that is to stay is not', () => {
 const of = (P, bi) => P.steps.find(q => q.act === 'advance').who.concat(P.roles[0].who).find(q => q.bi === bi), wear = (s, bi) => { for (const u of s.b.units) if (u.team === team(s, bi).k) { const keep = Math.floor((u.n + u.pending) * .3);u.n = Math.min(u.n, keep);u.pending = 0; } };
 const s = siege(P => { P.roles = [{who: [of(P, 2), of(P, 3)], role: 'reserve'}];P.relief = [{id: 'r1', who: [of(P, 0)], by: [of(P, 2)], act: 'swap', worn: .4}, {id: 'r2', who: [of(P, 1)], act: 'stay'}]; });s.go(900, () => [2, 3].every(i => team(s, i)?.us.length));s.D.st = 'strong';
 // (both in front hold their strength for now: the reserve is not called for by that)
 wear(s, 1);wear(s, 0);s.go(12);assert.equal(team(s, 1).st, 'fight', 'it stays');assert.ok(['next', 'out'].includes(team(s, 0).st), team(s, 0).st);assert.equal(team(s, 2).st, 'fight');assert.equal(team(s, 2).goal, team(s, 0).k);
});
test('an escort stays by the supplies; a role changed in the plan is taken up while it goes on', () => {
 const s = siege(P => { P.roles[0].role = 'escort'; });s.go(700, () => team(s, 3)?.us.length);assert.equal(team(s, 3).st, 'guard');const P = plain(G.planOf(s.w, 0));P.roles[0].role = 'reserve';assert.ok(G.planSet(s.w, 0, P));s.go(4);assert.equal(team(s, 3).st, 'wait');P.roles = [];assert.ok(G.planSet(s.w, 0, P));s.go(4);assert.equal(team(s, 3).st, 'fight');
});
test('supplies come down by landing craft: rounds, charge and repairs only where they stand, and nothing without them', () => {
 const s = siege();assert.ok(down(s));const v = s.b.units.find(u => u.side === 0 && u.kind === 'veh' && u.n > 0 && u.prof.weapons.some(w => w.ammo));assert.ok(v);for (const u of s.b.units) if (u.kind === 'veh' && u.side === 0) u.charge = .3;v.ammo = v.ammo.map(a => Number.isFinite(a) ? 0 : a);
 const all = s.sd.lift.craft;all.forEach(c => { c.back = 1e9; });s.go(120);assert.ok(v.charge < .3 && v.ammo.some(a => a === 0), 'no craft, nothing comes');assert.equal(s.info().supply.ok, false);assert.ok(s.info().supply.why);
 all.forEach(c => { c.back = 0; });assert.ok(s.go(300, () => s.D.craft.some(q => q.on)));assert.ok(said(s, /物資を積んだ揚陸艇/));assert.ok(s.info().supply.ok);const q = s.D.craft.find(q => q.on);v.pos = [q.pos[0] + 60, q.pos[1]];for (const c of v.line || []) { c.x = v.pos[0];c.y = v.pos[1]; }v.order = {type: 'hold'};v.byHand = true;const far = s.b.units.find(u => u !== v && u.side === 0 && u.kind === 'veh' && u.n > 0 && Math.min(...s.D.craft.filter(x => x.on).map(x => Math.hypot(u.pos[0] - x.pos[0], u.pos[1] - x.pos[1]))) > 400), was = far?.charge;
 assert.ok(s.go(600, () => v.charge > .9 && v.ammo.every(a => a > 0)));assert.ok(q.stock < 1);if (far && !(Math.min(...s.D.craft.filter(x => x.on).map(x => Math.hypot(far.pos[0] - x.pos[0], far.pos[1] - x.pos[1]))) < 300)) assert.ok(far.charge <= was, 'not from afar');
 v.fixed = true;assert.ok(s.go(900, () => !v.fixed), 'it is mended where it stands');
});
test('a supply craft that is shot down brings nothing more, and one that is empty goes up for more', () => {
 const s = siege();assert.ok(down(s));assert.ok(s.go(600, () => s.D.craft.some(q => q.on)));const q = s.D.craft.find(q => q.on), n = q.no;q.stock = 0;s.go(4);assert.ok(!s.D.craft.includes(q));assert.ok(said(s, /積み荷を取りに艦へ戻る/));assert.ok(s.sd.lift.craft[n].back > s.b.time + 60);
 assert.ok(s.go(900, () => s.D.craft.some(q => q.on)));const p = s.D.craft.find(q => q.on), L = s.b.landers.find(x => x.id === p.L);L.lost = s.b.time;s.sd.lift.craft[p.no].lost = s.b.time;s.go(4);assert.ok(!s.D.craft.includes(p));assert.ok(said(s, /補給の揚陸艇を失った/));
});
test('orders come from the ships until the command post is down; without it none come till somebody takes over', () => {
 const s = siege(), key = () => { const u = s.info().units[0];return {ship: u.ship, ri: u.ri, bi: u.bi}; };assert.equal(s.info().posts[0].by, 'fleet');assert.ok(s.info().posts[0].up);assert.ok(s.go(900, () => s.info().posts[0].down));assert.ok(s.info().posts[0].up && !s.info().posts[0].by);
 const hq = s.b.units.find(u => u.post != null);assert.ok(hq.name.endsWith('指揮所'));hq.n = hq.pending = 0;s.go(8);assert.equal(s.info().posts[0].up, false);assert.ok(s.info().units.filter(u => u.duty).some(u => u.deaf));const r = G.armyOrder(s.w, 0, {who: [key()], act: 'stop'});assert.ok(!r.ok && r.why);
 const us = s.b.units.filter(u => u.side === 0 && u.team && u.n > 0 && u.landed && u.order.type === 'hold' && !u.in && !u.join).slice(0, 5);s.go(60);assert.ok(us.every(u => u.order.type === 'hold' || u.in || !(u.n > 0)), 'they stay as they are');
 assert.ok(s.go(G.DEPTH.over + 20, () => s.info().posts[0].up));assert.equal(s.info().posts[0].by, 'fleet');assert.ok(G.armyOrder(s.w, 0, {who: [key()], act: 'stop'}).ok);
});
test('the ships gone, and no post: no orders and no supplies', () => {
 const s = siege();assert.ok(s.go(900, () => s.info().posts[0].down));const hq = s.b.units.find(u => u.post != null);hq.n = hq.pending = 0;for (const u of s.w.units.values()) if (u.side === 0) u.sys = null;for (const L of s.b.landers) if (L.supply) L.t3 = L.t4 = 0;s.D.craft = [];s.go(G.DEPTH.over + 60);assert.equal(s.info().posts[0].up, false);assert.ok(!s.D.craft.some(q => q.on));assert.equal(s.info().supply.ok, false);
});
test('the garrison is supplied and commanded from its fortress, and when that falls from elsewhere on the planet, without supplies', () => {
 const s = siege(), g = s.b.sides[1].depth, keep = s.b.units.find(u => u.key === 'keep');assert.ok(g.keep && g.posts[0].up);assert.equal(g.teams.size, 0);const v = s.b.units.find(u => u.side === 1 && u.kind === 'veh');v.pos = [keep.pos[0] + 60, keep.pos[1] + 60];for (const c of v.line || []) { c.x = v.pos[0];c.y = v.pos[1]; }v.charge = .4;v.order = {type: 'hold'};v.byHand = true;s.go(80);assert.ok(v.charge > .9, `${v.charge}`);
 keep.n = 0;v.charge = .4;s.go(10);assert.equal(g.keep, null);assert.equal(g.posts[0].up, false);s.go(100);assert.ok(v.charge <= .4);s.go(G.DEPTH.over);assert.ok(g.posts[0].up);assert.equal(g.posts[0].by, 'reg');
});
test('one that has been relieved goes back through those who have come up', () => {
 const s = siege();s.go(900, () => s.sd.tasks && team(s, 0)?.us.length && s.sd.tasks[team(s, 0).k].act === 'go');const t = team(s, 0), foot = k => s.b.units.filter(u => u.side === 0 && u.kind === 'inf' && !u.in && u.post == null && !(u.pending > 0) && (u.team === t.k) === k), [u] = foot(true), one = foot(false)[0];assert.ok(u && one);
 for (const e of s.b.units) if (e.side === 1) e.cd = e.cd.map(() => 1e9);for (const v of s.b.units) if (v.team === t.k && v.kind === 'veh') v.fixed = true;/* (on foot: none of its carriers can take it) */u.car = null;u.pos = [1500, 1000];t.st = 'out';t.t = s.b.time;t.at = [u.pos[0] - 190, u.pos[1] + (u.pos[1] > 1600 ? -300 : 300)];s.go(12, () => u.order.type === 'move' && u.path?.length);
 // those who have come up stand about it as they did in the battle in which this was found (2 ships of the Republic against an Imperial fortress), and stay there
 const near = [[9, -81], [56, -58], [44, -12], [2, -9], [8, 10], [49, 23], [9, -9], [47, -72], [10, -13], [23, 3], [52, -16], [11, 7], [26, -10], [16, 9], [-24, 5], [-19, 23], [-8, 20], [-31, 2], [1, -2], [-1, 45]], wall = near.map((_, i) => ({...one, id: 'crowd' + i, order: {type: 'hold'}, cd: [1e9, 1e9]}));s.b.units.push(...wall);const from = [...u.pos], at = near.map(q => [from[0] + q[0], from[1] + q[1]]);let far = 0;s.go(6);assert.ok(u.nigh > 0, 'how near it has come is watched, so that it goes straight on once it has given way for too long (moveLand)');
 s.go(200, () => { wall.forEach((x, i) => { x.pos = [...at[i]]; });far = Math.max(far, Math.hypot(u.pos[0] - from[0], u.pos[1] - from[1]));return t.st !== 'out' || far > 120; });assert.ok(far > 120, JSON.stringify({far, st: t.st, order: u.order, from, pos: u.pos, vain: u.vain}));
});
test('far from the enemy a vehicle that runs low stands, a craft comes to it, and the others go on', () => {
 const s = siege();s.go(1200, () => s.sd.tasks && team(s, 0)?.us.length && s.D.craft.some(q => q.on) && s.b.units.every(u => u.team !== team(s, 0).k || !(u.pending > 0)));const t = team(s, 0), foes = s.b.map.objectives, off = q => Math.min(...foes.map(o => Math.hypot(o.pos[0] - q[0], o.pos[1] - q[1]))), spot = [[120, 1850], [2780, 1850], [120, 60], [2780, 60]].sort((x, y) => off(y) - off(x))[0];
 // in the corner farthest from what the enemy holds: only one place is left to him, and his men are out of sight
 const last = foes.slice().sort((x, y) => Math.hypot(y.pos[0] - spot[0], y.pos[1] - spot[1]) - Math.hypot(x.pos[0] - spot[0], x.pos[1] - spot[1]))[0];assert.ok(Math.hypot(last.pos[0] - spot[0], last.pos[1] - spot[1]) > 1800);
 const calmed = () => { for (const o of foes) o.owner = o === last ? 1 : 0;for (const e of s.b.units) if (e.side === 1) e.pos = [...last.pos];for (const u of s.b.units) if (u.side === 0) { u.shotAt = -999;u.sup = 0;u.cd = u.cd.map(() => 1e9); } };calmed();
 t.us.forEach((u, i) => { u.pos = [spot[0] + i % 4 * 30, spot[1] + (i >> 2) * 30];u.path = null;u.pathTo = null;u.order = {type: 'hold'};for (const q of u.line || []) q.x = null;if (u.kind === 'veh') u.charge = .2; });t.st = 'fight';const veh = t.us.filter(u => u.kind === 'veh' && !u.fixed);assert.ok(veh.length);s.go(20, () => { calmed();return veh.every(u => u.halt != null); });assert.ok(veh.every(u => u.halt != null && u.order.type !== 'capture'), 'they stand');assert.equal(t.st, 'fight', 'the battalion does not go back for it');
 s.go(30, () => { calmed();return false; });assert.ok(t.us.some(u => u.kind === 'inf' && u.halt == null && ['capture', 'attack', 'move', 'mount'].includes(u.order.type)), 'its men go on');
 const fed = () => veh.filter(u => u.charge > .85);assert.ok(s.go(900, () => { calmed();return fed().length > 0; }), JSON.stringify(veh.map(u => [u.charge, u.halt, u.pos])));s.go(20, () => { calmed();return false; });assert.ok(fed().some(u => u.halt == null), 'on again when it is full');
});
test('corrections: relieved at once, sent back to the supplies, and back to the plan', () => {
 const s = siege();s.go(900, () => s.sd.tasks && team(s, 0)?.us.length && team(s, 3)?.us.length && s.sd.tasks[team(s, 0).k].act === 'go');const who = bi => { const [ship, ri, b] = team(s, bi).k.split('/');return {ship, ri: +ri, bi: +b}; };
 assert.ok(G.armyOrder(s.w, 0, {who: [who(0)], act: 'relief'}).ok);assert.equal(team(s, 3).st, 'fight');assert.equal(team(s, 0).st, 'next');s.go(4);assert.equal(s.sd.tasks[team(s, 3).k].act, 'go');assert.ok(!G.armyOrder(s.w, 0, {who: [who(1)], act: 'relief'}).ok, 'nobody is left of the reserve');
 assert.ok(G.armyOrder(s.w, 0, {who: [who(1)], act: 'back'}).ok);assert.equal(team(s, 1).st, 'out');assert.ok(G.armyOrder(s.w, 0, {who: [who(1)], act: 'go'}).ok);s.go(4);assert.equal(team(s, 1).st, 'fight');
});
test('the places of the plan: where the supplies come down and the post stands, and which places cannot be', () => {
 const F0 = siege(null, false), F = {map: F0.b.map}, o = F.map.objectives[0].pos;assert.ok(G.placeCheck(F, 'train', [1500, 1750]).ok);for (const [k, at] of [['train', o], ['post', [-5, 9]], ['train', [1500, 9e9]], ['tent', [1500, 1750]], ['train', null]]) { const r = G.placeCheck(F, k, at);assert.ok(!r.ok && r.why, `${k} ${at}`); }
 const at = [1100, 1700], s = siege(P => { P.places = [{id: 'a', kind: 'train', site: 'fort', at}, {id: 'b', kind: 'post', site: 'fort', at: [1900, 1800]}, {id: 'c', kind: 'train', site: 'generator', at: [300, 300]}]; });assert.ok(down(s));assert.ok(s.go(600, () => s.D.craft.some(q => q.on)));const q = s.D.craft.find(q => q.on);assert.ok(Math.hypot(q.pos[0] - at[0], q.pos[1] - at[1]) < 620, `${q.pos}`);assert.ok(s.go(900, () => { const u = s.b.units.find(u => u.post != null);return u && Math.hypot(u.pos[0] - 1900, u.pos[1] - 1800) < 260; }));
});
test('what a page sends does no harm, the answers are plain data, and the names are in English too', () => {
 const s = siege(P => { P.places = [null, {kind: 'train', at: 'x'}, {kind: '__proto__', at: [1, 2]}, {kind: 'post', at: [NaN, 2]}];P.relief = [null, {who: 'x', act: 5}, {who: [null], by: 7, worn: 'a'}];P.roles.push({who: [{ship: 'zz', ri: 0, bi: 0}], role: 'king'}); });s.go(400);const q = s.info();assert.deepEqual(plain(q), JSON.parse(JSON.stringify(q)));assert.ok(q.supply && q.posts.length);
 for (const o of [{act: 'relief'}, {who: [{ship: 'zz', ri: 0, bi: 0}], act: 'relief'}, {who: [{ship: 'zz', ri: 0, bi: 0}], act: 'back'}]) assert.equal(G.armyOrder(s.w, 0, o).ok, false);
 for (const t of [...Object.values(G.PLAN_WHY), ...[G.PLAN_ROLES, G.PLAN_PLACES].flatMap(q => Object.values(q)).flatMap(q => [q.name, q.note]), ...Object.values(G.PLAN_RELIEF), '帝国：物資を積んだ揚陸艇が降り、補給を始める'.slice(3), '第2戦闘団の第1大隊'].filter(t => !t.startsWith('物資') && !t.startsWith('：'))) assert.ok(!jp.test(I.t(t)), t);
 const no = [...new Set(s.b.log.map(e => e.text))].filter(t => jp.test(I.t(t).replace(/^[^:]*:/, '')) && /指揮|補給|予備|大隊：/.test(t));assert.deepEqual(no, []);
});
test('a landing that is no siege goes on as before', () => {
 const cfg = G.clashConfig('empire', 'cis', {mission: 'assault', seed: 3, land: HILLS, kind: 2}), b = G.createBattle(cfg);assert.ok(!b.siege && !b.sides.some(q => q.depth));
});
