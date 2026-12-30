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

test('one that has no field falls to the third hit, one with a field stands a hail of small ones', () => {
  const [none, theta] = JSON.parse(run(`JSON.stringify([{s:0,max:0},{s:.16,max:.16}].map(f=>C.craftFieldHits(f,1e-9)))`));
  assert.equal(none, 3); assert.ok(theta > 1e6, String(theta));
});
