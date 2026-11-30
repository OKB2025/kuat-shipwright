// The tiers of shipCombatPowerDemand and the allocator's grants on one step, CR90 at 1.5 km facing the ISD (yaw 0: all six guns bear),
// for weapon budgets from short to ample. Directed: the two 200 GT twins; by eye: the four 100 MT singles.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),zlib=require('node:zlib');const root=process.argv[2];
const cx=vm.createContext({console:{log(){},warn(){},error(){}}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),F=vm.runInContext('YardFleetData',cx).designs;
const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/cr90/design.json.gz')))));C.syncCompartments(s);C.remount(s);const S=C.computeStats(s),p=C.fleetProfile(S,s.name,s);
const a=C.fleetUnit('a','cr90',p,0),t=C.fleetUnit('t','imperial',JSON.parse(JSON.stringify(F.imperial.p)),1);a.pos=[0,0,0];a.yaw=0;t.pos=[1500,0,0];C.heatInit(a);
const byMod=Object.fromEntries(p.surface.mounts.map(m=>[m.module,m]));
for(const W of [2e21,4e21,5e21,6.83e21,1.23e22]){const want={throttle:0,shields:0,weapons:W,weaponFireW:W,weaponTarget:t,weaponVolley:1};C.allocateShipPower(a,C.fleetSystems(a),want,.25,'balanced');
 const g=a.pw.weaponInputs||{},dir=[4,5].reduce((n,i)=>n+(+g[i]||0),0),eye=[0,1,2,3].reduce((n,i)=>n+(+g[i]||0),0);
 console.log(`budget ${W.toExponential(2)} W: directed ${dir.toExponential(2)} (rated ${(byMod[4].power+byMod[5].power).toExponential(2)}), by eye ${eye.toExponential(2)} (rated ${[0,1,2,3].reduce((n,i)=>n+byMod[i].power,0).toExponential(2)})  per gun: ${Object.entries(g).map(([k,v])=>(byMod[k].controlled?'D':'E')+k+' '+(+v).toExponential(2)).join(', ')}`);}
