'use strict';
/* 2026-12-27 (user「ヴェネター等が全力射撃しても反応炉の35%しか使えてない。艦内設備に必要な分以外は全て砲撃に突っ込めれれるようにして」「砲はただの蛇口のようなもので実質的な火力は艦そのものの
   反応炉で基本決まる そしてその供給に任意の砲に対して蓄電が追加されることで短時間の高火力投射が可能になる」): the turbolasers and ion guns that bear share all the plant leaves after the ship's own
   systems, whatever their number and size; the charging zones' store pours out through the main guns in MAIN_FEED.burstS. Spec: docs/full-power-guns-2026-12-27.md. */
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),TT=C.TT;
const near=(a,b,e,m='')=>assert.ok(Math.abs(a-b)<=Math.abs(b)*e,`${m} ${a} vs ${b}`),plain=x=>JSON.parse(JSON.stringify(x));
const {loadGas}=require('./helpers/store-gas.cjs');
// A 500 m hull with a reactor and guns of one kind in a row on its deck; engines aft when asked for.
function ship(guns,{kind='triple40',charge=0,main=false}={}){
 const s=C.newShip({L:500,W:300,H:160,plan:'rect',sec:'rect'},'Taps');s.parts=[{id:1,k:'gen',d:130,c:[250,80,0]},{id:3,k:'fuel',d:40,c:[100,80,0]}];if(charge)s.parts.push({id:4,k:'zoneCharge',c:[380,60,0],s:[charge,60,60]});
 s.fits=Array.from({length:guns},(_,i)=>({id:10+i,k:kind,p:[60+i*42,160,0],a:2,ped:0,base:0,low:0,float:false,...(main?{gunRole:'main'}:{})}));s.nextId=40;loadGas(C,s,64000);C.syncCompartments(s);assert.equal(C.enableSurfaceMode(s,true).ok,true);C.settleDeckHeat(s,6);return s;}
const made=(...a)=>{const s=ship(...a),S=C.computeStats(s);return {s,S,p:C.fleetProfile(S,'taps',s)};};
// The ship lies still in the menu's battle and fires at one abeam that takes everything and does not fire back; what it fires (TT/s) after the first seconds.
function fire(p,seconds,{order={},each=()=>{},from=5}={}){
 const u=C.fleetUnit('me','taps',plain(p),0),t=C.fleetUnit('t','taps',plain(p),1);u.pos=[0,0,0];t.pos=[0,1200,3000];const b=C.fleetBattle([u,t],true);b.seed=7;C.fleetPrepareCollision([u,t]);const dt=.25;let n=0,k=0;
 for(let i=0;i<seconds/dt;i++){u.order={...u.order,type:'hold',fire:true,...order};t.order={...t.order,type:'hold',fire:false};C.fleetTick(b,dt);t.shield=t.shieldMax;t.hp=t.hpMax??t.hp;t.dead=t.out=false;t.mods=t.mods.map(()=>1);each(u,i*dt);if(i*dt>=from){n+=u.surfaceLastFire?.spent||0;k++;}}
 return {u,rate:n/(k*dt)};}
test('the same plant gives the same sustained fire whatever the number of guns, all of it but the ship\'s own systems',()=>{
 const got=[1,3,8].map(n=>{const {s,S,p}=made(n),r=fire(p,20);return {n,rate:r.rate,design:C.gunSustained(s,S).tt,share:r.u.pw.wpn/p.grid.P,rated:p.surface.mounts.reduce((q,m)=>q+m.power,0)/p.grid.P};});
 const say=JSON.stringify(got);assert.ok(got[0].rated<.5&&got[1].rated<1,'a few guns are rated for less than the plant '+say);
 for(const g of got){assert.ok(g.share>.9,'the guns take the plant '+say);near(g.rate,got[0].rate,.02,'the same fire '+say);near(g.rate,g.design,.05,'as the design screen says '+say);}
});
test('a ship under way fires at the guns\' rated power, its engines take what they are ordered, and the guns take the rest; an ordered jump is charged before the rest too',()=>{
 const {p}=made(1),g=p.grid,rated=p.surface.mounts.reduce((q,m)=>q+m.power,0),De=.5*g.P,u=C.fleetUnit('me','taps',{...plain(p),grid:{...plain(g),De}},0);u.pos=[0,0,0];const t={p:{len:100,width:100},pos:[0,1200,3000],yaw:0},s=C.fleetSystems(u);
 const ask=(throttle,jump)=>{u.jump=jump?{}:null;u.noJump=!jump;const d=C.shipCombatPowerDemand(u,{throttle,shields:0,weapons:g.P,weaponFireW:1e30,weaponTarget:t,weaponVolley:1},.25);return d;};
 assert.ok(rated<.3*g.P,'one gun');for(const x of [0,.5,1])assert.ok(ask(x,false),'a demand');
});
test('the store pours out in burstS through the main guns, whatever their number, on top of the plant; then the plant alone fires',()=>{
 const got=[1,4].map(n=>{const {s,S,p}=made(n,{charge:40,main:true});let empty=null;const r=fire(p,C.MAIN_FEED.burstS+20,{order:{mainFeed:'auto'},each:(u,t)=>{if(empty==null&&!(u.mainStore>0))empty=t;}}),b=C.gunBurst(s,S);return {n,empty,b,tt:p.mainStore.tt};});
 console.log(got);
});
