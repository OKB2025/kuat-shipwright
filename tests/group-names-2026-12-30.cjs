// 2026-12-30 What groups are called, and the flotillas (docs/group-names-2026-12-30.md), user「全て○○任務群という形ではなく、哨戒部隊として纏まってるものは哨戒群とか警備艦隊とかむしろ逆に纏まった小艦隊が居てもいい」
const {test} = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), {run} = require('./helpers/trial-page.cjs')(root), J = c => JSON.parse(run(`JSON.stringify(${c})`));
run('voyEnsureExamples();globalThis.tgsOf=ob=>ob.ctgs.flatMap(c=>c.tgs);globalThis.keysOf=t=>t.ships.map(x=>x.key.split("#")[0]).sort().join();globalThis.auto=(f,sc,o={})=>voyAutoOrbat(f,sc,R.rng(3),{cap:48,...o});');

test('a group is named by what it does, with a number of its own; the short mark on the maps says so too', () => {
  for (const f of ['empire', 'republic', 'cis', 'rebel']) for (const sc of ['small', 'standard', 'large']) {
    const l = J(`tgsOf(auto('${f}','${sc}')).map(t=>({n:t.name,role:t.role,fl:t.flotilla||null,s:voyTgShort(t.name),want:R.groupTitle(t)}))`);
    for (const t of l) { assert.ok(t.n.endsWith(t.want), t.n);assert.match(t.s, /^[A-Z]+-\d+$/);assert.equal(t.fl ? /小艦隊$/.test(t.n) : t.role === 'line' ? /^第\d+任務群$/.test(t.n) : !/任務群$/.test(t.n), true, t.n); }
    assert.equal(new Set(l.map(t => t.n.match(/\d+/)[0])).size, l.length, 'one number to a group');
  }
  assert.deepEqual(J(`['第1合同任務群','第1警備艦隊','第11任務群','第12哨戒群','第13警備小艦隊','赤い中隊'].map(voyTgShort)`), ['CTF-1', 'GF-1', 'TF-11', 'PTL-12', 'GFL-13', '赤い中隊']);
});
test('when the job changes, a name the game gave follows it and one the player gave stays', () => {
  assert.equal(run(`R.renameGroup({name:'第12護衛群',role:'recon'}).name`), '第12哨戒群');
  assert.equal(run(`R.renameGroup({name:'第12護衛群',customName:true,role:'recon'}).name`), '第12護衛群');
  assert.equal(run(`R.renameGroup({name:'第三の矢',role:'recon'}).name`), '第三の矢');
  run(`globalThis.ob=auto('empire','large');globalThis.mine=tgsOf(ob).find(t=>R.tgMade(t)&&t.role==='line');mine.name='第9護衛群';mine.customName=true;`);
  run(`voyRegroup(ob,'defend','empire',{})`);assert.ok(J(`tgsOf(ob).map(t=>t.name)`).includes('第9護衛群'));
  assert.ok(J(`ob.ctgs.map(c=>c.name)`).every(n => /^第\d+警備艦隊$/.test(n)), 'the fleet that defends a system');
  run(`voyRegroup(ob,'attack','empire',{all:true})`);assert.ok(J(`ob.ctgs.map(c=>c.name)`).every(n => /^第\d+合同任務群$/.test(n)));
});
test('the flotillas: made of the ships settled with the user, whole, and the same whatever the mission', () => {
  const T = J('VOY_FLOTILLAS'), pool = J('voyPool().map(d=>d.key)');for (const [f, l] of Object.entries(T)) for (const F of l) { const n = Object.values(F.ships).reduce((a, b) => a + b, 0);assert.ok(n >= 2 && n <= 8 && Object.keys(F.ships).length > 1, F.id);for (const k of Object.keys(F.ships)) assert.ok(pool.includes(k), k); }
  let seen = 0;for (const f of Object.keys(T)) for (const sc of ['small', 'standard', 'large']) {
    run(`globalThis.ob=auto('${f}','${sc}');globalThis.F=()=>tgsOf(ob).filter(t=>t.flotilla).map(t=>[t.id,t.flotilla,keysOf(t)]);`);const a = J('F()');assert.ok(a.length <= {small: 0, standard: 1, large: 2}[sc]);seen += a.length;
    for (const [, kind, keys] of a) assert.ok(T[f].some(F => (F.auto || F.first)/* 2026-12-30 the one of the era */ && F.kind === kind && Object.entries(F.ships).flatMap(([k, n]) => Array(n).fill(k)).sort().join() === keys), keys);
    run(`voyRegroup(ob,'defend','${f}',{all:true})`);assert.deepEqual(J('F()'), a);assert.ok(J('ob.ctgs.map(c=>c.tgs.length)').every(n => n <= 4));
  }
  assert.ok(seen >= 5);
});
test('it is kept with the fleet, and a fleet with a patrol flotilla makes no other group of its light ships to scout', () => {
  run(`globalThis.ob=auto('empire','standard');globalThis.q=R.normalizeFleet(JSON.parse(JSON.stringify(ob)));`);assert.deepEqual(J('tgsOf(q).map(t=>t.flotilla||null)'), J('tgsOf(ob).map(t=>t.flotilla||null)'));
  assert.equal(J(`tgsOf(ob).filter(t=>t.role==='recon')`).length, 1);
});
