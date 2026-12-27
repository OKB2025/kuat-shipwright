// 2026-12-24 In the flown battle a bolt or a missile lands on the faces its damage is worked out with. Whether it strikes is told by a map of the hull's distances, a degree coarse and felt for in
// steps of a metre or more; its point lay a little off the faces, and there no plating was found: the damage was spread over the hull, and what stood under the place was not what was hurt.
// 2026-12-26 test code changed (#231, 「ミサイルなどの当たり判定を、方向ごとの距離の表やだ円体から、砲と同じ外面の三角形にそろえる」): the faces tell now whether it strikes as well as where, in one function (hullSegmentHit, Core's
// hullLineMeets); the map and hullFacePoint, which put its point onto the faces afterwards, are gone from the page. What is asked of the points is the same.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),RHO=4990;
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
// A wedge of 300 × 120 × 50 m with 3 m of plating, a dome 9 m out of its roof (a reactor of 30 m at x 80) and a nozzle out of its stern.
const S=(()=>{const s=C.newShip({L:300,W:120,H:80,assembly:true},'faces');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[150,25,0],[300,120,50],{form:'wedge'},false);
 for(const f of ['top','bottom','fore','aft','port','stbd'])C.setPartFaceArmor(s,1,f,3,RHO);s.parts.push({id:2,k:'gen',c:[80,30.67,0],d:30},{id:3,k:'fuel',c:[150,12,0],d:10},{id:4,k:'engine',c:[-8,20,0],d:20,nozzleLength:16,dir:[-1,0,0]});s.nextId=5;return s;})();
const p=C.fleetProfile(C.computeStats(S),S.name,S),unit=()=>{const u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;u.key='faces';return u;};
// the page's own functions, with what they use
const cx=vm.createContext({console,C,Math,Number,Array,JSON}),run=code=>vm.runInContext(code,cx);
run(`const tv={add:(a,b,k=1)=>a.map((v,i)=>v+k*b[i]),sub:(a,b)=>a.map((v,i)=>v-b[i]),scale:(a,k)=>a.map(v=>v*k),dot:(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len:a=>Math.hypot(...a),norm:C.norm};`);
run(cut('const trialApplyT=','\n'));run('const trialApply=(M,v)=>[0,1,2].map(j=>M[j]*v[0]+M[j+3]*v[1]+M[j+6]*v[2])');run(cut('function hullSegmentHit(','\n'));cx.u=unit();
let seed=11;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
// turned as a flown ship can be: R is world → ship, row by row
const turn=(a,b)=>{const [c,s,k,l]=[Math.cos(a),Math.sin(a),Math.cos(b),Math.sin(b)];return [c*k,c*l,s,-l,k,0,-s*k,-s*l,c];};
test('wherever a bolt strikes the ship, its point lies on a face or on a part that stands out of the skin, and on its line of flight',()=>{
 let hits=0,off=0;
 for(let i=0;i<300;i++){const R=turn(rnd()*6.283,(rnd()-.5)*1.2),T=(M,v)=>[0,1,2].map(j=>M[j]*v[0]+M[j+3]*v[1]+M[j+6]*v[2]),center=[1000*rnd(),500*rnd(),-800*rnd()],z=2*rnd()-1,g=6.283*rnd(),h=Math.sqrt(1-z*z),dir=[h*Math.cos(g),h*Math.sin(g),z],aim=[(rnd()-.5)*240,(rnd()-.5)*30,(rnd()-.5)*60];
  // a step of a bolt, 60 m, somewhere on its way to the aimed place (all in the world)
  cx.R=R;const apply=v=>Array.from(run(`trialApplyT(R,${JSON.stringify(v)})`)),Rt=[R[0],R[3],R[6],R[1],R[4],R[7],R[2],R[5],R[8]],world=q=>{cx.Q=Rt;return Array.from(run(`trialApplyT(Q,${JSON.stringify(q)})`)).map((v,k)=>v+center[k]);};
  const to=world(aim);for(let s=900;s>-60;s-=60){const a=to.map((v,k)=>v-dir[k]*s),b=to.map((v,k)=>v-dir[k]*(s-60));cx.a=a;cx.b=b;cx.c=center;const q=run('hullSegmentHit(u,c,R,a,b)');if(!q)continue;
   const f=Array.from(q),l=apply(f.map((v,k)=>v-center[k])),d=apply(dir),line=f.map((v,k)=>v-to[k]),along=C.dot(line,dir);hits++;assert.ok(Math.hypot(...line.map((v,k)=>v-dir[k]*along))<1e-6,'on the line');
   const e=unit();C.surfaceHit({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){}},e,l,1e-9,'shot',false,d);if(!e.surfaceLastHit)off++;break;}}
 assert.ok(hits>250,`${hits} strike`);assert.ok(off<=hits*.01,`${off} of ${hits} are off the faces`);
});
test('ten bolts straight down on the dome all strike the reactor under it',()=>{
 cx.R=[1,0,0,0,1,0,0,0,1];const o=p.surface.offset,dome=[80-o[0],60-o[1],0-o[2]],gen=p.modules.findIndex(m=>m.part===2);let n=0;
 for(let i=0;i<10;i++){cx.a=[dome[0]+i-5,dome[1]+30,dome[2]+i*.7-3];cx.b=[cx.a[0],cx.a[1]-60,cx.a[2]];cx.c=[0,0,0];const q=run('hullSegmentHit(u,c,R,a,b)');assert.ok(q);const f=Array.from(q),e=unit();C.surfaceHit({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){}},e,f,1e-9,'shot',false,[0,-1,0]);if(e.surfaceLastHit?.via===gen)n++;}
 assert.equal(n,10);
});
test('a bolt that met the field strikes the hull where its way leads on from there, however far that is',()=>{
 cx.R=[1,0,0,0,1,0,0,0,1];cx.c=[0,0,0];const d=C.norm([-.3,-.8,.2]),aim=[-20,20,4],semi=Array.from(C.shieldShellSemi(p)),on=v=>Math.hypot(...v.map((x,i)=>x/semi[i]));let way=0;while(on(aim.map((v,k)=>v-d[k]*way))<1)way+=1;const q=aim.map((v,k)=>v-d[k]*(way+4)),step=12;cx.semi=semi;cx.a=q;cx.b=q.map((v,k)=>v+d[k]*step);
 run(cut('function ellipsoidEntry(','\n'));run(cut('function shellHitPoint(','\n'));const h=run('shellHitPoint(u,c,R,semi,a,b)')/* the step ends at the field, well before the hull */;assert.ok(h);assert.ok(Math.abs(on(h.shell)-1)<1e-9,'on the field');assert.equal(run('hullSegmentHit(u,c,R,a,b)'),null,'the hull is farther on');const f=Array.from(h.hull);
 const line=f.map((v,k)=>v-aim[k]),along=C.dot(line,d);assert.ok(Math.hypot(...line.map((v,k)=>v-d[k]*along))<1e-6);const e=unit();C.surfaceHit({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){}},e,f,1e-9,'shot',false,d);assert.ok(e.surfaceLastHit);
});
test('a line that passes the ship strikes nothing; a ship without faces is the ellipsoid of its length, height and width',()=>{
 cx.R=[1,0,0,0,1,0,0,0,1];cx.c=[0,0,0];cx.a=[0,500,0];cx.b=[100,500,0];assert.equal(run('hullSegmentHit(u,c,R,a,b)'),null);
 cx.v={p:{len:100,width:20,height:20}};cx.a=[0,100,0];cx.b=[0,-100,0];assert.deepEqual(Array.from(run('hullSegmentHit(v,c,R,a,b)')).map(v=>+v.toFixed(9)+0),[0,10,0]);
});
test('the flown ship\'s bolts and missiles and every bolt that carries damage go by it, a field met on the way or not',()=>{
 assert.equal((app.match(/const q=segShip\(t,[bm]\.prev,[bm]\.pos(?:,!!b\.beam)?\);(?:if\(q&&b\.slug&&trialShellDowned\(b,u,q,dt\)\)\{[^{}]*\})?if\(q\)\{[bm]\.life=0;(?:b\.end=nowAt\(t,q\);)?shipHit\(t,q,/g)||[]).length,2,'its bolts and its missiles');assert.match(app,/shellHitPoint\(u,t\.pos,t\.rot,C\.shieldShellSemi\(u\.p\),\.\.\.wayPast\(t,b\.prev,b\.pos,!!b\.beam\)\);[^\n]*?if\(h\)\{b\.life=0;b\.end=nowAt\(t,h\.shell\);shipHit\(t,h\.hull,/,'its bolt at a ship with its field up');/* 2026-12-27 text changed (#231, first review): the path past the ship, which moves as well; tests/trial-hull-surface-hit.cjs flies it. 2026-12-27: with main's composite beams (#279), which land in the moment they are fired and end where they strike; and with #316's shells, which point defence may shoot down short of the hull */
 assert.match(app,/spaceBoltDamage\(t,b\.dmg,h\.hull/,'the place under the field');assert.match(app,/face=hullSegmentHit\(t,center,R,[^;]*;\s*if\(face\)\{if\(b\.dmg\)spaceBoltDamage\(t,b\.dmg,face,/);
});
// 2026-12-24, after a second review: the battle's own place of the flown ship is up to a quarter of a second old. A bolt's point was put into the ship's frame by that place, tens of metres off the
// face it had struck at 300 m/s; now by the place and lie the ship had as it was struck.
test('while the flown ship moves and turns a bolt\'s point is told in the ship\'s frame as it lay when it was struck',()=>{
 const V=[180,-60,240],late=[0,1,2].map(i=>V[i]*.25),R0=turn(.4,.1),R1=turn(.52,.13);
 const code=app.slice(app.indexOf('\nfunction spaceBoltDamage(')+1);const end=(()=>{let k=code.indexOf('(',0),d=0;for(;k<code.length;k++){if(code[k]==='(')d++;else if(code[k]===')'&&--d===0)break;}k=code.indexOf('{',k);d=0;let st=null;for(let j=k;j<code.length;j++){const c=code[j],n=code[j+1];if(st){if(st==='//'){if(c==='\n')st=null;}else if(st==='/*'){if(c==='*'&&n==='/'){st=null;j++;}}else if(c==='\\')j++;else if(c===st)st=null;continue;}
  if(c==='/'&&n==='/'){st='//';j++;continue;}if(c==='/'&&n==='*'){st='/*';j++;continue;}if(c==="'"||c==='"'||c==='`'){st=c;continue;}if(c==='{')d++;else if(c==='}'&&--d===0)return j+1;}return -1;})();assert.ok(end>0);
 cx.t=Object.assign(unit(),{id:'me',shield:0});cx.trial={battle:{E:R0,O:[0,0,0],me:cx.t,extra:new Map(),result:null}};run(code.slice(0,end));
 const at=[-20,14,6],Rt=R=>[R[0],R[3],R[6],R[1],R[4],R[7],R[2],R[5],R[8]],world=(R,v)=>{cx.Q=Rt(R);cx.q=v;return Array.from(run('trialApplyT(Q,q)'));};
 cx.at=world(R1,at).map((v,i)=>v+late[i]);cx.way=world(R1,[0,-1,0]);cx.frame={center:late,R:R1};cx.d={gun:.02,shot:.02,from:[0,9000,0],src:'e'};run('spaceBoltDamage(t,d,at,way,frame)');
 const h=cx.trial.battle.extra.get('me').hits[0];for(let i=0;i<3;i++){assert.ok(Math.abs(h.point[i]-at[i])<1e-6,'point '+h.point);assert.ok(Math.abs(h.dir[i]-[0,-1,0][i])<1e-9,'direction '+h.dir);}
 // every call hands that place over: the bolt that strikes the hull and the one that met the field
 const calls=app.match(/\)spaceBoltDamage\([^;]*;/g)||[];assert.ok(calls.length>=2);for(const c of calls)assert.match(c,/tv\.sub\(b\.vel,spaceVel\(t\)\),(f|\{center,R\})\);$/,c);
});
// 2026-12-25, after a review: a blow from a place on the ship's own skin (two ships that touch) went inwards from there: it found the far side from within, or nothing, and was spread over all the plating.
test('two ships that touch: the blow meets the plates that touch, and only they are worn',()=>{
 for(const form of ['box','ellipsoid']){const s=C.newShip({L:200,W:60,H:40,assembly:true},'touch');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[100,20,0],[200,60,40],{form},false);
  for(const f of ['top','bottom','fore','aft','port','stbd'])C.setPartFaceArmor(s,1,f,.5,RHO);s.parts.push({id:s.nextId++,k:'gen',c:[100,20,0],d:18});C.syncCompartments(s);const q=C.fleetProfile(C.computeStats(s),s.name,s);
  for(const [name,at,yaw,faces] of [['side by side',[0,0,58],0,['stbd','port']],['on top',[0,38,0],0,['top','bottom']],['bow to stern',[198,0,0],0,['fore','aft']],...(form==='box'?[['bow into the side',[0,0,128],Math.PI/2,['stbd']]]:[])]){
   const a=C.fleetUnit('a','a',q,0),z=C.fleetUnit('z','z',q,1);for(const u of [a,z]){u.shield=0;u.shieldMax=0;}a.pos=[0,0,0];z.pos=at.slice();a.yaw=0;z.yaw=yaw;a.velocity=[0,0,0];z.velocity=C.mul(C.norm(at),-10)/* 2026-12-27 was 30: these ships weigh what their design does now (hullMass), and at 30 m/s an ellipsoid's bow goes in past the plate it touches, onto the ones beside it */;const [c]=C.hullCollide([a,z],{dt:.25,radial:false});assert.ok(c,`${form}, ${name}: they touch`);
   for(const [u,o,face] of [[a,z,faces[0]],[z,a,faces[1]]]){const inc=C.combatIncoming(),tt=C.hullImpact(inc,u,o,c);assert.ok(tt>0);C.combatResolve({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){}},u,inc,.25,C.fleetSystems(u));const worn=Object.entries(u.surfaceArmor||{}).filter(([,v])=>v.integrity<1).map(([k])=>k.split(':')[1]);
    assert.equal(worn.length,1,`${form}, ${name}: ${worn}`);if(face)assert.equal(worn[0],face,`${form}, ${name}`);/* 2026-12-27 a blow of hulls is no shot any more (hullCrush): surfaceLastHit is not its record */}}}
});
// 2026-12-25, after a third review: two hulls touch at a place that is told a degree coarse and up to a step's flight deep. Behind a shell that stands off the hull, or within a nozzle, the blow met
// the hull behind and passed over what had been struck.
test('a blow whose place lies in the open behind a shell, or within a nozzle, meets what stands outermost there',()=>{
 const s=C.newShip({L:200,W:60,H:40,assembly:true},'gap');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[100,20,0],[200,60,40],{form:'box'},false);C.placePart(s,'struct',[100,20,45],[120,4,30],{form:'box'},false);
 assert.equal(C.setPartSolidArmor(s,2,RHO).ok,true);for(const f of ['top','bottom','fore','aft','port','stbd'])C.setPartFaceArmor(s,1,f,.5,RHO);s.parts.push({id:3,k:'gen',c:[100,20,0],d:18},{id:4,k:'engine',c:[-8,20,0],d:20,nozzleLength:16,dir:[-1,0,0]});s.nextId=5;C.syncCompartments(s);
 // 2026-12-27 the blow is no longer told by one place (hullCrush looks at both hulls along the way they close): what stands outermost on that way is met first, whatever the place given.
 const q=C.fleetProfile(C.computeStats(s),s.name,s),engine=q.modules.findIndex(m=>m.part===4),blow=(at,from,n,vn)=>{const a=C.fleetUnit('a','a',q,0),z=C.fleetUnit('z','z',q,1);for(const u of [a,z]){u.shield=0;u.shieldMax=0;u.yaw=0;}a.pos=[0,0,0];z.pos=from;const inc=C.combatIncoming(),tt=C.hullImpact(inc,a,z,{a,z,point:at,n,vn,ma:1,mz:1});assert.ok(tt>0);
   C.combatResolve({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){}},a,inc,.25,C.fleetSystems(a));return {worn:Object.entries(a.surfaceArmor||{}).filter(([,v])=>v.integrity<1).map(([k])=>k),mods:a.mods};};
 // the shell stands 13 m off the hull (z 43…47)
 const o=q.surface.offset;for(const z of [34,40,44.5,49]){const r=blow([10,0,z-o[2]],[10,0,90],[0,0,1],30);assert.deepEqual(r.worn,['p2:body'],`z ${z}`);}
 const r=blow([-120,0,0],[-320,0,0],[-1,0,0],60);assert.ok(r.mods[engine]<1,'the engine takes it');assert.ok(!r.worn.includes('p2:body'));
 // a craft is still met at the place told: behind the shell, or within the nozzle
 const touch=(at,from)=>{const a=C.fleetUnit('a','a',q,0),z=C.fleetUnit('z','z',{...q,cls:{...q.cls,craft:true}},1);for(const u of [a,z]){u.shield=0;u.shieldMax=0;u.yaw=0;}a.pos=[0,0,0];z.pos=from;const inc=C.combatIncoming();assert.ok(C.hullImpact(inc,a,z,{a,z,point:at,vn:60,ma:1,mz:1})>0);
   C.combatResolve({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){}},a,inc,.25,C.fleetSystems(a));return {worn:Object.entries(a.surfaceArmor||{}).filter(([,v])=>v.integrity<1).map(([k])=>k),hit:a.surfaceLastHit,point:inc.hits?.[0]?.point};};
 for(const z of [34,40,44.5,49]){const t=touch([10,0,z-o[2]],[10,0,90]);assert.ok(t.worn.includes('p2:body'),`z ${z}: ${t.worn}`);assert.ok(Math.abs(t.point[2]+o[2]-47)<.01,`z ${z}: struck at ${t.point}`);}
 const nozzle=[-12-o[0],20-o[1],2-o[2]];for(const dx of [-6,0,4]){const t=touch([nozzle[0]+dx,nozzle[1],nozzle[2]],[-320,0,0]);assert.equal(t.hit.via,engine,`${dx} m: the nozzle first`);assert.ok(!t.worn.includes('p2:body'));}
});
// A step of a bolt's flight can begin within the ship, where the coarse map had not told it had struck: it is taken to have come in behind that place, not to strike what lies ahead of it.
test('a flight that begins within the ship has struck where it came in: the skin behind it, or a part that stands out of the skin',()=>{
 const o=p.surface.offset,u=unit(),at=(...v)=>v.map((x,i)=>x-o[i]),down=[0,-1,0],gen=p.modules.findIndex(m=>m.part===2);
 // straight down into the wedge at x 110, where nothing stands in it: from 40 m above, and from 1, 6 and 15 m below its roof
 const far=C.surfaceLineHit(u,at(110,100,3),at(110,0,3));assert.ok(far?.distance>0);for(const deep of [1,6,15]){const from=[far.point[0],far.point[1]-deep,far.point[2]],h=C.surfaceLineHit(u,from,[from[0],from[1]-60,from[2]]);assert.ok(h,`${deep} m deep`);assert.ok(Math.abs(h.distance+deep)<.02,`${deep} m deep: ${h.distance}`);assert.ok(Math.hypot(...h.point.map((v,i)=>v-far.point[i]))<.02);}
 // and into the dome of the reactor (y 15.67…45.67), 9 m of which stand out of the roof
 const dome=C.surfaceLineHit(u,at(80,100,2),at(80,0,2));for(const deep of [2,7,18]){const from=[dome.point[0],dome.point[1]-deep,dome.point[2]],h=C.surfaceLineHit(u,from,[from[0],from[1]-60,from[2]]);assert.ok(h&&Math.abs(h.distance+deep)<.02,`${deep} m into the reactor: ${h?.distance}`);const e=unit();C.surfaceHit({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){}},e,h.point,1e-9,'shot',false,down);assert.equal(e.surfaceLastHit?.via,gen);}
});
