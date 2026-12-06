// 2026-12-06 (user「艦橋が干渉扱いされる」): a part given a room is judged as that box (Core.roomShape), so the picture must show that box.
// A fuel tank with a room drew nothing and a reactor with a room drew a sphere, so the user's bridge overlapped a tank that was not on the screen.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});const{C,G}=vm.runInContext('({C:Core,G:Gfx})',cx);
function drawnBox(g,id){const b=[1e9,1e9,1e9,-1e9,-1e9,-1e9];let n=0;for(const [name,start,count] of g.ranges[id]||[]){const m=g.g[name];for(let i=start;i<start+count;i++){const v=m.idx[i]*3;for(let a=0;a<3;a++){b[a]=Math.min(b[a],m.pos[v+a]);b[a+3]=Math.max(b[a+3],m.pos[v+a]);}n++;}}return {n,b};}
for(const k of ['fuel','gen','shield','hyper','aux','scanner','repulsor'])test(`a ${k} with a room is drawn as the box it is judged as`,()=>{
 const s=C.newShip({L:240,W:160,H:160,assembly:true},'room part');s.parts=[];s.fits=[];s.armor={hull:0,cit:0};s.detail=0;C.placePart(s,'struct',[120,70,0],[160,100,100],{form:'box'},false);
 const p={id:s.nextId++,k,c:[120,70,0],d:20,room:[30,12,18],corner:0};s.parts.push(p);
 const g=G.meshParts(s,{coded:true}),d=drawnBox(g,p.id),want=C.partAABB(p);
 assert.ok(d.n>0,'nothing is drawn for the part');
 for(let a=0;a<6;a++)assert.ok(Math.abs(d.b[a]-want[a])<1e-3,`drawn bound ${a}: ${d.b[a]} against the judged ${want[a]}`);
 assert.ok(C.inPart(p,[120+13,70,0]),'a point 13 m along the box (outside a 20 m sphere) is inside by the judgment');
});
test('a bridge that overlaps a tank is reported as overlapping, not as missing',()=>{
 const s=C.newShip({L:240,W:160,H:160,assembly:true},'bridge clash');s.parts=[];s.fits=[];s.armor={hull:0,cit:0};s.detail=0;C.placePart(s,'struct',[120,70,0],[160,100,100],{form:'box'},false);
 const tank={id:s.nextId++,k:'fuel',c:[120,70,0],d:20,room:[30,20,20],corner:0,autoFit:false},bridge={id:s.nextId++,k:'command',c:[130,70,0],d:10,room:[12,8,8],corner:0,autoFit:false};s.parts.push(tank,bridge);
 let S=C.computeStats(s);assert.equal(S.bridges,0);assert.deepEqual(Array.from(S.bridgesOut),[bridge.id]);
 const w=S.warnings.find(w=>w.text.startsWith('艦橋が他の区画と重なっていて働いていません'));assert.ok(w,'the warning names the overlap');assert.ok(w.targets.some(t=>t.id===bridge.id));assert.ok(!S.warnings.some(w=>w.text.startsWith('艦橋がありません')));
 bridge.c=[170,70,0];S=C.computeStats(s);assert.equal(S.bridges,1);assert.equal(S.bridgesOut.length,0);
 s.parts=s.parts.filter(p=>p!==bridge);S=C.computeStats(s);assert.ok(S.warnings.some(w=>w.text.startsWith('艦橋がありません')),'with no bridge at all the old warning stays');
});
