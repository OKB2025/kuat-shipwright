'use strict';
// Reuse only geometry, topology and numerical intermediates. Test warm calls
// against cold solves after edits, hits, changes of load and power failures.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=process.env.KS_TEST_ROOT||path.join(__dirname,'..'),cx=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js']){
 const mark='surfaceCopyIdentity, surfaceCaptureConfig,';
 const code=fs.readFileSync(path.join(root,f),'utf8');
 vm.runInContext(f==='js/core.js'?code.replace(mark,mark+' testStep:{powerTopology,connectedEngineSupply,coreOperatingPoint,surfaceShellBVH,surfaceReach,surfaceCanFire,surfaceFleetFire},'):code,cx,{filename:f});
}
const C=vm.runInContext('Core',cx),T=C.testStep;
test('scratch, losses and current budgets stay isolated across warm and cold allocations',()=>{
 const sources=[{id:'a',powerW:80}],links=[{from:'a',to:'x',efficiency:.8,cap:60,capacityGroup:'g',groupCap:40},{from:'a',to:'y',efficiency:1,cap:75,capacityGroup:'g',groupCap:40}];
 const loads=['x','y'].map(port=>({port,id:port,kind:'fixed',requestedInputW:60}));
 const solve=l=>C.allocateConnectedPower({sources,links:l,loads});
 const saved=solve(links),first=solve(structuredClone(links)),scratch=T.powerTopology(links).spare;
 assert.equal(saved.draw,40);assert.ok(saved.feedLossW>0);
 for(const update of [{cap:0},{cap:51,efficiency:.6},{groupCap:12},{ok:false},{ok:true,to:'z'},{to:'x',capacityGroup:'h'}]){
  Object.assign(links[0],update);
  assert.deepEqual(solve(links),solve(structuredClone(links)));
  assert.deepEqual(saved,first);
 }
 const t=T.powerTopology(links);
 assert.ok(scratch&&t.spare);
 const work=t.spare;
 sources[0].powerW=0;assert.equal(solve(links).draw,0);
 assert.equal(t.spare,work);
 sources.push({id:'b',powerW:8});links.push({from:'b',to:'x',cap:8});
 assert.equal(solve(links).draw,8);
 assert.deepEqual(solve(links),solve(structuredClone(links)));
});
test('engine reach follows a cut and reroute, including an in-place edit in a cyclic graph',()=>{
 const cores=[{id:1,powerNode:'drive',machineryVolumeM3:4}],sources=[{id:'plant',powerW:10}];
 const links=[{from:'plant',to:'bus'},{from:'bus',to:'plant'},{from:'bus',to:'drive',cap:11}];
 const W=()=>T.connectedEngineSupply(cores,sources,links).get(1).availableInputW;
 assert.equal(W(),10);links[2].cap=0;assert.equal(W(),0);
 links[2].cap=1;sources[0].powerW=9;assert.equal(W(),9);
 links[2].from='other';assert.equal(W(),0);links[0].to='other';assert.equal(W(),9);
});
test('engine point reuse checks actual granted input, machinery size, validity and conversion',()=>{
 const key={},c={machineryVolumeM3:3,shaftWattsPerNewton:123,valid:true};
 const point=W=>T.coreOperatingPoint(key,c,W),a=point(1e17);
 assert.equal(point(1e17),a);
 for(const [change,W] of [[{},1e16],[{machineryVolumeM3:2},1e16],[{shaftWattsPerNewton:456},1e16],[{valid:false},1e16],[{valid:true},0]]){
  Object.assign(c,change);assert.deepEqual(point(W),T.coreOperatingPoint({},c,W));
 }
});
test('identical hulls share the prepared triangle tree but keep individual protrusions',()=>{
 const shell=new Float64Array([0,0,0,1,0,0,0,1,0]),a={surface:{shell}},b={surface:{shell,bare:[{r:2,c:[50,0,0]}]}};
 C.fleetWarmHulls([{p:a},{p:a},{p:b}]);
 const tree=T.surfaceShellBVH(a);
 assert.ok(tree);assert.equal(T.surfaceShellBVH(b),tree);
 assert.ok(T.surfaceReach(a,tree).b[3]<2);assert.equal(T.surfaceReach(b,tree).b[3],52);
 b.surface.shell=shell.slice();assert.notEqual(T.surfaceShellBVH(b),tree);
});
test('bearing and range reject only impossible guns and retain a tracking candidate',()=>{
 const m={id:'m',module:-1,type:'weapon',band:'long',capacity:2,gun:1,ion:0,muzzle:[10,0,0],arcs:[1,0,0,0,0,0],rule:{rangeM:1000}};
 const p={len:100,modules:[],surface:{patches:[],mounts:[m]}};
 const u=C.fleetUnit('u','a',p,0),t=C.fleetUnit('t','b',{len:10,modules:[]},1);
 u.pos=[0,0,0];u.yaw=0;
 for(const [x,yes] of [[1010,true],[1010.01,false],[-500,false],[600,true]]){
  t.pos=[x,0,0];
  const d=C.fleetFireDistance(u,t);
  assert.equal(T.surfaceCanFire(u,t,d),yes);
  assert.equal(T.surfaceFleetFire(u,t,d).cost>0,yes);
  const rows=C.fleetTargetCandidates(u,[t],Infinity,null,false);
  assert.equal(rows.length,1);assert.equal(rows[0].armed,yes);
 }
});
test('direct routes match the general search at the same loads, including heat, grouped lines and limits',()=>{
 const links=Array.from({length:6},(_,i)=>({from:'s',to:'p'+i,cap:30+i,capacityGroup:i%2,groupCap:45,efficiency:1-i*.02}));
 const loads=links.map((l,i)=>({port:l.to,id:i?'id'+i:'__proto__',kind:['fixed','cooling','shields','weapons','engines','engines'][i],requestedInputW:23+i}));
 const plant={id:'s',powerW:200},off={id:'unused',powerW:0,domain:'main'};
 for(let tick=0;tick<24;tick++){
  plant.powerW=tick%5*51;links[tick%6].efficiency=.94+.01*(tick%7);
  links[(tick+1)%6].cap=tick%4?24:0;
  const options={loads,links,engineBudgetFraction:.4,weaponBudgetW:16};
  const direct=C.allocateConnectedPower({...options,sources:[plant]});
  // A second, disconnected source forces the multi-source breadth-first search.
  const general=C.allocateConnectedPower({...options,sources:[plant,off]});
  general.sources.pop();general.engineBudgets.pop();
  assert.deepEqual(direct,general,'tick '+tick);
 }
});
