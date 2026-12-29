'use strict';
// 2026-12-30: docs/missile-strength-2026-12-30.md. A ship's missiles count for the rounds it still has, less what point defence brings down; the figure of 20 s of launches counted 17 times the rounds a Victory carries, spent or not.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const designs=ks=>[...new Set(ks)].map(k=>{const d=J(data.designs[k]);d.key=k;return d;}),near=(a,b,m)=>assert.ok(Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b)),`${m||''} ${a} v ${b}`);
const world=(a,b)=>R.createWorld({region:'kuat',seed:5,designs:designs([...a,...b]),sides:[{faction:'empire',ai:true},{faction:'republic',ai:true}],fleets:[a,b].map((l,s)=>({ctgs:[{name:'c'+s,tgs:[{name:'g'+s,role:'line',deploy:{sys:8},ships:l.map(design=>({design}))}]}]}))}),units=(w,s)=>[...w.units.values()].filter(u=>u.side===s);
const carried=u=>u.p.modules.reduce((n,m)=>n+(m.k==='launcher'?m.stock*m.tt:0),0),empty=u=>{u.ammo=u.ammo.map(()=>0);};

test('the rounds a ship has count, no more of them than it carries, and none once they are fired',()=>{
 for(const k of ['victory','providence']){
  const w=world([k],['venator']),u=units(w,0)[0],full=R.unitStrength(u),L=R.missileLeft(u);near(L.blast+L.ion,carried(u),k);assert.ok(u.p.msl>L.blast*5,`${k}: the profile tells of ${u.p.msl} TT in 20 s, the tubes hold ${L.blast}`);
  u.ammo=u.ammo.map(n=>n/2);const half=R.unitStrength(u);near(R.missileLeft(u).blast,L.blast/2);empty(u);const none=R.unitStrength(u);assert.ok(full>half&&half>none&&none>0,[full,half,none].join(' '));near(R.missileLeft(u).blast,0);
  const g={...u,p:{...u.p,msl:0,imsl:0}};near(none,R.unitStrength(g),`${k}: what is left is its guns, hull and field`);near(R.unitStrength(u,false,true),full,'its magazines taken as full');
 }
});
test('a launcher shot away takes its rounds with it',()=>{
 const u=units(world(['victory'],['venator']),0)[0],i=u.p.modules.findIndex(m=>m.k==='launcher'),was=R.missileLeft(u).blast,m=u.p.modules[i];u.mods[i]=0;near(R.missileLeft(u).blast,was-m.stock*m.tt);near(R.missileLeft(u,true).blast,was);
});
test('a ship with guns alone counts for what it did',()=>{
 const u=units(world(['imperial2'],['venator']),0)[0],p=u.p,fire=(p.gunBest||0)+.5*(p.ionBest||0)+.2*(p.aa||0)*C.K.cycle,tough=Math.sqrt(Math.max(1,C.hullBulk(p))*Math.max(1,(p.shieldBuffer??p.D*10)+1))*.02,air=R.assignedAircraft?R.assignedAircraft(u)*4:null;
 const s=Math.sqrt(fire*C.fleetSystems(u).weapon*tough)*R.unitStruct(u);assert.ok(R.unitStrength(u)>=s*(1-1e-9)&&(air==null||Math.abs(R.unitStrength(u)-s-air*(C.fleetSystems(u).hangar??1))<1e-6));
 const v=units(world(['victory'],['venator']),0)[0];assert.ok(R.unitStrength(v)<R.unitStrength(u)*.5,'a Victory is no two and a half Imperial IIs');
});
test('rounds fired are no loss: neither the share of a side that is left nor what the enemy takes a ship he knows for goes by them',()=>{
 const w=world(['victory','victory'],['venator','venator']);R.checkResult(w);const [a]=w.sides,was=a.now;near(was,a.initial);units(w,0).forEach(empty);R.checkResult(w);near(a.now,was);assert.equal(w.result??null,null);
 w.sensors=false;const u=units(w,0)[0];near(R.seenForce(w,0,u),R.unitStrength(u,false,true));assert.ok(R.unitStrength(u)<R.seenForce(w,1,u));
});
