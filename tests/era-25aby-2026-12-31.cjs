// 2026-12-31 The third era of the New Republic, 25 ABY and after (docs/era-25aby-2026-12-31.md), user「25ABY以後とかを作った方がいいかも」「時代で」.
const {test} = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), {run} = require('./helpers/trial-page.cjs')(root), J = c => JSON.parse(run(`JSON.stringify(${c})`));
run('voyEnsureExamples();globalThis.keys=(era,sc,n)=>[...new Set(voyObShips(voyAutoOrbat("rebel",sc,R.rng(n),{cap:48,era})).map(x=>x.key.split("#")[0]))];');
const GONE = ['starhawk'/* user「スターホーク級は新共和国初期のみで」 */, 'mc75', 'mc75a', 'mc75b', 'mc75c', 'mc75d', 'mc80home', 'hammerhead', 'mc30c'];

test('its automatic fleets sail without the ships of the war, at the strength of the New Republic\'s', () => {
  for (const sc of ['small', 'standard', 'large', 'decisive']) for (const n of [1, 2, 3]) { const k = J(`keys('aby25','${sc}',${n})`);assert.deepEqual(k.filter(x => GONE.includes(x)), [], sc);assert.ok(k.includes('nebula') || k.includes('mc90'), sc + ' ' + k); }
  for (const sc of ['small', 'standard', 'large']) { const s = J(`['newrep','aby25'].map(era=>voyShipsStrength(voyObShips(voyAutoOrbat('rebel','${sc}',R.rng(3),{cap:48,era}))))`);assert.ok(Math.min(...s) / Math.max(...s) > .75, sc + ' ' + s.join()); }
});
test('its flotillas have none of them either, and one for each work that お任せ編成 asks for', () => {
  const l = J(`voyFlotillas('rebel','aby25')`);assert.ok(l.length >= 3);assert.ok(!l.flatMap(F => Object.keys(F.ships)).some(k => GONE.includes(k)));for (const k of ['guard', 'patrol', 'convoy']) assert.ok(l.find(F => F.kind === k).auto, k);
  assert.deepEqual(J(`voyFlotillas('rebel','newrep').filter(F=>F.auto).map(F=>F.id)`), ['guard2', 'guard', 'patrol', 'convoy'], 'the New Republic\'s stay as they were');
});
test('chosen on the fleet screen it has its own fleet, name and way of fighting, and goes into the scenario', () => {
  run(`voy.msn=null;voy.orbat={version:1,factions:{}};voy.setup=voyNewSetup();voy.setup.era={rebel:'aby25'};voySetupFix(voy.setup);`);assert.equal(run('R.FACTIONS.rebel.name'), '新共和国');assert.ok(run(`voyObShips(voyOb('rebel')).length`) > 3);assert.deepEqual(J('Object.keys(voy.orbat.factions)'), ['rebel@aby25']);
  assert.equal(run('fleetDocOf("rebel").name'), '艦隊と航空で押す');assert.deepEqual(J(`(()=>{const sc=R.normalizeScenario({region:'kuat',seed:3,sides:[{faction:'empire'},{faction:'rebel',era:'aby25'}]});return [sc.sides[1].era,R.FACTION_ERAS.rebel.aby25?.label];})()`), ['aby25', '25 ABY以後']);
});
test('the Starhawk is of the early New Republic alone: in its largest automatic fleets, in no other era', () => {
  assert.ok(J(`keys('newrep','decisive',1)`).includes('starhawk'));for (const e of ['alliance', 'aby25']) { assert.ok(J(`VOY_ERA_FLEET.rebel.${e}.out`).includes('starhawk'));for (const sc of ['small', 'standard', 'large', 'decisive']) assert.ok(!J(`keys('${e}','${sc}',2)`).includes('starhawk'), e + sc); }
});
