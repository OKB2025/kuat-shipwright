// 2026-12-30 (user「星の空気の密度によって抵抗力もちゃんと変えて。また星に来たら自動で停止力をオンにしないで。」; docs/air-by-world-2026-12-30.md): each world has its own air, and the holding force does not come on by itself on the way down to one.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x=vm.createContext({console,structuredClone,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
const {C,R,G,Galaxy,DATA}=vm.runInContext('({C:Core,R:Rts,G:Ground,Galaxy,DATA:YardFleetData.designs})',x),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),near=(a,b,r,m='')=>assert.ok(Math.abs(a-b)<=r*Math.max(1e-12,Math.abs(b)),`${m} ${a} is not ${b}`),RAD=6e6;
const world=(k,kind)=>({center:[0,0,0],radius:RAD,...(q=>q?{atm:q}:{})(C.worldAir(k,kind))}),ship=(P,h,{cruise=true,key='imperial'}={})=>{const u=C.fleetUnit('u','u',structuredClone(DATA[key].p),0);u.pos=[0,RAD+h,0];u.velocity=[0,0,0];if(cruise)u.cruising=true;C.airMark(u,P);return u;};
const top=u=>C.airTopSpeed(u,C.propulsionMotion(u).acc0,C.massDragRate({p:u.p,cruising:u.cruising},[0,0,0]))*3.6;

test('the air follows from pressure, temperature, gas and gravity; a world like the Earth has none of its own and is to the bit what it was',()=>{
 for(const k of ['coruscant','naboo','kuat','corellia','scarif'])assert.equal(C.worldAir(k,Galaxy.SYSTEMS.find(g=>g.key===k).v.k),null,k);
 const h=C.worldAir('hoth',4);near(h.k,288/240,1e-12);near(h.H,8500*240/288/1.1,1e-12);near(h.snd,Math.sqrt(240/288),1e-12);const m=C.worldAir('malastare',2);near(m.H,8500*295/288/1.56,1e-12,'a strong pull holds it low');assert.ok(C.worldAir('kessel',5).k<.25,'thin');
 const gas=C.worldAir('bothawui',3);assert.ok(gas.H>2e4&&gas.k<.2,'hydrogen');assert.equal(C.worldAir('bespin',3).k>.9,true,'the layer in which Cloud City hangs');assert.equal(C.worldAir(null,5,true).k,0);assert.equal(C.worldAir('hoth',4),h,'the same one every time');
 for(const g of Galaxy.SYSTEMS){const a=C.worldAir(g.key,g.v.k);if(!a)continue;assert.ok(a.k>0&&a.k<3&&a.H>4e3&&a.H<3e4&&a.top>5e4&&a.top<(g.v.fl||g.v.r*.0076+3e4)+1e5,g.key);}
 for(const k of Object.keys(C.WORLD_AIR))assert.ok(Galaxy.SYSTEMS.some(g=>g.key===k),k);
});
test('the density falls with the height to nothing at the top, without a step; an airless world has none',()=>{
 for(const [k,kind] of [['kessel',5],['malastare',2],['felucia',8],['bothawui',3]]){const P=world(k,kind),a=P.atm;near(C.airShare(P,0),a.k,1e-12,k);let was=Infinity;for(let h=0;h<a.top*1.1;h+=a.top/400){const s=C.airShare(P,h);assert.ok(s<=was&&s>=0);was=s;}assert.equal(was,0);assert.ok(C.airShare(P,a.top*.999)<1e-7);
  let sum=0;for(let i=0;i<4000;i++)sum+=C.airShare(P,(i+.5)*5)*5;near(C.airColumn(0,2e4,2e4,a),C.AIR.rho0*sum,1e-6,'the air on a way up');}
 const P={radius:RAD,atm:C.worldAir(null,5,true)};assert.equal(C.airShare(P,0),0);assert.equal(C.airColumn(0,100,1e4,P.atm),0);const u=ship({center:[0,0,0],...P},100);assert.equal('inAir' in u,false);
});
test('the resistance goes with the density and the speed of sound: slower on cold Hoth, faster in thin air; over Coruscant the speeds of 2026-11-28 stay',()=>{
 const v=(k,kind,o)=>top(ship(world(k,kind),1500,o));for(const key of ['imperial','venator']){const was=v('coruscant',0,{key,cruise:false}),now=v('coruscant',0,{key});near(now,was,.02,key);assert.ok(now>950&&now<1100);assert.ok(v('hoth',4,{key})<.95*now);assert.ok(v('kessel',5,{key})>1.15*now);}
 const a=ship(world('coruscant',0),0),b=ship(world('malastare',2),0);near(C.airDragRate(b,100)/C.airDragRate(a,100),C.worldAir('malastare',2).k,.01);
});
test('the holding force comes on by an enemy or the button alone, in the air as in space',()=>{
 const u=ship(world('coruscant',0),2000);C.shieldStowUpdate(u,false);assert.equal(C.cruising(u),true);C.shieldStowUpdate(u,true);assert.equal(C.cruising(u),false);C.shieldStowUpdate(u,false);u.order={holding:'on'};C.shieldStowUpdate(u,false);assert.equal(C.cruising(u),false);
 assert.match(app,/now=C\.shieldStowUpdate\(u,foe\|\|trialShooting\(\)/,'nor on the ground in the trial');
});
test('what comes down at 18 km/s without it is slowed by the air from its edge inward, with no step, to a few hundred m/s before the ground',()=>{
 for(const [k,kind] of [['coruscant',0],['kessel',5],['malastare',2],['felucia',8]]){const P=world(k,kind),u=ship(P,2e5);let v=[0,-18000,0],t=0,was=0;while(u.pos[1]-RAD>1000&&t<400){C.airMark(u,P);const m=C.integratePropulsionMotion(u,v,[0,0,0],.05,{forward:[0,-1,0]}),g=(C.len(v)-C.len(m.velocity))/.05;if(u.pos[1]-RAD>P.atm?.top*1.01)assert.ok(g<1,'above the air');
   assert.ok(g-was<4e3,`${k}: no step (${was} to ${g} m/s²)`);was=g;v=m.velocity;u.pos=u.pos.map((p,i)=>p+m.displacement[i]);t+=.05;}assert.ok(C.len(v)<400,`${k} ${C.len(v)}`);}
 // and by its engines alone where there is no air
 const u=ship({center:[0,0,0],radius:RAD,atm:C.worldAir(null,5,true)},2e5),a=C.propulsionMotion(u).acc0;assert.ok(18000**2/2/a<2e4,'it stops within 20 km');
});
test('shells fly farther through thin air and less far through thick; the planets of a sector and a battle on the ground have their own',()=>{
 const q={kg:45,bore:.155},far=(k,kind)=>C.shellReach(q,900,{radius:RAD,g0:9.8,...(a=>a?{atm:a}:{})(C.worldAir(k,kind))},Math.PI/3).D;const s=far('coruscant',0);assert.equal(s,C.shellReach(q,900,{radius:RAD,g0:9.8},Math.PI/3).D);assert.ok(far('kessel',5)>1.5*s);assert.ok(far('malastare',2)<.95*s);
 const w={sector:{systems:[{gal:'hoth',planet:{gal:'hoth',kind:4,radius:3.6e6},pop:1,kind:'ice'},{planet:{kind:5,radius:3e6},pop:0,kind:'barren'},{gal:'coruscant',planet:{gal:'coruscant',kind:0,radius:6e6},pop:5}]}};
 assert.equal(R.sysPlanet(w,0).atm,C.worldAir('hoth',4));assert.equal(R.sysPlanet(w,1).atm.k,0,'bare rock');assert.equal('atm' in R.sysPlanet(w,2),false);
 const b=G.createBattle(G.clashConfig('empire','cis',{seed:3,kind:4,land:{at:()=>[0,null]}}));assert.deepEqual([...b.map.air],[null,4]);assert.equal(G.createBattle(G.clashConfig('empire','cis',{seed:3,kind:2,land:{at:()=>[0,null]}})).map.air,undefined);
});
