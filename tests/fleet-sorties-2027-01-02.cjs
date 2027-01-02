'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const assert=require('node:assert/strict'),{test}=require('node:test'),B=require('./helpers/bundled-craft.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const cx=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])
 vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx);
const designs=['imperial','venator'].map(key=>{
 const data=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'prepared.json.gz'))),
  (_,v)=>v&&typeof v.$num==='string'?Number(v.$num):v);
 const p=data.profile;return {key,name:key,p:C.emptyDesignProfile(p),info:R.designInfo(data.displayStats,p)};
});
const shuttle=R.exampleCraftKeys.lambda_shuttle;
const load=[B.tie_sa,B.tie_ln,B.tie_ln,B.tie_in,shuttle];
function scene({air=load,cap=5,mixed=true,sensors=false,carriers=1}={}){
 const w=R.createWorld({region:'kuat',seed:77,sensors,convoyMode:false,designs,
  sides:[{faction:'empire',ai:false,air:'standard'},{faction:'republic',ai:false,air:'standard'}],
  fleets:[Array.from({length:carriers},()=>({design:'imperial',air:air.map((craft,i)=>({craft,n:4,wingNo:mixed?1:i+1})),ground:[],troops:0})),
   [{design:'venator',air:[{craft:B.xwing,n:1,wingNo:1}],ground:[],troops:0}]]});
 const ships=[...w.units.values()],home=ships[0],enemy=ships.at(-1),sys=home.sys;
 for(const g of w.groups.values())Object.assign(g,{sys,inbound:null,order:{type:'hold'}});
 for(const u of ships)Object.assign(u,{sys,pos:[u.side?60000:0,0,u.side?0:ships.indexOf(u)*5000],yaw:u.side?Math.PI:0,manual:true,
  velocity:[0,0,0],warp:null,jump:null,order:{...u.order,type:'hold',fire:false,autoPointDefense:false}});
 home.p={...home.p,airCtl:cap};delete home._ctl;
 for(const s of w.squads.values()){s.sys=sys;s.pos=[...w.units.get(s.home).pos];}
 const ours=home.squads.map(id=>w.squads.get(id)),foe=w.squads.get(enemy.squads[0]),wing=w.wings.get(ours[0].wing);
 R.orderWing(w,foe.wing,{type:'standby'});
 const step=n=>{for(let i=0;i<n;i++)R.step(w,.25);};
 const plan=()=>R.aiWing(w,wing,home);
 const mission=s=>w.wings.get(s.wing).sections?.[s.section]?.auto;
 function contact(v,x=20000){
  R.orderWing(w,foe.wing,{type:'strike',target:home.id});
  Object.assign(foe,{sys,state:'out',pos:[x,1000,0],ops:null,h:C.norm(v),vel:v,launched:w.time});
  plan();
 }
 step(2);
 return {w,sys,home,enemy,ours,wing,foe,step,plan,mission,contact};
}
test('mixed wing gets an attack, an escort, a midpoint screen and a cold deck without changing its roster',()=>{
 const {ours,wing,mission,plan,home,w}=scene();plan();
 assert.deepEqual(Array.from(ours,s=>mission(s)?.airMission),['strike','strike-escort','screen','reserve','hold']);
 assert.equal(mission(ours[1]).escortWing,wing.id);
 assert.ok(Math.abs(mission(ours[2]).point[0]-30000)<100);
 assert.equal(wing.squads.length,5);assert.equal(R.airCtlCap(w,home),5);
});
test('a crossing or departing track leaves the deck alone, an inbound track scrambles the reserve',()=>{
 const {ours,contact,mission,w,foe,step,home}=scene();
 const reserve=ours[3];
 for(const v of [[0,0,1200],[1200,0,0]]){contact(v);assert.equal(mission(reserve).airMission,'reserve');}
 contact([-500,0,0],60000);assert.equal(mission(reserve).airMission,'reserve');
 contact([-1000,0,0]);assert.equal(mission(reserve).airMission,'intercept');
 assert.equal(mission(reserve).airTarget,foe.wing);
 step(1);assert.ok(reserve.lift||reserve.state==='out'||reserve.ask||reserve.wait);
 assert.ok(R.airCtlUsed(w,home)<=4);
});
test('real hatch and control usage keep space for a watch change after a scramble',()=>{
 const {ours,home,w,step,contact,mission}=scene();
 step(95);
 assert.deepEqual(Array.from(ours,s=>s.state),['out','out','out','docked','docked']);
 assert.equal(R.airCtlUsed(w,home),3);
 assert.equal(R.deckParked(w,home).filter(x=>x.sq===ours[3].id).length,4);
 contact([-800,0,0],35000);step(32);
 assert.equal(ours[3].state,'out');assert.equal(ours[4].state,'docked');
 assert.equal(mission(ours[3]).airMission,'intercept');assert.equal(R.airCtlUsed(w,home),4);
});
test('individual wings also share the deck, one contact does not call every reserve',()=>{
 const {ours,mission,contact}=scene({air:[B.tie_ln,B.tie_ln,B.tie_ln,B.tie_ln],mixed:false});
 contact([-900,0,0]);assert.deepEqual(Array.from(ours,s=>mission(s)?.airMission),['screen','screen','intercept','reserve']);
});
test('orders still command the whole wing, with no stale automatic flights',()=>{
 const {w,wing,home,ours,step,plan}=scene();plan();assert.ok(wing.sections);
 for(const type of ['cap','escort','standby']){
  assert.ok(R.orderWing(w,wing.id,{type,target:home.id,point:[3000,0,0]}));step(9);
  assert.equal(wing.order.type,type);assert.equal(wing.sections,null);assert.equal(wing.auto,null);
 }
 assert.ok(ours.every(s=>s.wing===wing.id));
});
test('limited control keeps a scramble slot, even with a queue of bombers',()=>{
 const {ours,mission,plan}=scene({cap:4,air:[B.tie_sa,B.tie_sa,B.tie_ln,B.tie_ln,B.tie_ln]});plan();
 const assigned=Array.from(ours,s=>mission(s).airMission);
 assert.equal(assigned.filter(k=>k==='strike').length,1);
 assert.equal(assigned.filter(k=>k==='strike-escort').length,1);
 assert.equal(assigned.filter(k=>k==='reserve').length,2);
});
test('a dedicated interceptor waits, launches, then returns after contact is lost',()=>{
 R.setCraftDuty(B.tie_in,'interceptor');
 try{
  const {ours,contact,mission,step,foe,w}=scene({air:[B.tie_in]});
  step(40);assert.equal(ours[0].state,'docked');assert.equal(mission(ours[0]).airMission,'reserve');
  contact([-800,0,0],35000);step(32);
  assert.equal(ours[0].state,'out');assert.equal(mission(ours[0]).airMission,'intercept');
  R.orderWing(w,foe.wing,{type:'standby'});step(4);assert.equal(ours[0].state,'out');
  step(40);assert.equal(mission(ours[0]).airMission,'reserve');assert.notEqual(ours[0].state,'out');
 }finally{R.setCraftDuty(B.tie_in,null);}
});
test('sensor battles require radar for a scramble, even at visual distance',()=>{
 const {w,sys,foe,ours,step,mission,contact}=scene({sensors:true});
 step(20);
 const seen=radar=>{w._airSeen=new Map([['0:'+foe.id,{at:w.time,next:w.time+1,k:2,sys,radar}]]);contact([-500,-500,0],1000);};
 seen(false);assert.equal(mission(ours[3]).airMission,'reserve');
 seen(true);assert.equal(mission(ours[3]).airMission,'intercept');
});

test('small decks share patrol and alert duties and respond to a track only once',()=>{
 const {w,mission,contact,plan}=scene({air:[B.tie_ln],carriers:4});
 const flights=[...w.squads.values()].filter(s=>!s.side);
 plan();
 assert.deepEqual(flights.map(s=>mission(s).airMission),['screen','reserve','screen','reserve']);
 contact([-1200,0,0]);assert.equal(flights.filter(s=>mission(s).airMission==='intercept').length,1);
});
test('no automatic launch of transports before the first plan or during an enemy approach',()=>{
 const {ours,contact,step}=scene({air:[shuttle,B.uwing]});
 contact([-800,0,0]);step(80);
 assert.ok(ours.every(s=>s.state==='docked'&&!s.lift&&!s.ops));
});
test('a spare channel does not launch the last available escort reserve on a small complement',()=>{
 const {ours,mission,plan}=scene({air:[B.tie_sa,B.tie_ln,B.tie_ln],cap:6});plan();
 assert.deepEqual(Array.from(ours,s=>mission(s).airMission),['strike','strike-escort','reserve']);
});

test('four channels keep one free after a scramble, even against a large formation',()=>{
 const {w,ours,home,step,contact,foe,mission}=scene({cap:4});
 step(75);assert.equal(R.airCtlUsed(w,home),2);
 assert.deepEqual(Array.from(ours,s=>mission(s).airMission),['strike','strike-escort','reserve','reserve','hold']);
 foe.n=foe.n0=12;contact([-1000,0,0],35000);step(32);
 assert.equal(R.airCtlUsed(w,home),3);assert.equal(R.airCtlOf(w,home).room,1);
 assert.equal(ours.filter(s=>mission(s).airMission==='intercept').length,1);
});
test('an escort hands over after its replacement clears the hatch and reaches it',()=>{
 const {w,ours,home,step,mission,contact,plan}=scene({cap:4});
 const old=ours[1];step(75);
 contact([-800,0,0],35000);step(32);
 assert.equal(R.airCtlUsed(w,home),3);
 old.laserGas=.01;plan();
 const next=ours.find(s=>mission(s)?.relieves===old.id);
 assert.ok(next);assert.equal(mission(next).airMission,mission(old).airMission);
 for(let i=0;i<80&&(next.state!=='out'||next.ops);i++){
  assert.equal(old.state,'out');step(1);assert.ok(R.airCtlUsed(w,home)<=4);
 }
 assert.equal(next.state,'out');assert.ok(!next.ops);
 assert.equal(R.airCtlUsed(w,home),4);
 next.pos=C.add(old.pos,[5000,0,0]);plan();assert.equal(old.state,'out');
 next.pos=C.add(old.pos,[500,0,0]);plan();
 assert.equal(old.state,'return');assert.equal(old.returnReason,'relieved');
 plan();assert.equal(mission(next).airMission,'strike-escort');assert.equal(mission(next).relieves,undefined);
 assert.equal(R.airCtlUsed(w,home),4,'return still counts');
});
test('automatic plans count a returning squadron, while explicit commands retain all channels',()=>{
 const {w,home,ours,wing,step,plan,contact,mission}=scene({cap:4,air:[B.tie_ln,B.tie_ln,B.tie_ln,B.tie_ln]});
 step(72);Object.assign(ours[3],{state:'return',pos:[32000,0,0]});plan();
 contact([-1000,0,0]);
 assert.equal(R.airCtlUsed(w,home),3);
 assert.ok(ours.every(s=>mission(s).airMission!=='intercept'));
 Object.assign(ours[3],{state:'docked',t:0});
 assert.ok(R.orderWing(w,wing.id,{type:'cap',point:[25000,0,0]}));step(80);
 assert.equal(R.airCtlUsed(w,home),4);
});

test('a screen rotation flies to rendezvous under its own power',()=>{
 const {w,home,step,ours,mission,plan}=scene({air:[B.tie_ln,B.tie_ln,B.tie_ln,B.tie_ln],cap:4});
 step(90);const old=ours[0];old.laserGas=.1;plan();
 const next=ours.find(s=>mission(s)?.relieves===old.id);assert.ok(next);
 for(let i=0;i<400&&old.state==='out';i++)step(1);
 assert.equal(old.returnReason,'relieved');
 assert.equal(next.state,'out');assert.equal(mission(next).airMission,'screen');
 assert.ok(R.airCtlUsed(w,home)<=4);
});
test('the flagship plans around lent channels without changing who can borrow them',()=>{
 const {w,home,ours,mission,plan,contact}=scene({air:[B.tie_ln,B.tie_ln,B.tie_ln,B.tie_ln],cap:4,carriers:2});
 const other=[...w.units.values()].find(u=>u.side===home.side&&u!==home);
 const group=w.groups.get(home.group);
 group.flag=home.id;group.units=[home.id,other.id];other.group=home.group;
 other.p={...other.p,airCtl:1};delete other._ctl;
 for(const id of other.squads.slice(0,2))Object.assign(w.squads.get(id),{state:'out',ops:null});
 assert.equal(R.airCtlOf(w,home).lent,1);
 assert.equal(R.airCtlOf(w,other).borrow,1);
 plan();contact([-1100,0,0]);
 assert.equal(ours.filter(s=>mission(s).type!=='standby').length,2);
 assert.equal(R.airCtlOf(w,other).borrow,1);
});
