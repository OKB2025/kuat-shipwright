// 取消 and 決定 of the part the shelf has opened (2026-12-30, user「この画面でも取消(破棄)の選択肢が欲しい」): docs/edit-cancel-2026-12-30.md
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), en = fs.readFileSync(path.join(root, 'js/lang-en.js'), 'utf8');
const cut = (a, b) => { const i = app.indexOf(a); assert.ok(i >= 0, a); return app.slice(i, app.indexOf(b, i)); };
const marks = cut('function dsMarkSync(', '// ---- drawing the shelf ----'), history = cut('function undo() {', 'function updateName()');
// The marks and the history as they are in the game, about a design that is only a list of parts.
function stage() {
  const said = [], ends = {off: null, setAttribute(k, v) { this.off = v === 'true'; }};
  const c = vm.createContext({console, RegExp, Math, String, JSON, itemDrag: null, ship: {parts: [], saveId: 'a'}, st: {multi: {parts: new Set(), fits: new Set()}, editTool: 'multi'}, designUI: {drawer: false, info: null}, dshelf: {mark: null, came: null, drag: null}, undoStack: [], redoStack: [], dragSnap: null, lastOp: '',
    T: x => x, esc: x => x, $: s => /cancel/.test(s) ? ends : {}, toast: s => said.push(s), resultsNow: () => null, keepResults() {}});
  c.snap = () => JSON.stringify(c.ship).slice(0, -1) + ',"_historySaveId":' + JSON.stringify(c.ship.saveId) + '}'; c.sync = () => { const it = c.ship.parts.find(p => p.id === c.open); c.dsMarkSync(it ? {list: 'parts', it} : null); };
  c.restore = s => { Object.assign(c.ship, JSON.parse(s)); c.sync(); c.updateUndo(); };
  c.dsDeselect = () => { c.open = null; c.sync(); }; c.endDrag = () => { c.undoStack.push(c.dragSnap); c.dragSnap = null; c.redoStack.length = 0; c.updateUndo(); };
  vm.runInContext(marks + '\n' + history, c);
  c.edit = fn => { c.undoStack.push(c.snap()); if (c.undoStack.length > 60) c.undoTrim(); c.redoStack.length = 0; fn(c.ship.parts); c.updateUndo(); c.sync(); };
  c.pick = id => { c.open = id; c.sync(); }; return {c, said, ends};
}
const P = (id, x = 0) => ({id, k: 'struct', x}), xs = c => c.ship.parts.map(p => p.id + ':' + p.x).join(' ');
test('取消 is off while nothing has changed, and drops every change since the part was opened in one press; 元に戻す brings them back', () => {
  const {c, said, ends} = stage(); c.ship.parts = [P(1), P(2)]; c.edit(p => { p[1].x = 9; }); c.pick(1); assert.equal(c.dsDirty(), false); c.dsMarkButton(); assert.equal(ends.off, true); c.dsCancel(); assert.equal(xs(c), '1:0 2:9', 'a press on it then does nothing'); assert.equal(c.open, 1);
  c.edit(p => { p[0].x = 1; }); c.edit(p => { p[0].x = 2; }); c.edit(p => { p[0].x = 3; }); assert.equal(c.dsDirty(), true); assert.equal(ends.off, false);
  c.dsCancel(); assert.equal(xs(c), '1:0 2:9', 'only what was done since'); assert.equal(c.open, null, 'and the part is closed'); assert.deepEqual(said, ['開く前に戻しました']);
  c.undo(); assert.equal(xs(c), '1:3 2:9'); c.redo(); assert.equal(xs(c), '1:0 2:9');
});
test('決定, another part and a tap beside the ship keep the changes; the next part has a 取消 of its own', () => {
  const {c} = stage(); c.ship.parts = [P(1), P(2)]; c.pick(1); c.edit(p => { p[0].x = 5; }); c.pick(2); assert.equal(c.dsDirty(), false); c.edit(p => { p[1].x = 7; }); c.dsCancel(); assert.equal(xs(c), '1:5 2:0');
  c.pick(1); c.edit(p => { p[0].x = 6; }); c.dsDeselect(); assert.equal(xs(c), '1:6 2:0'); c.pick(1); assert.equal(c.dsDirty(), false, 'opened anew');
});
test('several parts: one added to those picked belongs to the same opening', () => {
  const {c} = stage(); c.ship.parts = [P(1), P(2)]; c.st.multi.parts = new Set([1]); c.pick(1); c.edit(p => { p[0].x = 5; }); c.st.multi.parts = new Set([1, 2]); c.pick(2); c.edit(p => { p[0].x = p[1].x = 8; }); c.dsCancel(); assert.equal(xs(c), '1:0 2:0');
});
test('a part put on or copied just now is taken away again', () => {
  const {c, said} = stage(); c.ship.parts = [P(1)]; c.edit(p => { p.push(P(2)); }); c.edit(p => { p[1].x = 4; }); c.open = 2; c.dsItem = () => ({list: 'parts', it: c.ship.parts[1]}); c.dsMarkMade('put'); assert.equal(c.dsDirty(), true, 'its heading was set after it was put on'); c.edit(p => { p[1].x = 5; }); c.dsCancel(); assert.equal(xs(c), '1:0'); assert.deepEqual(said, ['置くのをやめました']);
  c.pick(1); c.edit(p => { p[0].x = 3; }); c.edit(p => { p.push(P(3)); }); c.dshelf.came = 'copy'; c.pick(3); c.dsCancel(); assert.equal(xs(c), '1:3', 'the copy goes, what was done to the first stays');
  c.edit(p => { p.push(P(12)); }); c.pick(1); c.pick(12); assert.equal(c.dsDirty(), false, 'tapped later it is a part like any other');
});
test('what is done in a window over the ship is not the part\'s: opened again, the part starts anew', () => {
  const {c} = stage(); c.ship.parts = [P(1), P(2), P(3)]; c.pick(1); c.edit(p => { p[0].x = 5; }); c.designUI.drawer = true; c.open = null; c.sync(); c.edit(p => { p.pop(); }); c.designUI.drawer = false; c.pick(1); assert.equal(c.dsDirty(), false);
});
test('「直す」 on the red bar: a part that is open keeps its opening, and the design open before is never taken for the step of before', () => {
  const press = cut('function designFaultPress(', 'function designUISchedulePreview('), {c} = stage(); vm.runInContext(press, c); c.selFind = (l, id) => c.ship[l].find(p => p.id === id); c.designUIPlacementStage = () => ({failed: [{list: 'parts', id: 1}]}); c.dsItem = () => { const it = c.ship.parts.find(p => p.id === c.open); return it ? {list: 'parts', it} : null; }; c.dsIssuePick = () => c.pick(1);
  c.ship.parts = [P(1)]; c.pick(1); c.edit(p => { p[0].x = 5; }); c.edit(p => { p[0].x = 6; }); c.designFaultPress('fix'); assert.equal(c.dsDirty(), true); c.dsCancel(); assert.equal(xs(c), '1:0');
  c.ship.parts = []; c.edit(p => { p.push(P(1)); }); c.designFaultPress('fix'); assert.equal(c.dsDirty(), true, 'put on by the last step'); c.dsDeselect();
  c.undoStack.length = 0; c.undoStack.push(JSON.stringify({parts: [], _historySaveId: 'b'})); c.designFaultPress('fix'); assert.equal(c.dsDirty(), false, 'the step is another ship');
});
test('元に戻す past the opening leaves nothing to cancel; やり直し brings the opening back, not a change', () => {
  const {c} = stage(); c.ship.parts = [P(1)]; c.edit(p => { p[0].x = 1; }); c.edit(p => { p[0].x = 2; }); c.pick(1); c.edit(p => { p[0].x = 3; });
  c.undo(); assert.equal(c.dsDirty(), false); c.undo(); c.undo(); assert.equal(xs(c), '1:0'); assert.equal(c.dsDirty(), false); c.redo(); c.redo(); assert.equal(xs(c), '1:2'); assert.equal(c.dsDirty(), false); c.redo(); assert.equal(c.dsDirty(), true); c.dsCancel(); assert.equal(xs(c), '1:2');
  c.pick(1); c.undo(); c.undo(); c.edit(p => { p[0].x = 50; }); assert.equal(c.dsDirty(), true); c.undo(); assert.equal(c.dsDirty(), false); c.redo(); assert.equal(c.dsDirty(), true, 'a new change that is redone is a change');
});
test('more changes than 元に戻す holds: 取消 still finds the opening', () => {
  const {c} = stage(); c.ship.parts = [P(1, 7)]; for (let i = 0; i < 20; i++) c.edit(p => { p[0].x = 7 + i; }); c.pick(1); for (let i = 0; i < 90; i++) c.edit(p => { p[0].x = 100 + i; }); assert.equal(c.undoStack.length, 60); for (let i = 0; i < 60; i++) c.undo(); assert.equal(c.dsDirty(), true); c.redo(); c.dsCancel(); assert.equal(xs(c), '1:26'); assert.ok(c.undoStack.length <= 60);
});
test('a drag under way is finished before it is dropped, so that it too can be brought back', () => {
  const {c} = stage(); c.ship.parts = [P(1)]; c.pick(1); c.dragSnap = c.snap(); c.ship.parts[0].x = 4; c.dsCancel(); assert.equal(xs(c), '1:0'); c.undo(); assert.equal(xs(c), '1:4');
});
test('every state of the shelf shows the pair: it stands beside what is drawn anew, and shaping has its own way back', () => {
  assert.match(app, /id="dsBody"><\/div><div class="ds-ends" id="dsEnds"/); assert.match(app, /ends\.hidden=!q/); assert.doesNotMatch(app, /class="ds-x"/); assert.match(app, /class="ds-back" data-shp="out"/);
  assert.match(app, /k==='cancel'\)\{const back=dshelf\.back;dsCancel\(\)/); assert.match(app, /k==='deselect'\)\{const back=dshelf\.back;dsDeselect\(\)/);/* and back to the list the part was opened from */
  for (const t of ['決定', '開いてからの変更を捨てて、元に戻す', '変更を残して閉じる', '置くのをやめました', '開く前に戻しました', '輪ごと', 'つかむ所を選び直す']) assert.ok(en.includes(`"${t}": "`), t);
});
