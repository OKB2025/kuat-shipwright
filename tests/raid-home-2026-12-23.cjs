// 2026-12-23 #189 (user「ハイパードライブは重さではなく表面積で」): a wing that strikes another system comes home. While a craft's charge went by its mass, the
// charge for the way back cost tens of its tanks: the squadron burned its fuel dry beside the target and stayed there for good (X-wing: out of
// power at 2% of the charge). By the outer surface it charges in seconds to a minute or so, on part of one tank.
// Run: node --test tests/raid-home-2026-12-23.cjs
'use strict';
const fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const D=require('./helpers/user-dreadnought.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);

function strike(key){
 const ship=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz'))))),craft=R.registerDesignCraft(C.designCraftSnapshot(ship,C.computeStats(ship)));assert.ok(craft,key+' flies on the map');
 const p=D.design(C).profile,info={capital:false,sensor:1,hyper:1},own=(k,a=[])=>({design:k,air:a,ground:[],troops:0});
 const w=R.createWorld({region:'kuat',seed:13,sensors:true,designs:[{key:'own',name:'Own',p,info},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own('own',[{craft,n:12}])],[own('enemy')]]});
 const g=[...w.groups.values()].find(x=>x.side===0),h=[...w.groups.values()].find(x=>x.side===1),u=w.units.get(g.units[0]),e=w.units.get(h.units[0]),home=g.sys,S=w.sector.systems;
 const dest=S[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0],far=S.findIndex((q,i)=>i!==home&&i!==dest);h.sys=far;e.sys=far;e.pos=[0,0,0];// the enemy is not where the wing goes: this is the flight there and back
 const s=w.squads.get(u.squads[0]),wing=w.wings.get(s.wing),order=R.orderRaid(w,wing.id,dest);
 const seen={there:null,left:null,back:null,docked:null,minFuel:1,disabled:null};
 for(;w.time<3600&&seen.docked==null;){
  R.tick(w,.25);if(s.disabled&&!seen.disabled)seen.disabled=s.disabled;
  if(s.drive){const f=C.shipFuelState(s.drive);if(f?.capacityJ>0)seen.minFuel=Math.min(seen.minFuel,1-f.fuelEnergyJ/f.capacityJ);}
  if(seen.there==null&&s.sys===dest)seen.there=w.time;
  if(seen.there!=null&&seen.left==null&&s.sys==null)seen.left=w.time;
  if(seen.left!=null&&seen.back==null&&s.sys===home)seen.back=w.time;
  if(seen.back!=null&&s.state==='docked')seen.docked=w.time;
 }
 return {order,seen,n:s.n};
}

for(const [key,fuel,wait] of [['x_wing_remodel',.6,120],['tie_d',.2,180]])test(`${key}: twelve craft strike a neighbouring system, charge for the way back there and land on their carrier`,()=>{
 const {order,seen,n}=strike(key);assert.ok(order.ok,'the strike is ordered');
 assert.ok(seen.there!=null,'they arrive');assert.ok(seen.left!=null&&seen.left-seen.there<wait,`they leave again within ${wait} s (${(seen.left-seen.there).toFixed(0)} s)`);
 assert.ok(seen.back!=null,'they come back');assert.ok(seen.docked!=null,'and land');assert.equal(n,12,'none lost');
 assert.equal(seen.disabled,null,'never out of power');assert.ok(seen.minFuel>fuel,`fuel never under ${fuel*100}% (${(seen.minFuel*100).toFixed(0)}%)`);
});
