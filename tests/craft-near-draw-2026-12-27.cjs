'use strict';
// 2026-12-27 The craft of a squadron close to the camera (craftLayout, js/app.js): in formation, on the rails of a deck, and flying craft by craft in an air fight. What holds a craft to the deck was
// looked at outside the block it was made in, so that the 3D view of a fleet battle broke off as soon as a squadron came near.
const assert=require('node:assert/strict'),{test}=require('node:test'),page=require('./helpers/trial-page.cjs')();
const lay=how=>JSON.parse(page.run(`(()=>{
 const key=Object.keys(R.CRAFT).find(k=>/^TIE\\/ln/.test(R.CRAFT[k].name)),c=R.CRAFT[key],S=craftFly(key),st={qs:new Map(),list:[],f:0,seed:1,fightK:0,runK:0},out=[],how=${JSON.stringify(how)};
 const fr={c:[0,0,0],fw:[1,0,0],uv:[0,1,0],rt:[0,0,1],vC:[100,0,0],aC:[0,0,0]},rails=[{p:[5,6,7],h:[1,0,0],up:[0,1,0],k:1,inside:true},{p:[9,6,7],h:[1,0,0],up:[0,1,0],k:1,inside:false},{hide:true}];
 let list;for(let f=0;f<3;f++){out.length=0;list=craftLayout({f},st,{c,S,d:16,fr,ct:f/30,cdt:1/30,slots:[0,1,2],mk:null,models:false,eye:[0,0,300],focal:800,cand:[],out,team:0,glow:.5,pri:1,wingLead:true,run:null,vel:[100,0,0],near:[],home:null,
  rail:how==='rail'?i=>rails[i]:null,ind:how==='fight'?new Map([0,1,2].map(id=>[id,{id,pos:[id*50,0,0],vel:[200,0,0],f:[1,0,0],up:[0,1,0]}])):null,world:p=>p,dir:p=>p,time:f,T:.25,k:.5,make:id=>({cid:id,pos:[0,0,0],k:-1,off:null})});}
 return JSON.stringify({n:list.length,out:out.length,inside:list.map(q=>q.inside),pos:list.map(q=>q.pos)});})()`));
test('a squadron in formation near the camera is drawn whole and can be aimed at',()=>{const r=lay('formation');assert.equal(r.n,3);assert.equal(r.out,3);assert.deepEqual(r.inside,[false,false,false]);assert.ok(r.pos.flat().every(Number.isFinite));});
test('craft on the rails of a deck: in their place, the one still aboard is no target, the hidden one is left out',()=>{const r=lay('rail');assert.equal(r.n,2);assert.equal(r.out,1);assert.deepEqual(r.inside,[true,false]);assert.deepEqual(r.pos,[[5,6,7],[9,6,7]]);});
test('craft that fight one by one are drawn where the battle has them',()=>{const r=lay('fight');assert.equal(r.n,3);assert.equal(r.out,3);assert.deepEqual(r.inside,[false,false,false]);assert.ok(Math.abs(r.pos[2][0]-r.pos[0][0]-100)<1e-6);});

test('flight slots handle losses and reordering and retain frame snapshots when forming up',()=>{
 const result=JSON.parse(page.run(`(()=>{
  const key=Object.keys(R.CRAFT).find(k=>/^TIE\\/ln/.test(R.CRAFT[k].name)),c=R.CRAFT[key],S={...craftFly(key),roll:null};
  const fr={c:[0,0,0],fw:[1,0,0],uv:[0,1,0],rt:[0,0,1],vC:[200,0,0],aC:[0,0,0]};
  const st={qs:new Map(),seed:1,fightK:0,runK:0,fireK:0};
  function draw(i,ind){
   return craftLayout({f:i},st,{c,S,d:16,fr,ct:i/30,cdt:1/30,slots:[2,5,8],out:[],vel:fr.vC,
    ind,world:p=>p,dir:p=>p,time:i,T:.25,k:1,make:id=>({cid:id,k:-1,off:null})});
  }
  const slots=[2,5,8].map(id=>({id,pos:[id*10,0,0],vel:[200,0,0],f:fr.fw,up:fr.uv}));
  const xs=list=>list.map(q=>q.pos[0]);
  const a=xs(draw(0,slots)),b=xs(draw(1,slots.reverse())),d=xs(draw(2,slots.slice(1)));
  const v=draw(3,null).map(q=>[q.pos,q.vel]),before=JSON.stringify(v);
  let last;for(let i=4;i<90;i++)last=draw(i,null);
  return JSON.stringify({a,b,d,same:before===JSON.stringify(v),finite:last.every(q=>[...q.pos,...q.vel,...q.up,...q.h].every(Number.isFinite))});
 })()`));
 assert.deepEqual(result.a,[20,50,80]);assert.deepEqual(result.b,result.a);
 assert.deepEqual(result.d.slice(0,2),[20,50]);assert.notEqual(result.d[2],80);
 assert.ok(result.finite&&result.same);
});
