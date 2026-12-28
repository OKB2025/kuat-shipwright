// 2026-12-28 (user「公試などで操作してるのと同じ動きを適用して」「艦隊戦が動いては止まってという動きをしてるので公試などとは違う物理法則を使ってない？」): a ship that moves by itself turns as the one flown in the trial does (its rate by its speed, and
// some seconds until it has it), and a group that raises its shields before it closes in stays under way meanwhile. docs/steady-approach-2026-12-28.md
// Run: node --test tests/steady-approach-2026-12-28.cjs
'use strict';
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),plain=x=>JSON.parse(JSON.stringify(x));
const design=k=>({key:k,name:k,p:plain(data.designs[k].p),info:plain(data.designs[k].info||{}),side:data.designs[k].side,cls:data.designs[k].cls}),V=u=>C.len(u.velocity||[0,0,0]);
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};

test('at its top speed it turns at the rate the trial gives the same design, at every speed at no less, and takes as long to have it',()=>{
 const x=vm.createContext({C,Math,Number,trial:{}});vm.runInContext(cut('function trialRateBase(p,craft){','// Touch stick and held keys'),x);
 for(const k of ['imperial','vigil','venator','munificent'])for(const part of [0,.3,1,3]){const p=data.designs[k].p,u=C.fleetUnit('a','a',p,0);u.velocity=[p.maxSpeed*part,0,0];Object.assign(x.trial,{p,craft:false,vf:p.maxSpeed*part,walk:null});
  const yaw=vm.runInContext('trialMaxRates()[1]',x),tau=vm.runInContext('trialRateBase(trial.p,false).tau',x);assert.ok(part>=1?Math.abs(C.steerRate(u)/yaw-1)<1e-9:C.steerRate(u)>yaw,`${k} at ${part}: ${C.steerRate(u)} for ${yaw}`);
  assert.ok(Math.abs(Math.min(C.STEER.most,Math.max(C.STEER.least,C.STEER.tau*Math.sqrt(p.len/1600)))/tau-1)<1e-9,`${k}: the seconds to its full rate`);}
});
test('a turn begins and ends over some seconds and stops on its mark, whatever its size and the step',()=>{
 const p=data.designs.imperial.p;for(const dt of [.05,.25,1])for(const err of [.004,.1,1.57,-3]){const u=C.fleetUnit('a','a',p,0);u.velocity=[p.maxSpeed,0,0];const rate=C.steerRate(u);let e=err,t=0,over=0,most=0,jump=0;
  while(t<400&&(Math.abs(e)>1e-3||Math.abs(u.yawRate||0)>rate*.02)){const was=u.yawRate||0;e-=C.steerStep(u,e,rate,dt,was);jump=Math.max(jump,Math.abs(u.yawRate-was));most=Math.max(most,Math.abs(u.yawRate));if(Math.sign(e)!==Math.sign(err))over=Math.max(over,Math.abs(e));t+=dt;}
  assert.ok(t<Math.abs(err)/rate+6+4*dt,`${err} rad by ${dt} s: ${t} s`);assert.ok(over<.004,`past it by ${over}`);assert.ok(most<=rate*1.0001);assert.ok(jump<=rate*dt/1.3*1.001+1e-12,'no faster to its rate than its thrusters take it');}
});
function fight(ours,theirs,gap=15e4){
 const w=R.createWorld({region:'kuat',seed:13,sensors:true,designs:[...new Set(ours.concat(theirs))].map(design),sides:[{faction:'empire',ai:false},{faction:'cis',ai:false}],fleets:[ours,theirs].map(L=>L.map(k=>({design:k,air:[],ground:[],troops:0})))});
 const join=side=>{const all=[...w.groups.values()].filter(x=>x.side===side),g=all[0];for(const o of all.slice(1)){for(const id of o.units){g.units.push(id);w.units.get(id).group=g.id;}w.groups.delete(o.id);}return g;},g=join(0),h=join(1),us=g.units.map(i=>w.units.get(i)),en=h.units.map(i=>w.units.get(i)),sys=w.sector.systems.findIndex(s=>s.pop>0&&!s.gal);
 for(const q of [g,h]){q.sys=sys;q.inbound=null;}us.forEach((u,i)=>{u.sys=sys;u.pos=[0,0,3000*i];u.yaw=0;u.velocity=[0,0,0];});en.forEach((e,i)=>{e.sys=sys;e.pos=[gap,0,3000*i];e.yaw=Math.PI;e.velocity=[0,0,0];});return {w,g,h,us,en};
}
test('two fleets that find each other raise their shields under way: neither comes to a stand before the first shots, and the shields are up by then',()=>{
 for(const [a,b] of [[['imperial','imperial'],['munificent','recusant']],[['venator','victory'],['providence','recusant']]]){
  const {w,g,h,us,en}=fight(a,b),all=[...us,...en];let shot=false,held=0,stood=new Map();for(let i=0;i<4*120&&!shot;i++){R.tick(w,.25);shot=all.some(u=>u.firingAt);for(const [q,m] of [[g,us],[h,en]]){if(R.groupOrder(w,q).ready!=='shield')continue;held++;for(const u of m)if(!C.cruising(u)&&w.time>12&&V(u)<.02*u.p.maxSpeed)stood.set(u.id,(stood.get(u.id)||0)+.25);}}
  assert.ok(shot&&held>0,`${a}: they meet, and raise their shields first`);assert.ok(Math.max(0,...stood.values())<6,`${a}: stood ${JSON.stringify([...stood])} s`);for(const u of all)assert.ok(u.shield>.9*u.shieldMax,`${u.p.name}: ${(100*u.shield/u.shieldMax).toFixed(0)}% shield at the first shots`);
 }
});
