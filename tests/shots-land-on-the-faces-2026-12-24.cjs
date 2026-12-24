// 2026-12-24 In the flown battle a bolt or a missile lands on the faces its damage is worked out with. Whether it strikes is told by a map of the hull's distances, a degree coarse and felt for in
// steps of a metre or more; its point lay a little off the faces, and there no plating was found: the damage was spread over the hull, and what stood under the place was not what was hurt.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),RHO=4990;
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
// A wedge of 300 × 120 × 50 m with 3 m of plating, a dome 9 m out of its roof (a reactor of 30 m at x 80) and a nozzle out of its stern.
const S=(()=>{const s=C.newShip({L:300,W:120,H:80,assembly:true},'faces');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[150,25,0],[300,120,50],{form:'wedge'},false);
 for(const f of ['top','bottom','fore','aft','port','stbd'])C.setPartFaceArmor(s,1,f,3,RHO);s.parts.push({id:2,k:'gen',c:[80,30.67,0],d:30},{id:3,k:'fuel',c:[150,12,0],d:10},{id:4,k:'engine',c:[-8,20,0],d:20,nozzleLength:16,dir:[-1,0,0]});s.nextId=5;return s;})();
const p=C.fleetProfile(C.computeStats(S),S.name,S),unit=()=>{const u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;u.key='faces';return u;};
// the map of its distances, as js/engine.js makes it from the model that is drawn
const drawn=(()=>{const T=[],o=p.surface.offset,put=(...q)=>{for(const v of q)T.push(...v.map((x,i)=>x-o[i]));},ring=(c,a,r,n=24)=>{const u=C.norm(C.cross(a,Math.abs(a[1])>.9?[1,0,0]:[0,1,0])),w=C.cross(a,u);return Array.from({length:n},(_,i)=>c.map((x,k)=>x+r*(Math.cos(i*Math.PI*2/n)*u[k]+Math.sin(i*Math.PI*2/n)*w[k])));},
  band=(A,B)=>A.forEach((_,i)=>{const j=(i+1)%A.length;put(A[i],A[j],B[j]);put(A[i],B[j],B[i]);}),shell=Array.from(C.surfaceShell(p.surface));T.push(...shell);
  const gen=S.parts.find(q=>q.id===2),at=k=>{const t=Math.PI*k/12;return ring([gen.c[0],gen.c[1]+gen.d/2*Math.cos(t),gen.c[2]],[0,1,0],Math.max(1e-3,gen.d/2*Math.sin(t)));};for(let k=0;k<12;k++)band(at(k),at(k+1));
  return Float32Array.from(T);})();C.setHullRadial('faces',C.hullRadialMap(drawn,[0,0,0],p.len));
// the page's own functions, with what they use
const cx=vm.createContext({console,C,Math,Number,Array,JSON}),run=code=>vm.runInContext(code,cx);
run(`const tv={add:(a,b,k=1)=>a.map((v,i)=>v+k*b[i]),sub:(a,b)=>a.map((v,i)=>v-b[i]),scale:(a,k)=>a.map(v=>v*k),dot:(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len:a=>Math.hypot(...a),norm:C.norm};`);
run(cut('const trialApplyT=','\n'));run(cut('function radialSegment(','// Where a segment a0→a1 first enters an ellipsoid'));cx.u=unit();
let seed=11;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
// turned as a flown ship can be: R is world → ship, row by row
const turn=(a,b)=>{const [c,s,k,l]=[Math.cos(a),Math.sin(a),Math.cos(b),Math.sin(b)];return [c*k,c*l,s,-l,k,0,-s*k,-s*l,c];};
test('wherever a bolt strikes the ship, its point lies on a face or on a part that stands out of the skin, and on its line of flight',()=>{
 const m=C.hullRadialOf(cx.u);assert.ok(m?.R>0);let hits=0,off=0,moved=0;
 for(let i=0;i<300;i++){const R=turn(rnd()*6.283,(rnd()-.5)*1.2),T=(M,v)=>[0,1,2].map(j=>M[j]*v[0]+M[j+3]*v[1]+M[j+6]*v[2]),center=[1000*rnd(),500*rnd(),-800*rnd()],z=2*rnd()-1,g=6.283*rnd(),h=Math.sqrt(1-z*z),dir=[h*Math.cos(g),h*Math.sin(g),z],aim=[(rnd()-.5)*240,(rnd()-.5)*30,(rnd()-.5)*60];
  // a step of a bolt, 60 m, somewhere on its way to the aimed place (all in the world)
  cx.R=R;const apply=v=>Array.from(run(`trialApplyT(R,${JSON.stringify(v)})`)),Rt=[R[0],R[3],R[6],R[1],R[4],R[7],R[2],R[5],R[8]],world=q=>{cx.Q=Rt;return Array.from(run(`trialApplyT(Q,${JSON.stringify(q)})`)).map((v,k)=>v+center[k]);};
  const to=world(aim);for(let s=900;s>-60;s-=60){const a=to.map((v,k)=>v-dir[k]*s),b=to.map((v,k)=>v-dir[k]*(s-60));cx.a=a;cx.b=b;cx.c=center;const q=run(`hullSegmentHit(C.hullRadialOf(u),trialApplyT(R,tv.sub(a,c)),trialApplyT(R,tv.sub(b,c)),a,b,[150,25,60])`);if(!q)continue;
   cx.q=q;const f=Array.from(run('hullFacePoint(u,R,c,a,b,q)')),l=apply(f.map((v,k)=>v-center[k])),d=apply(dir),line=f.map((v,k)=>v-to[k]),along=C.dot(line,dir);hits++;moved+=Math.hypot(...f.map((v,k)=>v-q[k]));assert.ok(Math.hypot(...line.map((v,k)=>v-dir[k]*along))<1e-6,'on the line');
   const e=unit();C.surfaceHit({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){}},e,l,1e-9,'shot',false,d);if(!e.surfaceLastHit)off++;break;}}
 assert.ok(hits>250,`${hits} strike`);assert.ok(off<=hits*.01,`${off} of ${hits} are off the faces`);assert.ok(moved/hits>.05,'the map\'s own points are not on them');
});
test('ten bolts straight down on the dome all strike the reactor under it',()=>{
 cx.R=[1,0,0,0,1,0,0,0,1];const o=p.surface.offset,dome=[80-o[0],60-o[1],0-o[2]],gen=p.modules.findIndex(m=>m.part===2);let n=0;
 for(let i=0;i<10;i++){cx.a=[dome[0]+i-5,dome[1]+30,dome[2]+i*.7-3];cx.b=[cx.a[0],cx.a[1]-60,cx.a[2]];cx.c=[0,0,0];const q=run('hullSegmentHit(C.hullRadialOf(u),a,b,a,b,[150,25,60])');assert.ok(q);cx.q=q;const f=Array.from(run('hullFacePoint(u,R,c,a,b,q)')),e=unit();C.surfaceHit({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){}},e,f,1e-9,'shot',false,[0,-1,0]);if(e.surfaceLastHit?.via===gen)n++;}
 assert.equal(n,10);
});
test('a bolt that met the field strikes the hull where its way leads on from there, however far that is',()=>{
 cx.R=[1,0,0,0,1,0,0,0,1];cx.c=[0,0,0];const d=C.norm([-.3,-.8,.2]),aim=[-20,20,4],q=aim.map((v,k)=>v-d[k]*700),step=75;cx.a=q;cx.b=q.map((v,k)=>v+d[k]*step);cx.q=[1,2,3];const f=Array.from(run('hullFacePoint(u,R,c,a,b,q)'));
 const line=f.map((v,k)=>v-aim[k]),along=C.dot(line,d);assert.ok(Math.hypot(...line.map((v,k)=>v-d[k]*along))<1e-6);const e=unit();C.surfaceHit({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){}},e,f,1e-9,'shot',false,d);assert.ok(e.surfaceLastHit);
});
test('a line that passes the ship keeps the point it was given; a ship without faces too',()=>{
 cx.R=[1,0,0,0,1,0,0,0,1];cx.c=[0,0,0];cx.a=[0,500,0];cx.b=[100,500,0];cx.q=[1,2,3];assert.deepEqual(Array.from(run('hullFacePoint(u,R,c,a,b,q)')),[1,2,3]);
 cx.v={p:{len:100,width:20,height:20}};cx.a=[0,100,0];cx.b=[0,-100,0];assert.deepEqual(Array.from(run('hullFacePoint(v,R,c,a,b,q)')),[1,2,3]);
});
test('the flown ship\'s bolts and missiles and every bolt that carries damage go by it, a field met on the way or not',()=>{
 assert.equal((app.match(/shipHit\(t,hullFacePoint\(/g)||[]).length>=2,true,'its bolts and its missiles');assert.match(app,/spaceBoltDamage\(t,b\.dmg,hullFacePoint\(t,f\.R,f\.center,/,'the place under the field');assert.match(app,/face=b\.dmg\?hullFacePoint\(t,R,center,previous,b\.pos,point\):point/);
});
