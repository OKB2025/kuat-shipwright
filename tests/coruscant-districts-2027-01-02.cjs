'use strict';
const {test, beforeEach} = require('node:test'), assert = require('node:assert/strict');
const {run} = require('./helpers/trial-page.cjs')();
const {World, Gfx: G} = run('({World,Gfx})');
const frame = World.frameOf(World.sheets()[8], 6120000), C = G.CITY.cell;
const square = (i, j = 63) => G.citySquare(Math.floor(frame.u / C) + i, Math.floor(frame.v / C) + j);
const light = (f, q) => G.coruscantDistrict(World.dirAt(f, (q.i + .5) * C, (q.j + .5) * C), f.R);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, a + ' vs ' + b);
const meshTop = V => V.reduce((h, x, i) => i % 8 === 1 ? Math.max(x, h) : h, -Infinity);
beforeEach(() => { G.cityWorld(0); G.coruscantUse(frame); });

test('the dark orbital district is a lower, inhabited city beside the bright high rises', () => {
  const old = square(-27), high = square(-18);
  assert.ok(light(frame, old) < .25 && light(frame, high) > .75);
  for (let i = -27; i <= -18; i++) {
    const q = square(i);
    near(q.core, light(frame, q));
    assert.ok(q.level > 0 && q.towers.length);
    assert.ok(q.towers.every(t => t.h > q.level && t.h < G.CITY.top));
  }
  assert.ok(old.tier < high.tier && old.level + 100 < high.level);
  const peak = q => Math.max(...q.towers.map(t => t.h));
  assert.ok(peak(old) < peak(high));
});

test('changing charts invalidates the district and returning rebuilds the same skyline', () => {
  const first = square(-18);
  const other = World.frameOf(World.sheets()[9], frame.R);
  G.coruscantUse(other);
  const changed = square(-18);
  near(changed.core, light(other, changed));
  assert.notEqual(changed.core, first.core);
  G.coruscantUse(null);
  assert.equal(square(-18).tier, undefined, 'the generic city has no Coruscant district');
  G.coruscantUse(frame);
  const again = square(-18);
  assert.equal(again.plan, first.plan);
  assert.equal(again.level, first.level);
  assert.deepEqual(again.towers, first.towers);
});

// A vertical shot and a round body just touching down must find the same roof.
function checkRoof(u, v, h, ruins) {
  near(G.cityRoof(u, v, null, ruins), h);
  const t = G.cityStruck([u, v, G.CITY.top], [u, v, 0], null, ruins);
  assert.ok(t > 0 && t < 1);
  near((1 - t) * G.CITY.top, h);
  assert.equal(G.cityPush(u, v, .1, h + .1, null, ruins), null);
  assert.ok(G.cityPush(u, v, .1, h - .1, null, ruins)?.[2] >= .1);
}

test('terraces and rooftops support landings and stop shots, leaving the avenues and clear fields open', () => {
  for (const q of [square(-27), square(-18)]) {
    const lots = G.cityPlan(q.plan), deck = lots.findIndex(l => l.deck);
    assert.ok(deck >= 0);
    for (const fine of [false, true])
      near(meshTop(G.cityMesh(100 + q.plan, fine, id => id === deck)) * q.rise, q.level);
    const roof = G.cityThings(q).find(t => !t.tower && t.id !== deck && G.cityRoof(t.u, t.v) === t.all);
    assert.ok(roof && roof.all > q.level);
    const {u, v} = roof, ruins = G.cityRuins();
    near(meshTop(G.cityMesh(100 + q.plan, true, id => id === roof.id)) * q.rise, roof.all);
    checkRoof(u, v, roof.all, ruins);
    G.cityCut(ruins, roof, 0);
    checkRoof(u, v, q.level, ruins);
    near(G.cityRoof(u, v), roof.all);
    const clear = {u, v, r: C};
    assert.equal(G.cityRoof(u, v, clear), 0);
    assert.equal(G.cityStruck([u, v, G.CITY.top], [u, v, 0], clear), null);
    assert.equal(G.cityPush(q.i * C, (q.j + .5) * C, 10, 1), null);
  }
});

test('all six district towers have near and distant meshes and solid crowns', () => {
  const towers = new Map();
  for (let i = -30; i <= -15; i++) for (let j = 60; j <= 66; j++) {
    for (const t of G.cityThings(square(i, j))) if (t.tower) towers.set(t.tower.kind, t);
  }
  for (let k = 40; k <= 45; k++) {
    const T = towers.get(k);
    assert.ok(T, 'tower kind ' + k);
    const coarse = G.cityMesh(k, false), fine = G.cityMesh(k, true);
    assert.ok(fine.length > coarse.length && coarse.length > 0);
    for (const V of [coarse, fine]) {
      assert.equal(V.length % 24, 0, 'complete triangles');
      assert.ok(V.every(Number.isFinite));
      assert.ok(Math.abs(meshTop(V) - 1) < .05, 'crown of kind ' + k);
    }
    const alone = G.cityRuins();
    for (const other of G.cityThings(T.q)) if (other !== T) G.cityCut(alone, other, 0);
    const crown = G.citySolids(T.q, alone).find(s => Math.abs(s.top - T.all) < 1e-4);
    assert.ok(crown, 'solid crown of kind ' + k);
    // The twin spires and the cargo lifts have their highest points off centre.
    const c = Math.cos(T.tower.a), s = Math.sin(T.tower.a);
    assert.ok(fine.some((x, i) => {
      if (i % 8 || fine[i + 1] < .98) return false;
      const dx = x * T.w, dz = fine[i + 2] * T.d;
      return Math.hypot(T.u + c * dx + s * dz - crown.u, T.v + c * dz - s * dx - crown.v) < .06 * T.w;
    }), 'visible crown at the collision point of kind ' + k);
    checkRoof(crown.u, crown.v, T.all, alone);
  }
});

test('the three approaches clear small and large hulls and stay registered when climbing to orbit', () => {
  const trial = run('trial');
  run('view={city:{},gl:{},pland:{},setFigures(){},drawLand(){}}');
  for (const len of [12,1600,8200]) for (const start of ['corUpper','corOld','corNight']) {
    Object.assign(trial,{sysKey:'coruscant',start,p:{len,width:.55*len,height:.22*len},low:true,ground:false,
      chart:null,rts:null,field:null,ruins:null,asset:null,battlePlan:null});
    run('Object.assign(trial,trialInitialPose(trialSys()))');
    const q = run('trialChart()'), R = q.metro.R, alt = Math.hypot(...trial.P)-R;
    const [u,v] = [q.u,q.v], dir = World.dirAt(q.metro,u,v);
    const light = G.coruscantDistrict(dir,R);
    if (start==='corOld') assert.ok(light<.15);
    if (start==='corUpper') assert.ok(light>.85);
    const sun=run('trialSys().sun');
    assert.equal(dir.reduce((s,x,i)=>s+x*sun[i],0)<0, start==='corNight');
    for (let i=-6;i<=6;i++) for (let j=-3;j<=3;j++)
      assert.ok(G.cityRoof(u+i*len/12,v+j*len/10)<alt-trial.p.height/2-5);
    const towers=G.citySquare(Math.floor(u/C),Math.floor(v/C)).towers;
    trial.P=dir.map(x=>x*(R+160000));
    run('trialChart()');
    trial.P=dir.map(x=>x*(R+alt));
    trial.chart=null;
    const again=run('trialChart()');
    near(again.u,u); near(again.v,v);
    assert.deepEqual(G.citySquare(Math.floor(u/C),Math.floor(v/C)).towers,towers);
  }
  trial.sysKey='denon';
  assert.equal(run('trialStarts().some(o=>o.metro)'),false);
  assert.equal(run('trialChart().metro'),undefined);
  assert.equal(G.citySquare(0,0).tier,undefined);
});

test('a turned globe keeps the district fixed at its ground battle location', () => {
  const trial=run('trial'), site=World.dirAt(frame,frame.u-27*C,frame.v+63*C);
  Object.assign(trial,{sysKey:'coruscant',rts:{sys:1,w:{over:{1:site}}},chart:null,P:[0,frame.R+900,0]});
  const q=run('trialChart()'),dir=World.dirAt(q.metro,q.u,q.v);
  for(let i=0;i<3;i++) near(dir[i],site[i]);
  assert.ok(G.coruscantDistrict(dir,frame.R)<.15);
  trial.rts=null;
  trial.sysKey='gs';
  run('SYSTEMS.gs={...SYSTEMS.coruscant,key:"gs"}').metroNormal=site;
  const w=run('trialMetroGround()');
  near(G.coruscantDistrict(w.n,w.R),G.coruscantDistrict(site,w.R));
  for(let i=0;i<3;i++) near(w.n[i],site[i]);
});

const tunnelV = frame.v + 60.5 * C;
test('the low road crosses the open trenches and the covered city without a solid seam', () => {
  const from = frame.u - 26.5 * C, to = frame.u - 5.5 * C;
  for (const v of [tunnelV - 100, tunnelV, tunnelV + 100]) {
    assert.equal(G.cityLine([from, v, 72], [to, v, 72]), null);
    assert.equal(G.cityLine([to, v, 72], [from, v, 72]), null);
  }
  const cross = frame.u - 18 * C;
  assert.equal(G.cityLine([cross, tunnelV, 72], [cross, tunnelV, G.CITY.top]), null, 'open cross avenue');
  for (const i of [-27, -22, -21, -18, -7, -6]) {
    const q = square(i, 60), u = (q.i + .5) * C, v = tunnelV;
    assert.ok(q.tunnel);
    assert.equal(!!q.covered, q.tier >= 2);
    const plan = G.cityPlan(q.plan);
    assert.ok(plan.some(l => l.bore === 'road'));
    assert.equal(plan.some(l => l.bore === 'lid'), !!q.covered);
    const a = [u, v, 72], down = G.cityStruck(a, [u, v, 0]), up = G.cityStruck(a, [u, v, G.CITY.top]);
    assert.ok(down > 0 && down < 1);
    near(72 * (1 - down), 4 * q.rise);
    if (!q.covered) {
      assert.equal(up, null);
      continue;
    }
    assert.ok(up > 0 && up < 1);
    near(72 + up * (G.CITY.top - 72), 144 * q.rise);
    for (const side of [-1, 1]) {
      const t = G.cityLine(a, [u, v + side * 200, 72]);
      near(t * 200, 110);
    }
  }
});

function tunnelTrial(design) {
  const {trial, Rts} = run('({trial,Rts})'), p = Rts.CRAFT[Rts.exampleCraftKeys[design]].powerProfile;
  assert.ok(p.len && p.height && p.width);
  run('view={city:{},gl:{},pland:{},setFigures(){},drawLand(){}}');
  Object.assign(trial, {sysKey:'coruscant', start:'corTunnel', p, low:true, ground:false, craft:true,
    chart:null, rts:null, field:null, ruins:null, asset:null, battlePlan:null, cityThru:null, warn:''});
  assert.equal(run('trialStartOpt().k'), 'corTunnel');
  run('Object.assign(trial,trialInitialPose(trialSys()))');
  return trial;
}

test('from the approach a TIE and an X-wing can cross the covered stretch and emerge in the next trench', () => {
  for (const design of ['tie_ln_remodel', 'x_wing_remodel']) {
    const trial = tunnelTrial(design), start = run('trialChart()');
    const {u, v} = start, h = Math.hypot(...trial.P) - frame.R;
    near(v, tunnelV);
    near(h, 72);
    assert.ok(!G.citySquare(Math.floor(u / C), Math.floor(v / C)).covered);
    assert.ok(run('tv.dot(trialCol(trial.R,0),trial.chart.a)') > .99);
    // Follow the map at constant altitude, checking the actual hull at and between cell edges.
    const hold = run('trialCityHold'), over = run('trialOver');
    let inside = false, out = false;
    trial.V = trial.R.slice(0, 3).map(x => x * 180);
    for (let x = Math.ceil(u / 64) * 64; x <= frame.u - 5.5 * C; x += 64) {
      const q = G.citySquare(Math.floor(x / C), Math.floor(v / C));
      trial.P = World.dirAt(frame, x, tunnelV).map(n => n * (frame.R + h));
      const before = [...trial.P];
      hold();
      assert.deepEqual([...trial.P], before, design + ' at ' + x);
      assert.equal(trial.warn, '');
      if (q.covered) inside = true;
      else if (inside) out = true;
      if (x % C === C / 2) near(over(trial.P), h - 4 * q.rise);
    }
    assert.ok(inside && out);
  }
});

test('a TIE touching either wall or the underside of the lid is held inside the passage', () => {
  const trial = tunnelTrial('tie_ln_remodel'), q = square(-18, 60);
  const u = (q.i + .5) * C, lid = 144 * q.rise;
  function touch(z, h, axis, speed) {
    trial.P = World.dirAt(frame, u, tunnelV + z).map(n => n * (frame.R + h));
    const chart = run('trialChart()');
    trial.R = run('trialFrame(trial.chart.a,tv.norm(trial.P))');
    const normal = axis === 'wall' ? chart.b : run('tv.norm(trial.P)');
    trial.V = normal.map(n => n * speed);
    run('trialCityHold()');
    near(normal.reduce((dot, n, i) => dot + n * trial.V[i], 0), 0);
    return run('trialCityAt(trial.P)');
  }
  for (const side of [-1, 1]) {
    const [, v, h] = touch(109 * side, 72, 'wall', side);
    assert.ok((v - tunnelV) * side < 109 && (v - tunnelV) * side > 100);
    near(h, 72);
  }
  const [, v, h] = touch(0, lid - trial.p.height / 2 + .25, 'ceiling', 1);
  near(v, tunnelV);
  assert.ok(h + trial.p.height / 2 <= lid && h > lid - trial.p.height);
  near(run('trialOver(trial.P)'), h - 4 * q.rise);
});

test('the tunnel approach is unavailable to a hull too wide or too tall for the passage', () => {
  const trial = tunnelTrial('tie_ln_remodel');
  for (const [width, height] of [[240, 20], [30, 160]]) {
    trial.p = {len: 120, width, height};
    assert.notEqual(run('trialStartOpt().k'), 'corTunnel');
  }
});

function federalSite(name) {
  const w = World.frameOf(World.sheets()[G.FEDERAL.sheet], frame.R);
  G.coruscantUse(w);
  const [x, z] = G.FEDERAL[name], i = w.u / C + x, j = w.v / C + z;
  const q = G.citySquare(i, j), t = q.towers[0];
  const c = Math.cos(t.a), s = Math.sin(t.a);
  const at = (a, b) => [t.u + c * a * t.w + s * b * t.d, t.v + c * b * t.d - s * a * t.w];
  return {i, j, q, t, at};
}

test('each Federal District landmark occupies one shared site across nine cells of the map', () => {
  assert.equal(G.FEDERAL.sheet, 134);
  for (const [name, coords, plan, kind, width, height] of [
    ['senate', [33, 66], 98, 46, 2080, 990], ['temple', [49, 64], 99, 47, 1500, 1550]
  ]) {
    assert.deepEqual([...G.FEDERAL[name]], coords);
    const {i, j, q, t} = federalSite(name);
    assert.deepEqual([q.i, q.j, q.plan, t.kind], [i, j, plan, kind]);
    assert.deepEqual([t.u, t.v, t.w, t.d, t.h], [(i + .5) * C, (j + .5) * C, width, width, height]);
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++)
      assert.equal(G.citySquare(i + x, j + z), q);
    const plaza = G.cityMesh(100 + q.plan, true);
    assert.ok(plaza.length && plaza.every(Number.isFinite));
    const gallery = G.cityThings(q).find(o => !o.tower &&
      Math.abs(o.u - t.u) > C && Math.abs(o.v - t.v) > C && G.cityRoof(o.u, o.v) === o.all);
    assert.ok(gallery, 'the surrounding galleries reach the far corners of the site');
    checkRoof(gallery.u, gallery.v, gallery.all);
    assert.notEqual(G.citySquare(i + 2, j), q);
    G.coruscantUse(null);
    assert.notEqual(G.citySquare(i, j).plan, plan, 'no landmark on the generic city grid');
  }
});

test('both levels of detail retain the Senate aerials and all five solid spires of the Jedi Temple', () => {
  for (const name of ['senate', 'temple']) {
    const {t, at} = federalSite(name), temple = name === 'temple';
    const coarse = G.cityMesh(t.kind, false), fine = G.cityMesh(t.kind, true);
    assert.ok(fine.length > coarse.length && coarse.length > 0);
    for (const V of [coarse, fine]) {
      assert.equal(V.length % 24, 0);
      assert.ok(V.every(Number.isFinite));
      near(meshTop(V), 1);
      // Group the visible tips by quadrant, with the tall central spire in its own group.
      const tips = new Map(), side = x => Math.abs(x) < .1 ? 0 : Math.sign(x);
      for (let i = 0; i < V.length; i += 8) {
        const x = V[i], h = V[i + 1], z = V[i + 2];
        if (h < (temple ? .8 : .95)) continue;
        const key = [side(x), side(z)].join();
        if (!tips.has(key) || h > tips.get(key).h) tips.set(key, {x, z, h});
      }
      assert.deepEqual([...tips.keys()].sort(), temple
        ? ['-1,-1', '-1,1', '0,0', '1,-1', '1,1'] : ['-1,-1', '-1,1']);
      for (const [key, {x, z, h}] of tips) {
        if (temple && key !== '0,0') assert.ok(h < tips.get('0,0').h);
        checkRoof(...at(x, z), h * t.h);
      }
    }
    if (temple) {
      assert.equal(G.cityLine([...at(-.25, .09), 1100], [...at(.25, .09), 1100]), null, 'air between the spires');
    } else {
      assert.ok(G.cityRoof(t.u, t.v) > .9 * t.h && G.cityRoof(t.u, t.v) < t.h, 'dome below the aerials');
      const below = [...at(.4, 0), 300];
      assert.equal(G.cityLine(below, [...at(.47, 0), 300]), null, 'under the overhanging dome');
      const hit = G.cityLine(below, [...at(.4, 0), 700]);
      assert.ok(hit > 0 && hit < 1, 'shot into the underside of the dome');
    }
  }
});

test('the outer cells stop shots and hulls and share damage with the central building', () => {
  for (const name of ['senate', 'temple']) {
    const {i, q, t} = federalSite(name), T = G.cityThings(q).find(o => o.tower === t);
    const y = t.h * (name === 'senate' ? .52 : .15);
    const u = t.u + 600, v = t.v, ruins = G.cityRuins();
    assert.equal(Math.floor(u / C), i + 1);
    for (const other of G.cityThings(q)) if (other !== T) G.cityCut(ruins, other, 0);
    const top = G.cityRoof(u, v, null, ruins);
    assert.ok(top > 0);
    checkRoof(u, v, top, ruins);
    const touches = G.cityTouch(t.u + C / 2, v, 4, y, 5, null, ruins).filter(o => o.T === T);
    assert.equal(touches.length, 1, 'the cell seam does not double the volume hit');
    assert.ok(touches[0].volume > 0);
    assert.equal(G.cityPush(u, v, 1, top - .5, null, ruins, new Set([q.key + '/' + T.id])), null);
    G.cityCut(ruins, T, 0);
    for (const x of [t.u, u]) {
      assert.equal(G.cityRoof(x, v, null, ruins), 0);
      assert.equal(G.cityStruck([x, v, G.CITY.top], [x, v, 0], null, ruins), null);
    }
    near(G.cityRoof(u, v, null, null), top);
  }
});

test('the Federal District and both landmark approaches start clear at three fixed positions', () => {
  const {trial, Rts} = run('({trial,Rts})'), p = Rts.CRAFT[Rts.exampleCraftKeys.x_wing_remodel].powerProfile;
  run('view={city:{},gl:{},pland:{},setFigures(){},drawLand(){}}');
  const seen = new Set();
  for (const start of ['corFederal', 'corSenate', 'corTemple']) {
    Object.assign(trial, {sysKey:'coruscant', start, p, low:true, ground:false, craft:true,
      chart:null, rts:null, field:null, ruins:null, asset:null, battlePlan:null, cityThru:null, warn:''});
    assert.equal(run('trialStartOpt().k'), start);
    const pose = run('trialInitialPose(trialSys())');
    assert.deepEqual(run('trialInitialPose(trialSys())'), pose);
    Object.assign(trial, pose);
    const chart = run('trialChart()');
    assert.equal(chart.metro.id, G.FEDERAL.sheet);
    assert.ok(run('trialOver(trial.P)') > p.height / 2);
    seen.add([chart.u, chart.v].join());
    const targets = start === 'corFederal' ? ['senate', 'temple'] : [start === 'corSenate' ? 'senate' : 'temple'];
    for (const name of targets) {
      const {t} = federalSite(name), x = t.u - chart.u, z = t.v - chart.v;
      assert.ok(Math.hypot(x, z) < G.CITY.reach);
      const [a, b] = run('trialCityWay(trialCol(trial.R,0))');
      const range = Math.hypot(x, z);
      assert.ok((x * a + z * b) / (Math.hypot(a, b) * range) > Math.cos(.48), name + ' in view on ' + start);
      if (start === 'corFederal') {
        assert.ok(name === 'temple' ? range > 18000 : range < 7000);
        const eye = [chart.u, chart.v, Math.hypot(...trial.P) - chart.metro.R];
        assert.equal(G.cityLine(eye, [t.u, t.v, t.h + 5]), null, name + ' skyline');
      } else assert.ok(range < 3500, name + ' approach follows the landmark');
    }
  }
  assert.equal(seen.size, 3);
});

test('a fighter can skim the underside of the Senate rim without being pushed onto its roof', () => {
  const {t, at} = federalSite('senate'), [u, v] = at(.40, 0);
  const r = 2.68, height = 8.82, ceiling = t.h * .46;
  const push = y => G.cityPush(u, v, r, y, null, null, null, height);
  assert.equal(push(ceiling - height - .25), null);
  for (const delta of [.25, 7]) {
    const y = ceiling - height + delta;
    near(push(y)[2], -delta - .01); // one centimetre of clearance
    const contact = G.cityTouch(u, v, r, y, height);
    assert.equal(contact.length, 1);
    assert.equal(contact[0].n[2], -1);
  }
});

test('the Temple precinct and Senate are separated by a populated high-rise district', () => {
  const {i, j, t: senate} = federalSite('senate'), {t: temple} = federalSite('temple');
  const w = World.frameOf(World.sheets()[G.FEDERAL.sheet], frame.R);
  const normal = t => World.dirAt(w, t.u, t.v);
  const a = normal(senate), b = normal(temple);
  const arc = w.R * Math.acos(a.reduce((sum, x, k) => sum + x * b[k], 0));
  assert.ok(arc > 16500 && arc < 16520, 'centre spacing on the planet in metres: ' + arc);
  const old = G.citySquare(i + 4, j - 2);
  assert.ok(!old.federal && old.towers.length && old.towers.every(t => t.kind !== 47));
  const middle = G.citySquare(Math.floor((senate.u + temple.u) / (2 * C)),
    Math.floor((senate.v + temple.v) / (2 * C)));
  assert.ok(middle.level > 200 && middle.towers.some(t => t.h > 700));
  for (const [x, z] of [[2,0], [-2,0], [0,-2], [0,2]]) {
    const q = G.citySquare(Math.floor(temple.u / C) + x, Math.floor(temple.v / C) + z);
    assert.ok(q.level < 20 && q.towers.length && q.towers.every(t => t.h < temple.h / 3));
  }
});

test('automatic landing fields move to the near edge of each separate precinct', () => {
  const {t: senate} = federalSite('senate'), {t: temple} = federalSite('temple');
  for (const [t, sign] of [[senate, 1], [temple, -1]]) {
    const field = {u: t.u + sign * C, v: t.v, r: 500};
    G.civicField(field);
    near((field.u - t.u) * sign, 1.5 * C + field.r + G.CITY.street);
  }
  const wide = {u: (senate.u + temple.u) / 2, v: senate.v, r: 8000};
  G.civicField(wide);
  for (const t of [senate, temple]) assert.ok(Math.abs(wide.u - t.u) >= 1.5 * C + wide.r);
});

test('the ministries leave an air lane and nearby automatic landing strips clear of both plazas', () => {
  const {t:senate} = federalSite('senate'), {t:temple} = federalSite('temple');
  const u = senate.u + 2 * C;
  for (let v = senate.v - 2 * C; v <= senate.v; v += 64) {
    assert.equal(G.cityPush(u, v, 145, 48), null);
    assert.equal(G.cityPush(u + 250, v, 12, 48) !== null, Math.abs(v - Math.round(v/C)*C) > 46);
  }
  for (const t of [senate, temple]) {
    const field = {u:t.u, v:t.v, r:500};
    G.civicField(field);
    for (const b of [senate, temple]) assert.ok(Math.abs(field.u-b.u) >= 1.5*C + field.r);
    near(G.cityRoof(t.u, t.v, field), t===senate ? .927*t.h : t.h);
  }
});

function skyline(u, v, h, {metro = frame, clear = null, ruins = null} = {}) {
  G.coruscantUse(metro);
  const Q = {list: [], plans: [], at: [u, v]};
  G.corScene(Q, {u, v, h, low: 1, high: 1}, {clear, ruins, metro});
  return Q.list;
}

// The four instance attributes go to the GPU as floats, in row order within a 2 × 2 block.
function distantCells(list, u, v) {
  const cells = new Map();
  for (const [k, dx, dz, ...data] of list) if (k === 700) {
    const i = (u + dx) / C - 1, j = (v + dz) / C - 1;
    assert.ok(i % 2 === 0 && j % 2 === 0);
    for (let n = 0; n < 4; n++) {
      const key = [i + n % 2, j + Math.floor(n / 2)].join();
      assert.ok(!cells.has(key), 'duplicate skyline block at ' + key);
      cells.set(key, Math.fround(data[n]));
    }
  }
  return cells;
}
const cellCode = (cells, q) => cells.get([q.i, q.j].join()) ?? 0;

test('distant blocks retain the actual highest tower, deck and district of each cell', () => {
  const u = frame.u - 17.5 * C, v = frame.v + 63.5 * C;
  const list = skyline(u, v, 550), cells = distantCells(list, u, v);
  let count = 0;
  for (const [key, code] of cells) if (code) {
    const [i, j] = key.split(',').map(Number), q = G.citySquare(i, j);
    assert.equal(code % 4096, Math.round(Math.max(...q.towers.map(t => t.h))), 'height at ' + key);
    assert.equal(Math.floor(code / 4096) % 512, Math.round(q.level), 'deck at ' + key);
    assert.equal(Math.floor(code / 2097152), q.tier, 'tier at ' + key);
    count++;
  }
  const groups = list.filter(row => row[0] === 700);
  assert.ok(count > 1000, 'a continuous distant skyline');
  assert.ok(groups.length * 3 <= count, groups.length + ' instances for ' + count + ' city cells');
});

test('the same skyline resolves into individual silhouettes, then full buildings on approach', () => {
  const q = square(-18), x = (q.i + .5) * C, v = (q.j + .5) * C;
  const high = skyline(x, v, 20000), far = skyline(x - 21 * C, v, 550);
  const above = cellCode(distantCells(high, x, v), q);
  assert.ok(above > 0, 'the blocks directly under a high flight stay visible');
  assert.equal(above, cellCode(distantCells(far, x - 21 * C, v), q));
  for (const offset of [7 * C, 0]) {
    const u = x - offset, list = skyline(u, v, 550);
    assert.equal(cellCode(distantCells(list, u, v), q), 0, 'no overlapping grouped geometry');
    const plan = list.find(([k, dx, dz]) => dx === offset && dz === 0 &&
      (offset ? k >= 600 && k <= 647 : k === 200 + q.plan));
    assert.ok(plan, offset ? 'simplified podium' : 'full plan');
    for (const t of q.towers) {
      const key = offset ? 500 + t.kind : (t.kind < 10 ? 10 : 400) + t.kind;
      const rows = list.filter(([k, dx, dz]) => k === key && u + dx === t.u && v + dz === t.v);
      assert.equal(rows.length, 1);
      assert.deepEqual([...rows[0].slice(3, 8)], [t.w, t.d, t.h, t.a, t.seed]);
    }
  }
});

test('a clearing, rubble and a damaged tower leave separate holes within the same distant block', () => {
  const clearCell = square(-18, 63), bare = square(-17, 63), hit = square(-18, 62), kept = square(-17, 62);
  const clear = {u: (clearCell.i + .5) * C, v: (clearCell.j + .5) * C, r: 100};
  const u = clear.u - 21 * C, v = clear.v, ruins = G.cityRuins();
  ruins.bare.add(bare.key);
  G.cityCut(ruins, G.cityThings(hit).find(t => t.tower), 0);
  const draw = options => distantCells(skyline(u, v, 550, options), u, v);
  const initial = draw(), damaged = draw({clear, ruins});
  for (const q of [clearCell, bare, hit]) {
    assert.ok(cellCode(initial, q) > 0);
    assert.equal(cellCode(damaged, q), 0);
  }
  assert.ok(cellCode(damaged, kept) > 0);
  assert.equal(cellCode(damaged, kept), cellCode(initial, kept));
  assert.deepEqual(draw(), initial, 'the next flight starts with an intact city');
});

test('the distant Federal District retains each landmark once without a second skyline in its footprint', () => {
  const metro = World.frameOf(World.sheets()[G.FEDERAL.sheet], frame.R);
  const sites = [federalSite('senate'), federalSite('temple')];
  const u = (sites[0].t.u + sites[1].t.u) / 2, v = (sites[0].t.v + sites[1].t.v) / 2 - 14 * C;
  const list = skyline(u, v, 550, {metro}), cells = distantCells(list, u, v);
  for (const {i, j, t} of sites) {
    const rows = list.filter(([k]) => k === 300 + t.kind);
    assert.equal(rows.length, 1);
    assert.deepEqual([...rows[0].slice(1, 6)], [t.u - u, t.v - v, t.w, t.d, t.h]);
    for (let x = i - 1; x <= i + 1; x++) for (let z = j - 1; z <= j + 1; z++)
      assert.equal(cellCode(cells, {i: x, j: z}), 0);
  }
});

test('the tallest tower in each quadrant keeps its position as the skyline takes over', () => {
  const base = square(-18, 62), x = (base.i + 1) * C, v = (base.j + 1) * C;
  let previous = 0;
  for (const distance of [11700, 12600, 13500]) {
    const u = x - distance, list = skyline(u, v, 500);
    const group = list.find(([k, dx, dz]) => k === 700 && dx === distance && dz === 0);
    assert.ok(group);
    const fade = -group[8], positions = Math.fround(group[7]);
    assert.ok(fade > previous && fade < 1);
    previous = fade;
    for (let m = 0; m < 4; m++) {
      const q = G.citySquare(base.i + m % 2, base.j + Math.floor(m / 2));
      const t = q.towers.reduce((a, b) => a.h > b.h ? a : b);
      const code = Math.floor(positions / 64 ** m) % 64;
      // Each stored position is the centre of a 112 m bin on either axis.
      const dx = (code % 8 - 3.5) * 112, dz = (Math.floor(code / 8) - 3.5) * 112;
      assert.ok(Math.abs((q.i + .5) * C + dx - t.u) <= 56);
      assert.ok(Math.abs((q.j + .5) * C + dz - t.v) <= 56);
      const individual = list.find(([k, a, b]) => k === 500 + t.kind && u + a === t.u && v + b === t.v);
      assert.ok(individual);
      near(individual[8], group[8]);
      assert.equal(Math.round(individual[5]), group[3 + m] % 4096);
    }
  }
});

test('all simplified city models produce finite triangles and the skyline towers keep their full height', () => {
  const kinds = [0, 1, 2, 3, 4, 5, 6, 7, 40, 41, 42, 43, 44, 45];
  const keys = [...kinds.map(k => 500 + k), ...Array.from({length: 48}, (_, i) => 600 + i), 700];
  for (const k of keys) {
    const V = G.corRenderMesh(k);
    assert.ok(V.length && V.length % 24 === 0 && V.every(Number.isFinite), 'mesh ' + k);
    if (k < 600) {
      near(meshTop(V), 1);
      assert.ok(V.length < G.cityMesh(k - 500, true).length);
    }
  }
});

test('service shafts interrupt the decks locally without a continuous trench at map boundaries', () => {
  const headings = new Set();
  for (let i = -23; i <= -17; i++) for (const j of [62, 63]) {
    const q = square(i, j), x = q.i * C, z = q.j * C;
    for (const side of [-1, 1]) for (const t of [.19, .34, .62, .85]) {
      assert.ok(G.cityRoof(x + side, z + t * C) > 0);
      assert.ok(G.cityRoof(x + t * C, z + side) > 0);
    }
    for (const {tower: b, id} of G.cityThings(q)) if (id >= 1100) {
      const c = Math.abs(Math.cos(b.a)), s = Math.abs(Math.sin(b.a));
      assert.ok(Math.abs(b.u - x - C / 2) + (b.w * c + b.d * s) / 2 <= C / 2);
      assert.ok(Math.abs(b.v - z - C / 2) + (b.w * s + b.d * c) / 2 <= C / 2);
      headings.add(Math.round(b.a * 12 / Math.PI));
    }
  }
  assert.ok(headings.size >= 12);
});

test('the low city beyond the Senate follows the same circular avenues on several sides of the plaza', () => {
  const {i, j, t} = federalSite('senate');
  let along = 0, total = 0;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== 2) continue;
    const q = G.citySquare(i + dx, j + dz);
    if (q.federal) continue;
    assert.ok(q.level < 50, 'no high retaining wall at the edge of the plaza');
    for (const {id, tower: b} of G.cityThings(q)) if (id >= 1100) {
      const x = b.u - t.u, z = b.v - t.v;
      if (Math.hypot(x, z) > 2520) continue;
      total++;
      if (Math.abs(x * Math.cos(b.a) - z * Math.sin(b.a)) < .10 * Math.hypot(x, z)) along++;
    }
  }
  assert.ok(total > 70 && along > total * .8, along + ' tangent facades of ' + total);
});

test('on an angled Senate gallery, shots, landings and demolition follow the rotated footprint', () => {
  const {q} = federalSite('senate'), plan = G.cityPlan(q.plan), things = G.cityThings(q);
  const hall = things.find(o => Math.abs(Math.sin(2 * plan[o.id]?.ang)) > .65 && o.w > 75 && o.d > 75);
  assert.ok(hall);
  const ruins = G.cityRuins(), a = plan[hall.id].ang, c = Math.cos(a), s = Math.sin(a);
  for (const o of things) if (o !== hall) G.cityCut(ruins, o, 0);
  const at = (x, z) => [hall.u + x * c + z * s, hall.v + z * c - x * s];
  const inside = at(.46 * hall.w, .46 * hall.d);
  checkRoof(...inside, hall.all, ruins);
  const outside = at(.54 * hall.w, 0);
  near(G.cityRoof(...outside, null, ruins), 0);
  assert.equal(G.cityStruck([...outside, G.CITY.top], [...outside, 0], null, ruins), null);
  G.cityCut(ruins, hall, 0);
  near(G.cityRoof(...inside, null, ruins), 0);
});

test('the distance between through routes varies while each flight path remains continuous', () => {
  const rows = [];
  for (let j = 0; j <= 120; j++) {
    const q = square(-21, j);
    if (!q.tunnel) continue;
    rows.push(j);
    const v = (q.j + .5) * C;
    assert.equal(G.cityLine([(q.i - 4) * C, v, 72], [(q.i + 5) * C, v, 72]), null);
  }
  assert.ok(rows.includes(60));
  assert.ok(new Set(rows.slice(1).map((r, i) => r - rows[i])).size >= 3);
});
