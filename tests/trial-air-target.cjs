// 2026-12-04 C-5 (docs/judgment-audit-2026-12-04.md; user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」; physics review): Core takes no
// craft from the flown ship's abstract point defence (opts.boltGuns), as the trial's turrets shoot the enemy craft it draws
// (tests/trial-pd-craft-once.cjs). The trial drew a carrier's squadron at the standing order's target, which need not be the ship Core's
// craft attack: with no order target, or a stale one, Core still picks a target (u.firingAt) and its craft hurt the flown ship while the
// trial drew them circling their carrier, out of the turrets' reach. js/app.js spaceAirTarget now draws them at u.firingAt.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const cut=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>=0,name);const j=app.indexOf('\nfunction ',i+1);return app.slice(i,j);};
const cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
vm.runInContext(cut('spaceAirTarget')+'\nthis.spaceAirTarget=spaceAirTarget;',cx);
const C=vm.runInContext('Core',cx),spaceAirTarget=cx.spaceAirTarget,live=u=>u&&!u.dead&&!u.absent&&!u.warp;
// The fixture of tests/trial-pd-craft-once.cjs: a flown pure point-defence battery and an attacker with eight craft aloft.
function battery(){
 const zeros=()=>Array(6).fill(0),P=C.TT*1000;
 return {profileVersion:C.FLEET_PROFILE_VERSION,name:'Pure point-defence battery (test fixture)',len:100,width:40,height:30,mass:1e9,hp:1e9,acc:1,D:0,shieldBuffer:0,reserve:0,crewNeed:0,crewMax:0,autoCrew:0,maxSpeed:0,turnRate:0,wCap:1000,aa:6,aaArcs:Array(6).fill(6),aaCh:4,gunArcs:zeros(),ionArcs:zeros(),gunBands:{long:zeros(),mid:zeros(),close:zeros()},msl:0,imsl:0,slots:0,launch:0,
  modules:[{k:'reactor',part:1,port:'p1',domain:'main',size:1,share:1},{k:'weapon',fit:2,port:'f2',domain:'main',size:1,share:1,pd:true,weaponPowerW:25*C.TT,powerConnected:true}],grid:{P,Pgen:P,fixed:0,cooling:0,De:0,Ds:0,Dw:C.TT*100,domains:[{id:'main',P,sources:[{moduleIndex:0,P}],modules:[0,1]}],powerPaths:[{from:'p1',to:'f2',cap:P,ok:true}]},propulsion:{version:C.PROPULSION_MODEL_VERSION,inputModelVersion:C.ENGINE_INPUT_MODEL_VERSION,conversionModelVersion:C.ENGINE_CONVERSION_MODEL_VERSION,massKg:1e12,conversionMassKg:1e12,engines:[],ratedThrustN:0,ratedAccelMps2:0,accelerationLimitMps2:0,structuralAccelerationLimitMps2:0,inertialFactor:1}};
}
function fixture(order){
 const p=battery(),q=JSON.parse(JSON.stringify(p));q.aa=0;q.aaArcs=Array(6).fill(0);
 const u=C.fleetUnit('defender','own',p,0),enemy=C.fleetUnit('attacker','enemy',q,1);u.pos=[0,0,0];enemy.pos=[12000,0,0];u.yaw=0;enemy.yaw=Math.PI;u.order.fire=false;C.setAutomaticPointDefense(u,true);
 u.manual=true;enemy.air=8;Object.assign(enemy.order,order);const battle=C.fleetBattle([u,enemy],true);
 C.fleetTick(battle,.25,{collide:false,boltGuns:new Set([u.id])});return {u,enemy,battle,byId:new Map(battle.units.map(x=>[x.id,x]))};
}

test('the squadron is drawn at the ship Core\'s craft attack, not at a missing or stale order target',()=>{
 for(const [label,order] of [['no order target',{}],['a stale order target',{target:'gone'}]]){
  const f=fixture(order);
  assert.equal(f.enemy.firingAt,f.u.id,label+': Core attacks the flown ship');
  assert.equal(f.enemy.air,8,label+': and takes no craft from its abstract point defence (C-5)');
  assert.equal(f.byId.get(f.enemy.order.target)??null,null,label+': the order\'s target names no ship, where the trial drew them before (circling their carrier)');
  assert.equal(spaceAirTarget(f.enemy,f.byId,live),f.u,label+': drawn at the flown ship, so its turrets meet them');
 }
});

test('with no target in Core, or a sunk one, the order\'s target, as before; never a friend',()=>{
 const f=fixture({target:'defender',fire:false});
 assert.equal(f.enemy.firingAt??null,null,'holding fire: Core has no target');
 assert.equal(spaceAirTarget(f.enemy,f.byId,live),f.u,'the order\'s target');
 const friend={id:'friend',team:f.enemy.team};f.byId.set('friend',friend);f.enemy.firingAt='friend';
 assert.equal(spaceAirTarget(f.enemy,f.byId,live),f.u,'a friend is no target: the order\'s target');
 const sunk={id:'sunk',team:f.u.team,dead:true};f.byId.set('sunk',sunk);f.enemy.firingAt='sunk';
 assert.equal(spaceAirTarget(f.enemy,f.byId,live),f.u,'Core\'s target sunk since its step (regression review 2026-12-04): the order\'s target, not circling the carrier');
 const other={id:'other',team:f.u.team};f.byId.set('other',other);f.enemy.firingAt='other';f.enemy.manual=true;
 assert.equal(spaceAirTarget(f.enemy,f.byId,live),f.u,'a flown carrier (Core picks it no target): a firingAt left from before it was flown is not read, its order is (physics review 2026-12-04)');
 f.enemy.manual=false;assert.equal(spaceAirTarget(f.enemy,f.byId,live),other,'the same carrier not flown: Core\'s target');
 f.enemy.firingAt=null;f.u.dead=true;assert.equal(spaceAirTarget(f.enemy,f.byId,live),null,'nothing alive: no target');
});
