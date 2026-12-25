// 2026-12-25 Moved unchanged from tests/acclamator-weapon-mounts.cjs, whose other six tests measured the old Acclamator, Arquitens and MC30c examples
// (discarded on 2026-12-05; they had failed since) and are retired with those builders (docs/unused-heat-links-and-old-builders-2026-12-26.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const C=vm.runInContext('Core',cx),near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`);
test('interactive external launchers retain their local attachment ray beneath an overhang',()=>{
 const s=C.newShip({L:100,W:80,H:70,assembly:true},'Local launcher decks');s.parts=[];s.fits=[];s.nextId=1;
 C.placePart(s,'struct',[50,5,0],[60,60,10],{form:'box'},false);C.placePart(s,'struct',[50,55,0],[60,60,10],{form:'box'},false);
 const at=[50,10,0],f={id:10,k:'msl',p:at.slice(),a:2,ped:0,base:0,low:0,mount:'ext'};C.mountFit(s,f);assert.equal(f.float,false);near(f.p[1],10);near(C.len(C.sub(C.fitOrigin(f),at)),0);
 const outside={...f,id:11,p:[50,-20,0]};C.mountFit(s,outside);assert.equal(outside.float,true,'an off-hull interactive launcher must not jump to a distant deck');near(outside.p[1],-20);
});
