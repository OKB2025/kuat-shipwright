'use strict';
// 2026-12-31 (user 「LAATってシールドあった？」, 「外して測る」; docs/laat-no-shield-2026-12-31.md): the LAAT/i and the LAAT/c carry no shield generator, and a landing craft whose design holds none has no field in the ground battle either.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const root = process.env.KS_TEST_ROOT || path.join(__dirname, '..'), {run} = require('./helpers/trial-page.cjs')(root);
const LAAT = ['laat_i_gunship', 'laat_c_carrier'];
run('voyEnsureExamples()');

test('the designs hold no shield generator, and their shape stays', () => {
  for (const [k, parts] of [[LAAT[0], 171], [LAAT[1], 140]]) for (const f of [`assets/source/examples/${k}.json.gz`, `data/examples/${k}/design.json.gz`]) {
    const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, f)))), ids = new Set(d.parts.map(p => p.id));
    assert.equal(d.parts.filter(p => p.k === 'shield').length, 0, f); assert.equal(d.parts.length, parts, f);
    for (const g of d.groups) for (const id of g.parts) assert.ok(ids.has(id), `${f}: the group names a part that is gone (${id})`);
  }
});

test('their figures have none: on the shelf and in the ships that carry them', () => {
  for (const k of LAAT) { const q = JSON.parse(run(`JSON.stringify((()=>{const c=R.CRAFT[Object.keys(R.CRAFT).find(k=>R.CRAFT[k].example===${JSON.stringify(k)})],p=R.craftPowerOf(c);return {shield:c.shield,buffer:p.shieldBuffer,D:p.D,mass:c.mass};})())`)); assert.equal(q.shield, false, k); assert.equal(q.buffer, 0, k); assert.equal(q.D, 0, k); assert.ok(q.mass > 1000, k); }
  for (const s of ['acclamator', 'proclamator', 'provocator', 'venator']) {
    const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, `data/examples/${s}/design.json.gz`)))), rows = (d.plannedAir || []).filter(r => LAAT.includes(r.design?.ref));
    assert.ok(rows.length, s); for (const r of rows) assert.equal(r.design.craft.shield, false, `${s}: ${r.design.ref}`);
  }
});

test('coming down, only a craft with a generator has a field', () => {
  const q = JSON.parse(run(`JSON.stringify(Object.fromEntries(Object.keys(R.CRAFT).filter(k=>C.craftLift(k)).map(k=>[R.CRAFT[k].example||k,Ground.fieldOf(k,R.CRAFT[k].dims).max])))`));
  for (const k of LAAT) assert.equal(q[k], 0, k);
  // Of a type that has only a table's figures (their designs hold a generator each), by its mass, as before.
  for (const k of ['chi', 'c9979', 'theta_barge', 'sentinel_lander', 'lambda_shuttle', 'gamma_transport', 'kappa_shuttle', 'zeta_carryall', 'u_wing']) assert.ok(q[k] > 0, `${k}: ${q[k]}`);
});

test('a hull takes as many hits as in the fleet battle: hundreds of a vehicle\'s laser, a few of a heavy gun', () => {
  // docs/craft-hull-hits-2026-12-31.md: what Core.combatResolve does to the designs, the field down.
  const rows = JSON.parse(run(`JSON.stringify(['laat_i_gunship','laat_c_carrier','tie_ln_remodel'].map(ex=>{const key=Object.keys(R.CRAFT).find(k=>R.CRAFT[k].example===ex),p=R.craftPowerOf(R.CRAFT[key]);return [1e-7,1e-6,1e-5,3e-3].map(E=>{const ns=[];for(let k=0;k<5;k++){let sd=k*7919+1,end=0,n=0;const rand=()=>(sd=(sd*16807)%2147483647)/2147483647,u=C.fleetUnit('t',key,{...p,craftShield:true},0),ctx={rand,time:0,damage:1,ev(){},sunk(){end=1;},out(){end=1;},hit(){}};u.shield=0;u.pos=[0,0,0];u.yaw=0;for(;n<1500&&!end;n++){const o=C.combatIncoming();C.combatAdd(o,u,[(rand()-.5)*2e3,-800,(rand()-.5)*2e3],{sf:E,hull:E,shot:E},null,'x');C.combatResolve(ctx,u,o,.25,C.fleetSystems(u));ctx.time+=.25;}ns.push(n);}return [E,ns.sort((a,b)=>a-b)[2],C.craftHullHits(E)];});}))`));
  for (const row of rows) for (const [E, there, here] of row) assert.ok(here > there * .5 && here < there * 2, `${E}: ${here} for ${there}`);
  const all = JSON.parse(run(`JSON.stringify([1e-10,1e-9,2e-9,1e-8,1e-6,1e-4,1e-2,1].map(C.craftHullHits))`));
  for (let i = 1; i < all.length; i++) assert.ok(all[i] <= all[i - 1] && all[i] >= 1, all.join());
});
