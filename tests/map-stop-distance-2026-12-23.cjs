// 2026-12-23 #198 On the strategic map a ship ordered to attack was let come to rest 400 m short of its station, which lies at the distance it has chosen to fight at. The furthest
// it chooses is 97 % of its guns' range, so with guns of less than about 13 km it could rest outside all of them (less by what the enemy's hull reaches out towards it), and
// before an enemy that kept still it never fired. The fleet battle's rule for it (#195, C.fleetStopSlack; tests/fleet-standoff-judge.cjs) holds here now.
// Run: node --test tests/map-stop-distance-2026-12-23.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {C,R,data}=require(path.join(fs.realpathSync(root+'/scripts'),'update-ship-examples.cjs')).loadRuntime(root),D=data.designs,plain=x=>JSON.parse(JSON.stringify(x));
/* the design k with its guns' ranges times f, its launchers blocked: it chooses its distance by its guns */
function guns(k,f){const p=plain(D[k].p);for(const r of [...Object.values(p.gunBandRules||{}).flat(),...(p.ionRules||[])])for(const q of ['rangeM','holdM','eyeM'])if(r[q]>0)r[q]*=f;for(const m of p.modules)if(m.k==='launcher')Object.assign(m,{stock:0,range:1000,heavy:false,launchBlocked:true});return p;}
/* own ordered onto an enemy that lies still, his side to it, from times its reach away; what it has done after secs seconds */
function attack(own,his,{from=1.6,secs=60}={}){
 const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[['own',own],['his',his]].map(([key,p])=>({key,name:key,p:plain(p),info:{capital:false}})),sides:[{faction:'rebel',ai:false},{faction:'cis',ai:false}],fleets:[['own'],['his']].map(L=>L.map(k=>({design:k,air:[],ground:[],troops:0})))});
 const us=[...w.units.values()],u=us.find(x=>x.side===0),e=us.find(x=>x.side===1),home=w.sector.systems.findIndex(s=>s.gal==='kuat'),reach=C.fleetReach(u.p),at=[reach*from,0,0];
 for(const [x,pos] of [[u,[0,0,0]],[e,at]]){const g=[...w.groups.values()].find(q=>q.units.includes(x.id));g.sys=home;g.transit=g.inbound=null;g.order={type:'hold'};Object.assign(x,{sys:home,pos:pos.slice(),velocity:[0,0,0],warp:null,jump:null});}
 u.yaw=0;e.order={...e.order,type:'hold',fire:false,autoPointDefense:false};R.orderUnit(w,u.id,{type:'attack',target:e.id});
 for(let i=0;i<secs*4;i++){Object.assign(e,{pos:at.slice(),velocity:[0,0,0],yaw:Math.PI/2,shieldFace:[-1,0,0]});R.tick(w,.25);}
 return {u,e,reach,chosen:C.fleetFightRange(u,e),d:C.len(C.sub(u.pos,e.pos)),hull:C.fleetFireDistance(u,e),speed:C.len(u.velocity),dealt:u.dmgDone||0};}

test('on the map a ship ordered onto an enemy that lies still stops where its guns reach him, and fires',()=>{
 for(const [name,own,his,from] of [['the bundled Lucrehulk at the Recusant',D.lucrehulk.p,D.recusant.p,1.2],['a 600 m ship with guns of 3.8 km',guns('dreadnaught',1/3),D.recusant.p,1.6]]){const r=attack(own,his,{from});
  assert.ok(r.chosen<r.reach&&r.chosen+400>r.reach,`${name}, the case itself: it means to stand ${r.chosen} m off, its guns carry ${r.reach.toFixed(0)} m`);
  assert.ok(r.speed<1,name+': it has come to rest');assert.ok(r.hull<=r.reach,`${name}: ${r.hull.toFixed(0)} m from his hull, within ${r.reach.toFixed(0)} m`);assert.equal(r.u.firingAt,r.e.id);assert.ok(r.dealt>0&&r.e.shield<r.e.shieldMax,name+': and it fires');}
});

test('a stop well inside its reach keeps the 400 m, and so does one chosen beyond the guns, for the missiles',()=>{
 const r=attack(D.imperial.p,D.recusant.p,{from:.5});assert.ok(r.chosen+400<r.reach*.9,'the case itself');assert.ok(r.speed<1);assert.ok(Math.abs(r.d-r.chosen-400)<5,`it rests ${(r.d-r.chosen).toFixed(1)} m outside the distance chosen`);assert.ok(r.dealt>0);
 const u={p:guns('dreadnaught',1/3)},reach=C.fleetReach(u.p);assert.equal(C.fleetStopSlack(u,reach*.5,400),400);assert.equal(C.fleetStopSlack(u,reach*.97,400),0);assert.ok(Math.abs(C.fleetStopSlack(u,reach*.92,400)-reach*.05)<1e-6);assert.equal(C.fleetStopSlack(u,reach*1.5,400),400);
});
