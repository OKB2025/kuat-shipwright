// 2026-11-29 (user「公試で敵として出したXウイングが360度射撃してくる不具合」): a craft's fixed guns bear only where their bores point. Their arcs
// were counted as a turret's (an X-wing's forward lasers bore 0.56 astern and 1 overhead), so a battle fired them at targets all round.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),F=vm.runInContext('YardFleetData',cx).designs,copy=x=>JSON.parse(JSON.stringify(x));
test('an X-wing\'s fixed lasers bear ahead only, in the profile and in the battle\'s fire',()=>{
 const s=C.buildDesign('craft_xwing'),S=C.computeStats(s),p=C.fleetProfile(S,s.name,s);
 for(const f of s.fits.filter(f=>C.FITS[f.k]?.craft&&C.FITS[f.k]?.fixed&&C.FITS[f.k]?.tt>0))assert.deepEqual(copy(S.fitInfo[f.id]),[1,0,0,0,0,0],f.k);
 assert.ok(p.gunArcs[0]>0);assert.deepEqual(copy(p.gunArcs.slice(1)),[0,0,0,0,0]);
 const u=C.fleetUnit('x','craft_xwing',p,1);u.pos=[0,0,0];u.yaw=0;
 const fire=pos=>{const t=C.fleetUnit('t','cr90',copy(F.cr90.p),0);t.pos=pos;return C.fleetFire(u,t,500).gun;};
 assert.ok(fire([500,0,0])>0,'ahead');for(const pos of [[-500,0,0],[0,0,500],[0,0,-500],[0,500,0]])assert.equal(fire(pos),0,'not at '+pos);
});

// 2026-12-04 (user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」, docs/judgment-audit-2026-12-04.md G-4): a craft's guns were judged
// in its yaw's frame alone, so a climbing craft (u.att) whose nose points at a target above it could not fire, and one whose heading pointed
// at a target its nose had left could. They are judged in its attitude now, as craftGunsBear (the gate of its fire) already was.
test('G-4 a craft\'s fixed guns bear where its nose points, climbing or diving, not where its heading does',()=>{
 const s=C.buildDesign('craft_xwing'),S=C.computeStats(s),p=C.fleetProfile(S,s.name,s);
 const u=C.fleetUnit('x','craft_xwing',p,1);u.pos=[0,0,0];u.yaw=0;
 const fire=pos=>{const t=C.fleetUnit('t','cr90',copy(F.cr90.p),0);t.pos=pos;return C.fleetFire(u,t,500).gun;};
 const level=[[500,0,0],[0,500,0],[0,-500,0],[0,0,500]].map(fire);
 u.att={f:[1,0,0],up:[0,1,0]};assert.deepEqual([[500,0,0],[0,500,0],[0,-500,0],[0,0,500]].map(fire),level,'level flight: as with the yaw alone');
 u.att={f:[0,1,0],up:[-1,0,0]};/* climbing straight up, its heading (yaw 0) still +x */
 assert.ok(fire([0,500,0])>0,'the target above, where the nose points');assert.equal(fire([500,0,0]),0,'not the one its heading points at');assert.equal(fire([0,-500,0]),0,'nor below');
 u.att={f:[Math.SQRT1_2,-Math.SQRT1_2,0],up:[Math.SQRT1_2,Math.SQRT1_2,0]};/* diving at 45° */
 assert.ok(fire([500,-500,0])>0,'diving: the target down its nose');assert.equal(fire([500,500,0]),0,'not the one above its heading');
 // the order of targets (ahead first) follows the nose too
 const t1=C.fleetUnit('a','cr90',copy(F.cr90.p),0),t2=C.fleetUnit('b','cr90',copy(F.cr90.p),0);t1.pos=[400,-400,0];t2.pos=[400,400,0];
 const rows=C.fleetTargetCandidates(u,[t2,t1],5000,null,false);assert.equal(rows[0].target,t1,'diving: the one below comes first');
});
