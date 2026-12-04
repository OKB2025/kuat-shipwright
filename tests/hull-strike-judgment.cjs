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
 assert.match(core,/C\.craftUnit\(t\) \? d < Math\.max\(300, t\.p\.len \* \.4\) : C\.roundMeetsHull\(t, from, m\.pos\) != null/);
 assert.match(core,/craftUnit\(t\)\?d<\(\(m\.torp\|\|isTorpedoRound\(m\.kind\)\)\?proxBodyRadius\(t\)/);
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
