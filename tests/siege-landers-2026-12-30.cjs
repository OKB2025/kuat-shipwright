// 2026-12-30 (docs/siege-landers-2026-12-30.md) The fleets of 「自動で選ぶ」 that attack a planet bring the landing craft that their force takes.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const root = path.join(__dirname, '..'), {run} = require('./helpers/trial-page.cjs')(root); run('voyEnsureExamples()');
const loads = JSON.parse(run(`JSON.stringify(['empire','republic','cis'].flatMap(f=>['standard','large'].flatMap(sc=>{const ships=voyObShips(voyAutoOrbat(f,sc,R.rng(7),{land:true})),was=new Set(ships.filter(s=>s.ground?.length));voySiegeFit(ships,f,2);
 return ships.filter(s=>s.ground?.length).map(s=>{const d=voyShipDesign(s),L=s.air.filter(q=>C.craftLift(q.craft)),T=s.ground.map(r=>R.regimentTotals(r)),veh={};for(const t of T)for(const [k,n] of Object.entries(t.vehicles))veh[k]=(veh[k]||0)+n;const st=voyStow(s,d);
  return {f,sc,key:s.key,own:was.has(s),slow:voySiegeSlow([s],f).length,bn:s.ground.reduce((n,r)=>n+r.battalions.length,0),men:T.reduce((n,t)=>n+t.troops,0),riders:Object.entries(veh).reduce((n,[k,c])=>n+c*(R.VEHICLES[k].seats||0),0),craft:L.reduce((n,q)=>n+q.n,0),
   seats:L.reduce((n,q)=>n+q.n*C.craftLift(q.craft).troops*voyLandTrips(q.craft),0),orphans:Object.keys(veh).filter(k=>!L.some(q=>R.landerTakes(q.craft,k))),heavy:Object.entries(veh).filter(([k])=>R.VEHICLES[k].size>=1).reduce((n,[,c])=>n+c,0),hang:L.reduce((n,q)=>n+q.n*(C.craftLift(q.craft).hung||(R.CRAFT[q.craft].size>=200?Math.floor(C.craftLift(q.craft).size/Math.max(1,...Object.keys(veh).map(k=>R.VEHICLES[k].size))):0)/* 2026-12-30 a C-9979 (a Lucrehulk is the middle of the Separatist fleet now) takes them inside */)*voyLandTrips(q.craft),0),big:L.some(q=>R.CRAFT[q.craft].size>=200),
   size:L.reduce((n,q)=>n+q.n*R.CRAFT[q.craft].size,0),cap:d.info.hangarCap,out:st?[...st.wings,...st.vehicles.map(v=>({unembarked:v.count-v.embarked}))].reduce((n,q)=>n+(q.unembarked||0),0):0};});})))`));
test('every faction\'s attacking fleet lands somebody', () => { for (const f of ['empire', 'republic', 'cis']) for (const sc of ['standard', 'large']) assert.ok(loads.some(q => q.f === f && q.sc === sc), f + ' ' + sc); });
test('the craft have the whole force down within the time, and none hangs on one craft', () => {
 for (const q of loads.filter(q => !q.own)) { const at = JSON.stringify(q);
  assert.ok(q.seats >= q.men - q.riders, 'seats: ' + at); assert.ok(q.hang >= q.heavy, 'barges: ' + at); assert.deepEqual(q.orphans, [], at); assert.ok(q.craft >= 4 || q.big, at); }
});
test('and the ship has the room for them as it is', () => { for (const q of loads.filter(q => !q.own)) { assert.equal(q.out, 0, JSON.stringify(q)); assert.ok(q.size <= q.cap * (q.cap < 60 ? 1 : .6) + 1e-6, JSON.stringify(q)); } });
test('a Providence keeps its four battalions, and so its reserve', () => { const p = JSON.parse(run(`JSON.stringify((()=>{const L=voySiegeLoad(voyDesign('providence'),'cis');return {bn:L.ground.reduce((n,r)=>n+r.battalions.length,0),craft:L.landers.reduce((n,q)=>n+q.n,0)};})())`))/* 2026-12-30 by itself: the fleet of 「自動で選ぶ」 lands from its Lucrehulk */; assert.equal(p.bn, 4); assert.ok(p.craft > 48, 'more than the 48 shuttles of before'); });
test('the Empire\'s attacking fleet of the standard allowance brings walkers, their barges and a reserve, within the allowance', () => {
 const e = loads.filter(q => q.f === 'empire' && q.sc === 'standard'); assert.ok(e.reduce((n, q) => n + q.bn, 0) >= 4, JSON.stringify(e)); assert.ok(e.every(q => q.heavy > 0 && q.slow === 0 && q.orphans.length === 0 && q.out === 0), JSON.stringify(e))/* 2026-12-30 with the wider allowance they are Imperials: their craft have four battalions each down in time, the rest of the planned load comes after them (voyLandLoad) */;assert.ok(e.some(q => q.key === 'imperial'));
 const [land, plain] = JSON.parse(run(`JSON.stringify([{land:true},{}].map(o=>{const l=voyObShips(voyAutoOrbat('empire','standard',R.rng(7),o)),t=voyShipsTotals(l);return {keys:l.map(s=>s.key),ok:t.people<=VOY_SCALES.standard.people&&t.supply<=VOY_SCALES.standard.supply};}))`));
 assert.ok(land.ok); assert.equal(land.keys[0], plain.keys[0], 'the ship of the line stays');
 const [on, off] = JSON.parse(run(`JSON.stringify([{land:true},{}].map(o=>voyObShips(voyAutoOrbat('empire','standard',R.rng(7),o)).filter(s=>s.key==='imperial').map(s=>s.ground.reduce((n,r)=>n+r.battalions.length,0))[0]))`)); assert.equal(on, off, 'none of the planned force is left behind for the craft'); assert.ok(on > 4);
});
test('a Victory by itself keeps a barge for its walkers beside the men\'s craft', () => {
 const q = JSON.parse(run(`JSON.stringify((()=>{const d=voyDesign('victory'),L=voySiegeLoad(d,'empire'),t=R.regimentTotals(L.ground[0]);return {veh:t.vehicles,men:t.troops,hung:L.landers.reduce((n,q)=>n+q.n*(C.craftLift(q.craft).hung||0),0),seats:L.landers.reduce((n,q)=>n+q.n*C.craftLift(q.craft).troops,0)};})())`));
 assert.ok(q.veh.atat > 0 && q.hung >= 1 && q.seats > 0, JSON.stringify(q));
});
test('a fleet made before the assault was chosen says that its craft are too few, and the button loads it again; a force chosen by hand stays', () => {
 const q = JSON.parse(run(`JSON.stringify((()=>{const ships=voyObShips(voyAutoOrbat('empire','standard',R.rng(7),{cap:48})),f=()=>({slow:voySiegeSlow(ships,'empire').length,...voySiegeForce(ships)}),a=f();
  const own=structuredClone(ships.find(s=>s.ground?.length));own.ground[0].battalions.pop();const had=JSON.stringify(own),kept=voySiegeRefit([own],'empire'),n=voySiegeRefit(ships,'empire');
  return {a,n,b:f(),kept,same:JSON.stringify(own)===had,again:voySiegeRefit(ships,'empire'),short:ships.filter(s=>{const st=voyStow(s,voyShipDesign(s));return st&&(voyStowShort(s,voyShipDesign(s)).short||st.vehicles.some(v=>v.embarked<v.count));}).length};})())`));
 assert.ok(q.a.slow > 0, JSON.stringify(q)); assert.equal(q.n, q.a.slow); assert.equal(q.b.slow, 0); assert.ok(q.b.landers > q.a.landers * 2); assert.equal(q.b.troops, q.a.troops, 'and nobody is left behind'); assert.equal(q.b.vehicles, q.a.vehicles); assert.equal(q.again, 0); assert.deepEqual([q.kept, q.same, q.short], [0, true, 0]);
});
