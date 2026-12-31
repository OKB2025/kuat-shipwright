// 2026-12-25 (user「狙い定めるシルエットから1番大きい位置を狙う」; docs/gunnery-accuracy.md): guns that are laid on a ship as a whole go for the largest place of its outline as the shooter sees it, the middle of
// the largest circle that fits into it (Core hullAim), in the computed battle (aimPoint) and in the trial (js/app.js trialAimAt, spaceAimWorld). They went for the middle of the ship's box, which on a
// wedge seen from its own height is open space above the deck.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x=vm.createContext({console,performance}),read=f=>fs.readFileSync(path.join(root,f),'utf8');
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),x,{filename:f});
const {C,D}=vm.runInContext('({C:Core,D:YardFleetData.designs})',x),keys=JSON.parse(read('assets/source/examples/manifest.json')).designs,ships=Object.keys(keys).filter(k=>D[k]?.p&&!D[k].p.cls?.craft&&!D[k].p.cls?.port/* 2026-12-27 the port is no ship: nothing is laid on it */);
const way=(az,el=0)=>[Math.cos(el*Math.PI/180)*Math.cos(az*Math.PI/180),Math.sin(el*Math.PI/180),Math.cos(el*Math.PI/180)*Math.sin(az*Math.PI/180)],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// The hull as seen along n through the point at (u right, v up of its middle), found by walking along the line of sight: whether it stands there.
function outline(p,n){const s=C.hullShape(p),right=C.norm(C.cross(Math.abs(n[1])>.99?[1,0,0]:[0,1,0],n)),up=C.cross(n,right),half=v=>Math.abs(v[0])*s.hx+Math.abs(v[1])*s.hy+Math.abs(v[2])*s.hz;
 const there=(u,v)=>{const R=s.R,step=Math.min(s.hx/s.nx,s.hz/s.nz);for(let r=-R;r<=R;r+=step){const c=[0,1,2].map(i=>u*right[i]+v*up[i]+r*n[i]),tb=C.hullTB(s,c);if(tb&&c[1]<=tb[0]&&c[1]>=tb[1])return true;}return false;};
 return {there,eu:half(right),ev:half(up),uv:q=>[dot(q,right),dot(q,up)]};}
// The largest circle by trying: a coarse grid of places, each with its distance to the nearest place without hull. (Another way than Core's drawing and distance pass.)
function largest(p,n,N=56){const o=outline(p,n),g=2*Math.max(o.eu,o.ev)/N,W=Math.ceil(2*o.eu/g),H=Math.ceil(2*o.ev/g),at=(a,b)=>[(a+.5)*g-o.eu,(b+.5)*g-o.ev],on=[],off=[];
 for(let a=-1;a<=W;a++)for(let b=-1;b<=H;b++){const q=at(a,b);(a>=0&&b>=0&&a<W&&b<H&&o.there(...q)?on:off).push(q);}const room=q=>{let d=Infinity;for(const e of off)d=Math.min(d,Math.hypot(e[0]-q[0],e[1]-q[1]));return d;};
 let best=0;for(const q of on)best=Math.max(best,room(q));return {o,g,best,room};}
test('the aim lies in the hull, in the middle of the largest circle within the outline, on every bundled ship and from every side',()=>{
 assert.equal(ships.length,77);/* 2026-12-31 the Resurgent-class Star Destroyer (docs/resurgent-star-destroyer-2026-12-31.md); 2026-12-31 the two Death Stars (docs/death-star-examples-2026-12-30.md); 2026-12-31 the Turbulent (docs/turbulent-2026-12-31.md) and the Endurance (docs/endurance-carrier-2026-12-31.md); 2026-12-31 the Starhawk-class Battleship (docs/starhawk-battleship-2026-12-31.md); 2026-12-30 the Defender-class Cruiser (docs/defender-cruiser-2026-12-30.md), the Chimaera (docs/chimaera-2026-12-30.md) and the New Republic's Imperial II (docs/new-republic-blue-2026-12-30.md); 2026-12-30 the nine Mon Calamari ships and the DH-Omni (docs/mon-cal-ships-2026-12-30.md); 2026-12-26 the Gozanti; 2026-12-27 the Chi-class dropship, the C-9979, the Raider II, the Vigil, the Marauder, the Immobilizer 418, the Mon Mothma and the Imperial Nebulon-B; the eight small warships and transports; the nine ships the user handed over; the Acclamator; the Golan M3185 station; the New Republic Nebulon-B; the Vindicator and the Enforcer; the Dominator; the Compellor and the Impellor; the Consolidator; the MC70 (docs/mc70-2026-12-28.md); six civil ships (docs/civil-ships-2026-12-27.md); 2026-12-28 the Lucrehulk transport */
 for(const k of ships)for(const n of [way(3),way(47),way(91),way(200),way(270,25),way(130,-20),way(0,90),way(20,84),way(250,-83)]){
  const p=D[k].p,a=C.hullAim(p,n),s=C.hullShape(p),tb=C.hullTB(s,a,k==='dp20'?s.hx/s.nx:0/* 2026-12-27 it is three blocks on a thin spine: one line of sight enters at the corner of a block, within half a cell of the height field */);assert.ok(tb&&a[1]<=tb[0]+1e-6&&a[1]>=tb[1]-1e-6,k+' '+n.map(v=>v.toFixed(2))+': in the hull');
  const L=largest(p,n,40),mine=L.room(L.o.uv(a));assert.ok(mine>=L.best-(k==='munificent_container'/* 2026-12-27 it is seen through between its rows of containers, slits narrower than a cell: 38 m short of the largest from one side */?3:2)*L.g,`${k} ${n.map(v=>v.toFixed(2))}: a circle of ${mine.toFixed(0)} m, the largest ${L.best.toFixed(0)} m (cells of ${L.g.toFixed(0)} m)`);}
});
test('an Imperial seen from its side at its own height: aft of the middle and below it, where its superstructure and its hull stand together',()=>{
 const p=D.imperial.p,a=C.hullAim(p,[0,0,1]),b=C.hullAim(p,[0,0,-1]);assert.ok(a[0]<-.3*p.len&&a[0]>-.45*p.len,'aft '+a[0]);assert.ok(a[1]<0,'low '+a[1]);assert.ok(Math.abs(a[0]-b[0])<.03*p.len,'the same from port and starboard');
 // The same place for directions that differ by less than a step, and none for a craft or a ship without a height field.
 assert.equal(C.hullAim(p,[0,.003,1]),C.hullAim(p,[0,0,1]));assert.deepEqual([...C.hullAim({...p,cls:{craft:true}},[0,0,1])],[0,0,0]);assert.deepEqual([...C.hullAim({...p,hf:null},[0,0,1])],[0,0,0]);
});
test('it does not spring about as the view turns: less than an eighth of the length from one step of the view to the next',()=>{
 for(const k of ships){const p=D[k].p;let last=null;for(let az=0;az<=360;az+=1.8){const n=way(az),a=C.hullAim(p,n);if(last){const e=[0,1,2].map(i=>a[i]-last[i]),t=dot(e,n),side=Math.hypot(...e.map((v,i)=>v-t*n[i]));assert.ok(side<p.len/(k==='dh_omni'/* 2026-12-30 a block at the bow and one at the stern, alike, 690 m apart */?1.2:['chi_dropship','c9979_lander','ton_falk','freighter_spacecraft'].includes(k)/* 2026-12-27 the landers' hollow holds and their wings part them into places of about the same breadth, 30 m apart at most; so does the Ton-Falk's open launch deck (119 m of its 553 m); the freighter spacecraft's holds stand apart along a thin beam (40 m of its 200 m) */?4:['consular','dp20','bulk_freighter'].includes(k)/* 2026-12-27 thin between a block at the bow and one at the stern of about the same breadth: the place goes from one to the other; the bulk freighter's four containers are alike and 76 m apart */?2:8),`${k} at ${az.toFixed(1)}°: ${side.toFixed(0)} m`);}last=a;}}
});
const prepared=k=>{x.raw=zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'prepared.json.gz'))).toString();return vm.runInContext('JSON.parse(raw).profile',x);};
test('the computed battle: the shot is laid on that place and strikes a plate there; to the middle of the box it met nothing',()=>{
 const p=prepared('imperial'),t=C.fleetUnit('t','t',p,1),u=C.fleetUnit('u','u',p,0);t.pos=[12000,300,-4000];t.yaw=.7;u.pos=[12000+20000*Math.sin(.7),300,-4000-20000*Math.cos(.7)];/* on its port beam, at its height */
 const at=C.aimPoint(t,null,u.pos),local=C.worldToBody(t,C.sub(at,t.pos)),want=C.hullAim(p,C.worldToBody(t,C.sub(u.pos,t.pos)));local.forEach((v,i)=>assert.ok(Math.abs(v-want[i])<1e-6));
 assert.deepEqual([...C.aimPoint(t,null)],[...t.pos],'without the shooter\'s place: its middle (the place an escort keeps to)');assert.deepEqual([...C.aimPoint(t,'reactor',u.pos)],[...at],'a part that does not show: the ship as a whole');
 assert.equal(C.surfaceRayHit(t,u.pos),null,'the line to the middle passes over the deck');const hit=C.surfaceRayHit(t,u.pos,at);assert.ok(hit);assert.ok(Math.abs(hit[0]-want[0])<.02*p.len);
 const inc=C.combatIncoming();C.combatAddWeapons(inc,t,u,{sf:1000,hull:1000},1000,0,1,null,true);assert.ok(inc.hits?.length>0);for(const h of inc.hits)assert.ok(Math.abs(h.point[0]-want[0])<.05*p.len,'struck '+h.point[0]);
 // Fire that is not laid on this ship (at one behind it, or a round gone astray), a ram: along the line to its middle, as before.
 const astray=C.combatIncoming();C.combatAddWeapons(astray,t,u,{sf:1000,hull:1000},1000,0,1,null);assert.equal(astray.hits?.length||0,0);
});
test('a part that shows is aimed at as before, wherever the shot comes from',()=>{
 const p=D.recusant.p,t=C.fleetUnit('t','t',p,1);t.pos=[0,0,0];const a=C.aimPoint(t,'bridge'),b=C.aimPoint(t,'bridge',[0,0,20000]);assert.ok(Math.hypot(...a)>50,'the Recusant\'s bridge shows');assert.deepEqual([...a],[...b]);
});
test('the trial lays guns on the same place',()=>{
 const app=read('js/app.js'),line=a=>{const i=app.indexOf(a);assert.ok(i>=0,a);return app.slice(i,app.indexOf('\n',i));},T=vm.createContext({C,Math});
 vm.runInContext(`const tv={add:(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),sub:(a,b)=>a.map((v,i)=>v-b[i])},trialApply=(R,v)=>[0,1,2].map(i=>R[i]*v[0]+R[3+i]*v[1]+R[6+i]*v[2]),trialApplyT=(R,v)=>[0,1,2].map(i=>R[3*i]*v[0]+R[3*i+1]*v[1]+R[3*i+2]*v[2]);${line('function hullAimAt(')}\n${line('function trialAimAt(')}\nthis.trialAimAt=trialAimAt;`,T);
 const p=D.venator.p,y=1.1,t=C.fleetUnit('t','t',p,1),from=[9000,800,-7000];t.pos=[500,-200,900];t.yaw=y;const rot=[Math.cos(y),0,Math.sin(y),0,1,0,-Math.sin(y),0,Math.cos(y)],a=T.trialAimAt({unit:t,pos:t.pos,rot},from),b=C.aimPoint(t,null,from);
 a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<1e-6,`${v} ${b[i]}`));assert.deepEqual([...T.trialAimAt({pos:[1,2,3]},from)],[1,2,3],'a drone');
});
test('the drawn guns follow both ships while a battle is watched: the trial\'s clock stands still there',()=>{
 const app=read('js/app.js'),line=a=>{const i=app.indexOf(a);assert.ok(i>=0,a);return app.slice(i,app.indexOf('\n',i));},p=prepared('imperial'),T=vm.createContext({C,Math}),turn=.4,E=[Math.cos(turn),0,Math.sin(turn),0,1,0,-Math.sin(turn),0,Math.cos(turn)],O=[300,-50,7000];
 vm.runInContext(`${line('const tv=')};\n${line('const trialCol=')}\n${line('const trialApply=')}\n${line('const trialApplyT=')}\nconst spaceAtt=new WeakMap();${line('const spaceRot=')}\n${line('function spaceWorld(')}\n${app.slice(app.indexOf('function spaceRotU('),app.indexOf('\n}',app.indexOf('function spaceRotU('))+2)}
${line('function hullAimAt(')}\n${line('function spaceAimWorld(')}\nvar trial;this.set=v=>{trial=v;};this.aim=spaceAimWorld;this.world=spaceWorld;`,T);
 T.set({t:0,spectate:true,battle:{E,O,acc:0}});const a=C.fleetUnit('a','a',p,0),t=C.fleetUnit('t','t',p,1),seen=[];a.pos=[0,400,0];t.pos=[14000,0,2000];
 for(const [yaw,x,z] of [[0,0,0],[1.6,0,0],[1.6,26000,-9000],[3.9,14000,18000]]){t.yaw=yaw;a.pos=[x,400,z];
  const at=T.aim(a,t),want=C.aimPoint(t,null,a.pos),w=C.sub(want,t.pos),d=[0,1,2].map(i=>at[i]-T.world(t)[i]),back=[0,1,2].map(i=>E[3*i]*d[0]+E[3*i+1]*d[1]+E[3*i+2]*d[2]);
  back.forEach((v,i)=>assert.ok(Math.abs(v-w[i])<1e-6,`yaw ${yaw}: ${back.map(q=>q.toFixed(1))}, the computed battle ${w.map(q=>q.toFixed(1))}`));const l=C.worldToBody(t,w),s=C.hullShape(p),tb=C.hullTB(s,l);assert.ok(tb&&l[1]<=tb[0]+1e-6&&l[1]>=tb[1]-1e-6,'in the hull');seen.push(d);}
 assert.ok(Math.hypot(...seen[0].map((v,i)=>v-seen[1][i]))>300,'the place moved with the ship as it turned');
 assert.deepEqual([...T.aim(a,{...t,p:{...p,hf:null}})],[...T.world(t)],'a ship without a height field: its middle');
 // The ship flown by hand has its place and its bearing in the trial, as the target and as the shooter.
 const c=Math.cos(.3),s=Math.sin(.3),R=[c,s,0,-s,c,0,0,0,1]/* bow up */,P=[-9000,2500,4000],me={...C.fleetUnit('m','m',p,0),manual:true},up=(M,v)=>[0,1,2].map(i=>M[i]*v[0]+M[3+i]*v[1]+M[6+i]*v[2]),down=(M,v)=>[0,1,2].map(i=>M[3*i]*v[0]+M[3*i+1]*v[1]+M[3*i+2]*v[2]),same=(g,w)=>g.forEach((v,i)=>assert.ok(Math.abs(v-w[i])<1e-6,g+' '+w));
 T.set({t:0,R,P,battle:{E,O,acc:0}});same(T.aim(t,me),C.add(P,up(R,C.hullAim(p,down(R,C.sub(T.world(t),P))))));
 const B=[Math.cos(t.yaw),0,Math.sin(t.yaw),0,1,0,-Math.sin(t.yaw),0,Math.cos(t.yaw)];same(T.aim(me,t),C.add(T.world(t),up(E,up(B,C.hullAim(p,down(B,down(E,C.sub(P,T.world(t)))))))));
});
