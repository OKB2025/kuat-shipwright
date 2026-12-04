const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const run=code=>vm.runInContext(code,context);
run(`
function scenario(){
 const designs=['mc80home','imperial'].map(k=>JSON.parse(JSON.stringify(YardFleetData.designs[k])));
 const w=Rts.createWorld({mode:'test',region:'kuat',seed:13,designs,sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'mc80home',air:[{craft:'xwing',n:12}]}],[{design:'imperial'}]]});
 const home=[...w.units.values()].find(u=>u.side===0),enemy=[...w.units.values()].find(u=>u.side===1),wing=[...w.wings.values()][0],edge=w.sector.edges[w.sector.systems[home.sys].links[0]],to=edge.a===home.sys?edge.b:edge.a;
 enemy.sys=to;enemy.pos=[0,0,0];w.groups.get(enemy.group).sys=to;
 for(const u of [home,enemy]){Rts.orderUnit(w,u.id,{type:'hold'});u.velocity=[0,0,0];u.warp=null;}
 return {w,home,enemy,wing,to};
}
function firstMissile(){const a=scenario();Rts.orderRaid(a.w,a.wing.id,a.to);for(let i=0;i<1800;i++){Rts.tick(a.w,.25);const m=a.w.missiles.find(m=>m.side===0&&m.craft);if(m)return {...a,m};}throw new Error('Raid did not fire a missile');}
const craftShip=Core.buildDesign('craft_xwing');Core.syncCompartments(craftShip);Core.remount(craftShip);Core.syncCompartments(craftShip);
const craftStats=Core.computeStats(craftShip),craftSnapshot=Core.craftCombat(craftShip,craftStats);
function normalizeCraft(c){return Core.normalizeAirWings([{id:'test',name:'My wing',type:null,count:12,dims:craftSnapshot.dims,design:{ref:'custom-xwing',name:craftShip.name,craft:c}}])[0].design.craft;}
`);
test('custom craft retains hyperdrive through JSON load and raid registration',()=>{
 const r=run(`(()=>{const c=normalizeCraft(JSON.parse(JSON.stringify(craftSnapshot))),carrier=YardFleetData.designs.mc80home,rows=Core.normalizeAirWings([{id:'test',name:'My wing',type:null,count:12,dims:craftSnapshot.dims,design:{ref:'custom-xwing',name:craftShip.name,craft:c}}]),air=Rts.defaultAir(carrier.info,'rebel',rows),w=Rts.createWorld({mode:'test',region:'kuat',seed:13,designs:[carrier],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:carrier.key,air}],[]]}),home=[...w.units.values()][0],wing=[...w.wings.values()][0],edge=w.sector.edges[w.sector.systems[home.sys].links[0]],to=edge.a===home.sys?edge.b:edge.a;return {expected:craftStats.hyperClass,clean:c.hyper,registered:Rts.CRAFT[air[0].craft].hyper,ok:Rts.raidCheck(w,wing.id,to).ok};})()`);
 assert.equal(r.clean,r.expected);assert.equal(r.registered,r.expected);assert.equal(r.ok,true);
});
test('missing and invalid hyperdrives stay unable to jump',()=>{for(const value of ['undefined','null','0','-1','NaN','Infinity','"1"'])assert.equal(run(`normalizeCraft({...craftSnapshot,hyper:${value}}).hyper`),null);assert.equal(run('Core.craftCombat(craftShip,{...craftStats,jumpOK:false}).hyper'),null);});
test('recalling a raid keeps combat active and resolves fired missiles',()=>{
 const r=run(`(()=>{const a=firstMissile(),id=a.m.id;Rts.orderWing(a.w,a.wing.id,{type:'standby'});Rts.tick(a.w,.25);const active=a.w.battles.has(a.to);for(let i=1;i<160;i++)Rts.tick(a.w,.25);return {active,left:a.w.missiles.some(m=>m.id===id)};})()`);assert.equal(r.active,true);assert.equal(r.left,false);
});
test('a missile progresses after the last raiding squadron leaves',()=>{const r=run(`(()=>{const a=firstMissile(),life=a.m.life,id=a.m.id;for(const s of a.w.squads.values())if(s.side===0&&s.sys===a.to){s.sys=null;s.state='raidBack';}Rts.tick(a.w,.25);const m=a.w.missiles.find(m=>m.id===id);return !m||m.life<life;})()`);assert.equal(r,true);});
test('missiles whose targets leave the system are discarded',()=>{assert.equal(run(`(()=>{const a=firstMissile(),id=a.m.id;a.enemy.sys=null;Rts.tick(a.w,.25);return a.w.missiles.some(m=>m.id===id);})()`),false);});
// 2026-12-02 A wing on its own hyperdrive leaves from its carrier's place and is barred where a ship is (the primary's side of a moon's
// scene; 80 km and below): docs/space-hyperspace-spec-2026-11-30.md §5.
test('a raid is barred where its carrier could not jump: the primary\'s side at Yavin, low altitude; elsewhere the bar is not the reason',()=>{
 const r=run(`(()=>{const designs=['mc80home','imperial'].map(k=>JSON.parse(JSON.stringify(YardFleetData.designs[k])));
  const w=Rts.createWorld({mode:'test',region:'yavin',seed:13,designs,sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'mc80home',air:[{craft:'xwing',n:12}]}],[{design:'imperial'}]]});
  const home=[...w.units.values()].find(u=>u.side===0),wing=[...w.wings.values()][0],sys=w.sector.systems.findIndex(s=>s.gal==='yavin'),edge=w.sector.edges[w.sector.systems[sys].links[0]],to=edge.a===sys?edge.b:edge.a,sc=Rts.systemScene(w,sys);
  home.sys=sys;w.groups.get(home.group).sys=sys;home.velocity=[0,0,0];home.warp=null;home.jump=null;const at=p=>{home.pos=p;const c=Rts.raidCheck(w,wing.id,to);return {ok:c.ok,barred:c.barred||null,why:c.why||null};};
  return {dir:sc.parentDir,toward:at([sc.parentDir[0]*3e5,0,sc.parentDir[2]*3e5]),away:at([-sc.parentDir[0]*3e5,0,-sc.parentDir[2]*3e5]),low:at([-sc.parentDir[0]*1e3,sc.center[1]+sc.bodyRadius+5e4,-sc.parentDir[2]*1e3])};})()`);
 assert.ok(r.dir,'Yavin has its gas giant to one side');assert.equal(r.toward.ok,false);assert.equal(r.toward.barred,'primary-side');assert.match(r.toward.why,/主星の側/);
 assert.equal(r.away.barred,null,'not barred on the far side: '+JSON.stringify(r.away));assert.equal(r.low.ok,false);assert.equal(r.low.barred,'low-altitude');
});
