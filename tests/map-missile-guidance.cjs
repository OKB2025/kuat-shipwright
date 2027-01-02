'use strict';
// M-2 (judgment audit 2026-12-04, fixed 2026-12-05): a ship's missiles on the strategic map take the fleet battle's guidance and tracking
// slots (C.shipMissileMode, user decisions of 2026-11-24): radar-guided at a ship while a slot is free, heat-seeking within the seeker's
// 10 km, none beyond it; in flight a radar round whose ship loses the slot (or dies) turns heat-seeking within 10 km and flies on unguided
// farther out, and a heat-seeking round locks what its seeker picks. The map launched every launcher at any target in reach, its rounds
// homed on their target to the end, and the flown ship never heard that no slot was free.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),copy=x=>JSON.parse(JSON.stringify(x)),D=k=>copy(vm.runInContext('YardFleetData.designs.'+k,cx));
function world(key){const A=D(key==='no-tracking'?'raider_ii':key),B=D('cr90');
 if(key==='no-tracking'){A.p.aaCh=0;for(const m of A.p.modules)m.trackVol=0;}
 const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[{key:'a',name:'A',p:A.p,info:A.info},{key:'b',name:'B',p:B.p,info:B.info}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'b',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const [U,pos] of [[u,[0,0,0]],[e,[5000,0,0]]]){const G=[...w.groups.values()].find(q=>q.units.includes(U.id));G.sys=home;G.transit=null;G.inbound=null;G.order={type:'hold'};Object.assign(U,{sys:home,pos,velocity:[0,0,0],warp:null,jump:null});}
 e.order={...e.order,fire:false};u.order={...u.order,fire:false};for(let i=0;i<4;i++)R.tick(w,.25);u.manual=true;return {w,u,e};}
function launch(w,u,e){let r={rounds:[]};for(let i=0;i<400&&!r.rounds.length;i++){r=R.pilotMissileFire(w,u,e,.25);if(!r.rounds.length)R.tick(w,.25);}return r;}
test('the Venator (7 slots) launches radar-guided at a ship; a launcher with no tracking slot heat-seeking within 10 km',()=>{
 {const {w,u,e}=world('venator');assert.ok(C.shipTrackSlots(u)>0,'the Venator has slots');const r=launch(w,u,e);
  assert.equal(r.mode,'radar');assert.ok(r.rounds.length&&r.rounds.every(m=>m.shipGuide==='radar'),'its rounds are radar-guided');}
 {const {w,u,e}=world('no-tracking');assert.equal(C.shipTrackSlots(u),0,'no tracking slots');const r=launch(w,u,e);
  assert.equal(r.mode,'heat');assert.ok(r.rounds.length&&r.rounds.every(m=>m.shipGuide==='heat'),'its rounds seek heat');}
});
test('beyond the seeker\'s 10 km with no slot nothing is guided: the flown ship is told so',()=>{
 const {w,u,e}=world('no-tracking');e.pos=[9000,0,0];assert.ok(C.missileMaxRange(u)>=9000);
 const far={...e,pos:[12000,0,0]},r=R.pilotMissileFire(w,u,far,.25);assert.ok(r.reason==='mode'||r.reason==='range','held: '+r.reason);
 // a ship with slots but every slot taken by anti-air work: none free beyond the seeker's reach either
 const v=world('venator');v.u.aaUsed=C.shipTrackSlots(v.u);assert.equal(C.shipMissileMode({missiles:[],time:v.w.time},v.u,v.e,20000),null);
});
test('in flight: a radar round whose ship is lost turns heat-seeking within 10 km, and flies on unguided beyond it',()=>{
 {const {w,u,e}=world('venator'),r=launch(w,u,e),a=r.rounds[0];assert.ok(a);u.dead=true;R.tick(w,.25);
  assert.equal(a.shipGuide,'heat','within 10 km it seeks heat');assert.ok(a.heatPicked,'and its seeker has picked');}
 {const {w,u,e}=world('venator'),r=launch(w,u,e),b=r.rounds[0];assert.ok(b);u.dead=true;b.pos=[e.pos[0]+20000,0,0];b.launchClearance=0;R.tick(w,.25);
  assert.equal(b.unguided,true,'20 km out it flies on unguided');assert.equal(b.shipGuide,'radar');}
 {const {w,u,e}=world('venator'),r=launch(w,u,e),c=r.rounds[0];R.tick(w,.25);assert.equal(c.shipGuide,'radar','with its ship and slot it stays radar-guided');assert.ok(!c.unguided);}
});
test('the sources: the map\'s own launches take the same guidance',()=>{
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),rts=src.slice(src.indexOf('function battleTick('));
 assert.match(rts,/return C\.fleetTick\(b,dt,\{rules:RULES,sector:/);
 assert.match(src,/missileMode:craftUnit\(u\)\?null:m=>shipMissileModeFor\(mode,m,d\)/);
 assert.match(src,/const round=shipMissileRelease\(b,u,mT,packet,\{mode:shipMslMode,aim,distance:mD\}\)/);
 assert.ok(src.includes('fleetLauncherCycle(b,u,t,d,dt,true)'));
});

test('a legacy ship without launcher modules uses one shared reload clock',()=>{
 const {w,u,e}=world('cr90');
 u.manual=false;u.order.fire=true;u.order.target=e.id;
 u.p={...u.p,msl:1,imsl:0,profileVersion:4,modules:u.p.modules.map(m=>m.k==='launcher'?{...m,k:'storage'}:m)};
 C.setAutomaticPointDefense(e,false);
 u.mslT=.5;
 R.tick(w,.25);assert.equal(u.mslT,.25);
 R.tick(w,.25);assert.equal(u.mslT,20);
 assert.equal(w.missiles.filter(m=>m.from===u.id&&m.kind==='legacy').length,1);
 R.tick(w,.25);assert.equal(u.mslT,19.75);
});
