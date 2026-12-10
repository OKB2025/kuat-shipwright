// 2026-12-05 (user spec「KUAT SHIPWRIGHT｜通常空間航行・交戦・燃料の式」), stage 1: the formulas and the design figure.
// Shield stowed: the wake resistance a_inf v / (v + v*); deployed: the resistance the game had, k(M) v. No speed limit, but the
// mass grows toward the speed of light (user's answer). The design condition is 7 days at 100 km/s with the shield stowed.
// 2026-12-08 (#92) EXPECTATIONS CHANGED, by the user's decisions of that day (tests/normal-space-cruise-2026-12-08.cjs has the new rules' own tests):
//  - 「質量に対しての相対性理論的な値があるはずだ」: above SHIELD_STOW.relativisticFromMps (30 km/s) the wake's resistance is the relativistic
//    figure (per rest mass, by the moving mass γM). At 100 km/s it is 6.5e-8 above the plain figure, so the checks at 100 km/s that
//    asked 1e-9 ask 1e-6; with it the resistance grows without end toward c, so every thrust settles at a speed below c (the old
//    figure had a ceiling, and a thrust above it had no settled speed), and a speed of c or more gives Infinity (never reached).
//  - 「巡航は艦隊で1番燃料を使わず遠くへ行ける速度になる」「警告を出すのは7日間の順行ではなく1時間の全力稼働が可能かどうかで」: the design's
//    cruise figure is the farthest-going speed (C.designCruise), not 100 km/s for 7 days; the 7-day fuel figure (C.wakeCruiseFuel), the
//    warnings cruise-fuel and cruise-thrust and their rows are gone, and the warning is full-power-fuel (one hour at full power).
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,rel=1e-9,msg='')=>assert.ok(Math.abs(a-b)<=rel*Math.max(Math.abs(a),Math.abs(b),1e-30),`${msg} ${a} vs ${b}`),G=9.80665,M0=1e10;

test('the wake resistance of the reference ship is the spec\'s: half its 0.10 G limit at 100 km/s, 4.90 GN',()=>{
 near(C.wakeHalfSpeed(M0),1e5);near(C.wakeLimitAccel(M0),.10*G);near(C.wakeResistanceAccel(M0,1e5),.05*G,1e-6);near(M0*C.wakeResistanceAccel(M0,1e5),4.903325e9,1e-6);assert.ok(C.wakeResistanceAccel(M0,1e5)>.05*G,'the relativistic figure is a little above the plain one');near(C.wakeResistanceAccel(M0,2e4),.10*G*2e4/(2e4+1e5),1e-12,'below 30 km/s the plain figure itself');
 assert.equal(C.wakeResistanceAccel(M0,0),0);near(C.wakeResistanceAccel(M0,-1e5),C.wakeResistanceAccel(M0,1e5),1e-12,'by the speed, not its sign');assert.equal(C.wakeResistanceAccel(M0,1e12),Infinity,'c or more: never reached');assert.ok(C.wakeResistanceAccel(M0,.9*299792458)>.10*G,'near c it passes the rest-mass limit');
 // a ship 8 times as heavy: the reach and the limit double, so at high speed its resistance a unit of mass is larger
 near(C.wakeLimitAccel(8*M0),.20*G);near(C.wakeHalfSpeed(8*M0),2e5);assert.ok(C.wakeResistanceAccel(8*M0,1e7)>C.wakeResistanceAccel(M0,1e7));
 for(const bad of [0,-1,NaN,Infinity])assert.equal(C.wakeResistanceAccel(bad,1e5),0);
});
test('the resistance follows the shield: the wake when stowed, k(M) v when deployed',()=>{
 const M=1.18e10,k=C.motionResistanceRate(M);near(k,.0583*C.THRUST_SCALE*C.MOTION_RESISTANCE.deployedK/* 2026-12-10 #102 (expectation changed): and deployedK (3) on top of it */ /* 2026-12-09 #97 D (expectation changed): the deployed resistance takes THRUST_SCALE with the thrust */,2e-3,'the Venator basis');
 near(C.motionResistanceAccel(M,300,false),k*300);near(C.motionResistanceAccel(M,300,true),C.wakeResistanceAccel(M,300));
 assert.ok(C.motionResistanceAccel(M,300,true)<C.motionResistanceAccel(M,300,false)/1000,'stowed is far weaker at battle speeds');
});
test('the speed a thrust settles at, and the time to coast down',()=>{
 const M=1.18e10,k=C.motionResistanceRate(M),a=2*G;near(C.motionEquilibriumSpeed(M,a,false),a/k);assert.ok(Math.abs(C.motionEquilibriumSpeed(M,a,false)-340/(C.THRUST_SCALE*C.MOTION_RESISTANCE.deployedK))<10/(C.THRUST_SCALE*C.MOTION_RESISTANCE.deployedK),'about 340 / (THRUST_SCALE × deployedK) m/s (2026-12-10 #102 (expectation changed): 18.5 m/s; was 340 / 2)')/* 2026-12-09 #97 D (expectation changed): the same 2 G against twice the resistance settles at half the speed (340 m/s before); a ship's own thrust is doubled too, so its top speed stays */;
 {const c=299792458;for(const a of [.10*G,2*G,1500*G]){const v=C.motionEquilibriumSpeed(M0,a,true);assert.ok(v>0&&v<c,`a thrust of ${a} settles below c: ${v}`);near(C.wakeResistanceAccel(M0,v),a,1e-6,'thrust equals resistance there');}assert.ok(C.motionEquilibriumSpeed(M0,2*G,true)>C.motionEquilibriumSpeed(M0,.10*G,true));}
 const v=C.motionEquilibriumSpeed(M0,.05*G,true);near(v,1e5,1e-6);near(C.wakeResistanceAccel(M0,v),.05*G,1e-9,'thrust equals resistance there');near(C.motionEquilibriumSpeed(M0,.001*G,true),1e5/99,1e-9,'below 30 km/s the closed form');
 near(C.motionCoastSeconds(M0,1e5,1e3,true)/86400,6.6036,1e-4,'about 6.6 days stowed');{const c=299792458,wv=w=>w/Math.sqrt(1+w*w/(c*c));let w=C.lorentzGamma(.5*c)*.5*c,t=0;while(wv(w)>.1*c){w-=C.wakeResistanceByMomentum(M0,w)*50;t+=50;}near(t,C.motionCoastSeconds(M0,.5*c,.1*c,true),1e-4,'from half the speed of light, against the momentum integrated');}near(C.motionCoastSeconds(M,1e5,1e3,false),Math.log(100)/k);assert.ok(Math.abs(C.motionCoastSeconds(M,1e5,1e3,false)-79/(C.THRUST_SCALE*C.MOTION_RESISTANCE.deployedK))<1)/* 2026-12-10 #102 (expectation changed): and deployedK, 4.3 s *//* 2026-12-09 #97 D (expectation changed): twice the deployed resistance, half the coast-down time (79 s before) */;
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
let made=null;const design=()=>{if(made)return made;/* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user「旧作例を使った試験はやめて」) */const ship=require('./helpers/user-dreadnought.cjs').ship(C);const S=C.computeStats(ship);return made={ship,S,profile:C.fleetProfile(S,'nebulonb',ship)};};
test('the design figures carry the cruise: the farthest-going speed, the thrust that holds it, the burns to reach it and stop, the time and the way the tank gives',()=>{
 const {S}=design(),w=S.wakeCruise;assert.ok(w,'the figure');assert.equal(w,S.propulsion.cruise);assert.ok(w.speedMps>0&&w.speedMps<w.topSpeedMps&&w.topSpeedMps<299792458);
 near(w.resistanceMps2,C.wakeResistanceAccel(w.massKg,w.speedMps),1e-12);near(w.forceN,w.massKg*w.resistanceMps2,1e-12);near(w.throttle,w.resistanceMps2/w.accelerationMps2,1e-12);
 assert.ok(w.throttle>0&&w.throttle<1,'held with part of the thrust: '+w.throttle);near(w.gamma,C.lorentzGamma(w.speedMps),1e-12);
 near(w.holdFuelW,w.idleFuelW+(w.fullFuelW-w.idleFuelW)*w.throttle,1e-12,'the fuel power of holding it: the idle plant and the share of the full thrust');assert.ok(w.idleFuelW>0&&w.idleFuelW<w.fullFuelW);
 near(w.burnSeconds,w.gamma*w.speedMps*(1/(w.accelerationMps2-w.resistanceMps2)+1/w.accelerationMps2),1e-12,'full throttle up to it and to a stop again');
 assert.equal(w.capacityKnown,true);near(w.holdSeconds,(S.fuel.capacityJ-w.fullFuelW*w.burnSeconds)/w.holdFuelW,1e-9,'what the two burns leave holds it this long');
 {const b={massKg:w.massKg,accelMps2:w.accelerationMps2,fullFuelW:w.fullFuelW,idleFuelW:w.idleFuelW};near(w.rangeM,C.cruiseRange(b,S.fuel.capacityJ,w.speedMps,0),1e-9);
  /* 2026-12-09 #97 (traffic control): "no speed goes farther than the cruise shown" held while the figure was the fuel-best speed. The
     figure shown is now held to the lane's controlled speed (140 km/s) when the fuel-best speed is over it, with every figure at that
     speed; the fuel-best speed is kept as freeSpeedMps, and it is that speed no other goes farther than. */
  const T=C.TRAFFIC_CONTROL,free=w.freeSpeedMps,far=C.cruiseRange(b,S.fuel.capacityJ,free,0);assert.equal(w.controlled,free>T.laneSpeedMps);assert.equal(w.speedMps,Math.min(free,T.laneSpeedMps));assert.ok(w.controlled,'this ship\'s fuel-best speed is over the control: '+free);
  for(const k of [.8,1.25])assert.ok(C.cruiseRange(b,S.fuel.capacityJ,free*k,0)<far,'no speed goes farther');assert.ok(w.rangeM<far,'at the controlled speed it gets less far than at its fuel-best speed');}
 assert.equal(S.wakeCruiseError,undefined);assert.equal(w.hours,undefined);assert.equal(w.needFuelJ,undefined);assert.equal(w.enduranceDays,undefined);
 assert.deepEqual(Object.keys(S.fuelPresets).sort(),Object.keys(C.HEAT_PRESETS).sort(),'the cruise is no new preset');
});
test('a tank short of one hour at full power is warned of, and the design is still a design',()=>{
 /* 2026-12-10 #102 (expectation changed): the 12-10 test ship's one tank lasts 4,083 s at full power, over the hour, so it has no warning; the warning is looked at on the same ship with
    its tank at 0.75 of its diameter and length (0.42 of its volume, about half an hour) */
 {const {S}=design();assert.ok(S.fullPowerSeconds>3600&&!S.warnings.some(x=>x.code==='full-power-fuel'),'the test ship as saved: over an hour, no warning: '+S.fullPowerSeconds);}
 const small=require('./helpers/user-dreadnought.cjs').ship(C);for(const p of small.parts)if(p.k==='fuel'){p.d*=.75;p.length*=.75;}
 const S=C.computeStats(small),warn=S.warnings.find(x=>x.code==='full-power-fuel');assert.ok(S.fullPowerSeconds>0);assert.equal(!!warn,S.fullPowerSeconds<C.WAKE_RESISTANCE.fullPowerHours*3600);assert.ok(warn,'the smaller tank holds minutes: '+S.fullPowerSeconds);
 assert.equal(warn.lv,'warn');assert.match(warn.text,/全力運転 1 時間/);assert.deepEqual(JSON.parse(JSON.stringify(warn.targets)),[{tab:'mod',group:C.PARTS.fuel.group,part:'fuel'}],'the list opens the tank (regression review 2026-12-06)');
 assert.ok(!S.warnings.some(x=>/^cruise-/.test(x.code||'')),'the 7-day cruise warnings are gone');assert.equal(C.wakeCruiseFuel,undefined);
 assert.ok(Number.isFinite(S.mass)&&S.mass>0&&S.cost>0);
});
test('the cruise follows the tank: more fuel, a faster cruise and a longer way; none known, the speed where a joule goes farthest',()=>{
 const {S,profile:p}=design(),a=C.designCruise(p,S.fuel),b=C.designCruise(p,{...S.fuel,capacityJ:S.fuel.capacityJ*100}),u=C.designCruise(p,{capacityKnown:false});
 near(a.speedMps,S.wakeCruise.speedMps,1e-6,'the fleet profile gives the design screen\'s figure');near(a.freeSpeedMps,S.wakeCruise.freeSpeedMps,1e-6);
 /* 2026-12-09 #97: the speeds compared are the fuel-best ones (freeSpeedMps); the speed shown is 140 km/s for all three of these */
 assert.ok(b.freeSpeedMps>a.freeSpeedMps&&b.rangeM>a.rangeM*10,`${b.freeSpeedMps} vs ${a.freeSpeedMps}`);for(const x of [a,b,u])assert.equal(x.speedMps,Math.min(x.freeSpeedMps,C.TRAFFIC_CONTROL.laneSpeedMps));
 assert.equal(u.capacityKnown,false);assert.equal(u.holdSeconds,null);assert.equal(u.rangeM,null);assert.ok(u.freeSpeedMps>b.freeSpeedMps,'with no tank to pay the two burns from, the steady optimum');assert.equal(C.designCruise(null,S.fuel),null);
});

// 2026-12-08 (#92): a weak plant has a cruise too (the old figure said「維持できません」of 100 km/s): what its thrust settles at is its top
// speed, and the cruise is below it. (The fixture: one nozzle left and shrunk with its machinery to 0.0004 of its size, as before.)
test('a weak plant cruises below the speed its thrust settles at, with no cruise warning',()=>{
 const ship=require('./helpers/user-dreadnought.cjs').ship(C,o=>{let n=0;o.parts=o.parts.filter(p=>!(p.k==='engine'&&n++>=1));for(const p of o.parts)if(p.k==='engine'){const k=.0004;p.d*=k;p.nozzleLength*=k;p.machineryLengthM*=k;p.machineryRadiusM*=k;p.machineryOffsetM*=k;delete p.ratedInputW;delete p.nozzleShare;delete p.engineMountSupport;}});
 const S=C.computeStats(ship),w=S.wakeCruise,full=design().S.wakeCruise;assert.ok(w,'the figure');assert.ok(w.accelerationMps2>0&&w.accelerationMps2<full.accelerationMps2/100,'the engine still pushes, weakly: '+w.accelerationMps2);
 near(w.topSpeedMps,C.wakeEquilibriumSpeed(w.massKg,w.accelerationMps2),1e-12);assert.ok(w.speedMps>0&&w.speedMps<w.topSpeedMps&&w.resistanceMps2<w.accelerationMps2);assert.ok(w.topSpeedMps<full.topSpeedMps);
 assert.ok(!S.warnings.some(x=>/^cruise-/.test(x.code||'')));
});
// Regression review 2026-12-06: the figures carry no craft mark, so the rule (ships only) is Core's, by the design itself.
// A design without engines has no figure either. (A craft with engines of its own was not built for this test; the craft
// here has none, so it shows the result, not which of the two rules gave it.)
test('a craft and a ship without engines get no cruise figure and no cruise or full-power warning',()=>{
 const craft=C.newShip({L:12,W:6,H:4},'craft','starfighter');assert.equal(C.isCraft(craft),true);const a=C.computeStats(craft);assert.equal(a.wakeCruise,null);assert.ok(!a.warnings.some(x=>/^cruise-|^full-power-fuel$/.test(x.code||'')));
 /* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user「旧作例を使った試験はやめて」) */const ship=require('./helpers/user-dreadnought.cjs').ship(C);ship.parts=ship.parts.filter(p=>p.k!=='engine'&&p.k!=='engineCore');
 const b=C.computeStats(ship);assert.equal(b.wakeCruise,null);assert.ok(!b.warnings.some(x=>/^cruise-/.test(x.code||'')));assert.equal(b.wakeCruiseError,undefined);
 assert.match(fs.readFileSync(path.join(root,'js/core.js'),'utf8'),/if\(!isCraft\(ship\)\)result\.cruise=designCruise\(p,p\.fuel\)/,'the cruise figure is skipped for a craft');
});
// Physics review 2026-12-06: the ends of the formulas, before the motion uses them (stage 2).
test('the ends: no stop is reached by coasting, the wake has a limit, a broken number moves nothing',()=>{
 assert.equal(C.motionCoastSeconds(1e10,1e5,0,true),Infinity);assert.equal(C.motionCoastSeconds(1e10,1e5,0,false),Infinity);assert.equal(C.motionCoastSeconds(1e10,0,0,true),0);assert.equal(C.motionCoastSeconds(1e10,1e3,1e4,true),0);
 assert.equal(C.wakeResistanceAccel(1e10,Infinity),Infinity)/* 2026-12-08: relativistic, no ceiling (the old check passed Infinity by its own tolerance) */;assert.equal(C.wakeResistanceAccel(1e10,NaN),0);assert.equal(C.wakeResistanceAccel(0,1e5),0);
 assert.equal(C.motionResistanceAccel(1e10,Infinity,false),Infinity,'deployed: endless with the speed');assert.equal(C.motionResistanceAccel(1e10,Infinity,true),Infinity);assert.equal(C.motionResistanceAccel(1e10,NaN,false),0);
 {const c=299792458,big=C.relativisticVelocityStep([0,0,0],[1e200,0,-1e200],1);assert.ok(big.every(Number.isFinite));near(Math.hypot(...big),c,1e-9,'a push too large for the numbers ends just under c, not at rest');assert.ok(Math.hypot(...big)<c&&big[0]>0&&big[2]<0);}
 const v=C.relativisticVelocityStep([1e5,NaN,0],[NaN,1,Infinity],1);assert.ok(v.every(Number.isFinite));near(v[0],1e5,1e-6);near(v[1],1,1e-6);assert.equal(v[2],0);
});
// 2026-12-06 browser check: the rows with figures stayed Japanese in the English screen (the entries were in the word
// list, not in the list of templates).
test('the cruise rows and warnings read in English with their figures',()=>{
 const vm=require('node:vm'),storage=new Map(),c=vm.createContext({navigator:{language:'en-US'},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},CustomEvent:function(type,init){this.type=type;this.detail=init?.detail;},dispatchEvent(){},console});c.window=c;c.globalThis=c;
 for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c,{filename:f});const i=c.KSI18n;assert.ok(i&&typeof i.t==='function','the translator');
 for(const s of ['巡航速度（シールド収納・最も遠くへ行ける速度）','1,088 km/s（光速の 0.36%）','42.5 km/s','巡航の維持推力','6.8×10⁹ N（主機の全力の 0.0056%）','6.8×10⁹ N（主機の全力の <0.0001%）','巡航速度までの加速と停止（全力）','今の貯蔵での巡航','巡航速度（最も遠くへ行ける速度）','巡航','ハイパーマターが全力運転 1 時間に足りません：今の貯蔵で 4.9 分。貯蔵庫を増やすか、圧縮を上げてください。']){const e=i.t(s);assert.ok(!/[぀-ヿ一-鿿]/.test(e),`${s} → ${e}`);}
 assert.match(i.t('ハイパーマターが全力運転 1 時間に足りません：今の貯蔵で 4.9 分。貯蔵庫を増やすか、圧縮を上げてください。'),/4\.9/);
});
