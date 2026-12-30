// The campaign's records on one page and its base, made again: docs/campaign-screens-2026-12-30.md
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), {run} = require('./helpers/trial-page.cjs')(root), J = s => JSON.parse(run(`JSON.stringify(${s})`)), read = f => fs.readFileSync(path.join(root, f), 'utf8');
run(`globalThis.kept = {}; LS.get = k => kept[k] ?? null; LS.set = (k, v) => { kept[k] = v; return true; }; renderTitle = () => {}; showTitle = () => {}; globalThis.opened = []; campOpen = (slot, st, stage) => opened.push([slot, stage]);`);
const at = (slot, stages, saved = 0) => run(`{const s = R.campaignNew(5); for (const k of ${JSON.stringify(stages)}) R.campaignAdvance(s, k); const all = campRaw(); all[${slot}] = {...s, saved: ${saved || 1}}; campWrite(all); 1}`), page = () => run('campPanelHTML()'), ALL = J('R.CAMPAIGN_STAGES.slice(0, 12)');

test('three cards: the latest record alone is lit, each says how far it is and has a picture', () => {
 run('delete kept[CAMP_KEY]; camp.page = "list"; camp.more = null; camp.sure = null; 1'); let h = page(); assert.equal((h.match(/class="cp-card empty"/g) || []).length, 3); assert.equal((h.match(/fm-b pr/g) || []).length, 1, 'one main button with no record at all');
 at(0, ['assign'], 100); at(2, ['assign', 'helm', 'mock'], 200); h = page(); assert.equal((h.match(/class="cp-card on"/g) || []).length, 1); assert.match(h, /data-camp="load:2"/); assert.equal((h.match(/fm-b pr/g) || []).length, 1); assert.match(h, /fm-b pr" data-camp="load:2"/); assert.match(h, /4 \/ 12/); assert.match(h, /2 \/ 12/);
 for (const m of h.matchAll(/src="(data\/loading\/[^"]+)"/g)) assert.ok(fs.existsSync(path.join(root, m[1])), m[1]);
});
test('every stage has a picture that is there', () => { for (const [n] of Object.values(J('CAMP_PICS'))) assert.ok(fs.existsSync(path.join(root, `data/loading/${n}.webp`)), n); assert.deepEqual(J('R.CAMPAIGN_STAGES.filter(k => !CAMP_PICS[k])'), []); });
test('what is done now and then waits behind …: a duty again, the record over again, erased, each of the last two on a second press', () => {
 assert.doesNotMatch(page(), /data-camp="del:/); run(`campTitleAct('more:2')`); const h = page(); assert.match(h, /data-camp="del:2"/); assert.match(h, /data-camp="play:2:assign"/); assert.match(h, /data-camp="start:2"/);
 run(`campTitleAct('del:2')`); assert.ok(J('!!campSlots()[2]')); run(`campTitleAct('del:2')`); assert.equal(J('!!campSlots()[2]'), false); assert.equal(run('camp.more'), null); run(`campTitleAct('more:0')`); run(`campTitleAct('more:0')`); assert.equal(run('camp.more'), null);
});
test('the base: the next duty over its picture, one start button, four things beside it; back goes one step at a time', () => {
 at(1, ['assign', 'helm', 'mock', 'dock'], 300); run(`campTitleAct('load:1')`); assert.equal(run('camp.page'), 'hub'); const h = page(); assert.equal((h.match(/data-camp="go"/g) || []).length, 1); assert.deepEqual([...h.matchAll(/class="cp-tile" data-camp="tab:(\w+)"/g)].map(m => m[1]), ['fleet', 'project', 'map', 'done']); assert.match(h, /data-camp="tab:project" disabled/); assert.match(h, /5 \/ 12/);
 run(`campTitleAct('tab:fleet')`); assert.equal(run('camp.tab'), 'fleet'); assert.equal((page().match(/<i class="pic">/g) || []).length, 4); run('titleState.panel = "campaign"; titleState.from = null; titleBack()'); assert.equal(run('camp.tab'), 'main'); assert.equal(run('camp.page'), 'hub'); run('titleBack()'); assert.equal(run('camp.page'), 'list'); run('titleBack()'); assert.equal(run('titleState.panel'), null); assert.equal(run('titleState.mode'), 'top');
});
test('with the twelve done a duty is chosen, not begun', () => {
 at(1, ALL, 400); run(`campHub(1)`); const h = page(); assert.doesNotMatch(h, /data-camp="go"/); assert.match(h, /data-camp="tab:done">任務を選ぶ/); run(`campTitleAct('tab:done')`); assert.deepEqual([...page().matchAll(/data-camp="play:1:(\w+)"/g)].map(m => m[1]).sort(), ['capture', 'ground', 'mock', 'patrol']);
});
test('the campaign opens from the first screen in one press, with no list between', () => { const h = read('index.html'); assert.match(h, /data-title-mode="campaign"/); assert.doesNotMatch(h, /data-tgroup="campaign"/); assert.doesNotMatch(h, /\.camp-(tabs|plan|again)/); });
test('every word has its English', () => {
 const c = vm.createContext({console, navigator: {language: 'en'}, localStorage: {getItem() { return null; }}}), jp = /[぀-ヿ㐀-鿿]/, miss = new Set(); for (const f of ['js/lang-en.js', 'js/i18n.js']) vm.runInContext(read(f), c);
 const look = h => { h = h.replace(/[\d.,]+[億万] cr/g, '1 cr').replace(/<(svg|option|canvas)\b[\s\S]*?<\/\1>/g, ''); for (const q of [...h.split(/<[^>]*>/), ...[...h.matchAll(/(?:title|aria-label)="([^"]*)"/g)].map(m => m[1])]) { const s = q.trim(); if (jp.test(s) && jp.test(c.KSI18n.t(s))) miss.add(s + ' => ' + c.KSI18n.t(s)); } };
 for (const n of [0, 1, 4, 5, 6, 9, 10, 12]) { at(1, ALL.slice(0, n), 500); run(`camp.page = 'list'; camp.more = 1`); look(page()); run('campHub(1)'); for (const t of ['main', 'fleet', 'done', 'project']) { run(`camp.tab = '${t}'`); look(page()); } }
 run(`kept[CAMP_KEY] = '{"slots":[{"format":"x"}]}'; camp.page = 'list'`); look(page()); assert.deepEqual([...miss], []);
});
