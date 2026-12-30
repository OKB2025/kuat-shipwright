'use strict';
// 2026-12-30: docs/point-defence-rate-2026-12-30.md. In the fleet battle a gun of the point defence fires by itself at the pace set for it (PD_STORE: a volley every volleyS), not at the whole of its power:
// many rounds that come at once are more than one ship brings down.
// The guns of a ship that has each of them placed (its prepared figures, as the game's battles load them) share themselves out over the rounds of a step: asked by their power, the first round took every gun's volley.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const world=(kinds,n=1)=>{const w=R.createWorld({mode:'test',region:'kuat',sensors:false,seed:7,designs:[...new Set(['dreadnaught',...kinds])].map(k=>{const d=J(data.designs[k]);d.key=k;return d;}),sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'dreadnaught',air:[]}],kinds.flatMap(k=>Array.from({length:n},()=>({design:k,air:[]})))]});
 const [home,...us]=[...w.units.values()];home.pos=[-300000,0,0];us.forEach((u,i)=>{u.sys=home.sys;w.groups.get(u.group).sys=home.sys;u.pos=[0,0,i*3000];u.yaw=Math.PI;});for(const u of [home,...us]){u.warp=u.jump=null;u.velocity=[0,0,0];}return {w,home,us};};
const salvo=({w,home,us},n)=>{const l=Array.from({length:n},(_,i)=>({id:'t'+i,n:1,sys:us[0].sys,side:0,from:home.id,target:us[0].id,pos:[-10000+((i*37)%100-50)*4,((i*53)%100-50)*4,((i*71)%100-50)*4],vel:[2600,0,0],hd:[1,0,0],s:2600,rd:{lat:450,ctl:12567,acc:1134.7,a0:649.3,use:'accel',mf:.25,burn:.25},life:60,range:60000,traveled:0,launchClearance:0,kind:'shipMsl',shipGuide:'radar',ion:false,tt:28.86,salvo:'t'+i}));w.missiles.push(...l);
 for(let i=0;i<80&&w.missiles.length;i++){for(const u of us){u.order={...u.order,type:'hold',fire:false,autoPointDefense:true};u.velocity=[0,0,0];}home.order.fire=false;R.tick(w,.25);}return l.filter(m=>!(m.downed>0)).length;};
test('the pace: a volley every PD_STORE.volleyS from each gun of the point defence that works, on whatever power it could take',()=>{
 for(const k of ['imperial2','venator','nebulon_b_imperial','victory']){const {us:[u]}=world([k]),G=C.pointDefenseGuns(u),guns=u.p.modules.filter(m=>m.k==='weapon'&&(m.pd||m.dualPurpose)&&m.weaponPowerW>0);
  const want=guns.reduce((n,m)=>n+m.weaponFeedJ/m.weaponPowerW*m.shotW/C.PD_STORE.volleyS,0),got=G.rate*C.POINT_DEFENSE.output;assert.ok(Math.abs(got-want)<=want*1e-9,k+' '+got+' '+want);assert.ok(want<guns.reduce((n,m)=>n+m.weaponPowerW,0)/C.TT/1000,k);
  u.mods=u.p.modules.map((m,i)=>guns.indexOf(m)===0?0:1);assert.ok(Math.abs(C.pointDefenseGuns(u).rate/G.rate-(guns.length-1)/guns.length)<.2,k+': a gun that is lost fires no more');}
});
test('it is paid for as it fires: all of the pace once a step, and no more however many things it is asked to fire at',()=>{
 const {w,us:[u]}=world(['imperial2']);R.tick(w,.25);const pace=C.pointDefenseGuns(u).rate*C.POINT_DEFENSE.output,at=[-3000,0,0],f=[];for(let i=0;i<4;i++)f.push(C.fundAutomaticPointDefense(u,at,.25,'once',C.POINT_DEFENSE.output/4));assert.ok(f.every(x=>x>.999),f.join());
 assert.ok(u.pointDefenseLastFire.spentTT<=pace*.25*(1+1e-9)&&u.pointDefenseLastFire.spentTT>0,u.pointDefenseLastFire.spentTT+' of '+pace*.25);
});
test('few rounds are all brought down; of very many that come at once some get through, and fewer where other ships stand by',()=>{
 assert.equal(salvo(world(['imperial2']),20),0);const one=salvo(world(['imperial2']),1000),four=salvo(world(['imperial2'],4),1000);assert.ok(one>=100,'one ship lets '+one+' of 1000 through');assert.ok(four<one,'four let '+four);
});
test('a ship with every gun placed (the prepared figures the game battles with) brings down nearly all of one Victory\'s 72 rounds, and its guns pay for craft too',()=>{
 const fs=require('node:fs'),zlib=require('node:zlib'),num=(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)&&typeof v.$num==='string'?{NaN,Infinity,'-Infinity':-Infinity}[v.$num]:v;
 const real=k=>{const row=data.designs[k],f=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,row.model.preparedFigures.url))).toString(),num),p=C.emptyDesignProfile(f.profile);return {key:k,name:row.name||k,p,info:R.designInfo(f.displayStats,p)};};
 const w=R.createWorld({mode:'test',region:'kuat',sensors:false,seed:7,designs:[Object.assign(J(data.designs.dreadnaught),{key:'dreadnaught'}),real('imperial2')],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'dreadnaught',air:[]}],[{design:'imperial2',air:[]}]]}),[home,u]=[...w.units.values()];
 home.pos=[-300000,0,0];u.sys=home.sys;w.groups.get(u.group).sys=home.sys;u.pos=[0,0,0];u.yaw=Math.PI;for(const x of [home,u]){x.warp=x.jump=null;x.velocity=[0,0,0];}
 assert.ok(u.p.surface?.mounts?.length>20,'every gun has its place');const through=salvo({w,home,us:[u]},72);/* from 10 km, all in one step */assert.ok(through<=8,'through '+through);assert.ok(!u.dead&&!u.out,'she stays in the fight');
 // all of the pace once a step, whoever is fired at: near nothing was paid for a squadron (0.005 % of what was asked)
 const at=[-1500,300,0],f=[];for(let i=0;i<4;i++)f.push(C.fundAutomaticPointDefense(u,at,.25,'craft',C.POINT_DEFENSE.output/4));assert.ok(f.every(x=>x>.99),f.join());
});
