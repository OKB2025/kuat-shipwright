// 2026-12-05 (user spec「KUAT SHIPWRIGHT｜通常空間航行・交戦・燃料の式」), stage 1: the formulas and the design figure.
// Shield stowed: the wake resistance a_inf v / (v + v*); deployed: the resistance the game had, k(M) v. No speed limit, but the
// mass grows toward the speed of light (user's answer). The design condition is 7 days at 100 km/s with the shield stowed.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,rel=1e-9,msg='')=>assert.ok(Math.abs(a-b)<=rel*Math.max(Math.abs(a),Math.abs(b),1e-30),`${msg} ${a} vs ${b}`),G=9.80665,M0=1e10;

test('the wake resistance of the reference ship is the spec\'s: half its 0.10 G limit at 100 km/s, 4.90 GN',()=>{
 near(C.wakeHalfSpeed(M0),1e5);near(C.wakeLimitAccel(M0),.10*G);near(C.wakeResistanceAccel(M0,1e5),.05*G);near(M0*C.wakeResistanceAccel(M0,1e5),4.903325e9,1e-9);
 assert.equal(C.wakeResistanceAccel(M0,0),0);near(C.wakeResistanceAccel(M0,-1e5),.05*G,1e-12,'by the speed, not its sign');assert.ok(C.wakeResistanceAccel(M0,1e12)<.10*G);
 // a ship 8 times as heavy: the reach and the limit double, so at high speed its resistance a unit of mass is larger
 near(C.wakeLimitAccel(8*M0),.20*G);near(C.wakeHalfSpeed(8*M0),2e5);assert.ok(C.wakeResistanceAccel(8*M0,1e7)>C.wakeResistanceAccel(M0,1e7));
 for(const bad of [0,-1,NaN,Infinity])assert.equal(C.wakeResistanceAccel(bad,1e5),0);
});
test('the resistance follows the shield: the wake when stowed, k(M) v when deployed',()=>{
 const M=1.18e10,k=C.motionResistanceRate(M);near(k,.0583,2e-3,'the Venator basis');
 near(C.motionResistanceAccel(M,300,false),k*300);near(C.motionResistanceAccel(M,300,true),C.wakeResistanceAccel(M,300));
 assert.ok(C.motionResistanceAccel(M,300,true)<C.motionResistanceAccel(M,300,false)/1000,'stowed is far weaker at battle speeds');
});
test('the speed a thrust settles at, and the time to coast down',()=>{
 const M=1.18e10,k=C.motionResistanceRate(M),a=2*G;near(C.motionEquilibriumSpeed(M,a,false),a/k);assert.ok(Math.abs(C.motionEquilibriumSpeed(M,a,false)-340)<10,'about 340 m/s');
 assert.equal(C.motionEquilibriumSpeed(M0,.10*G,true),Infinity,'at the wake limit there is no finite speed');assert.equal(C.motionEquilibriumSpeed(M0,2*G,true),Infinity);
 const v=C.motionEquilibriumSpeed(M0,.05*G,true);near(v,1e5);near(C.wakeResistanceAccel(M0,v),.05*G,1e-12,'thrust equals resistance there');
 near(C.motionCoastSeconds(M0,1e5,1e3,true)/86400,6.6036,1e-4,'about 6.6 days stowed');near(C.motionCoastSeconds(M,1e5,1e3,false),Math.log(100)/k);assert.ok(Math.abs(C.motionCoastSeconds(M,1e5,1e3,false)-79)<1);
 // the closed form against a numerical integration of dv/dt = -a_wake
 let u=1e5,t=0;const dt=5;while(u>5e4){u-=C.wakeResistanceAccel(M0,u)*dt;t+=dt;}near(t,C.motionCoastSeconds(M0,1e5,5e4,true),1e-3,'integrated');
 assert.equal(C.motionCoastSeconds(M0,1e3,1e5,true),0);
});
test('no speed limit, but a thrust never takes a ship to the speed of light',()=>{
 const c=299792458;let v=[0,0,0];v=C.relativisticVelocityStep(v,[10,0,0],1);near(v[0],10,1e-12,'far below c it is v + a dt');
 v=C.relativisticVelocityStep([3e5,4e5,0],[0,0,0],100);near(v[0],3e5,1e-12);near(v[1],4e5,1e-12,'no force, no change');
 v=[0,0,0];for(let i=0;i<1000;i++)v=C.relativisticVelocityStep(v,[1e6,0,0],1e3);assert.ok(v[0]<c&&v[0]>.99*c,String(v[0]/c));
 // constant proper force from rest: w = a t, v = a t / sqrt(1 + (a t / c)^2)
 v=[0,0,0];for(let i=0;i<100;i++)v=C.relativisticVelocityStep(v,[0,3e4,0],100);near(v[1],3e8/Math.sqrt(1+(3e8/c)**2),1e-9);
 // slowing down works the same way, and a speed already at c is brought back under it
 v=C.relativisticVelocityStep([.9*c,0,0],[-1e5,0,0],10);assert.ok(v[0]<.9*c);assert.ok(Math.hypot(...C.relativisticVelocityStep([c,0,0],[1,0,0],1))<c);
});
// An old saved design (the game has no example ships since 2026-12-05).
let made=null;const design=()=>{if(made)return made;/* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user「旧作例を使った試験はやめて」) */const ship=require('./helpers/user-dreadnought.cjs').ship(C);return made={ship,S:C.computeStats(ship)};};
test('the design figures carry the 7-day cruise: the thrust that holds 100 km/s stowed, the fuel it takes, the days the tank gives',()=>{
 const {S}=design(),w=S.wakeCruise;assert.ok(w,'the figure');assert.equal(w.speedMps,1e5);assert.equal(w.hours,168);
 near(w.resistanceMps2,C.wakeResistanceAccel(w.massKg,1e5),1e-12);near(w.forceN,w.massKg*w.resistanceMps2,1e-12);
 assert.ok(w.holds&&w.throttle>0&&w.throttle<1,'held with part of the thrust: '+w.throttle);near(w.accelerationMps2,w.resistanceMps2,2e-3,'the thrust found equals the resistance');
 // physics review 2026-12-06: the engines push with the holding thrust itself (M·a), as the spec says — not with 500 times it (the fleet battle's acceleration scale)
 // physics re-review 2026-12-06: checked without a condition (the scaled solve had no thrust figure, so a conditional check passed it), and the engines' power is far below the ordinary cruise preset's
 assert.ok(Number.isFinite(w.thrustN),'the thrust of the solve');near(w.thrustN,w.forceN,5e-3,'the engines\' thrust is the holding thrust');assert.ok(w.enginesW>0&&w.enginesW<S.fuelPresets.cruise.generatedElectricalW,'the engines draw part of the plant');near(w.equilibriumSpeedMps,1e5,1e-12);assert.equal(S.wakeCruiseError,undefined);
 near(w.fuelPowerW,w.generatedElectricalW*(1+C.HEAT.waste.reactor),1e-9,'generation and the reactors\' conversion loss');
 assert.ok(w.generatedElectricalW>=(w.enginesW+w.fixedW+w.coolingW)*(1-1e-6),'propulsion, services and cooling are generated');
 near(w.needFuelJ,w.fuelPowerW*604800,1e-12);near(w.needFuelKg,w.needFuelJ/S.fuel.specificEnergyJPerKg,1e-12);near(w.needFuelM3,w.needFuelKg/22590,1e-12);
 near(w.enduranceDays,S.fuel.capacityJ/w.fuelPowerW/86400,1e-12);assert.equal(w.enough,w.enduranceDays>=7);
 // the shield and the guns draw nothing on this cruise, so it burns less than the ordinary cruise preset at this thrust or more
 assert.ok(w.fuelPowerW<S.fuelPresets.cruise.fuelPowerW,`${w.fuelPowerW} vs ${S.fuelPresets.cruise.fuelPowerW}`);
 assert.deepEqual(Object.keys(S.fuelPresets).sort(),Object.keys(C.HEAT_PRESETS).sort(),'the cruise is no new preset');
});
test('a tank short of 7 days is warned of, and the design is still a design',()=>{
 const {S}=design(),w=S.wakeCruise,warn=S.warnings.find(x=>x.code==='cruise-fuel');assert.equal(!!warn,w.enough===false);if(warn){assert.equal(warn.lv,'warn');assert.match(warn.text,/7日間の巡航/);assert.deepEqual(JSON.parse(JSON.stringify(warn.targets)),[{tab:'mod',group:C.PARTS.fuel.group,part:'fuel'}],'the list opens the tank (regression review 2026-12-06)');}
 assert.ok(Number.isFinite(S.mass)&&S.mass>0&&S.cost>0);
});
test('the 7-day figure follows the tank and the plant',()=>{
 const base={speedMps:1e5,hours:168,fuelPowerW:2e20},fuel={capacityKnown:true,capacityJ:2e20*86400*14,specificEnergyJPerKg:8e16};
 const a=C.wakeCruiseFuel(fuel,base);near(a.enduranceDays,14);assert.equal(a.enough,true);near(a.needFuelM3,2e20*604800/8e16/22590);
 const b=C.wakeCruiseFuel({...fuel,capacityJ:fuel.capacityJ/4},base);near(b.enduranceDays,3.5);assert.equal(b.enough,false);
 const u=C.wakeCruiseFuel({capacityKnown:false,specificEnergyJPerKg:8e16},base);assert.equal(u.enduranceDays,null);assert.equal(u.enough,null);assert.equal(C.wakeCruiseFuel(fuel,null),null);
});

// Reviews 2026-12-06. A plant that cannot hold the speed: the figure says so, what it reaches is below the cruise speed and comes
// from the solve with its cooling on, and the fuel row still stands. (This design's engines give all or nothing when shrunk —
// measured /tmp/ks-verify/20261206-wake2/hold5: thrust 0 below a size — so the case between, a thrust above 0 and below the
// need, is checked by the formula in the test of the settled speed above, not by a design.)
test('a plant that cannot hold the cruise speed is told so, with the speed it reaches',()=>{
 /* 2026-12-08 fixture changed (user「旧作例を使った試験はやめて」): the Dreadnought-class the user rebuilt, in place of the old Nebulon-B. One nozzle is left and
    shrunk with its machinery to 0.0004 of its size in the saved design (the old test shrank the Nebulon-B's to 0.006; this ship's plant is far
    stronger, and at 0.006 one nozzle still holds the cruise speed at 0.8 % of its output). */
 const ship=require('./helpers/user-dreadnought.cjs').ship(C,o=>{let n=0;o.parts=o.parts.filter(p=>!(p.k==='engine'&&n++>=1));for(const p of o.parts)if(p.k==='engine'){const k=.0004;p.d*=k;p.nozzleLength*=k;p.machineryLengthM*=k;p.machineryRadiusM*=k;p.machineryOffsetM*=k;delete p.ratedInputW;delete p.nozzleShare;delete p.engineMountSupport;}});
 const S=C.computeStats(ship),w=S.wakeCruise;assert.ok(w,'the figure');assert.equal(w.holds,false);assert.equal(w.throttle,1,'at full');assert.ok(w.accelerationMps2>0&&w.equilibriumSpeedMps>0,'the engine still pushes: a speed is reached, not a ship with no thrust (physics review 2026-12-08)');assert.ok(w.accelerationMps2<w.resistanceMps2);assert.ok(w.equilibriumSpeedMps<1e5);near(w.equilibriumSpeedMps,C.wakeEquilibriumSpeed(w.massKg,w.accelerationMps2),1e-12);
 assert.ok(w.coolingW>0,'solved with the cooling on');assert.ok(w.needFuelM3>0);assert.ok(S.warnings.some(x=>x.code==='cruise-thrust'));assert.ok(!S.warnings.some(x=>x.code==='cruise-fuel'),'one warning, the thrust');
});
// Regression review 2026-12-06: the figures carry no craft mark, so the rule (ships only) is Core's, by the design itself.
// A design without engines has no figure either. (A craft with engines of its own was not built for this test; the craft
// here has none, so it shows the result, not which of the two rules gave it.)
test('a craft and a ship without engines get no cruise figure and no cruise warning',()=>{
 const craft=C.newShip({L:12,W:6,H:4},'craft','starfighter');assert.equal(C.isCraft(craft),true);const a=C.computeStats(craft);assert.equal(a.wakeCruise,null);assert.ok(!a.warnings.some(x=>/^cruise-/.test(x.code||'')));
 /* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user「旧作例を使った試験はやめて」) */const ship=require('./helpers/user-dreadnought.cjs').ship(C);ship.parts=ship.parts.filter(p=>p.k!=='engine'&&p.k!=='engineCore');
 const b=C.computeStats(ship);assert.equal(b.wakeCruise,null);assert.ok(!b.warnings.some(x=>/^cruise-/.test(x.code||'')));assert.equal(b.wakeCruiseError,undefined);
 assert.match(fs.readFileSync(path.join(root,'js/core.js'),'utf8'),/profile\.cores\?\.length\)&&!isCraft\(ship\)/,'the cruise solve is skipped for a craft');
});
// Physics review 2026-12-06: the ends of the formulas, before the motion uses them (stage 2).
test('the ends: no stop is reached by coasting, the wake has a limit, a broken number moves nothing',()=>{
 assert.equal(C.motionCoastSeconds(1e10,1e5,0,true),Infinity);assert.equal(C.motionCoastSeconds(1e10,1e5,0,false),Infinity);assert.equal(C.motionCoastSeconds(1e10,0,0,true),0);assert.equal(C.motionCoastSeconds(1e10,1e3,1e4,true),0);
 near(C.wakeResistanceAccel(1e10,Infinity),C.wakeLimitAccel(1e10),1e-12);assert.equal(C.wakeResistanceAccel(1e10,NaN),0);assert.equal(C.wakeResistanceAccel(0,1e5),0);
 assert.equal(C.motionResistanceAccel(1e10,Infinity,false),Infinity,'deployed: endless with the speed');near(C.motionResistanceAccel(1e10,Infinity,true),C.wakeLimitAccel(1e10),1e-12);assert.equal(C.motionResistanceAccel(1e10,NaN,false),0);
 {const c=299792458,big=C.relativisticVelocityStep([0,0,0],[1e200,0,-1e200],1);assert.ok(big.every(Number.isFinite));near(Math.hypot(...big),c,1e-9,'a push too large for the numbers ends just under c, not at rest');assert.ok(Math.hypot(...big)<c&&big[0]>0&&big[2]<0);}
 const v=C.relativisticVelocityStep([1e5,NaN,0],[NaN,1,Infinity],1);assert.ok(v.every(Number.isFinite));near(v[0],1e5,1e-6);near(v[1],1,1e-6);assert.equal(v[2],0);
});
// 2026-12-06 browser check: the rows with figures stayed Japanese in the English screen (the entries were in the word
// list, not in the list of templates).
test('the cruise rows and warnings read in English with their figures',()=>{
 const vm=require('node:vm'),storage=new Map(),c=vm.createContext({navigator:{language:'en-US'},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},CustomEvent:function(type,init){this.type=type;this.detail=init?.detail;},dispatchEvent(){},console});c.window=c;c.globalThis=c;
 for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c,{filename:f});const i=c.KSI18n;assert.ok(i&&typeof i.t==='function','the translator');
 for(const s of ['巡航の維持推力（シールド収納・100 km/s）','6.8×10⁹ N（主機の入力の 0.01%）','維持できません（釣り合う速度 42.0 km/s）','7日間の巡航に必要なハイパーマター','今の貯蔵での巡航日数','5.2 日（7日に不足）','12 日分','6.8×10⁹ N（主機の入力の <0.0001%）','ハイパーマターが7日間の巡航（シールド収納・100 km/s）に足りません：今の貯蔵で 5.2 日。','シールド収納での艦隊巡航速度（100 km/s）を主機で維持できません。','ハイパーマターが7日間の巡航（シールド収納・100 km/s）に足りません：必要 376,983 m³、今の貯蔵で 5.2 日。']){const e=i.t(s);assert.ok(!/[぀-ヿ一-鿿]/.test(e),`${s} → ${e}`);}
 assert.match(i.t('5.2 日（7日に不足）'),/5\.2/);
});
