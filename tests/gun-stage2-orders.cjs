// Gun stage 2 (2026-11-29): the ion guns and the switched guns follow the ships' order: auto, on or off, set for a ship, a task group or a
// combined task group (regression review 2026-11-29: a group's order did not reach them). The world is tests/point-defense-toggle-persistence.cjs's.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),copy=value=>JSON.parse(JSON.stringify(value));
function profile(){
 return {profileVersion:C.FLEET_PROFILE_VERSION,name:'Finite configuration carrier',hp:1e9,len:200,width:80,height:60,D:0,shieldBuffer:0,reserve:0,crewNeed:0,crewMax:0,crewCapacity:0,autoCrew:0,wCap:0,aa:0,aaArcs:Array(6).fill(0),gunArcs:Array(6).fill(0),ionArcs:Array(6).fill(0),gunBands:{long:Array(6).fill(0),mid:Array(6).fill(0),close:Array(6).fill(0)},msl:0,imsl:0,slots:0,launch:0,acc:1,maxSpeed:0,turnRate:0,
  modules:[{k:'reactor',part:1,port:'p1',domain:'main',share:1,size:1}],grid:{P:1e18,Pgen:1e18,Paux:0,fixed:0,cooling:0,De:0,Ds:0,Dw:0,domains:[{id:'main',P:1e18,sources:[{moduleIndex:0,P:1e18}],modules:[0]}]},
  propulsion:{version:C.PROPULSION_MODEL_VERSION,inputModelVersion:C.ENGINE_INPUT_MODEL_VERSION,conversionModelVersion:C.ENGINE_CONVERSION_MODEL_VERSION,massKg:1e6,conversionMassKg:1e6,engines:[],ratedThrustN:0,ratedAccelMps2:0,accelerationLimitMps2:0,structuralAccelerationLimitMps2:0,inertialFactor:1}};
}
function tactical(){
 const p=profile(),a=C.fleetUnit('own','own',p,0),b=C.fleetUnit('enemy','enemy',p,1);a.pos=[0,0,0];b.pos=[10000,0,0];const battle=C.fleetBattle([a,b],false);battle.seconds=5;return {p,a,b,battle};
}
function world(){
 const p=profile(),w=R.createWorld({region:'kuat',seed:17,sensors:false,designs:[{key:'test',name:'Finite configuration carrier',p,info:{mass:1000,capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'test',air:[],ground:[],troops:0},{design:'test',air:[],ground:[],troops:0}],[{design:'test',air:[],ground:[],troops:0}]]});
 const own=[...w.units.values()].filter(u=>u.side===0),enemy=[...w.units.values()].find(u=>u.side===1),group=w.groups.get(own[0].group);return {w,own,enemy,group};
}
const invalid=[null,0,1,'false','true',{},[]];


test('a ship and a task group take the ion and switched-gun orders; other values are refused',()=>{
 const f=world(),[u,sib]=f.own;
 assert.equal(R.orderUnit(f.w,u.id,{ion:'on'}),true);assert.equal(u.order.ion,'on');assert.equal(sib.order.ion,undefined);
 assert.equal(R.orderUnit(f.w,u.id,{heavy:'off'}),true);assert.equal(u.order.heavy,'off');
 const before=copy(u.order);for(const bad of ['yes',true,1,null])assert.equal(R.orderUnit(f.w,u.id,{ion:bad}),false);assert.deepEqual(copy(u.order),before);
 assert.equal(R.orderGroup(f.w,f.group.id,{ion:'off',heavy:'on'}),true);assert.ok(f.own.every(x=>x.order.ion==='off'&&x.order.heavy==='on'),'every ship of the group');assert.equal(f.enemy.order.ion,undefined);
 const g=copy(f.own.map(x=>x.order));assert.equal(R.orderGroup(f.w,f.group.id,{ion:'maybe'}),false);assert.deepEqual(copy(f.own.map(x=>x.order)),g);
 assert.deepEqual(JSON.parse(JSON.stringify(u.order)).ion,'off','the order survives a copy');
});
