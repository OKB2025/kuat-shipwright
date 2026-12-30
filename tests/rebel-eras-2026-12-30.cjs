// 2026-12-30 The New Republic by eras (docs/rebel-eras-2026-12-30.md), user「新共和国の中型艦がネピュラだけでは時代的に厳しいのでは？」「時代で分ける」: one faction, whose era says what its automatic fleets are made of, how they fight and what it is called.
const {test} = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), {run} = require('./helpers/trial-page.cjs')(root), J = c => JSON.parse(run(`JSON.stringify(${c})`));
run('voyEnsureExamples();globalThis.keys=(era,sc,n)=>[...new Set(voyObShips(voyAutoOrbat("rebel",sc,R.rng(n),{cap:48,era})).map(x=>x.key.split("#")[0]))];');
const LATER = ['nebula', 'mon_mothma', 'republic_sd', 'mc90'];

test('the Alliance sails without the classes of later, the New Republic with them; both have a full fleet of the same strength', () => {
  for (const sc of ['small', 'standard', 'large']) for (const n of [1, 2, 3]) {
    const a = J(`keys('alliance','${sc}',${n})`), b = J(`keys('newrep','${sc}',${n})`);
    assert.deepEqual(a.filter(k => LATER.includes(k)), [], sc);assert.ok(a.some(k => /^mc75|^mc80/.test(k)));assert.ok(b.some(k => LATER.includes(k)), sc + ' ' + b);
  }
  const s = J(`['alliance','newrep'].map(era=>voyShipsStrength(voyObShips(voyAutoOrbat('rebel','standard',R.rng(3),{cap:48,era}))))`);assert.ok(Math.min(...s) / Math.max(...s) > .8, s.join());
});
test('its flotillas follow: the watch is led by an MC75 in the Alliance, by a Nebula in the New Republic', () => {
  assert.deepEqual(J(`['alliance','newrep'].map(e=>voyFlotillas('rebel',e).find(F=>F.auto&&F.kind==='guard').id)`), ['guard', 'guard2']);
  assert.ok(!J(`voyFlotillas('rebel','alliance').flatMap(F=>Object.keys(F.ships))`).some(k => LATER.includes(k)));
  assert.equal(run(`voyFlotillas('rebel').length`), run(`VOY_FLOTILLAS.rebel.length`));assert.ok(!J(`voyFlotillas('rebel').find(F=>F.id==='guard2')`).auto, 'without an era as before');
});
test('the era chosen on the fleet screen gives the faction its name and a fleet of its own; the fleet kept before stays the New Republic\'s', () => {
  run(`voy.msn=null;voy.orbat={version:1,factions:{rebel:{ctgs:[],next:7}}};voy.setup=voyNewSetup();voySetupFix(voy.setup);`);
  assert.equal(run('R.FACTIONS.rebel.name'), '新共和国');assert.equal(run(`voyOb('rebel').next`), 7);
  run(`voy.setup.era={rebel:'alliance'};voySetupFix(voy.setup);`);assert.equal(run('R.FACTIONS.rebel.name'), '反乱同盟');
  assert.ok(run(`voyObShips(voyOb('rebel')).length`) > 3);assert.deepEqual(J('Object.keys(voy.orbat.factions).sort()'), ['rebel', 'rebel@alliance']);
  assert.equal(run('fleetDocOf("rebel").name'), '当てて離れる');run(`voy.setup.era={};voySetupFix(voy.setup);`);assert.equal(run('R.FACTIONS.rebel.name'), '新共和国');assert.equal(run('fleetDocOf("rebel").reach'), 'best');
});
test('it goes into the scenario and the battle: name and way of fighting; without one everything is as before', () => {
  const w = J(`(()=>{const o=[];for(const era of ['alliance','newrep',null]){const sc=R.normalizeScenario({region:'kuat',seed:3,sides:[{faction:'empire'},{faction:'rebel',era}]}),q=R.createWorld({seed:3,sides:sc.sides.map((s,i)=>({faction:s.faction,era:s.era,ai:!!i,staff:true}))});o.push([sc.sides[1].era||null,sc.sides[0].era||null,q.sides[1].name,R.fleetDoctrineOf(q,1).name]);}return o;})()`);
  assert.deepEqual(w, [['alliance', null, '反乱同盟', '当てて離れる'], ['newrep', null, '新共和国', '艦隊と航空で押す'], [null, null, '新共和国', '当てて離れる']]);
});
test('the eras are buttons under the navies of a side; a press makes the fleet of that era', () => {
  run(`voy.msn=null;voy.orbat={version:1,factions:{}};voy.setup=voyNewSetup();voy.setup.own='empire';voy.setup.foe='rebel';voySetupFix(voy.setup);voyRenderSetup=()=>{};voyDraftSave=()=>{};voyEnsureDesigns=()=>{};`);/* the page is not drawn here and no design prepared */
  assert.equal(run(`voyEraHTML('empire')`), '');const h = run(`voyEraHTML('rebel')`);assert.match(h, /data-vpr="era:rebel:alliance" aria-pressed="false"/);assert.match(h, /data-vpr="era:rebel:newrep" aria-pressed="true"/);
  run(`voy.foeOb={k:'old',ob:null};voySetEra(voy.setup,'rebel','alliance');`);assert.equal(run('voy.setup.era.rebel'), 'alliance');assert.equal(run('R.FACTIONS.rebel.name'), '反乱同盟');assert.equal(run('voy.foeOb'), null);
  run(`voy.setup.era={};voySetupFix(voy.setup);`);
});
