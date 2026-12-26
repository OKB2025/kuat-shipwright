// 2026-12-20 P0 of the strategic-map plan (docs/strategic-map-fleet-battle-plan-2026-12-19.md「機体の計算を軽くする…艦隊戦の結果を変えない
// 最適化にする」): the fleet step does less work for the same result.
//  - fleetTargetCandidates looks up the shooter's fire control once per pass (not once per target), sorts its rows by the fire's cost alone, and
//    works out the hit chances (fleetFire in full) only for the row that is read.
//  - powerFactor looks a domain's live watts up once per call and walks the modules in place.
//  - fleetTick takes each launcher-carrying threat's missile reach once per step (missileMaxRange depends on the profile alone).
// Each must give what the code before gave, to the last bit. These tests hold the new paths against the old ones, written out here.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,D}=vm.runInContext('({C:Core,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v)),core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
const copy=v=>JSON.parse(JSON.stringify(v));
function craft(strike){const L=12,s=C.newShip({L,W:6,H:4,assembly:true},strike?'Own strike craft':'Own fighter');C.placePart(s,'struct',[L/2,2,0],[L*.7,3,3],{form:'box'});if(strike)C.placeFit(s,'cpylon',[L/2,.5,1.5],[0,-1,0]);const S=C.computeStats(s);return C.fleetProfile(S,s.name,s);}
const F=craft(false),S=craft(true);
function battle(n=2){const us=[];for(let i=0;i<n;i++){const a=C.fleetUnit('a'+i,'dreadnaught',plain(D.dreadnaught.p),0),z=C.fleetUnit('z'+i,'dreadnaught',plain(D.dreadnaught.p),1);a.pos=[-4000,0,i*3000];z.pos=[4000,0,i*3000];/* 2026-12-21 #169 (fixture changed; user「もう少し交戦距離を近づけて」→「さらに 1/10」): the guns reach about 11 km now, so the sides start 8 km apart (was 24 km) */z.yaw=Math.PI;us.push(a,z);}
 const B=C.fleetBattle(us,true);B.seed=3;C.fleetAirSetup(B,us.flatMap((u,i)=>u.team===0?[{home:u.id,type:'dsnF',count:6},{home:u.id,type:'dsnS',count:3}]:[{home:u.id,type:'dsnF',count:6}]),{dsnF:{p:F},dsnS:{p:S}},{});return B;}

// powerFactor as it stood before 2026-12-20 (js/core.js at 9ae28002), for comparison.
function powerFactorBefore(u,kind,moduleIndex){
 if(!u||u.dead||u.ht?.online===false)return 0;kind={weapons:'weapon',shields:'shield',engines:'engine'}[kind]||kind;
 const g=u.p?.grid;if(g&&!(g.P>0))return 0;const st=u.gridState,mods=u.p?.modules||[],ds=g?.domains||[];
 const available=(m,i)=>{const name=m?.domain||'main',d=st?.domains?.[name],rated=ds.find(d=>d.id===name);if(d?.trip>0||st?.local?.[i]>0||rated&&!(C.powerDomainWatts(u,name)>0))return 0;if(m?.powerConnected===false&&(['weapon','shield','engine','superweapon'].includes(m.k)||m.k==='quarters'&&m.part!=null||u.p.energyModel?.version===1&&!['reactor','hull','quarters','other'].includes(m.k)))return 0;return 1;};
 if(Number.isInteger(moduleIndex)&&moduleIndex>=0)return available(mods[moduleIndex],moduleIndex);
 if(kind==='reactor'&&ds.length){const physical=ds.reduce((a,d)=>a+C.powerDomainWatts(u,d.id,true),0);return physical>0?ds.reduce((a,d)=>a+C.powerDomainWatts(u,d.id),0)/physical:0;}
 const list=mods.map((m,i)=>({m,i})).filter(x=>x.m.k===kind);if(list.length){let n=0,t=0;for(const {m,i} of list){const w=Math.max(1e-9,m.size||m.share||1);n+=w*available(m,i);t+=w;}return n/t;}
 if(st?.domains?.main?.trip>0)return 0;return 1;
}
const KINDS=['reactor','shield','shields','engine','engines','weapon','weapons','launcher','hangar','battery','fire','automation','sensor','hyper','quarters','bridge','nothing'];

test('powerFactor gives what it gave before: every kind and every module, healthy, damaged, tripped, cut off and in a battle',()=>{
 const B=battle(1);for(let i=0;i<4*90;i++)C.fleetTick(B,.25);
 const ship=B.units.find(u=>u.id==='a0'),mods=ship.p.modules;assert.ok(mods.length>20,'a ship with many modules');
 const cases=[];const add=(name,u)=>cases.push([name,u]);
 for(const u of B.units)add(u.id,u);
 {const u=copy(ship);u.mods=u.mods.map((v,i)=>i%3?v:0);add('damaged',u);}
 {const u=copy(ship);u.gridState={domains:{main:{trip:2}},local:{}};add('main tripped',u);}
 {const u=copy(ship);const w=mods.findIndex(m=>m.k==='weapon');u.gridState={domains:{},local:{[w]:1}};add('a weapon tripped locally',u);}
 {const u=copy(ship);u.p.modules=u.p.modules.map((m,i)=>i%2?{...m,powerConnected:false}:m);add('half the modules cut off',u);}
 {const u=copy(ship);u.p.energyModel={...(u.p.energyModel||{}),version:1};u.p.modules=u.p.modules.map((m,i)=>i%2?m:{...m,powerConnected:false});add('energy model 1, cut off',u);}
 {const u=copy(ship);if(u.p.grid?.domains?.length){u.p.grid.domains=u.p.grid.domains.map(d=>({...d,sources:[]}));}add('domains without sources',u);}
 {const u=copy(ship);const P=u.p.grid.P||1;u.p.grid.domains=[{id:'main',P:P*.6},{id:'aft',P:P*.4}];u.p.modules=u.p.modules.map((m,i)=>i%2?{...m,domain:'aft'}:m);add('two domains',u);}
 {const u=copy(ship);const P=u.p.grid.P||1;u.p.grid.domains=[{id:'main',P:P*.6},{id:'aft',P:P*.4}];u.p.modules=u.p.modules.map((m,i)=>i%2?{...m,domain:'aft'}:i%5?m:{...m,domain:'nowhere'});u.gridState={domains:{aft:{trip:1}},local:{}};add('two domains, aft tripped, a domain not rated',u);}
 let n=0;for(const [name,u] of cases){for(const k of KINDS){assert.equal(C.powerFactor(u,k),powerFactorBefore(u,k),name+' '+k);n++;}for(let i=0;i<(u.p.modules||[]).length;i++){assert.equal(C.powerFactor(u,'weapon',i),powerFactorBefore(u,'weapon',i),name+' module '+i);n++;}}
 assert.ok(n>500,'compared '+n);
 assert.equal(C.powerFactor(null,'weapon'),0);assert.equal(C.powerFactor({dead:true},'weapon'),0);
});

test('fleetFire with the fire control passed in, or in its light form, gives what the full call gives',()=>{
 const B=battle(4);for(let i=0;i<4*30;i++)C.fleetTick(B,.25);/* 2026-12-21 #169 (fixture changed): was one ship a side for 120 s; 8 km apart the engineless test craft are shot down at the hatch, so the pairs are eight ships' (30 s) */
 const units=B.units.filter(u=>!u.dead);let n=0,hit=0;
 for(const u of units)for(const t of units){if(t===u||t.team===u.team)continue;const d=C.fleetFireDistance(u,t);const full=C.fleetFire(u,t,d),control=C.fleetSystems(u).fire;
  assert.deepEqual({...C.fleetFire(u,t,d,control)},{...full},'fire control passed in');
  const lite=C.fleetFire(u,t,d,control,true);for(const k of ['gun','ion','cost'])assert.equal(lite[k],full[k],k+' in the light form');
  assert.equal(lite.gunHit,0);assert.equal(lite.ionHit,0);assert.equal(lite.fall,0);n++;if(full.fall>0)hit++;}
 assert.ok(n>20&&hit>0,'pairs compared: '+n+', with a hit chance: '+hit);
});

test('fleetTargetCandidates: the same rows in the same order, and each row\'s fire is the full fleetFire',()=>{
 const B=battle(2);let n=0;
 for(let step=0;step<4*150;step++){C.fleetTick(B,.25);if(step%40)continue;
  const live=B.units.filter(u=>!u.dead&&!u.docked&&!u.absent);
  for(const u of live){const pool=live.filter(x=>x.team!==u.team),reach=Math.max(C.fleetReach(u.p),C.missileMaxRange(u));for(const requireGun of [true,false]){
   const priority=pool.length>1&&step%80===0?pool[pool.length-1]:null,rows=C.fleetTargetCandidates(u,pool,reach,priority,requireGun);
   // The rows as the code before made them: the same targets kept (a gun that fires at it, when one is required), each with its full fire,
   // sorted by that fire's cost, then the bearing and the score the row carries.
   const kept=pool.filter(target=>{const distance=Math.hypot(...[0,1,2].map(i=>target.pos[i]-u.pos[i]));if(distance-Math.hypot(...C.hullHalf(target.p))*1.5>reach)return false;const fire=C.fleetFireDistance(u,target,distance);return fire<=reach&&(!requireGun||C.fleetFire(u,target,fire).cost>0);});
   assert.deepEqual([...rows.map(r=>r.target.id)].sort(),kept.map(t=>t.id).sort(),u.id+' the same targets');
   const before=rows.map(r=>({...r,F:C.fleetFire(u,r.target,r.fire)})).sort((a,b)=>(b.target===priority)-(a.target===priority)||((b.F.cost>0)-(a.F.cost>0))||(b.ahead-a.ahead)||a.score-b.score);
   assert.deepEqual([...rows.map(r=>r.target.id)],[...before.map(r=>r.target.id)],u.id+' order');
   rows.forEach((r,i)=>{assert.equal(r.fire,C.fleetFireDistance(u,r.target,r.distance));assert.deepEqual({...r.F},{...before[i].F},u.id+' fire at '+r.target.id);n++;});}}}
 assert.ok(n>100,'rows compared: '+n);
});

test('the same battle from the same seed comes out the same, step by step',()=>{
 const run=()=>{const B=battle(2),out=[];for(let i=1;i<=4*150;i++){C.fleetTick(B,.25);if(i%60===0)out.push(JSON.stringify(B.units.map(u=>[u.id,u.pos,u.dead,u.out,u.shield,u.armor,u.mods,u.firingAt])));}return out;};
 assert.deepEqual(run(),run());
});

test('the code keeps the lighter paths (a regression to a per-target look-up would undo P0)',()=>{
 assert.match(core,/function fleetFire\(u,t,d,control,lite\)/);
 // 2026-12-26 (user「軽量化のマージ後に内部計算へ」, #228): the ships with a surface read their fire late as well (before, only the others did), under the prospect of the sorting; the look-up for the others is as it was.
 assert.match(core,/get F\(\)\{return full\|\|\(full=surface\?withGunProspect\(prospect,\(\)=>fleetFire\(u,target,fire,control\)\):fleetFire\(u,target,fire,control\)\);\}/);
 assert.match(core,/threatReach=new Map\(defenseThreats\.map/);
 assert.doesNotMatch(core,/const list=mods\.map\(\(m,i\)=>\(\{m,i\}\)\)\.filter\(x=>x\.m\.k===kind\)/);
});
