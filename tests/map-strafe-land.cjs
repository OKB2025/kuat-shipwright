// 2026-12-05 C-2 (user「古い判定、誤った判定を全て作り直して」; audit C-2): a strategic-map strafe lands as the fleet battle lands a craft's fire
// on a ship (fleetFire, fleetAirStep): only while the target's centre is within the gun's reach and the gun bears, by the common hit chance
// (no fire control, the aim thrown off by its own fire), and not while less than CRAFT_GUN_SOLUTION.minHit would land (Rts.strafeLand).
// Before, a strafe landed its 4 s of fire in full from wherever its guns first bore within 3 km, on a ship of any size.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),copy=v=>JSON.parse(JSON.stringify(v));
const ship=k=>{const t=C.fleetUnit('t',k,copy(F.designs[k].p),1);t.pos=[0,0,0];t.yaw=0;t.velocity=[0,0,0];return t;};
const S=C.CRAFT_HEAT.strafeS,laser=key=>R.craftLaserArcs(R.CRAFT[key]).find(a=>!(a.ionBoxM3>0)),reach=a=>C.craftLaserRule({k:a.k,boreM:a.boreM,barrelM:a.barrelM,rateHz:a.rateHz,nozzle:a.nozzle}).rangeM;
const craft=(key,pos,h,speed=0)=>({craft:key,pos,h,vel:h.map(x=>x*speed),laserGas:100});

test('out of the gun\'s reach nothing lands and nothing is fired; held still within it on a large ship nearly all of it lands',()=>{
 const a=laser('tie_ln'),r=reach(a);assert.ok(r>800&&r<900,`a TIE/ln laser reaches ${r} m`);
 assert.deepEqual({...R.strafeLand(craft('tie_ln',[-(r+200),0,0],[1,0,0]),ship('imperial'),a,r,S)},{fire:0,land:0},'out of reach');
 // 700 m above the Imperial I's centre (its top is about 220 m up): nose down, then nose up
 const L=R.strafeLand(craft('tie_ln',[0,700,0],[0,-1,0]),ship('imperial'),a,r,S);assert.equal(L.fire,1,'fires through the strafe');assert.ok(L.land>.95,`lands ${L.land}`);
 const back=R.strafeLand(craft('tie_ln',[0,700,0],[0,1,0]),ship('imperial'),a,r,S);assert.deepEqual({...back},{fire:0,land:0},'a fixed gun facing away does not bear');});

test('a small ship is missed more: the spread on its shadow, the aim thrown off by the craft\'s own fire, and fire held below the least share',()=>{
 const a=laser('xwing'),r=reach(a),big=R.strafeLand(craft('xwing',[-1000,0,0],[1,0,0]),ship('imperial'),a,r,S),small=R.strafeLand(craft('xwing',[-1000,0,0],[1,0,0]),ship('cr90'),a,r,S);
 assert.ok(big.land>.95,`ISD ${big.land}`);assert.ok(small.land<big.land*.6&&small.land>0,`CR-90 ${small.land}`);
 // the first moment is the common hit chance at the aim of the strafe's start; the craft's own fire throws it off from there
 const P={fireControl:false,systems:{targetCapacity:R.CRAFT.xwing.systems.targetCapacity}};assert.ok(P.systems.targetCapacity>0,'the X-wing\'s targeting computer');
 const first=C.gunHitChance({p:P,pos:[-1000,0,0],aim:C.AIM_MODEL.start},ship('cr90'),1000,r,1,C.gunSpreadRange(r,'close'));assert.ok(small.land<first,`${small.land} < ${first}`);
 // without its targeting computer it would land less again (the fleet battle's craft profile counts it as fire control)
 assert.ok(C.gunHitChance({p:{fireControl:false},pos:[-1000,0,0],aim:C.AIM_MODEL.start},ship('cr90'),1000,r,1,C.gunSpreadRange(r,'close'))<first*.6);
 // far enough that less than the least share would land: the craft holds its fire
 const far=R.strafeLand(craft('xwing',[-(r-50),0,0],[1,0,0]),ship('cr90'),a,r,S),k=C.gunHitChance({p:P,pos:[-(r-50),0,0],aim:C.AIM_MODEL.start},ship('cr90'),r-50,r,1,C.gunSpreadRange(r,'close'));
 assert.ok(k<C.CRAFT_GUN_SOLUTION.minHit,`${k}`);assert.deepEqual({...far},{fire:0,land:0},'held');});

test('a pass at speed lands only while in reach: about twice the reach over the speed, of the strafe\'s seconds',()=>{
 const a=laser('tie_ln'),r=reach(a),v=2000,L=R.strafeLand(craft('tie_ln',[-3000,0,0],[1,0,0],v),ship('imperial'),a,r,S),want=r/v/S/* from reach to the centre; past it a forward gun no longer bears on the centre's side */;
 assert.ok(L.fire>want*.8&&L.fire<want*2.2+.05,`fires ${L.fire} of the strafe (in reach ${(2*r/v/S).toFixed(3)})`);assert.ok(L.land<=L.fire+1e-12);});

test('the strafe\'s energy: landed by each gun\'s share, fired (what the power pays for) by its share of firing; a shot keeps its size',()=>{
 const t=ship('imperial'),s=craft('xwing',[-3000,0,0],[1,0,0],2000),before=R.squadWeaponEnergy(s,t,S),after=R.squadWeaponEnergy(s,t,S,true),L=R.strafeLand(s,t,laser('xwing'),reach(laser('xwing')),S);
 assert.ok(Math.abs(after.gun-before.gun*L.land)<=before.gun*1e-9,`${after.gun} = ${before.gun} × ${L.land}`);assert.ok(Math.abs(after.gun/after.gunShots-before.gun/before.gunShots)<=before.gun/before.gunShots*1e-9,'the shot');
 // a position, not a ship: what the bearing guns put out, as before
 assert.deepEqual(R.squadWeaponEnergy(s,[1000,0,0],S,true),R.squadWeaponEnergy(s,[1000,0,0],S));
 // the ion guns too (the Y-wing's)
 const y=craft('ywing',[-600,0,0],[1,0,0]),yb=R.squadWeaponEnergy(y,t,S),ya=R.squadWeaponEnergy(y,t,S,true);assert.ok(yb.ion>0&&ya.ion>0&&ya.ion<=yb.ion+1e-18,`${ya.ion} ${yb.ion}`);});

test('the map\'s strafes ask for it; the power budget is set by what is fired',()=>{
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
 assert.equal((core.match(/squadWeaponEnergy\((s|v), ?t, ?C\.CRAFT_HEAT\.strafeS, ?true\)/g)||[]).length,2,'the formation\'s strafe and the craft-by-craft one');
 assert.ok(/total=fired\+firedIon/.test(core));});
