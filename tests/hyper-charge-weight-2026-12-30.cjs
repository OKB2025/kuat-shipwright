'use strict';
// 2026-12-30 (user「ハイパードライブが艦が軽かった時の式を使ってるのでチャージ時間が長い」, docs/hyper-charge-weight-2026-12-30.md): the ships weigh many times what they did when the
// charge's rule was set (2026-11-17), and the charge goes by the weight. The drive pays one share of it (HYPER_CHARGE.inertia), set so that the Imperial I charges in 83 s again.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),FLEET=vm.runInContext('YardFleetData',cx).designs,near=(a,b,rel,m)=>assert.ok(Math.abs(a-b)<=rel*Math.abs(b),`${m}: ${a} vs ${b}`);
const B=C.HYPER_CHARGE_BASELINE,share=C.HYPER_CHARGE.inertia,seconds=k=>C.hyperChargeNeedJ(FLEET[k].p)/C.hyperChargeNominalW(FLEET[k].p);

test('the Imperial I as it weighs now charges in the 83 s it was given; when its weight or plant is changed, HYPER_CHARGE_BASELINE is to be set anew',()=>{
 assert.equal(B.seconds,83);assert.equal(B.key,'imperial');const p=FLEET[B.key].p;
 for(const [k,a,b] of [['massKg',p.propulsion.massKg,B.massKg],['fieldW',p.grid.Dj,B.fieldW],['spareW',p.grid.Jspare,B.spareW]])near(a,b,.05,'the baseline ship\'s '+k+' (put the present figure in HYPER_CHARGE_BASELINE)');
 near(seconds(B.key),83,.05,'the charge');near(share,.0418,.05,'the share');
});
test('one share for every ship: what one charges in against another is as before, by its mass and its spare power',()=>{
 let n=0;for(const [k,d] of Object.entries(FLEET)){const p=d.p;if(!C.hyperDriveFitted(p))continue;n++;near(C.hyperChargeNeedJ(p),share*(10*(p.grid.Dj||0)+C.HYPER_ENTRY_KE_PER_KG*C.motionMassKg(p)),1e-12,k);
  assert.ok(seconds(k)>=30&&seconds(k)<=15*60,`${k}: ${seconds(k)} s`);
  // A full tank holds several jumps. Before, a jump took 54% of an Imperial's tank and more than the whole tank of 12 classes, a CR90 and a Lucrehulk among them.
  assert.ok(1.04*C.hyperChargeNeedJ(p)<.25*p.fuel.capacityJ,`${k}: ${1.04*C.hyperChargeNeedJ(p)/p.fuel.capacityJ} of its tank`);}
 assert.ok(n>50);
});
test('the burst, its refund and the need go by the same share, and the ship still goes in at half the speed of light',()=>{
 const p=FLEET.imperial.p,u=C.fleetUnit('a','imperial',p,0),need=C.hyperUnitNeedJ(u),m=C.motionMassKg(p);u.velocity=[0,0,0];u.hyperE=need;
 const s=C.hyperspaceBurstStart([0,0,0],[1,0,0],m);C.hyperspaceBurstStep(u,s,.5);assert.ok(u.hyperE<need);C.hyperspaceBurstRefund(u,s);near(u.hyperE,need,1e-9,'given back');
 const t=C.hyperspaceBurstStart([0,0,0],[1,0,0],m),r=C.hyperspaceBurstStep(u,t,9);assert.equal(r.complete,true);near(C.len(r.velocity),.5*C.SPEED_OF_LIGHT_MPS,1e-12,'0.5c');near(u.hyperE,share*10*p.grid.Dj,1e-6,'the field is left for the tunnel');
});
