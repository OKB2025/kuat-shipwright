// 2026-12-30 (docs/siege-landers-2026-12-30.md) The fleets of 「自動で選ぶ」 that attack a planet bring the landing craft that their force takes.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const root = path.join(__dirname, '..'), {run} = require('./helpers/trial-page.cjs')(root); run('voyEnsureExamples()');
const loads = JSON.parse(run(`JSON.stringify(['empire','republic','cis'].flatMap(f=>['standard','large'].flatMap(sc=>{const ships=voyObShips(voyAutoOrbat(f,sc,R.rng(7))),was=new Set(ships.filter(s=>s.ground?.length));voySiegeFit(ships,f,2);
 return ships.filter(s=>s.ground?.length).map(s=>{const d=voyShipDesign(s),L=s.air.filter(q=>C.craftLift(q.craft)),T=s.ground.map(r=>R.regimentTotals(r)),veh={};for(const t of T)for(const [k,n] of Object.entries(t.vehicles))veh[k]=(veh[k]||0)+n;const st=voyStow(s,d);
  return {f,sc,key:s.key,own:was.has(s),bn:s.ground.reduce((n,r)=>n+r.battalions.length,0),men:T.reduce((n,t)=>n+t.troops,0),riders:Object.entries(veh).reduce((n,[k,c])=>n+c*(R.VEHICLES[k].seats||0),0),craft:L.reduce((n,q)=>n+q.n,0),
   seats:L.reduce((n,q)=>n+q.n*C.craftLift(q.craft).troops*voyLandTrips(q.craft),0),orphans:Object.keys(veh).filter(k=>!L.some(q=>R.landerTakes(q.craft,k))),heavy:Object.entries(veh).filter(([k])=>R.VEHICLES[k].size>=1).reduce((n,[,c])=>n+c,0),hang:L.reduce((n,q)=>n+q.n*(C.craftLift(q.craft).hung||0)*voyLandTrips(q.craft),0),
   size:L.reduce((n,q)=>n+q.n*R.CRAFT[q.craft].size,0),cap:d.info.hangarCap,out:st?[...st.wings,...st.vehicles.map(v=>({unembarked:v.count-v.embarked}))].reduce((n,q)=>n+(q.unembarked||0),0):0};});})))`));
test('every faction\'s attacking fleet lands somebody', () => { for (const f of ['empire', 'republic', 'cis']) for (const sc of ['standard', 'large']) assert.ok(loads.some(q => q.f === f && q.sc === sc), f + ' ' + sc); });
test('the craft have the whole force down within the time, and none hangs on one craft', () => {
 for (const q of loads.filter(q => !q.own)) { const at = JSON.stringify(q);
  assert.ok(q.seats >= q.men - q.riders, 'seats: ' + at); assert.ok(q.hang >= q.heavy, 'barges: ' + at); assert.deepEqual(q.orphans, [], at); assert.ok(q.craft >= 4, at); }
});
test('and the ship has the room for them as it is', () => { for (const q of loads.filter(q => !q.own)) { assert.equal(q.out, 0, JSON.stringify(q)); assert.ok(q.size <= q.cap * (q.cap < 60 ? 1 : .6) + 1e-6, JSON.stringify(q)); } });
test('a Providence keeps its four battalions, and so its reserve', () => { const p = loads.find(q => q.key === 'providence' && q.sc === 'standard'); assert.equal(p.bn, 4); assert.ok(p.craft > 48, 'more than the 48 shuttles of before'); });
