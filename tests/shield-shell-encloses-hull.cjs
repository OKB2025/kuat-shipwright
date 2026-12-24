// S-16 (2026-12-04, docs/judgment-audit-2026-12-04.md; user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」): the shield shell was the
// ellipsoid in the hull's box (half-axes × 1.2 + 20 m), which did not hold a wedge's corners: an ISD's stern corners stood 14 % of the shell's
// radius outside it, a Recusant's 18 % (17 of the 29 examples). A shot or a burst there was judged "outside the field" while it was at the hull.
// The shell is now widened, keeping its proportions, until it holds every cell of the hull's height field (Core shieldShellSemi).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),D=vm.runInContext('YardFleetData',cx).designs,profiles=Object.entries(D).map(([k,d])=>[k,d.p]).filter(([,p])=>p&&p.len);
const boxShell=p=>C.hullHalf(p).map(v=>v*1.2+Math.min(20,p.len/30)/* 2026-12-22 #133 (user「小型機扱いは無くす」): was 0 for a craft, 20 m for a ship */);
// The farthest corner of every cell of the height field, in shell units (1 = on the shell).
function reach(p,s){const sh=C.hullShape(p);let rho=0;
 for(let i=0;i<sh.nx;i++)for(let j=0;j<sh.nz;j++){const k=i*sh.nz+j;if(!(sh.top[k]>=sh.bot[k]))continue;
  for(const x of [-sh.hx+i/sh.nx*2*sh.hx,-sh.hx+(i+1)/sh.nx*2*sh.hx])for(const z of [-sh.hz+j/sh.nz*2*sh.hz,-sh.hz+(j+1)/sh.nz*2*sh.hz])for(const y of [sh.top[k],sh.bot[k]])rho=Math.max(rho,Math.hypot(x/s[0],y/s[1],z/s[2]));}
 return rho;}

test('every example\'s shield shell holds its whole hull',()=>{
 assert.ok(profiles.length>=25,'the examples');let widened=0;
 for(const [key,p] of profiles){if(!p.hf)continue;const s=C.shieldShellSemi(p),b=boxShell(p),r0=reach(p,b);
  assert.ok(reach(p,s)<=1+1e-9,key+': the hull stands inside the shell');
  if(r0<=1)assert.deepEqual(s,b,key+': a shell that already held the hull is unchanged');
  else{widened++;const f=s[0]/b[0];for(let i=0;i<3;i++)assert.ok(Math.abs(s[i]/b[i]-f)<1e-9,key+': proportions kept');assert.ok(Math.abs(f-r0)<1e-9,key+': widened just enough ('+f.toFixed(3)+')');}}
 assert.ok(widened>=10,'the wedges and long hulls were widened ('+widened+')');
});

test('the ISD: its stern corners were outside the old shell, and are inside the new one',()=>{
 const p=D.imperial.p,b=boxShell(p),s=C.shieldShellSemi(p),r0=reach(p,b);
 assert.ok(r0>1.1,'the old shell left the corners out ('+r0.toFixed(3)+')');assert.ok(s[0]>b[0]*1.1&&s[2]>b[2]*1.1,'widened by about 14 %');
 // A point just in from the farthest cell corner of the height field (x ahead, y up, z starboard; the probe found [-667,-130,-487] m).
 const corner=[-650,-125,-475],r=(pt,e)=>Math.hypot(pt[0]/e[0],pt[1]/e[1],pt[2]/e[2]),sh=C.hullShape(p);
 assert.ok(C.hullTB(sh,[-650,0,-475],30),'hull stands over that place');assert.ok(r(corner,b)>1,'outside the old shell');assert.ok(r(corner,s)<1,'inside the new one');
});

test('a profile without a height field keeps the ellipsoid in its box, and the answer is cached per profile',()=>{
 const p={len:300,height:60,width:100};assert.deepEqual(C.shieldShellSemi(p),boxShell(p));
 const q=D.imperial.p,a=C.shieldShellSemi(q);a[0]=1;assert.notEqual(C.shieldShellSemi(q)[0],1,'a copy is returned');
});
