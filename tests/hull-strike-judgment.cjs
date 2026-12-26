// 2026-12-04 (user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」; 2026-11-24「艦に対しては直撃のみ」, 2026-11-17「命中してない
// 弾が命中扱いになる…致命的」): a round strikes a ship only where its path meets the hull (Core roundMeetsHull: the radial map of its outer
// surface where it has one, else the hull's ellipsoid). It struck any ship whose centre its path passed within max(300 m, 0.4 × length) of.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),D=JSON.parse(JSON.stringify(vm.runInContext('YardFleetData.designs',cx))),core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
const ship=(k,yaw=0)=>({p:D[k].p,pos:[0,0,0],yaw});
test('a CR-90: a path 200 m clear of its plating is a miss (it was struck within 300 m of the centre)',()=>{
 const t=ship('cr90'),h=C.hullHalf(t.p);assert.equal(C.roundMeetsHull(t,[-2000,h[1]+200,0],[2000,h[1]+200,0]),null);
 assert.equal(C.roundMeetsHull(t,[-2000,0,h[2]+5],[2000,0,h[2]+5]),null,'5 m beside its beam');
 const k=C.roundMeetsHull(t,[-2000,0,0],[2000,0,0]);assert.ok(k>0&&k<.5,'along its length it meets the stern first: '+k);
 assert.ok(Math.abs(k*4000-2000+h[0])<1e-6,'at the hull ellipsoid\'s end');
});
test('an ISD: a path across its bow, beyond 0.4 × its length from the centre, strikes it (it was missed)',()=>{
 const t=ship('imperial'),L=t.p.len;assert.ok(L>1000);const x=L*.45;assert.ok(x>Math.max(300,L*.4));
 assert.ok(C.roundMeetsHull(t,[x,0,-3000],[x,0,3000])!=null,'the bow at '+x.toFixed(0)+' m');
});
test('the hull turns with the ship (yaw), and a path that starts inside strikes at once',()=>{
 const t=ship('cr90',Math.PI/2),h=C.hullHalf(t.p);// its length along z
 assert.ok(C.roundMeetsHull(t,[0,0,-2000],[0,0,2000])!=null);const x=h[0]*.66;assert.ok(x>h[2]);
 assert.equal(C.roundMeetsHull(t,[x,0,-2000],[x,0,2000]),null,'beside its turned beam');assert.ok(C.roundMeetsHull(ship('cr90'),[x,0,-2000],[x,0,2000])!=null,'the same path across the unturned ship strikes its fore part');
 assert.equal(C.roundMeetsHull(t,[0,0,0],[1,0,0]),0);assert.equal(C.roundMeetsHull(t,[-2000,0,0],[-1000,0,0]),null,'stops short');
});
test('fleet battle and strategic map judge a ship strike by the hull; craft keep the fuse',()=>{
 assert.ok(!/<Math\.max\(300,t\.p\.len\*\.4\)/.test(core),'no 300 m sphere for ships in the fleet battle');
 /* 2026-12-04 test code changed (physics review, M-9 on the map): the map's ship test is hullStrikeAt, roundMeetsHull's point (the same k), so the
    warhead also gets the point it struck; was C.roundMeetsHull(t, from, m.pos) != null */
 /* 2026-12-04 test code changed (judgment audit M-12): the map's craft test is now the fleet battle's (craftRoundReach: the fuse, a torpedo's
    body); it kept the 300 m sphere here (was: C.craftUnit(t) ? d < Math.max(300, t.p.len * .4) : ...), and the fleet battle's inline
    torpedo/fuse choice moved into craftRoundReach (was: craftUnit(t)?d<((m.torp||isTorpedoRound(m.kind))?proxBodyRadius(t)...).
    tests/map-craft-missile-fuse.cjs checks the craft rule itself. */
 /* 2026-12-26 test code changed (#231): the path is taken past the ship from where it stood at the step's start (C.hullWas), as in the fleet battle. */
 assert.match(core,/C\.craftUnit\(t\) \? d < C\.craftRoundReach\(t, m\)\/\*[^*]*\*\/ : \(strikeAt = C\.hullStrikeAt\(t, from, m\.pos, C\.hullWas\(t, dt\)\)\) != null/);
 assert.match(core,/craftUnit\(t\)\?d<craftRoundReach\(t,m\)/);assert.match(core,/function craftRoundReach\(t,m\)\{return \(m\?\.torp\|\|isTorpedoRound\(m\?\.kind\)\)\?proxBodyRadius\(t\):craftFuseRadius\(t\);\}/);
});
// 2026-12-04 (user「古い判定、誤った判定を全て作り直して」, docs/judgment-audit-2026-12-04.md M-9): a warhead bursts on the section where its path
// met the hull (hullStrikeAt), as a gun's point hit lands; it drew a section by size, so a torpedo from astern could wreck the bow.
test('a warhead from astern bursts on the stern section; with no strike point the draw stands',()=>{
 const u=C.fleetUnit('t','t',JSON.parse(JSON.stringify(D.cr90.p)),1);u.pos=[0,0,0];u.yaw=0;const h=C.hullHalf(u.p);
 const at=C.hullStrikeAt(u,[-3000,0,0],[0,0,0]);assert.ok(at&&Math.abs(at[0]+h[0])<1e-6,'the stern end: '+at);
 const z=Math.floor(C.combatZoneAt(u.p,at,h)/6),before=u.sec.map(s=>s.s),inc=C.combatIncoming();C.combatBlastAdd(inc,1,10,'x',null,0,at);assert.deepEqual(JSON.parse(JSON.stringify(inc.blasts[0].at)),JSON.parse(JSON.stringify(at)));
 let i=0;const ctx={rand:()=>[.999,.999,.999][i++%3]/* the draw alone would take the last (bow) section */,ev(){},sunk(){},out(){},time:0};C.combatBlast(ctx,u,inc);
 const hit=u.sec.map((s,k)=>s.s<before[k]?k:-1).filter(k=>k>=0);assert.deepEqual(hit,[z],'only section '+z+' (stern) took it: '+hit);assert.equal(z,0);
 const v=C.fleetUnit('v','v',JSON.parse(JSON.stringify(D.cr90.p)),1),b0=v.sec.map(s=>s.s),inc2=C.combatIncoming();C.combatBlastAdd(inc2,1,10,'x');i=0;C.combatBlast(ctx,v,inc2);
 assert.deepEqual(v.sec.map((s,k)=>s.s<b0[k]?k:-1).filter(k=>k>=0),[v.sec.length-1],'no point: the draw (the last section with this draw)');
 assert.match(core,/combatBlastAdd\(inc,m\.n\*DMG/,'M-8: the fleet\'s warheads take the battle\'s damage scale');
});

// physics review 2026-12-04 (docs/judgment-audit-2026-12-04.md M-9): the strategic map's warheads strike the section their path meets, as
// the fleet battle's do; the map drew it by size (a torpedo from astern could wreck the bow).
test('M-9 on the strategic map: a warhead from astern wrecks the stern section, one from ahead the bow',()=>{
 const R=vm.runInContext('Rts',cx),copy=x=>JSON.parse(JSON.stringify(x));
 const run=side=>{const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[{key:'a',name:'A',p:copy(D.arquitens.p),info:copy(D.arquitens.info)},{key:'b',name:'B',p:copy(D.cr90.p),info:copy(D.cr90.info)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'b',air:[],ground:[],troops:0}]]});
  const [u,e]=[...w.units.values()],home=w.sector.systems.findIndex(s=>s.gal==='kuat');
  for(const [U,pos] of [[u,[0,0,0]],[e,[5000,0,0]]]){const G=[...w.groups.values()].find(q=>q.units.includes(U.id));G.sys=home;G.transit=null;G.inbound=null;G.order={type:'hold'};Object.assign(U,{sys:home,pos,velocity:[0,0,0],warp:null,jump:null,yaw:0});}
  e.order={...e.order,fire:false};u.order={...u.order,fire:false};for(let i=0;i<4;i++)R.tick(w,.25);u.manual=true;
  let rounds=[];for(let i=0;i<400&&!rounds.length;i++)rounds=R.pilotMissileFire(w,u,e,.25).rounds;assert.ok(rounds.length,'a launch');
  const m=rounds[0];w.missiles=w.missiles.filter(x=>x===m);Object.assign(e,{yaw:0,pos:[5000,0,0],velocity:[0,0,0]});const sp=C.len(m.vel)||800;
  Object.assign(m,{pos:[5000+side*(e.p.len/2+60),0,0],vel:[-side*sp,0,0],launchClearance:0,traveled:100,tt:(m.tt||1)*1e6/* enough to wreck what it strikes */});
  for(let i=0;i<4&&w.missiles.includes(m);i++)R.tick(w,.25);assert.ok(m.hit>0,'it strikes');return {lost:copy(e.secLost),N:e.sec.length};};
 const astern=run(-1),ahead=run(1);assert.deepEqual(astern.lost,[0],'from astern: the stern');assert.deepEqual(ahead.lost,[ahead.N-1],'from ahead: the bow');
});
// physics review 2026-12-04 (M-8): a proximity burst goes on with the battle's damage scale, as a struck warhead does; only the energy the field
// met had it, so in the space trial (damage 0.7) a burst beside a craft came at full strength.
test('M-8 a proximity burst that comes through carries the damage scale',()=>{
 const p=JSON.parse(JSON.stringify(D.cr90.p));p.cls={craft:true};const u=C.fleetUnit('c','c',p,1);Object.assign(u,{pos:[0,0,0],yaw:0,shield:0,shieldMax:0});
 const o=C.combatIncoming();o.proxBlasts=[{n:2,tt:1e-9,src:'x',inShield:false}];C.combatResolve({time:200,rand:()=>.5,ev(){},sunk(){},out(){},hit(){},damage:.7},u,o,.25,C.fleetSystems(u));
 assert.equal(o.blasts.length,1);assert.ok(Math.abs(o.blasts[0].n-1.4)<1e-9,'2 rounds × 0.7: '+o.blasts[0].n);
});

// physics review 2026-12-04: the path was clipped to the hull's box (the parts' bounds) before the radial map was sampled, so a part of the
// drawn model standing beyond that box (a turret's barrels, a fitting) could never be struck.
// 2026-12-26 expectation changed (#231, 「ミサイルなどの当たり判定を、方向ごとの距離の表やだ円体から、砲と同じ外面の三角形にそろえる」): the case before asked that a ship with a table of distances (C.setHullRadial) be struck on that surface.
// The table no longer has a say in what a round strikes: the faces the guns' shots and the damage go by do. (It is still what two hulls touch by.)
test('a ship is struck on the faces of its profile, whatever its box, its ellipsoid or the table of its distances say',()=>{
 const s=C.newShip({L:300,W:120,H:80,assembly:true},'wedge');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:4990,citDens:4990};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[150,25,0],[300,120,50],{form:'wedge'},false);for(const f of ['top','bottom','fore','aft','port','stbd'])C.setPartFaceArmor(s,1,f,1,4990);
 const p=C.fleetProfile(C.computeStats(s),s.name,s),key='faces-probe-'+process.pid,t={key,p,pos:[0,0,0],yaw:0},T=C.surfaceShell(p.surface),h=C.hullHalf(p);assert.ok(T.length>0);
 // where a line meets those triangles first, worked out on its own
 const first=(a,b)=>{const d=b.map((v,i)=>v-a[i]);let k=Infinity;for(let i=0;i<T.length;i+=9){const A=[T[i],T[i+1],T[i+2]],e=[0,1,2].map(j=>T[i+3+j]-A[j]),f=[0,1,2].map(j=>T[i+6+j]-A[j]),q=C.cross(d,f),D=C.dot(e,q);if(Math.abs(D)<1e-12)continue;const o=a.map((v,j)=>v-A[j]),u=C.dot(o,q)/D,w=C.cross(o,e),v=C.dot(d,w)/D,r=C.dot(f,w)/D;if(u>=-1e-9&&v>=-1e-9&&u+v<=1+1e-9&&r>=0&&r<=1)k=Math.min(k,r);}return k<Infinity?k:null;};
 let seed=5,met=0,missed=0,boxOnly=0;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff,check=()=>{for(let i=0;i<500;i++){const z=2*rnd()-1,g=6.283*rnd(),w=Math.sqrt(1-z*z),d=[w*Math.cos(g),z,w*Math.sin(g)],aim=h.map(v=>(2*rnd()-1)*v*1.25),a=aim.map((v,j)=>v-d[j]*900),b=aim.map((v,j)=>v+d[j]*900),k=first(a,b),q=C.roundMeetsHull(t,a,b);
   if(k==null){assert.equal(q,null,'past the faces');missed++;if(aim.every((v,j)=>Math.abs(v)<h[j]))boxOnly++;}else{assert.ok(q!=null&&Math.abs(q-k)<1e-7,`${q} for ${k}`);const at=C.hullStrikeAt(t,a,b);assert.ok(at.every((v,j)=>Math.abs(v-(a[j]+(b[j]-a[j])*k))<1e-3));met++;}}};
 check();assert.ok(met>100&&missed>100&&boxOnly>20,`${met} strike, ${missed} pass, ${boxOnly} of these through the box`);
 C.setHullRadial(key,{nLon:360,nLat:180,R:201,r:new Float32Array(360*180).fill(200)});try{check();}finally{C.setHullRadial(key,null);}
 // the place it moved from within the step counts: a round that hangs in space is struck by the hull that sweeps over it
 const over=[0,h[1]+30,0];assert.equal(C.roundMeetsHull({...t,pos:[0,200,0]},over,over),null,'it lies below the hull now');assert.ok(C.roundMeetsHull({...t,pos:[0,200,0]},over,over,[0,0,0])!=null,'and the hull went through its place');
});
