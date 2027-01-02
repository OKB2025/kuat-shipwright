// 2026-12-07 (user「照準処理能力の対象に点防御は数えないで。点防御は自己完結したCIWS」; asked whether the point defence's interception should
// keep the ship's aim, the user chose 「艦の照準から切り離す」): the fleet battle's and the strategic map's point defence hit the craft and the
// rounds they intercept at a standard accuracy of their own (Core.pointDefenseHitChance: GUN_ACCURACY.reference.acc, their own fire control
// working, the aim settled). Before, they used the ship's accuracy (sensors, bridges, the targeting share fireK), the state of its
// fire-control rooms (gunControl) and the main guns' aim convergence (u.aim, aimFactor). The mount's damage, the crew short and the share
// of the mounts facing the target still count (the callers apply them).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}},performance});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const C=vm.runInContext('Core',cx),copy=x=>JSON.parse(JSON.stringify(x)),src=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
// A 500 m box with a point-defence gun on its top face (the pattern of tests/pd-facing-fire-table-2026-12-07.cjs).
let made=null;
function profile(){
 if(!made){const ship=C.newShip({L:500,W:300,H:160,plan:'rect',sec:'rect'},'PD own aim');
  ship.parts=[{id:1,k:'gen',d:100,c:[250,80,0]},{id:3,k:'fuel',d:40,c:[100,80,0]},{id:4,k:'pump',d:21,c:[250,80,-75]}];
  ship.fits=[{id:2,k:'pd',p:[250,160,0],a:2,ped:0,base:0,low:0,float:false}];ship.nextId=10;/* 2026-12-08 #82 (user「レーザーガスを貯蔵区画に統合」): the laser-gas device is retired; the same 64000 m³ of gas is held by a storage zone */require('./helpers/store-gas.cjs').loadGas(C,ship,64000);made=C.fleetProfile(C.computeStats(ship),ship.name,ship);}
 return copy(made);
}
const round=pos=>{const L=C.POINT_DEFENSE.roundLen*C.POINT_DEFENSE.barrage;return {pos,velocity:[0,-100,0],p:{len:L,width:L,height:L}};};

test('the point defence\'s own hit chance does not follow the ship\'s accuracy, fire control or aim',()=>{
 const d=1500,t=round([0,d,0]),at=(acc,fireControl,aim)=>{const p=profile();p.acc=acc;p.fireControl=fireControl;const u=C.fleetUnit('own','own',p,0);u.pos=[0,0,0];u.aim=aim;return u;};
 // 2026-12-18 #152 expectation changed (user「航空機の速度がだいぶ上がってるので更に点防御の射程を伸ばして」→「20 km」: the reach went to 20 km and the aim was kept, so the reference chance is taken with the spread of the old 3 km reach)
 const ref=C.gunHitChance({pos:[0,0,0],p:{acc:C.GUN_ACCURACY.reference.acc,fireControl:true},aim:1},t,d,C.MISSILE_FLIGHT.pdRange,1,3000);assert.ok(ref>0&&ref<1,'a chance between 0 and 1: '+ref);
 for(const [acc,fc,aim] of [[.3,false,0],[.3,true,.5],[.92,true,1],[.7041666666666667,false,.2]]){
  const u=at(acc,fc,aim);assert.equal(C.pointDefenseHitChance(u,t,d,C.MISSILE_FLIGHT.pdRange),ref,`acc ${acc}, fire control ${fc}, aim ${aim}`);
 }
 // The ship's own gun chance still follows them (its turbolasers are not affected).
 const low=at(.3,false,0),high=at(.92,true,1);assert.ok(C.gunHitChance(low,t,d,C.MISSILE_FLIGHT.pdRange,0)<C.gunHitChance(high,t,d,C.MISSILE_FLIGHT.pdRange,1));
 assert.equal(C.pointDefenseHitChance(at(.5,true,1),t,C.MISSILE_FLIGHT.pdRange+1,C.MISSILE_FLIGHT.pdRange),0,'nothing beyond its reach');
});

test('a salvo takes the same fire from a ship with poor or fine aim',()=>{
 const shotAt=(acc,fireControl,aim)=>{const p=profile();p.acc=acc;p.fireControl=fireControl;const own=C.fleetUnit('own','own',p,0),foe=C.fleetUnit('foe','enemy',profile(),1);
  own.pos=[0,0,0];foe.pos=[0,0,20000];own.yaw=foe.yaw=0;own.order.fire=foe.order.fire=false;foe.manual=true;own.aim=aim;
  const b=C.fleetBattle([own,foe],true),m={id:'m1',salvo:'m1',team:foe.team,side:foe.side,from:foe.id,target:own.id,n:1,tt:25,kind:'shipMsl',pos:[0,1500,0],vel:[0,-100,0],s:100,top:100,life:60,range:60000,traveled:0};
  (b.missiles||(b.missiles=[])).push(m);C.fleetTick(b,.25,{collide:false});return m.pdShotAt||0;};
 const fine=shotAt(.92,true,1);assert.ok(fine>0,'engaged');
 for(const [acc,fc,aim] of [[.3,false,0],[.45,false,.5],[.7041666666666667,true,.1]])assert.ok(Math.abs(shotAt(acc,fc,aim)-fine)<=fine*1e-12,`acc ${acc}, fire control ${fc}, aim ${aim}`);
});

test('every point-defence interception takes its own aim (fleet battle craft and salvos, strategic map)',()=>{
 const uses=src.match(/pointDefenseHitChance\(/g)||[];assert.ok(uses.length>=4,'defined and called at the three interceptions: '+uses.length);
 // No interception multiplies the ship's gun chance by the point defence's hit any more.
 assert.doesNotMatch(src,/gunHitChance\([^;]*\)\*POINT_DEFENSE\.hit/);assert.doesNotMatch(src,/C\.gunHitChance\(x,[^;]*\)\s*\*\s*C\.POINT_DEFENSE\.hit/);
 const craft=src.slice(src.indexOf('function fleetCraftCasualties('),src.indexOf('function fleetCraftCasualties(')+6000);assert.match(craft,/const hit=pointDefenseHitChance\(x,u,d,reach\)/);
 assert.match(src,/return C\.fleetTick\(b,dt,\{rules:RULES,sector:/);
 assert.match(src,/pointDefenseHitChance\(x,\{pos:m\.pos,velocity:m\.vel,p\},a\.d,MISSILE_FLIGHT\.pdRange,mount\)/);
});
