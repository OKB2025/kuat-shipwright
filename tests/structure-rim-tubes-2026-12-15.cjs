// 2026-12-15 #114 (user「外観の縁を繋ごうとするグレーの管のような円柱」): structures no longer get the slim grey rim tubes
// (colour [110,118,124]) that were drawn round their upper contour as a convex hull.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',context);
function colors(mesh,id){return (mesh.ranges[id]||[]).flatMap(([name,start,count])=>{const g=mesh.g[name],out=[];for(let i=start;i<start+count;i++){const k=g.idx[i];out.push(Array.from(g.col.subarray(k*4,k*4+3)));}return out;});}
test('a large box structure carries no grey rim tubes round its upper contour',()=>{
 const ship=C.newShip({L:240,W:120,H:100,sec:'rect',plan:'rect',bowW:1,bowH:1,stern:1},'Rim tubes');ship.fits=[];delete ship.detail;
 ship.parts=[{id:1,k:'struct',form:'box',c:[120,105,0],s:[80,40,16]}];ship.nextId=2;
 const mesh=G.meshParts(ship,{coded:false}),cols=colors(mesh,1);
 assert.ok(cols.length>0,'the structure itself is drawn');
 assert.equal(cols.filter(c=>c[0]===110&&c[1]===118&&c[2]===124).length,0,'no rim-tube triangles');
});
