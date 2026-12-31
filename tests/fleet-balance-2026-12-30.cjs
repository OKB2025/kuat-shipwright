'use strict';
// 2026-12-30 docs/fleet-balance-2026-12-30.md. A ship with nobody to fire at yet turns its field to the enemy its side has found: come out of hyperspace with its stern to him, it met the first salvo with the field still turned away.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,structuredClone,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),J=v=>JSON.parse(JSON.stringify(v)),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),norm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);};
// A Victory at the middle with its stern to a second one dist m off.
const world=dist=>{const w=R.createWorld({mode:'test',region:'kuat',sensors:false,seed:7,designs:[{...J(D.victory),key:'victory'}],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'victory',air:[]}],[{design:'victory',air:[]}]]});
 const l=[...w.units.values()],a=l.find(u=>u.side===0),z=l.find(u=>u.side===1);for(const u of l){u.sys=a.sys;w.groups.get(u.group).sys=a.sys;u.warp=u.jump=null;u.velocity=[0,0,0];u.shieldFace=null;}a.pos=[0,0,0];a.yaw=0;z.pos=[-dist,0,0];z.yaw=0;return {w,a,z};};
const run=(f,s)=>{for(let i=0;i<s*4;i++){for(const u of [f.a,f.z]){u.velocity=[0,0,0];u.order={...u.order,type:'hold',fire:false};}R.tick(f.w,.25);}};
test('a ship with its stern to an enemy it has found turns its field to him before anybody fires',()=>{
 const f=world(60000);run(f,1);const at=u=>norm(u.shieldFace),to=norm(f.z.pos.map((v,i)=>v-f.a.pos[i]));assert.ok(dot(at(f.a),to)<0,'it takes its time (30 degrees a second)');run(f,8);
 assert.equal(f.a.firingAt??null,null);assert.ok(dot(at(f.a),to)>.99,'face '+f.a.shieldFace);
});
test('with nobody found the field keeps its bearing',()=>{const u={id:'u',side:0,pos:[0,0,0],velocity:[0,0,0],p:{len:900},yaw:0,shieldFace:[1,0,0]};C.shieldFaceStep({byId:new Map([['u',u]]),units:[u],missiles:[],time:0},u,10,null,()=>null);assert.deepEqual(J(u.shieldFace),[1,0,0]);});
test('the one that has it locked comes before the nearest; the one it fires at before both; a ship a player flies keeps to what he tracks',()=>{
 const ship=(id,side,pos)=>({id,side,pos,velocity:[0,0,0],p:{len:900},yaw:0}),u=ship('u',0,[0,0,0]),x=ship('x',1,[0,0,5000]),y=ship('y',1,[-9000,0,0]),b={byId:new Map([['u',u],['x',x],['y',y]]),units:[u,x,y],missiles:[],time:10},face=o=>{const q={...u,...o};q.shieldFace=[1,0,0];C.shieldFaceStep(b,q,60,null,()=>x.pos);return J(q.shieldFace);};
 assert.deepEqual(face({}),[0,0,1]);assert.deepEqual(face({gunWarn:{from:'y',at:9}}),[-1,0,0]);assert.deepEqual(face({gunWarn:{from:'y',at:1}}),[0,0,1],'a lock long gone');assert.deepEqual(face({gunWarn:{from:'y',at:9},firingAt:'x'}),[0,0,1]);assert.deepEqual(face({manual:true}),[1,0,0]);
});
