// Gun stage 1b (docs/gun-power-heat-spec-2026-11-28.md, 2026-11-29): the turret's heat in battle, the plant shared by shot energy and
// not held to the rated power, the charge of a step fired in that step, charging rooms that only take room, and the battle copy.
// Asked for by the regression and physics reviews of 2026-11-29.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const C=vm.runInContext('Core',context),copy=x=>JSON.parse(JSON.stringify(x)),near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(a),Math.abs(b)),`${a} != ${b}`);
const F=vm.runInContext('YardFleetData',context).designs,BUILT={};
// The battle builds a ship's profile from its design (the catalogue rows carry no surface mounts): so does this test.
function built(key){if(BUILT[key])return BUILT[key];const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));C.syncCompartments(s);C.remount(s);const S=C.computeStats(s);return BUILT[key]=C.fleetProfile(S,s.name,s);}
function duel(key,dist=1500){const a=C.fleetUnit('a',key,copy(built(key)),0),t=C.fleetUnit('t','imperial',copy(F.imperial.p),1);a.pos=[0,0,0];t.pos=[dist,0,0];a.yaw=0;t.yaw=Math.PI;a.velocity=[0,0,0];t.velocity=[0,0,0];a.order={...a.order,type:'attack',target:'t',fire:true};t.order={...t.order,type:'hold',fire:false};const b=C.fleetBattle([a,t],true);b.seed=1;return {a,t,b};}

test('the turret heat rule: w(f) = w0 + (W_MAX - w0) f^2, and V taken back from the rated power is the model volume of a plain turret',()=>{
 near(C.turretHeatLoss(.03,0),.03);near(C.turretHeatLoss(.03,1),C.GUN_HEAT.wMax);near(C.turretHeatLoss(.03,.5),.03+(C.GUN_HEAT.wMax-.03)*.25);
 const d=C.FITS.stl,h=C.turretHeatMount(d).heat;assert.ok(h,'a turbolaser carries its turret heat');near(h.w0,d.gunRule.coldLoss);near(h.v,d.gunRule.turretVolumeM3,1e-9);
 assert.deepEqual(copy(C.turretHeatMount(C.FITS.pd)),{},'a laser has no turret heat');
});

test('the example profiles: fed mounts carry their turret heat, fed modules the input of a volley, rates held by the plant',()=>{
 const p=built('cr90'),fed=p.surface.mounts.filter(m=>m.heat);assert.ok(fed.length>0);for(const m of fed){assert.ok(m.heat.v>0&&m.heat.w0>0);assert.ok(Number.isFinite(m.heatFrac));}
 assert.ok(p.modules.some(m=>m.k==='weapon'&&m.weaponFeedJ>0));assert.equal(p.profileVersion,C.FLEET_PROFILE_VERSION);
 for(const k of Object.keys(F)){const q=F[k].p;assert.ok(Number.isFinite(q.gunRateBest)&&q.gunRateBest>=0,k);}
});

test('a fast fed gun fires more than its one stored volley in a step, and its input is its charge plus its turret heat',()=>{
 const {a,b}=duel('cr90');let fired=0,steps=0,over=0;const fed=a.p.surface.mounts.filter(m=>m.heat);
 for(let s=0;s<120;s++){C.fleetTick(b,.25,{});const L=a.surfaceLastFire||{};for(const c of L.cells||[]){const m=fed.find(m=>m.id===c.fit);if(m&&c.energy>m.capacity*(1+1e-9))over++;}fired+=L.spent||0;steps++;}
 assert.ok(fired>0,'the corvette fires');assert.ok(over>0,'some step fired more than the one volley a fed gun keeps (1a held every gun to it)');
 assert.ok(fed.some(m=>C.surfaceTurretFill(a,m)>0),'the turrets warm up');
});

test('the turret heat is the battle copy\'s own: a plan committed twice does not share it',()=>{
 const {a,b}=duel('cr90');for(let s=0;s<40;s++)C.fleetTick(b,.25,{});const heat=a.surfaceTurretHeatJ;assert.ok(heat&&Object.values(heat).some(J=>J>0));
 const clone=C.combatClone(a);assert.notEqual(clone.surfaceTurretHeatJ,heat,'deep-copied with the banks');assert.deepEqual(copy(clone.surfaceTurretHeatJ),copy(heat));
 const before=copy(heat);clone.surfaceTurretHeatJ[Object.keys(heat)[0]]+=1e30;assert.deepEqual(copy(a.surfaceTurretHeatJ),before);
});

test('a turbolaser\'s charging room only takes room: losing it does not stop the gun',()=>{
 const {a}=duel('cr90'),m=a.p.surface.mounts.find(m=>m.heat);assert.ok(m);a.mods=a.p.modules.map((q,i)=>q.k==='capacitor'?0:1);
 near(C.surfaceCapacitorFactor(a,m),1);assert.notEqual(C.surfaceMountState(a,m).state,'蓄電設備破壊');
});

test('a craft laser fires at no more than its tube sheds and keeps its design rate as the trigger',()=>{
 const tie=C.fitSpec({k:'claser',boreM:.1,barrelM:.73,rateHz:4}).gunRule;near(tie.rateHz,4,1e-9);near(tie.ratedHz,4,1e-9);near(tie.heatFrac,2*tie.coldLoss,1e-6);
 const fast=C.fitSpec({k:'claser',boreM:.1,barrelM:.73,rateHz:10}).gunRule;assert.equal(fast.designRateHz,10);near(fast.rateHz,4,1e-9);
 const slow=C.fitSpec({k:'claser',boreM:.1,barrelM:.73,rateHz:1}).gunRule;near(slow.rateHz,1);assert.ok(slow.heatFrac<tie.heatFrac&&slow.heatFrac>=slow.coldLoss);
 assert.deepEqual(copy(C.turretHeatMount(C.fitSpec({k:'claser',boreM:.1,barrelM:.73,rateHz:4}))),{},'no turret heat for a craft gun');
});

test('a shield stays under fire for fireQuietS after a hit',()=>{
 const u=C.fleetUnit('s','cr90',copy(built('cr90')),0);u.shieldWear=u.shieldMax*.5;const s=C.fleetSystems(u);
 C.shieldRechargeStep(u,s,.25,{incomingShieldTT:1});const w0=u.shieldWear;C.shieldRechargeStep(u,s,.25,{incomingShieldTT:0});near(u.shieldWear,w0,1e-12);
 for(let x=0;x<C.SHIELD_MODEL.fireQuietS/.25+2;x++)C.shieldRechargeStep(u,s,.25,{incomingShieldTT:0});assert.ok(u.shieldWear<w0,'the wear comes back once the fire has stopped');
});
