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
