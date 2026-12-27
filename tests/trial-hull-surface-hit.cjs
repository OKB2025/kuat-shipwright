'use strict';
// X-1 (judgment audit 2026-12-04, fixed 2026-12-05; the faces 2026-12-26): in the trial a segment (a bolt's step, a gun's line) strikes a ship on its
// faces; one without faces where it enters the ellipsoid of its half-dimensions. Once that ellipsoid was the gate for every ship, and the hull's
// corners stand outside it, so a line past a corner never struck; the point was the closest approach, inside the ellipsoid, not on its surface.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cx=vm.createContext({console}),run=code=>vm.runInContext(code,cx);
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
run(`const C=Core,I=[1,0,0,0,1,0,0,0,1];
 const tv={add:(a,b,k=1)=>a.map((v,i)=>v+k*b[i]),sub:(a,b)=>a.map((v,i)=>v-b[i]),scale:(a,k)=>a.map(v=>v*k),dot:(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len:a=>Math.hypot(...a),norm:C.norm};`);
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
run(cut('const trialApplyT=','\n'));run('const trialApply=(M,v)=>[0,1,2].map(j=>M[j]*v[0]+M[j+3]*v[1]+M[j+6]*v[2])');run(cut('function hullSegmentHit(','\n'));
// 2026-12-26 test code changed (#231, 「ミサイルなどの当たり判定を、方向ごとの距離の表やだ円体から、砲と同じ外面の三角形にそろえる」): the ship is struck on the faces of its profile (Core's hullLineMeets), as its guns are;
// the table of distances by direction and its bounding sphere are gone from here. The same hull and the same lines; the places are exact now (they were allowed 2 and 4 m).
// A box hull 400 × 100 × 200 m about its centre: its corners stand outside the ellipsoid of its half-dimensions (200, 50, 100).
run(`{const s=C.newShip({L:400,W:200,H:100,assembly:true},'box');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:4990,citDens:4990};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[200,50,0],[400,200,100],{form:'box'},false);for(const f of ['top','bottom','fore','aft','port','stbd'])C.setPartFaceArmor(s,1,f,1,4990);globalThis.boxed={p:C.fleetProfile(C.computeStats(s),s.name,s)};globalThis.bare={p:{len:400,height:100,width:200}};}`);
const at=(u,a,b,center=[0,0,0])=>run(`hullSegmentHit(${u},${JSON.stringify(center)},I,${JSON.stringify(a)},${JSON.stringify(b)})`);
test('a line past the corner, wholly outside the ellipsoid, strikes the hull on its surface',()=>{
 assert.deepEqual(Array.from(run('boxed.p.surface.patches.length>0?[boxed.p.len,boxed.p.height,boxed.p.width].map(v=>Math.round(v)):[]')),[400,100,200]);
 // On the line x + z = 280 the ellipsoid's value is at least 1.57; the line crosses the box corner (x 180..200, z 80..100).
 const q=at('boxed',[300,0,-20],[100,0,180]);
 assert.ok(Array.isArray(q),'it strikes (the ellipsoid gate let it pass by)');
 assert.ok(Math.abs(q[0]-200)<1e-6&&Math.abs(q[2]-80)<1e-6,'where it enters the x = 200 face: '+JSON.stringify(q));
 const far=at('boxed',[5300,700,-20],[5100,700,180],[5000,700,0]);assert.ok(Math.abs(far[0]-5200)<1e-6&&Math.abs(far[1]-700)<1e-6&&Math.abs(far[2]-80)<1e-6,'the same for a ship that stands elsewhere');
});
test('a line clear of the hull meets nothing; one through the middle meets the face',()=>{
 assert.equal(at('boxed',[300,0,300],[-300,0,300]),null,'beside the ship (z = 300)');
 assert.equal(at('boxed',[2000,0,3000],[3000,0,3000]),null,'far off');assert.equal(at('boxed',[300,50.5,0],[-300,50.5,0]),null,'half a metre over its roof');
 const q=at('boxed',[1000,0,0],[0,0,0]);assert.ok(Math.abs(q[0]-200)<1e-6&&Math.abs(q[2])<1e-6,JSON.stringify(q));
 const w=at('boxed',[190,0,0],[-1000,0,0]);assert.ok(Math.abs(w[0]-200)<1e-6,'one that begins within has come in through the face behind it: '+JSON.stringify(w));
});
test('without faces: the point where the segment enters the ellipsoid, on its surface',()=>{
 const q=at('bare',[1000,0,0],[0,0,0]);assert.ok(Math.abs(q[0]-200)<1e-9&&Math.abs(q[1])<1e-9&&Math.abs(q[2])<1e-9,'at the bow, not the centre: '+JSON.stringify(q));
 assert.deepEqual(Array.from(at('bare',[10,0,0],[1000,0,0])),[10,0,0],'a segment starting inside meets it at its start');
 assert.equal(at('bare',[1000,80,0],[0,80,0]),null,'passes above');
 assert.equal(at('bare',[1000,0,0],[500,0,0]),null,'stops short');
});
test('civil traffic on patrol is struck the same way, as it lies: on its faces, or without them on its ellipsoid',()=>{
 run(cut('function patrolSegHit(','\n'));
 // turned a quarter about the vertical, 9 km from the middle of the scene: its length lies along z
 const Q='[0,0,1, 0,1,0, -1,0,0]',civ=(u,a,b)=>run(`patrolSegHit({p:${u}.p,pos:[9000,0,0],R:${Q},vel:[0,0,0]},${JSON.stringify(a)},${JSON.stringify(b)},.02)`);
 const f=civ('boxed',[9500,0,190],[8500,0,190]);assert.ok(Math.abs(f[0]-9100)<1e-6&&Math.abs(f[2]-190)<1e-6,'near its end, on its side: '+JSON.stringify(f));
 assert.equal(civ('boxed',[9190,500,0],[9190,-500,0]),null,'beside it: there it would lie if it were not turned');
 const e=civ('bare',[9500,0,0],[8500,0,0]);assert.ok(Math.abs(e[0]-9100)<1e-6,'without faces: '+JSON.stringify(e));assert.equal(civ('bare',[9500,0,190],[9090,0,190]),null,'past the ellipsoid\'s narrow end');
 // 2026-12-27 (#231, second review): one under way, 4 km/s along x, and a bolt or a missile at 5 km/s along z that crosses its way in one frame: the way past it is one straight line through its box.
 run(cut('function patrolShots(','\n}\n')+'\n}');let hits=0,passed=0;const V=[4000,0,0],B=[0,0,5000];
 for(const what of ['bolts','missiles'])for(const dt of [1/60,1/25])for(let i=0;i<30;i++){const at=[i*31+600,0,-1500],r=[-V[0],0,B[2]];let a=0,b=Infinity;for(const [j,h] of [[0,200],[2,100]]){const p=(-h*Math.sign(r[j])-at[j])/r[j],q=(h*Math.sign(r[j])-at[j])/r[j];a=Math.max(a,p);b=Math.min(b,q);}const want=a<=b;
  const got=JSON.parse(run(`(()=>{const dt=${dt},c={kind:'civ',vis:true,p:boxed.p,pos:[0,0,0],vel:${JSON.stringify(V)},R:[1,0,0,0,1,0,0,0,1]},m={pos:${JSON.stringify(at)},vel:${JSON.stringify(B)},life:5};let hit=null;patrolCivHit=(c,q)=>{hit=tv.sub(q,c.pos);};
   trial={pat:{civ:[c]},bolts:[],missiles:[]};trial.${what}.push(m);for(let k=0;k*dt<1&&!hit;k++){const half=dt/2;m.prev=tv.add(m.pos,m.vel,half);m.pos=tv.add(m.pos,m.vel,dt);c.pos=tv.add(c.pos,c.vel,dt);patrolShots(dt);}return JSON.stringify(hit);})()`));
  assert.equal(!!got,want,`${what}, frame ${dt.toFixed(3)}, from ${at}`);if(want){hits++;at.map((v,j)=>v+r[j]*a).forEach((v,j)=>assert.ok(Math.abs(v-got[j])<1e-6,`${what} from ${at}: ${got}`));}else passed++;}
 assert.ok(hits>=20&&passed>=20,`${hits} strikes, ${passed} pass by`);
});
// 2026-12-27 test changed (#231, first review): it looked for the two calls in the source text, and the first of them took the ship's place for the one at the end of the step, while it is the one at its beginning
// (spaceRefresh runs after the guns): a ship under way was struck where it would have been one step earlier. Now a ship that crosses the bolts is fired at, by the page's own steps.
test('a ship under way is struck where it is: the flown ship\'s bolts and the bolts of the battle, at any frame rate, on the hull and on the shield',async()=>{
 const {smallWalker,settled}=require('./helpers/small-walker.cjs'),flight=require('./helpers/walker-trial.cjs')(root),{C,run:page,x}=flight,w=smallWalker(C);settled(C,w.s);const trial=await flight.start(w.s);
 for(const f of ['hullSegmentHit','ellipsoidEntry','shellHitPoint','spaceShellFrame','spaceVel'])page(cut(`function ${f}(`,'\n'));
 page(cut('function spaceWorld(u,lead=0){','\n')+cut('function spaceBolts(dt){','\nfunction ')+`
  const struck=[];spaceRotU=()=>[1,0,0,0,1,0,0,0,1];spaceDamage=(u,tt,kind,q,t)=>struck.push({by:'own',u,at:C.sub(q,t.pos)});spaceBoltDamage=(u,d,q,way,f)=>struck.push({by:'battle',u,at:C.sub(q,f.center)});spaceShieldBurst=()=>struck.push({shield:true});
  trial.ground=null;trial.low=false;trial.craft=false;trial.walk=trial.rig=null;trial.turrets=[];trial.launchers=[];trial.missiles=[];`);
 x.boxed=JSON.parse(run('JSON.stringify(boxed.p)'));x.boxed=page('boxed');
 // The ship runs along x at 4 km/s, the bolts along z at 5 km/s, in steps of 1/60 s and 1/25 s (which the page takes in two halves). The truth: the bolt's way past the ship is one straight line through the box of ±200, ±50, ±100 m.
 const V=[4000,0,0],B=[0,0,5000],rel=[B[0]-V[0],0,B[2]-V[2]],truth=(o,h)=>{let a=0,b=Infinity;for(let i=0;i<3;i++){if(!rel[i]){if(Math.abs(o[i])>h[i])return null;continue;}const p=(-h[i]*Math.sign(rel[i])-o[i])/rel[i],q=(h[i]*Math.sign(rel[i])-o[i])/rel[i];a=Math.max(a,p);b=Math.min(b,q);}return a<=b?o.map((v,i)=>v+rel[i]*a):null;};
 let hits=0,passed=0;for(const [own,shield] of [[true,0],[false,0],[true,1]/* the damage at the hull below the place where the field is met */])for(const frame of [1/60,1/25])for(let i=0;i<40;i++){
  const at=[i*31+600,(i%5-2)*18,-1500],want=truth(at,[200,50,100]);x.args={V,B,at,own,frame,shield};
  const got=page(`{const {V,B,at,own,frame,shield}=args,u={id:'s',p:boxed,pos:[0,0,0],velocity:V,shield,shieldMax:shield};struck.length=0;trial.t=10;trial.battle={O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],acc:0,b:{units:[u]}};trial.bolts=[];trial.vbolts=[];
   const bolt={pos:at.slice(),vel:B,life:5,tt:1,weight:1,...(own?{}:{target:u,dmg:{from:null}})};(own?trial.bolts:trial.vbolts).push(bolt);const place=()=>{trial.targets=own?[{id:'s',ship:true,unit:u,alive:true,ally:false,hits:0,at:trial.t,pos:u.pos.slice(),vel:V,rot:[1,0,0,0,1,0,0,0,1],radius:200,semi:[200,50,100]}]:[];};place();
   for(let k=0;k*frame<1&&!struck.length;k++){if(own)for(let n=0,N=frame>.025?2:1;n<N;n++){trialGunnery(frame/N);trial.t+=frame/N;}u.pos=C.add(u.pos,V.map(v=>v*frame));place();if(!own)spaceBolts(frame);}struck.filter(q=>q.at);}`);
  const who=`${own?'own':'the battle\'s'} bolt${shield?' at a shield':''}, frame ${frame.toFixed(3)}, from ${at}`;assert.equal(got.length,want?1:0,who+(want?' passes by':' strikes')+' wrongly');if(want){hits++;assert.ok(want.every((v,j)=>Math.abs(v-got[0].at[j])<1e-6),`${who}: ${[...got[0].at].map(v=>v.toFixed(2))} instead of ${want.map(v=>v.toFixed(2))}`);}else passed++;}
 assert.ok(hits>=40&&passed>=40,`${hits} strikes, ${passed} pass by`);
 // 2026-12-27 a beam (docs/beam-and-railcannon-2026-12-27.md) goes its whole way at once: it meets the ship where it is at the beginning of the step it is fired in, in the first and in the second half of a slow frame.
 page(cut('function trialBeamCut(','\n}\n')+'\n}');let met=0,missed=0;
 for(const shield of [0,1])for(const frame of [1/60,1/25])for(const late of [0,1])for(const V2 of [[4000,0,0],[0,0,4000],[0,0,-4000]]/* across the beam, away from the gun, towards it */)for(let i=0;i<30;i++){if(late&&frame<.03)continue;
  const X=-520+i*37,z0=-3000,since=late*frame/2,now=V2[0]*since,near=-100+V2[2]*since/* its near face, now */,want=Math.abs(X-now)<=200;x.args={X,z0,V2,frame,late,shield};
  const got=page(`{const {X,z0,V2,frame,late,shield}=args,u={id:'s',p:boxed,pos:[0,0,0],velocity:V2,shield,shieldMax:shield};struck.length=0;trial.t=10+late*frame/2;trial.battle={O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],acc:0,b:{units:[u]}};trial.vbolts=[];
   trial.targets=[{id:'s',ship:true,unit:u,alive:true,ally:false,hits:0,at:10,pos:[0,0,0],vel:V2,rot:[1,0,0,0,1,0,0,0,1],radius:200,semi:[200,50,100]}];const dt=frame>.025?frame/2:frame,gun={};trial.bolts=[{pos:[X,0,z0],vel:[0,0,9000/dt],life:dt*1.001,tt:1,weight:1,beam:gun}];trialGunnery(dt);({at:struck.filter(q=>q.at).map(q=>q.at),long:gun.beamLen,hit:gun.beamHit});}`);
  const who=`a beam${shield?' at a shield':''}, frame ${frame.toFixed(3)}, half ${late+1}, ship at ${V2} m/s, at x = ${X}`;if(!shield||want)assert.equal(got.at.length,want?1:0,who);if(want){met++;assert.ok(Math.abs(got.at[0][0]-(X-now))<1e-6&&Math.abs(got.at[0][2]+100)<1e-6,`${who}: ${[...got.at[0]]}`);if(!shield)assert.ok(Math.abs(got.long-(near-z0))<1e-6,`${who}: ${got.long} m long`);assert.equal(got.hit,true);}else if(!shield)missed++;}
 assert.ok(met>=150&&missed>=100,`${met} beams meet it, ${missed} pass by`);
 // 2026-12-27 (#231, third review) civil ships on patrol are looked at once, at the end of the frame: a beam fired in either half of a slow one meets them where they were when it was fired.
 page(cut('function patrolSegHit(','\n')+cut('function patrolShots(','\n}\n')+'\n}');let civil=0,beside=0;
 for(const frame of [1/60,1/25])for(const half of [0,1])for(let i=0;i<30;i++){if(half&&frame<.03)continue;const X=-520+i*37,now=4000*half*frame/2,want=Math.abs(X-now)<=200;x.args={X,frame,half};
  const got=page(`{const {X,frame,half}=args,V=[4000,0,0],c={kind:'civ',vis:true,p:boxed,pos:V.map(v=>v*frame),vel:V,R:[1,0,0,0,1,0,0,0,1]},hits=[],N=frame>.025?2:1,dt=frame/N;patrolCivHit=(c,q)=>hits.push(C.sub(q,c.pos));
   trial.t=10;trial.battle=null;trial.targets=[];trial.pat={civ:[c]};trial.beamSegs=null;for(let n=0;n<N;n++){trial.bolts=n===half?[{pos:[X,0,-3000],vel:[0,0,9000/dt],life:dt*1.001,tt:1,weight:1,beam:{}}]:[];trialGunnery(dt);trial.t+=dt;}
   trial.bolts=[];patrolShots(frame);const first=hits.length;patrolShots(frame);const out={hits,first,left:trial.beamSegs};trial.pat=null;(out);}`);
  const who=`a beam at a civil ship, frame ${frame.toFixed(3)}, half ${half+1}, at x = ${X}`;assert.equal(got.first,want?1:0,who);assert.equal(got.hits.length,got.first,who+': once');assert.equal(got.left,null);
  if(want){civil++;assert.ok(Math.abs(got.hits[0][0]-(X-now))<1e-6&&Math.abs(got.hits[0][2]+100)<1e-6,`${who}: ${[...got.hits[0]]}`);}else beside++;}
 assert.ok(civil>=30&&beside>=30,`${civil} meet it, ${beside} pass by`);
 // 2026-12-27 a bolt of the battle at the end of its life flies only a part of the step, the ship the whole of it.
 let last=0,spent=0;for(const shield of [0,1])for(const frame of [1/60,1/25])for(const life of [.003,.006,.01])for(let i=0;i<60;i++){
  const at=[-560+i*19.3,7,-120],w=truth(at,[200,50,100]),a=w?(w[2]-at[2])/rel[2]:Infinity,want=a<=life;if(Math.abs(a-life)<1e-6)continue;x.args={V,B,at,frame,life,shield};
  const got=page(`{const {V,B,at,frame,life,shield}=args,u={id:'s',p:boxed,pos:V.map(v=>v*frame),velocity:V,shield,shieldMax:shield};struck.length=0;trial.t=10;trial.battle={O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],acc:0,b:{units:[u]}};trial.bolts=[];trial.targets=[];
   trial.vbolts=[{pos:at.slice(),vel:B,life,tt:1,weight:1,target:u,dmg:{from:shield?null:[0,0,-1e5]}}];spaceBolts(frame);({at:struck.filter(q=>q.at).map(q=>q.at),left:trial.vbolts.length});}`);
  const who=`the battle's bolt in its last ${life} s${shield?' at a shield':''}, frame ${frame.toFixed(3)}, from ${at}`;if(!shield||want)assert.equal(got.at.length,want?1:0,who);assert.equal(got.left,0,who);if(want){last++;assert.ok(w.every((v,j)=>Math.abs(v-got.at[0][j])<1e-6),`${who}: ${[...got.at[0]]} instead of ${w}`);}else if(!shield)spent++;}
 assert.ok(last>=60&&spent>=60,`${last} strike, ${spent} are spent before`);
 // A ship that comes towards the bolts: none slips through its shield between two steps.
 for(let i=0;i<25;i++){x.args={from:900+i*7.3};const got=page(`{const u={id:'s',p:boxed,pos:[0,0,0],velocity:[9000,0,0],shield:1,shieldMax:1};struck.length=0;trial.battle={O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],acc:0,b:{units:[u]}};trial.vbolts=[{pos:[args.from,0,0],vel:[-5000,0,0],life:5,tt:1,weight:1,target:u,dmg:{from:[1e5,0,0]}}];for(let k=0;k<30&&trial.vbolts.length;k++){u.pos=[u.pos[0]+9000/60,0,0];spaceBolts(1/60);}struck.map(q=>q.shield?'shield':'hull').join();}`);assert.equal(got,'hull,shield','the damage at the hull below, the picture on the shield: '+x.args.from);}
});
