'use strict';
// 2026-12-30 (user「空戦シーンがラダーで戦ってて変。これはゲームの動き？ならゲーム自体も直さないといけない」, docs/craft-bank-turns-2026-12-30.md) A craft in the 3D views rolls its lift vector into its turn and pulls the
// nose round; it was drawn upright, 7 degrees over at most, and its bow jumped with every step of the battle.
// Run: node --test tests/craft-bank-turns-2026-12-30.cjs
const assert=require('node:assert/strict'),{test}=require('node:test'),page=require('./helpers/trial-page.cjs')();
const run=(src,arg)=>JSON.parse(page.run(`JSON.stringify((${src})(${JSON.stringify(arg??null)}))`));
page.run(`globalThis.DEG=180/Math.PI;
// a craft of the 3D battle flown along a circle in steps of a quarter second, looked at 30 times a second; the axes of the battle are the world's
globalThis.fly=(o={})=>{const E=[1,0,0,0,1,0,0,0,1],v=o.v||400,w=(o.w??15)/DEG,u={id:'x1',yaw:0,pos:[0,0,0],velocity:[v,0,0],p:{len:o.len||12,cls:{craft:o.ship?undefined:true}},order:{type:'attack'},...(o.unit||{})},b={time:0,units:[u]},B={b,E,O:[0,0,0],acc:0};trial.battle=B;trial.manual=null;
 const put=()=>{const y=w*b.time,f=o.up?[Math.cos(y),Math.sin(y),0]:[Math.cos(y),0,Math.sin(y)];u.pos=o.up?[v/w*Math.sin(y),v/w*(1-Math.cos(y)),0]:[v/(w||1e-9)*Math.sin(y),0,v/(w||1e-9)*(1-Math.cos(y))];u.velocity=f.map(k=>k*v);u.yaw=o.up?0:y;u.att=o.ship?undefined:{f,up:o.roll?[0,Math.cos(b.time*9),Math.sin(b.time*9)]:[0,1,0]};u.turnK=w?1:0;};if(w)put();
 const out=[];for(let i=0;i<(o.s||6)*30;i++){B.acc+=1/30;while(B.acc>=.25-1e-9){B.acc-=.25;b.time+=.25;if(w)put();else u.pos=tv.add(u.pos,u.velocity,.25);}spaceAttStep(1/30);const R=spaceRotU(E,u),p=spaceWorld(u);out.push({f:trialCol(R,0),up:trialCol(R,1),p});}return out;};0`);
const tilt=q=>Math.acos(Math.max(-1,Math.min(1,q.up[1])))*180/Math.PI,ang=(a,b)=>Math.acos(Math.max(-1,Math.min(1,a[0]*b[0]+a[1]*b[1]+a[2]*b[2])))*180/Math.PI;
test('a level turn is flown banked, the lift vector to the inside of the turn',()=>{
 for(const w of [15,-15]){const l=run('o=>fly(o)',{w}),q=l[l.length-1],inside=[-Math.sin(w/57.29578*6)*Math.sign(w),0,Math.cos(w/57.29578*6)*Math.sign(w)];
  assert.ok(tilt(q)>60&&tilt(q)<90,`leans over ${tilt(q)}`);assert.ok(q.up[0]*inside[0]+q.up[2]*inside[2]>.8,'to the inside');}
 const slight=run('o=>fly(o)',{w:1});assert.ok(tilt(slight[slight.length-1])<20,'a small correction leans it little');
});
test('flying straight it is upright again, and a noisy lift vector of the battle does not make it roll',()=>{
 const l=run('o=>fly(o)',{w:1e-6,roll:true,s:4});assert.ok(l.slice(60).every(q=>tilt(q)<2),String(Math.max(...l.slice(60).map(tilt))));
});
test('a pull straight up is flown wings level',()=>{const l=run('o=>fly(o)',{w:15,up:true,s:4});assert.ok(l.slice(30).every(q=>Math.abs(q.up[2])<.05));});
test('between the steps of the battle neither the bow nor the place jumps',()=>{
 const l=run('o=>fly(o)',{w:40}).slice(60);let nose=0,jerk=0;for(let i=2;i<l.length;i++){nose=Math.max(nose,Math.abs(ang(l[i].f,l[i-1].f)*30-40));jerk=Math.max(jerk,Math.hypot(...[0,1,2].map(k=>l[i].p[k]+l[i-2].p[k]-2*l[i-1].p[k])));}
 assert.ok(nose<12,`the bow swings at 40 degrees a second, within ${nose}`);assert.ok(jerk<4,`${jerk} m`);/* 400 m/s at 40 degrees a second bends 0.3 m a picture; the steps put it off by 35 m a second */
});
test('it rolls no faster than a craft rolls',()=>{const l=run('o=>fly(o)',{w:60});for(let i=1;i<l.length;i++){const a=l[i-1].up,f=l[i].f,d=a[0]*f[0]+a[1]*f[1]+a[2]*f[2],u=a.map((v,k)=>v-f[k]*d),n=Math.hypot(...u);assert.ok(ang(u.map(v=>v/n),l[i].up)*30<200);}});
test('in a barrel roll of the battle it rolls as the battle rolls it',()=>{const l=run('o=>fly(o)',{w:1e-6,s:2,unit:{pass:{phase:'dogfight',barrel:3,barrelDir:1}}});let sum=0;for(let i=31;i<l.length;i++)sum+=ang(l[i-1].up,l[i].up);assert.ok(sum>200&&sum<245,`${sum} degrees in a second (4 rad/s)`);});
test('a ship keeps its small lean',()=>{const l=run('o=>fly(o)',{w:15,ship:true,len:1600});assert.ok(tilt(l[l.length-1])<8);});
test('the menu battle\'s craft that fight one by one lean the same way, and turn between the steps',()=>{
 const l=run(`()=>{const key=Object.keys(R.CRAFT).find(k=>/^TIE\\/ln/.test(R.CRAFT[k].name)),c=R.CRAFT[key],S=craftFly(key),st={qs:new Map(),list:[],f:0,seed:1,fightK:0,runK:0},out=[],w=30/DEG,v=400,fr={c:[0,0,0],fw:[1,0,0],uv:[0,1,0],rt:[0,0,1],vC:[100,0,0],aC:[0,0,0]};
  for(let i=0;i<180;i++){const T=i/30,t=Math.floor(T/.25+1e-9)*.25,y=w*t,ind=new Map([[0,{id:0,pos:[v/w*Math.sin(y),0,v/w*(1-Math.cos(y))],vel:[v*Math.cos(y),0,v*Math.sin(y)],f:[Math.cos(y),0,Math.sin(y)],up:[0,1,0]}]]);
   const list=craftLayout({f:i},st,{c,S,d:16,fr,ct:T,cdt:1/30,slots:[0],mk:null,models:false,eye:[0,0,300],focal:800,cand:[],out:[],team:0,glow:.5,pri:1,wingLead:true,run:null,vel:[100,0,0],near:[],home:null,rail:null,ind,world:p=>p,dir:p=>p,time:t,T:.25,k:(T-t)/.25,make:id=>({cid:id,pos:[0,0,0],k:-1,off:null})});out.push({f:[...list[0].h],up:[...list[0].up]});}return out;}`);
 const q=l[l.length-1];assert.ok(tilt(q)>65&&tilt(q)<95,String(tilt(q)));for(let i=61;i<l.length;i++)assert.ok(Math.abs(ang(l[i].f,l[i-1].f)*30-30)<8);
});
test('a craft whose bow lies along the up it is given still has an up of its own, and gets it back',()=>{
 const l=run(`()=>{const a={},out=[];for(let i=0;i<90;i++){const y=i<30?0:(i-30)/30;craftFlyStep(a,{f:[-Math.cos(y),0,Math.sin(y)],w:[0,0,0],v:300,up0:[1,0,0],len:12},1/30);out.push([tv.len(a.up),tv.dot(a.up,a.f)]);}return out;}`);
 for(const [n,d]of l)assert.ok(Math.abs(n-1)<1e-6&&Math.abs(d)<1e-6,`${n} ${d}`);
});
test('once the battle is decided a craft that was turning or rolling flies straight on and levels out',()=>{
 for(const unit of [{},{pass:{phase:'dogfight',barrel:3,barrelDir:1}}]){const l=run(`unit=>{fly({w:20,s:3,unit});const B=trial.battle,u=B.b.units[0],E=B.E,out=[];B.result='win';for(let i=0;i<120;i++){u.pos=tv.add(u.pos,u.velocity,1/30);spaceAttStep(1/30);const R=spaceRotU(E,u);out.push({f:trialCol(R,0),up:trialCol(R,1)});}return out;}`,unit);
  assert.ok(tilt(l[119])<3,`${tilt(l[119])}`);assert.ok(ang(l[119].f,l[90].f)<.5);}
});
test('what holds the battle above the ground works on the attitude of the battle, and the flown craft keeps no lean',()=>{
 const [lean,level,own]=run(`()=>{fly({w:15,s:4});const B=trial.battle,u=B.b.units[0],up=R=>trialCol(R,1)[1],a=up(spaceRotU(B.E,u)),b=up(spaceRotU(B.E,u,true));u.manual=true;spaceAttStep(1/30);const s=spaceAtt.get(u);return [a,b,[s.F,s.off,s.fly]];}`);
 assert.ok(lean<.5&&level>.98,`${lean} ${level}`);assert.deepEqual(own,[null,null,null]);
 assert.match(page.run('String(trialGroundHoldBattle)'),/spaceRotU\(B\.E,u,true\)/);assert.match(page.run('String(trialGroundHoldEscorts)'),/e\.hold\|\|e\.R/);
});
