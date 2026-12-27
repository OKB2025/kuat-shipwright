'use strict';
/* 2026-12-27 (user「兵器よりもクローン兵やジェダイの強さを調整して共和国の勝率を改善して」「白いアーマーにマントで」; docs/jedi-and-clones-2026-12-27.md): the Jedi of the Republic's battle group (Ground.JEDI). Who wins how often is in the document. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {C, R, G, X, I} = vm.runInContext('({C:Core,R:Rts,G:Ground,X:Gfx,I:globalThis.KSI18n})', x), hyp = Math.hypot, plain = v => JSON.parse(JSON.stringify(v));
const flat = {at: () => [0, null]}, battle = (a, d, seed = 3) => { const b = G.createBattle({seed, planet: {kind: 6}, land: flat, sides: [{faction: 'republic', ai: false, role: 'attack', way: 'raid', forces: a}, {faction: 'empire', ai: false, role: 'defend', forces: d}]});G.start(b);return b; };
const jedi = {kind: 'inf', men: 'jedi', troops: 1, name: 'j'}, men = (n, men, name = 'm') => ({kind: 'inf', troops: n, name, ...(men ? {men} : {})}), at = (u, x, y) => { u.pos = [x, y];u.order = {type: 'hold'};u.landed = true; }, find = (b, n) => b.units.find(u => u.name === n);

test('one Jedi goes with the Republic\'s battle group, and the same group can be had without', () => {
 const of = k => G.forcesFromRegiments([G.makeArmy('republic', k)], 'republic', 't'), full = of('republic'), bare = of('republicClones');
 assert.equal(full.filter(f => f.men === 'jedi').length, 1);assert.equal(full.find(f => f.men === 'jedi').troops, 1);assert.equal(bare.filter(f => f.men === 'jedi').length, 0);assert.equal(full.length, bare.length + 1);assert.equal(G.armiesOf('republic')[0], 'republic');
 assert.deepEqual(plain(R.regimentTotals(G.makeArmy('republic', 'republicClones')).vehicles), plain(R.regimentTotals(G.makeArmy('republic')).vehicles));
 for (const s of ['ジェダイ指揮官', '空中強襲大隊戦闘団（ジェダイなし）', '銀河共和国：ジェダイ指揮官が倒れた', 'ジェダイ指揮官がAT-AT 第1小隊に斬り込んだ']) assert.doesNotMatch(I.t(s), /[぀-ヿ㐀-鿿]/, I.t(s));
});
test('the blade turns away as many bolts as it can keep up with, and no more', () => {
 const lives = n => { let k = 0;for (let s = 1; s <= 12; s++) { const b = battle([jedi], Array.from({length: n}, (_, i) => men(120, null, 'e' + i)), s), j = find(b, 'j');at(j, 1500, 1000);b.units.filter(u => u !== j).forEach((u, i) => at(u, 1500 + 120 * Math.cos(i), 1000 + 120 * Math.sin(i)));for (let t = 0; t < 30 && j.n > 0; t++) G.step(b, 1);if (j.n > 0) { k++;assert.ok(j.parried > 0); } }return k; };
 const few = lives(2), many = lives(24);assert.ok(few >= 11, `two companies: ${few} of 12 live`);assert.ok(many <= 3, `two dozen all at once: ${many} of 12 live`);
});
test('beside a walker for ten seconds: a leg, then its crew; without a battle record half of its hit points', () => {
 const b = battle([jedi], [{kind: 'veh', key: 'atst', n: 1, name: 'w'}]), j = find(b, 'j'), w = b.units.find(u => u.kind === 'veh'), hp = w.hp;w.cd = w.cd.map(() => 1e9);at(j, 1500, 1000);at(w, 1500, 1012);for (const q of w.line) { q.x = 1500;q.y = 1012; }
 for (let t = 0; t < 8; t++) G.step(b, 1);assert.equal(w.hp, hp, 'not at once');for (let t = 0; t < 6; t++) G.step(b, 1);assert.ok(w.n === 0 || Math.abs(w.hp - hp / 2) < 1e-6, `${w.hp} of ${hp}`);for (let t = 0; t < 14 && w.n > 0; t++) G.step(b, 1);assert.equal(w.n, 0);assert.ok(b.log.some(l => /斬り込んだ/.test(l.text)));
 const rec = f => vm.runInContext('JSON.parse', x)(zlib.gunzipSync(fs.readFileSync(path.join(root, 'data/examples', f, 'battle.json.gz'))).toString());G.body('at_at', rec('at_at'));
 const c = battle([jedi], [{kind: 'veh', key: 'atat', n: 1, name: 'w'}]), k = find(c, 'j'), a = c.units.find(u => u.kind === 'veh');assert.ok(a.body);a.cd = a.cd.map(() => 1e9);at(k, 1500, 1000);at(a, 1500, 1020);for (const q of a.line) { q.x = 1500;q.y = 1020; }
 for (let t = 0; t < 13 && !a.fixed; t++) G.step(c, 1);assert.equal(a.fixed, true, 'a leg is gone: it stands where it is');assert.equal(a.n, 1);for (let t = 0; t < 14 && a.n > 0; t++) G.step(c, 1);assert.equal(a.n, 0, 'then its crew');assert.equal(c.sides[1].lost.vehicles.atat, 1);G.body('at_at', null);
});
test('men near a Jedi get up sooner, and halt when the Jedi falls', () => {
 const b = battle([jedi, men(36, 'ranger', 'near'), men(36, 'ranger', 'far')], [men(10, null, 'e')]), [j, n, f, e] = ['j', 'near', 'far', 'e'].map(q => find(b, q));at(e, 100, 100);at(j, 1500, 1500);at(n, 1500, 1500 + G.JEDI.lead * .5);at(f, 1500, 1500 - G.JEDI.lead * 2);
 G.step(b, 1);n.sup = f.sup = .8;for (let t = 0; t < 10; t++) G.step(b, 1);assert.ok(Math.abs((.8 - n.sup) / (.8 - f.sup) - G.JEDI.rally) < 1e-6, `${n.sup} ${f.sup}`);
 // The end of the Jedi: a crowd of the enemy about.
 const c = battle([jedi, men(36, 'ranger', 'near')], Array.from({length: 30}, (_, i) => men(120, null, 'e' + i)), 5), J = find(c, 'j'), N = find(c, 'near');at(J, 1500, 1000);at(N, 1500, 1000 + G.JEDI.lead * .8);c.units.filter(u => u.side === 1).forEach((u, i) => { at(u, 1500 + 60 * Math.cos(i), 1000 + 60 * Math.sin(i) - 40); });N.n = 36;
 for (let t = 0; t < 60 && J.n > 0; t++) { N.n = 36;G.step(c, 1); }assert.equal(J.n, 0);assert.ok(N.grief > c.time);assert.ok(c.log.some(l => /ジェダイ指揮官が倒れた/.test(l.text)));for (const u of c.units) if (u.side === 1) u.cd = [99, 99];
 G.order(c, [N.id], {type: 'move', to: [2500, 1200]});const p = [...N.pos];N.n = 36;for (let t = 0; t < 10; t++) G.step(c, 1);assert.deepEqual([...N.pos], p, 'they halt');for (let t = 0; t < 40; t++) { N.n = 36;for (const u of c.units) if (u.side === 1) u.cd = [99, 99];G.step(c, 1); }assert.ok(hyp(N.pos[0] - p[0], N.pos[1] - p[1]) > 10, 'and go on');
});
test('guns do not look for one person far off; a battle without a Jedi knows nothing of all this', () => {
 const shots = d => { const b = battle([jedi], [{kind: 'veh', key: 'atst', n: 2, name: 'w'}]), j = find(b, 'j'), w = b.units.find(u => u.kind === 'veh');at(j, 1500, 1000);at(w, 1500, 1000 + d);for (const [i, q] of w.line.entries()) { q.x = 1490 + 20 * i;q.y = 1000 + d; }w.heading = -Math.PI / 2;let n = 0;for (let t = 0; t < 8; t++) { G.step(b, 1);n += b.fx.filter(f => f.t === b.time && f.v === j.id).length; }return n; };
 assert.equal(shots(G.JEDI.notice + 150), 0);assert.ok(shots(G.JEDI.notice - 80) > 0);
 const b = battle([men(36, 'ranger')], [men(36, null, 'e')]);G.step(b, 5);assert.ok(!b.led && b.sides.every(s => !s.heads));
});
test('the Jedi is drawn as nobody in particular: white plates, a hood over a closed helmet, a cloak that nobody else has', () => {
 const S = X.SOLDIERS.jediLead.levels, W = X.FIGURE_VERTEX;for (const l of S) { let cloak = 0, white = 0, blade = 0;for (let i = 0; i < l.data.length; i += W * 3) { const [r, g, b] = l.data.subarray(i + 8, i + 11);if (b > r * 2 && b > .4) cloak++;if (Math.min(r, g, b) > .85) white++;if (g > .995) blade++; }assert.ok(cloak >= 8 && white >= 8 && blade >= 4, `${cloak} ${white} ${blade}`); }
 const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');assert.match(app, /const GS_ARMY = \{[^\n]*jedi: \{/);assert.match(app, /f\.k === 'c'\) \{ gsCut\(f\)/);
});
