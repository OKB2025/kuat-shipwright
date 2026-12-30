// The design screen's parts shelf (2026-12-28, user「1 下の棚」): docs/design-parts-shelf-2026-12-28.md
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), css = fs.readFileSync(path.join(root, 'js/design-ui.css'), 'utf8');
// What the block asks the rules (js/core.js) about a part, told in short.
const C = {PARTS: {gen: {}, struct: {}}, GROUPS: {support: '機能区画', power: '動力'}, isShapePart: p => p?.k === 'struct', isHullStructure: p => p?.form === 'hull', isRoundPart: () => false, gunSizable: () => false, equipmentSpec: () => null, isTrenchBatteryGroup: () => false, CAMS: {}};
const block = app.slice(app.indexOf('const dshelf='), app.indexOf('function bindShelf('));
// The block by itself, with a stage about it.
function stage(over = {}) {
  const ship = over.ship || {parts: [], fits: []}, st = {tab: 'edit', part: 'gen', xf: {d: [0, 0, 0], ang: 90, rax: 1}, multi: {parts: new Set(), fits: new Set()}, view: 'normal'}, log = [];
  const c = vm.createContext({console, C, Math, Number, Map, Set, Object, Array, String, document: {body: {classList: {toggle() {}}}}, ship, st, fleet: {mode: 'design'}, trial: {on: false}, voy: {open: false}, view: null, bounds: [0, 0, 0, 100, 20, 40], meshStore: {},
    designUI: {space: 'exterior', category: 'weapon', info: null, drawer: false, armed: false}, designUICatalog: k => ({structure: [1], weapon: [1], propulsion: [1], power: [1], support: [1]})[k] || [], T: x => x, esc: x => String(x), $: () => null, tool: () => 'part', curFit: () => 'g', activeEquipment: () => null,
    designEntityEditable: () => true, selN: () => 1, selSingle: () => true, xfReset() { st.xf.d = [0, 0, 0]; }, xfCommit(k) { log.push([k, [...st.xf.d], st.xf.ang]); }, refreshOverlay() {}, selClear() {}, palettePick: (t, k) => { st.tab = 'mod'; st.part = k; log.push(['pick', t, k]); },
    designUIEditApply() {}, designUICancel() { c.designUI.quick = null; c.designUI.armed = false; }, designUIArm() { c.designUI.armed = true; log.push(['arm']); }, renderPanel() {}, shelfSync() {}, designWeaponMatches: () => true, xfPos: (l, it) => it.c, ...over.globals});
  vm.runInContext(block.replace(/function shelfSync\(\)\{[\s\S]*?\n\}\n/, ''), c); return {c, st, log, ship, run: s => vm.runInContext(s, c)};
}
test('one press on a picture and one on the ship: the part is in the hand at once, a second press on it lets go', () => {
  const {c, st, log} = stage(); c.dsPick('part', 'gen'); assert.deepEqual(log.map(x => x[0]), ['pick', 'arm']); assert.ok(c.designUI.quick && c.designUI.armed && c.designUI.continuous, 'it stays in the hand after a tap');
  c.dsPick('part', 'gen'); assert.equal(c.designUI.armed, false); assert.equal(st.tab, 'edit');
});
test('leaving the shelf\'s placement gives back how long a part stays in the hand from the catalogue', () => {
  const cancel = app.slice(app.indexOf('function designUICancel('), app.indexOf('\n}', app.indexOf('function designUICancel(')) + 2); assert.match(cancel, /quick/); assert.match(cancel, /\.was/);
});
test('the kinds of both spaces stand in one row, each once, and what each space has is found', () => {
  const {run} = stage(), cats = JSON.parse(run('JSON.stringify(dsCats())')); assert.deepEqual(cats.map(x => x[1]), ['weapon', 'structure', 'propulsion', 'power', 'support']); assert.equal(new Set(cats.map(x => x[1])).size, cats.length); assert.equal(run('designUI.space'), 'exterior', 'looking does not switch the space');
});
test('the arrows and the buttons move and turn through the same step as the edit window', () => {
  const it = {id: 7, k: 'gen', c: [10, 2, 0], d: 30}, {c, st, run, log} = stage({ship: {parts: [it], fits: []}}); c.designUI.info = {source: c.ship, list: 'parts', id: 7}; st.sel = {list: 'parts', id: 7};
  run('dsMoveBy(0,5)'); run('dsTurnBy(15)'); assert.deepEqual(JSON.parse(JSON.stringify(log)), [['move', [5, 0, 0], 90], ['rotate', [0, 0, 0], 15]]); assert.equal(run('st.xf.ang'), 90, 'the edit window keeps its own step');
});
test('sizes: a structure has three, a reactor one, a hull none here', () => {
  const {run} = stage(), names = o => JSON.parse(run(`JSON.stringify(dsSizes(${JSON.stringify(o)}).map(r=>r.name))`));
  assert.deepEqual(names({list: 'parts', it: {id: 1, k: 'struct', form: 'trap', s: [30, 20, 10], c: [0, 0, 0]}}), ['長さ', '幅', '高さ']); assert.deepEqual(names({list: 'parts', it: {id: 1, k: 'gen', d: 30, c: [0, 0, 0]}}), ['直径']); assert.deepEqual(names({list: 'parts', it: {id: 1, k: 'struct', form: 'hull', s: [30, 20, 10], c: [0, 0, 0]}}), []);
});
test('a structure is not carried off by the finger that turns the view', () => {
  const it = {id: 7, k: 'struct', form: 'trap', s: [30, 20, 10], c: [10, 2, 0]}, gun = {id: 9, k: 'g', c: [0, 0, 0]}, {c, st, run} = stage({ship: {parts: [it], fits: [gun]}}); c.designUI.info = {source: c.ship, list: 'parts', id: 7}; st.sel = {list: 'parts', id: 7}; assert.equal(run('dsDrags()'), false); c.designUI.info = {source: c.ship, list: 'fits', id: 9}; st.sel = {list: 'fits', id: 9}; assert.equal(run('dsDrags()'), true);
});
test('the shelf\'s sizes are set on the page\'s parts: a container is never found by a query on itself', () => {
  const own = css.slice(css.indexOf('the parts shelf (2026-12-28)')); assert.doesNotMatch(own, /ds-on(:is\([^)]*\)|\.[\w-]+)*\{--ds/); assert.match(own, /\.ds-on \.main\{--ds-h/);
});
test('every button of the old bars is behind a button of the new ones', () => {
  const pops = app.slice(app.indexOf('const DS_POPS='), app.indexOf('\n', app.indexOf('const DS_POPS='))), menu = app.slice(app.indexOf('id="designMenu"'), app.indexOf('</nav>', app.indexOf('id="designMenu"')));
  const nav = app.slice(app.indexOf('const nav=[[\'parts\''), app.indexOf('\n', app.indexOf('const nav=[[\'parts\''))); for (const m of menu.matchAll(/data-design-open="(\w+)"/g)) assert.ok(pops.includes(`data-design-open="${m[1]}"`) || nav.includes(`'${m[1]}'`) || /const DS_ZONED=\['zones','decks','gunsys'\]/.test(app) && ['decks', 'gunsys', 'new'].includes(m[1])/* 2026-12-30 pages of 区画; new parts come from 部品 */, m[1]);
  for (const id of ['btnMenu', 'btnHome', 'btnShot', 'chipVMirror', 'chipCode', 'chipWalk']) assert.ok(pops.includes('#' + id), id); assert.match(app, /data-ds="mirror"/); assert.match(app, /data-ds="xray"/);
});
test('the lesson puts a drive inside the ship before the nozzles, as the rules ask', () => {
  const i = app.indexOf("title:'艦尾にエンジンを付ける'"), step = app.slice(i, app.indexOf("tutPartStep({title:'ハイパードライブを積む'", i)); assert.match(step, /engineCore/); assert.ok(step.indexOf("st.part='engineCore'") < step.indexOf("chooseEquipment('internalTurbine')")); assert.match(step, /done:\(\)=>tutCount\(p=>p\.k==='engine'\)>=2/);
});
test('the editor follows what is selected: let go with it, over to a copy with it', () => {
  const a = {id: 7, k: 'gen', c: [0, 0, 0], d: 9}, b = {...a, id: 8}, {c, st, run} = stage({ship: {parts: [a, b], fits: []}}); c.designUI.info = {source: c.ship, list: 'parts', id: 7}; st.sel = {list: 'parts', id: 7}; assert.equal(run('dsItem().it.id'), 7);
  st.sel = {list: 'parts', id: 8}; assert.equal(run('dsItem()'), null); run('dsFollow()'); assert.equal(run('dsItem().it.id'), 8, 'the copy'); st.sel = null; run('dsFollow()'); assert.equal(c.designUI.info, null); assert.equal(run('dsItem()'), null);
});
test('the search looks through every kind, and the space on screen is left as it was', () => {
  const rows = {weapon: [{type: 'fit', key: 'g', name: '砲', sub: ''}], power: [{type: 'part', key: 'gen', name: '反応炉', sub: ''}], structure: [], propulsion: [], support: []}, {c, run} = stage({globals: {designUICatalog: k => rows[k] || []}});
  const got = JSON.parse(run("JSON.stringify(dsFound('反応'))")); assert.deepEqual(got.map(x => [x.key, x.at]), [['gen', ['interior', 'power']]]); assert.equal(c.designUI.space, 'exterior'); assert.equal(c.designUI.category, 'weapon');
});
test('a part\'s picture is drawn by the ship\'s own 3D view, which gets everything of its own back', () => {
  const R = {gl: {isContextLost: () => false}, canvas: {width: 300, height: 200}, meshes: {hull: {}}, lines: {grid: 1}, points: {stars: 1}, off: [1, 2, 3], cam: {r: 900, th: 1}, districtSets: {a: 1}, dropped: [], upload(k) { this.meshes[k] = {}; }, drop(k) { this.dropped.push(k); delete this.meshes[k]; }, draw() { this.seen = Object.keys(this.meshes); return this.ok; }};
  const g = {view: R, Gfx: {meshPreview: () => ({preview: {bounds: [0, 0, 0, 4, 2, 2]}})}, xfUnion: b => b[0]}, {c, run} = stage({globals: g}); c.C.hullLights = () => null; c.document.createElement = () => ({getContext: () => ({drawImage() {}}), toDataURL: () => 'data:x'}); run('dsThumbPart=()=>({parts:[{}],fits:[]})');
  for (const ok of [true, false]) { R.ok = ok; assert.equal(run('dsThumbDraw({})'), ok ? 'data:x' : null, 'a failed drawing is not kept'); assert.deepEqual(R.seen, ['preview']); assert.deepEqual([Object.keys(R.meshes), R.off, R.cam.r, R.lines.grid, !!R.districtSets], [['hull'], [1, 2, 3], 900, 1, true]); }
  assert.deepEqual(R.dropped, ['preview', 'preview']);
  // 2026-12-30 the canvas may still have the size of the screen before: the picture is cut out of the size it is drawn in
  R.ok = true; R.canvas = {width: 2622, height: 1206}; R.resize = () => { R.canvas.width = 878; R.canvas.height = 539; }; const at = []; run('dshelf').canvas = {getContext: () => ({drawImage(...a) { at.push(a.slice(1, 5)); }}), toDataURL: () => 'data:x'}; run('dsThumbDraw({})'); const [x, y, w, h] = at[0]; assert.ok(x >= 0 && y >= 0 && x + w <= 878 && y + h <= 539.001, at[0].join());
});
