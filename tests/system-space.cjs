// 2026-12-01 The space of a system (docs/space-hyperspace-spec-2026-11-30.md §3; user 2026-11-30: every system is a disc 50,000 km in
// radius around the body the battle is centred on, 20,000 km up and down; the bodies follow the user's table of the 84 map systems).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test'),{execFileSync}=require('node:child_process');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,G}=vm.runInContext('({C:Core,R:Rts,G:Galaxy})',cx);
const world=region=>{const w=R.createWorld({region,seed:3}),sys=w.sector.systems.findIndex(s=>s.gal===region);assert.ok(sys>=0,region);return {w,sys,scene:R.systemScene(w,sys)};};
test('the scene table in core is the one built from the user\'s table, and covers every system of the galaxy map',()=>{
 execFileSync(process.execPath,[path.join(root,'scripts/build-system-scenes.cjs'),'--check'],{stdio:'pipe'});
 for(const s of G.SYSTEMS){const {scene}=world(s.key);assert.equal(scene.key,s.key);assert.ok(['body_orbit','moon_orbit','gas_giant_vicinity','route_junction','nebula_space'].includes(scene.mode),s.key);assert.ok(scene.series==='canon'||scene.series==='legends',s.key);}
});
test('the disc: 50,000 km in radius and 20,000 km up and down from the body\'s centre; a gas giant\'s is measured from its surface',()=>{
 const k=world('kuat').scene;assert.equal(k.radius,5e7);assert.equal(k.half,2e7);assert.equal(k.center[0],0);assert.equal(k.center[2],0);assert.equal(k.center[1],-(k.bodyRadius+Math.max(200000,k.bodyRadius*.04)));
 const b=world('bespin').scene;assert.equal(b.mode,'gas_giant_vicinity');assert.ok(b.bodyRadius>R.SPACE.bigBody);assert.equal(b.radius,b.bodyRadius+5e7);assert.equal(b.half,b.bodyRadius+2e7);
 for(const s of [k,b])assert.equal(R.spaceInside(s,[0,0,0]),true,'the battle plane lies inside');
});
test('the layers are named by altitude over the surface and change no rule',()=>{
 const s=world('kuat').scene,at=h=>[0,s.center[1]+s.bodyRadius+h,0];
 assert.equal(R.spaceLayer(s,[0,0,0]).key,'low');assert.equal(R.spaceLayer(s,at(1.9e6)).key,'low');assert.equal(R.spaceLayer(s,at(2.1e6)).key,'mid');assert.equal(R.spaceLayer(s,at(1.9e7)).key,'mid');assert.equal(R.spaceLayer(s,[4e7,0,0]).key,'high');
 assert.deepEqual(Object.keys(R.SPACE.layers[0]).sort(),['key','name','top'],'a layer carries a name and an altitude only');
});
test('the moons of the table stand in the outer part of the disc, in the body\'s plane; a moon the battle is centred on has its parent in the background',()=>{
 const c=world('coruscant').scene;assert.ok(c.moons.length>=1);for(const m of c.moons){const d=Math.hypot(m.pos[0]-c.center[0],m.pos[2]-c.center[2]);assert.ok(d>=c.radius*R.SPACE.moonRing[0]&&d<=c.radius*R.SPACE.moonRing[1],m.name+' '+d);assert.equal(m.pos[1],c.center[1]);assert.ok(m.radius>0);}
 assert.equal(JSON.stringify(world('coruscant').scene.moons.map(m=>m.pos)),JSON.stringify(c.moons.map(m=>m.pos)),'the same place every time');
 // the bearings differ from moon to moon (2026-12-01: every moon stood due east, the hash having been used as a fraction)
 {const k=world('corellia').scene,b=k.moons.map(m=>Math.atan2(m.pos[2]-k.center[2],m.pos[0]-k.center[0]));assert.ok(b.length>=2);assert.ok(Math.abs(b[0]-b[1])>.05,'bearings '+b);assert.ok(b.some(v=>Math.abs(v)>.05),'not all due east: '+b);}
 const y=world('yavin').scene;assert.equal(y.mode,'moon_orbit');assert.equal(y.parent.type,'gas_giant');assert.ok(y.background.some(o=>o.id===y.parent.id));
});
test('an order beyond the edge is brought to the edge, and a ship does not leave the disc',()=>{
 const {w,sys,scene}=world('kuat'),p=R.spaceClamp(scene,[9e7,5e7,0]);assert.ok(Math.abs(Math.hypot(p[0]-scene.center[0],p[2]-scene.center[2])-5e7)<1);assert.equal(p[1],scene.center[1]+2e7);assert.deepEqual(Array.from(R.spaceClamp(scene,[1000,2000,3000])),[1000,2000,3000]);
 assert.equal(R.spaceInside(scene,[5.1e7,0,0]),false);assert.equal(R.spaceInside(scene,[0,scene.center[1]-2.1e7,0]),false);
});
test('in the strategic battle: a move ordered beyond the edge ends at the edge, and a ship under way outward stops there',()=>{
 const p=JSON.parse(JSON.stringify(vm.runInContext('YardFleetData.designs.cr90.p',cx))),w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[{key:'a',name:'A',p,info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'a',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],sys=u.sys,scene=R.systemScene(w,sys),g=[...w.groups.values()].find(q=>q.units.includes(u.id));for(const q of w.groups.values()){q.sys=sys;q.inbound=null;q.order={type:'hold'};}
 Object.assign(e,{sys,pos:[-4e7,0,0],velocity:[0,0,0],warp:null,jump:null});
 assert.equal(R.orderGroup(w,g.id,{type:'move',point:[9e7,0,0]}),true);assert.ok(Math.abs(Math.hypot(g.order.point[0]-scene.center[0],g.order.point[2]-scene.center[2])-scene.radius)<1,'the ordered point is on the edge: '+g.order.point);
 Object.assign(u,{sys,pos:[scene.radius-100,0,0],velocity:[2000,0,0],warp:null,jump:null,yaw:0});
 for(let i=0;i<40;i++)R.tick(w,.25);
 assert.ok(R.spaceInside(scene,u.pos),'still inside: '+u.pos);assert.ok(Math.hypot(u.pos[0]-scene.center[0],u.pos[2]-scene.center[2])<=scene.radius+1e-6);assert.ok(u.velocity[0]<=1e-6,'no speed outward at the edge: '+u.velocity);
});
test('the superlaser reaches the body from the farthest corner of the space (user 2026-12-02「デススターは一番端からでも惑星を撃てるようにして」)',()=>{
 const far=Math.hypot(R.SPACE.radius,R.SPACE.half),K=C.SW_COMBAT.slaser;assert.ok(K.planetRange>=far,`${K.planetRange} >= ${far}`);assert.equal(K.range,2e6,'its reach on ships is unchanged');
 // the trial's planet test takes the larger of the beam's trace and this reach
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');/* 2026-12-02 the reach is worked out per system (trialPlanetReach: the far corner of that system's space, from the surface for a large body); was the constant alone */assert.match(app,/trialPlanetHit\(trace\.origin,trace\.axis,Math\.max\(trace\.distance,trialPlanetReach\(\)/);assert.match(app,/function trialPlanetReach\(\)\{const S=R\.SPACE,r=trialSys\(\)\.planet\.radius\|\|0,far=r>S\.bigBody\?Math\.hypot\(r\+S\.radius,r\+S\.half\)-r:Math\.hypot\(S\.radius,S\.half\);return Math\.max\(C\.SW_COMBAT\.slaser\.planetRange\|\|0,far\);\}/);
});
// 2026-12-02 A scene with no body (the user's table: Terminus is a route junction, the Kaliida Nebula open space in a nebula).
test('a scene with no body: the disc is centred on the battle plane, one layer, no altitude bars a jump, no body bars the arrival line, a powerless ship does not fall',()=>{
 assert.equal(R.sceneNoBody('terminus'),true);assert.equal(R.sceneNoBody('kaliida'),true);assert.equal(R.sceneNoBody('kuat'),false);assert.equal(R.sceneNoBody('bespin'),false);assert.equal(R.sceneNoBody('yavin'),false);assert.equal(R.sceneNoBody(null),false);
 assert.equal(JSON.stringify(G.SYSTEMS.map(s=>s.key).filter(R.sceneNoBody).sort()),JSON.stringify(['kaliida','terminus']));
 for(const key of ['terminus','kaliida']){const {w,sys,scene}=world(key);
  assert.equal(scene.noBody,true,key);assert.deepEqual([...scene.center],[0,0,0]);assert.equal(scene.bodyRadius,0);assert.equal(scene.radius,5e7);assert.equal(scene.half,2e7);assert.equal(scene.moons.length,0);
  assert.equal(scene.layers.length,1);assert.equal(R.spaceLayer(scene,[0,0,0]).key,'deep');assert.equal(R.spaceLayer(scene,[4e7,1e7,0]).key,'deep');
  assert.equal(R.spaceInside(scene,[0,1.9e7,0]),true);assert.equal(R.spaceInside(scene,[0,-1.9e7,0]),true,'as far down as up');assert.equal(R.spaceInside(scene,[0,2.1e7,0]),false);
  const line=R.arrivalLine(w,0,sys,[1,0,0],0);assert.equal(line.blocks.some(b=>b.kind==='body'),false);assert.equal(line.min,-line.edge,'the line runs through the middle');}
 // a ship that has lost its power: over Kuat it falls and is lost, at Terminus it drifts
 const fate=region=>{const p=JSON.parse(JSON.stringify(vm.runInContext('YardFleetData.designs.cr90.p',cx))),w=R.createWorld({region,seed:5,sensors:false,designs:[{key:'a',name:'A',p,info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'a',air:[],ground:[],troops:0}]]});
  const [u,e]=[...w.units.values()],sys=w.sector.systems.findIndex(s=>s.gal===region);assert.ok(sys>=0,region);for(const q of w.groups.values()){q.sys=sys;q.inbound=null;q.order={type:'hold'};}Object.assign(e,{sys,pos:[-4e7,0,0],velocity:[0,0,0],warp:null,jump:null});Object.assign(u,{sys,pos:[0,0,0],velocity:[0,0,0],warp:null,jump:null});
  {const sc=R.systemScene(w,sys),at=u.pos;u.pos=[0,sc.center[1]+sc.bodyRadius+5e4,0];assert.equal(R.jumpBarred(w,u),R.sysNoBody(w,sys)?null:'low-altitude',region+': 50 km from the centre of a scene with no body is not a low altitude');u.pos=at;}
  u.out=true;u.lift=0;for(let i=0;i<8&&!u.dead;i++)R.tick(w,.25);return {dead:!!u.dead,fate:u.fate||null,y:u.pos[1]};};
 const over=fate('kuat'),deep=fate('terminus');assert.ok(over.dead||over.y<-.1,'over a planet a ship without power falls (2 s): '+JSON.stringify(over));assert.equal(deep.dead,false,'with no body it is not: '+JSON.stringify(deep));assert.equal(deep.y,0);
 // 2026-12-02 (physics review, twice) it drifts: a powerless ship under way keeps moving and is slowed by the motion resistance alone, as a ship with its
 // engines out is: v e^(-kt), having run v (1 - e^(-kt)) / k (k = C.massDragRate). In a battle (moveShips) and in peace (driftTick) alike, once per tick.
 // The first version of this check ran one tick only: its side's one ship was the powerless one, so the world was decided after the first tick.
 const drift=peace=>{const p=JSON.parse(JSON.stringify(vm.runInContext('YardFleetData.designs.cr90.p',cx))),w=R.createWorld({region:'terminus',seed:5,sensors:false,designs:[{key:'a',name:'A',p,info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0},{design:'a',air:[],ground:[],troops:0}],[{design:'a',air:[],ground:[],troops:0}]]});
  const own=[...w.units.values()].filter(u=>u.side===0),e=[...w.units.values()].find(u=>u.side===1),[u,mate]=own,sys=w.sector.systems.findIndex(s=>s.gal==='terminus'),other=w.sector.systems.findIndex((s,i)=>i!==sys);
  for(const q of w.groups.values()){q.inbound=null;q.order={type:'hold'};q.sys=q.side===0||!peace?sys:other;}
  Object.assign(e,{sys:peace?other:sys,pos:[-4e7,0,0],velocity:[0,0,0],warp:null,jump:null});Object.assign(mate,{sys,pos:[3e6,0,0],velocity:[0,0,0],warp:null,jump:null});Object.assign(u,{sys,pos:[0,0,0],velocity:[100,0,0],warp:null,jump:null,out:true,lift:0});
  const k=C.massDragRate(u);for(let i=0;i<8;i++){R.tick(w,.25);assert.equal(w.result,null,'the world is not decided at tick '+i);}
  return {k,x:u.pos[0],v:u.velocity[0],y:u.pos[1],dead:!!u.dead,battle:w.battles.has(sys)};};
 for(const peace of [false,true]){const d=drift(peace),x=100*(1-Math.exp(-2*d.k))/d.k,v=100*Math.exp(-2*d.k),at=(peace?'in peace':'in a battle')+': '+JSON.stringify(d);
  assert.equal(d.battle,!peace,at);assert.equal(d.dead,false,at);assert.equal(d.y,0,at);assert.ok(d.k>0,at);
  assert.ok(Math.abs(d.x/x-1)<1e-9,`${at}; 2 s of drift is ${x} m`);assert.ok(Math.abs(d.v/v-1)<1e-9,`${at}; the speed left is ${v} m/s`);assert.ok(d.x>150&&d.x<200&&d.v>80&&d.v<100,at);}
 const k=world('kuat');assert.equal(k.scene.noBody,false);assert.equal(R.arrivalLine(k.w,0,k.sys,[1,0,0],0).blocks.some(b=>b.kind==='body'),true);
});
