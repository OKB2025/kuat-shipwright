// The first screen「母港」, its hologram, the gallery, the quick sortie page and the fleet by pictures: docs/title-harbour-2026-12-28.md
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), app = read('js/app.js'), html = read('index.html');
const part = (a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i + a.length); assert.ok(i >= 0 && j > i, a); return app.slice(i, j); };

// (later on 2026-12-28 the user put 編成 and 艦隊戦 side by side in サンドボックス: docs/formations-sandbox-2026-12-28.md)
test('every way in is on the first screen, the fleet battle by way of the sandbox', () => {
  const top = html.slice(html.indexOf('data-tgroup="top"'), html.indexOf('data-tgroup="', html.indexOf('data-tgroup="top"') + 20));
  for (const k of ['data-title-mode="sandbox"', 'data-title-mode="design"', 'data-title-mode="campaign"', 'data-gnd="drill"', 'data-title="examples"', 'data-title-mode="learn"', 'data-title-mode="voyage"']) assert.ok(top.includes(k), k);
  const box = html.slice(html.indexOf('data-tgroup="sandbox"'), html.indexOf('data-tgroup="learn"')); for (const k of ['data-title="units"', 'data-title="sortie"']) assert.ok(box.includes(k), k);
  for (const k of ['data-tut="start"', 'data-vtut="start"']) assert.ok(html.includes(k), k);
});

test('nothing of the design screen shows through the title', () => {
  const css = read('js/design-ui.css'), hid = [...css.matchAll(/html body\.title-open :is\(([^)]+)\)(?:,html body\.trial-on :is\([^)]+\))?\{display:none!important\}/g)].flatMap(m => m[1].split(','));
  const made = [...new Set(app.slice(app.indexOf('class="ds-facts"') - 200).match(/class="ds-(?:facts|rail|hint|pop|gizmo|menu|nav|shelf)\b/g).map(x => '.' + x.slice(7)))]; assert.ok(made.length >= 6, made.join());
  for (const k of [...made, '#inspBar']) assert.ok(hid.includes(k), k);
});

test('the picture is moved over the screen without looking askew', () => {
  const c = vm.createContext({console, navigator: {language: 'ja'}, window: {}, document: undefined, performance}); for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(read(f), c, {filename: f});
  const G = vm.runInContext('Gfx', c); assert.ok(G?.Renderer, 'renderer');
  const at = (shift, p) => { const me = {canvas: {width: 874, height: 402}, cam: {fov: .8, r: 900, target: [0, 0, 0], shift}, eye: () => [600, 300, 600], _fleetFar: 0}, M = G.Renderer.prototype.matrices.call(me).VP, q = [0, 1, 3].map(r => M[r] * p[0] + M[r + 4] * p[1] + M[r + 8] * p[2] + M[r + 12]); return [q[0] / q[2], q[1] / q[2]]; };
  for (const p of [[0, 0, 0], [200, 40, -100], [-300, -80, 60]]) { const a = at(null, p), b = at([.4, -.2], p); assert.ok(Math.abs(b[0] - a[0] - .4) < 1e-4 && Math.abs(b[1] - a[1] + .2) < 1e-4); }
});

test('the hologram and its turn stop where reduced motion is asked for', () => {
  assert.match(app, /holo:\{t:now\/1000,still:titleStill\(\)\}/); assert.match(app, /if \(!titleStill\(\)\) view\.cam\.th \+=/);
  assert.match(read('js/gfx.js'), /const t = opt\.holo\.still \? 0/);
});

test('the enemy may be weaker, equal or stronger, and the draft keeps it', () => {
  const S = vm.runInNewContext(part('const VOY_FOE_SCALES', '\n') + ';VOY_FOE_SCALES'); assert.deepEqual([...S.map(x => x[0])], [.7, 1, 1.4]);
  assert.match(app, /foeScale: s\.foeScale/); assert.match(app, /some\(x => x\[0\] === d\.foeScale\)\) s\.foeScale = d\.foeScale/);
});

test('a press on a picture adds to the lit group, a press on a ship opens its orders', () => {
  const src = part('const obq = {', 'function voyOrbQuickHTML') + part('function voyOrbQuickPress', '\nfunction voyOrbatHTML'), log = [], tgs = [{id: 'a', ships: [{id: 's1'}]}, {id: 'b', ships: []}];
  const c = vm.createContext({TG_MAX: 8, voy: {setup: {}}, voyEdOb: () => ({}), voyObTgs: () => tgs, voyFindShip: id => { const t = tgs.find(t => t.ships.some(x => x.id === id)); return t && {t, sh: t.ships.find(x => x.id === id)}; }, voyObAddShip: (t, v) => { log.push([t.id, v]); return Promise.resolve(); }, voyRenderSetup: () => log.push('draw'), toast() {}, esc: x => x});
  vm.runInContext(src + ';this.obq=obq;this.go=voyOrbQuickPress', c);
  c.go('tg:b'); assert.equal(c.obq.tg, 'b'); c.go('add:imperial2'); assert.ok(log.some(x => x[0] === 'b' && x[1] === 'imperial2')); assert.equal(c.obq.wait.length, 1, 'a ship on its way is shown'); c.go('add:save:x:1'); assert.ok(log.some(x => x[1] === 'save:x:1'));
  c.go('ship:s1'); assert.equal(c.obq.ship, 's1'); assert.equal(c.obq.tg, 'a'); c.go('ship:s1'); assert.equal(c.obq.ship, null);
});

test('quick presses never fill a task group past its limit', async () => {
  const src = part('async function voyObAddShip', '\nfunction voyBindSetup'), t = {ships: Array(7).fill({name: 'x'})}, c = vm.createContext({voy: {setup: {}}, TG_MAX: 8, voyEdOb: () => ({}), voyEdFac: () => 'empire', toast() {}, voyPrepare: () => new Promise(r => setTimeout(r, 5)), voyFactionDesign: () => ({key: 'k'}), voyObShips: () => t.ships, voyUid: () => 1, voyNextName: () => 'n', voyPlannedLoad: () => ({}), voyObChanged() {}});
  vm.runInContext(src + ';this.add=voyObAddShip', c); await Promise.all([1, 2, 3, 4].map(() => c.add(t, 'k'))); assert.equal(t.ships.length, 8);
});

test('a scenario keeps how strong its enemy is, and an old one means equal', () => {
  const c = vm.createContext({console, navigator: {language: 'ja'}, window: {}, document: undefined, performance}); for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(read(f), c, {filename: f});
  const R = vm.runInContext('Rts', c), n = x => R.normalizeScenario({region: 'kuat', sides: [{}, {}], ...x}); assert.equal(n({foeScale: 1.4}).foeScale, 1.4); assert.equal(n({foeScale: .7}).foeScale, .7); assert.ok(!('foeScale' in n({}))); assert.ok(!('foeScale' in n({foeScale: 1})));
  assert.match(app, /foeScale: sc\.foeScale \|\| 1\}/);
});

test('the example pictures are small webp files', () => {
  const dir = path.join(root, 'data/examples'), all = fs.readdirSync(dir).map(k => path.join(dir, k, 'pic.webp')).filter(f => fs.existsSync(f)); assert.ok(all.length > 0);
  for (const f of all) { const b = fs.readFileSync(f); assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12), 'RIFFWEBP', f); assert.ok(b.length < 30000, f); }
});

test('the new words have English', () => {
  const c = vm.createContext({navigator: {language: 'en-US'}, localStorage: {getItem: () => null, setItem() {}}, CustomEvent: class {}, dispatchEvent() {}}); for (const f of ['js/lang-en.js', 'js/i18n.js']) vm.runInContext(read(f), c);
  for (const k of ['艦の一覧', '前の続き', '同じ条件でもう一度出撃', '練習', '弱い', '同じ', '強い', '艦隊を編成する', '詳しい条件', '押すと右の部隊に入る', '左の艦を押すと入ります', '戦力', '自軍 1 : 敵 1.19', 'ほか 2 種', '敵が優勢']) assert.doesNotMatch(c.KSI18n.t(k), /[ぁ-んァ-ヶ一-龠]/, k);
});
