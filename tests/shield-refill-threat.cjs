// 2026-12-04 Q-18 (user「多角的に判断して「脅威はない」とはんだんしたとき」): the automatic refill of a ship starts only when nothing threatens it
// for as long as the refill takes (Core.shieldRefillThreat): no round coming at it, no radar lock on it, no enemy ship or craft whose working
// guns or launchers (by their real guided reach, with rounds left) could reach it before the refill is done at its top speed, and no armed
// squadron of the strategic map within the craft missiles' reach in that time. Before, it looked only at the profile's reach at the distance now.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,F}=vm.runInContext('({C:Core,F:YardFleetData})',cx),copy=v=>JSON.parse(JSON.stringify(v)),P=copy(F.designs.cr90.p);
const unit=(id,team,pos,p=copy(P))=>{const u=C.fleetUnit(id,'cr90',p,team);u.pos=pos;u.yaw=0;u.velocity=[0,0,0];return u;};
// the CR-90's guns: the farthest distance its profile still fires at (to 1 m)
function gunReach(p){let lo=0,hi=1e6;if(!(C.bandFireAt(p,lo)>0))return 0;while(hi-lo>1){const m=(lo+hi)/2;if(C.bandFireAt(p,m)>0)lo=m;else hi=m;}return lo;}

test('the refill time it reckons with: the field over the power the refill can have now, at most SHIELD_THREAT.maxS',()=>{
 const u=unit('u',0,[0,0,0]);u.pw={P:1e20,fixed:2e19,cooling:0,eng:3e19};u.shieldMax=5e20/C.TT;
 assert.equal(C.shieldRefillSecondsEst(u),10,'5e20 J over the 5e19 W left');u.pw.eng=1e21;assert.equal(C.shieldRefillSecondsEst(u),50,'engines take it all: a tenth of the plant');
 // the cooling's draw is one of the fixed loads (u.pw.fixed holds it): it is not taken off a second time (physics review 2026-12-04)
 u.pw={P:1e20,fixed:2e19,cooling:1e19,eng:3e19};assert.equal(C.shieldRefillSecondsEst(u),10,'the cooling within the fixed loads');
 u.pw={P:0};u.p={...u.p,grid:{P:0}};assert.equal(C.shieldRefillSecondsEst(u),C.SHIELD_THREAT.maxS,'no plant');});

test('a round coming at a ship holds its refill, wherever it was fired from; a radar lock on it too',()=>{
 const u=unit('u',0,[0,0,0]);assert.equal(C.shieldRefillThreat(u,{units:[u],missiles:[]},100),false,'nothing round it');
 assert.equal(C.shieldRefillThreat(u,{units:[u],missiles:[{target:'u',n:1,from:'gone',pos:[60000,0,0]}]},100),true,'a round whose ship is lost, from 60 km');
 assert.equal(C.shieldRefillThreat(u,{units:[u],missiles:[{target:'u',n:0}]},100),false,'one shot down');assert.equal(C.shieldRefillThreat(u,{units:[u],missiles:[{target:'x',n:1}]},100),false,'one for another');
 u.lockWarn={from:'c',at:98};assert.equal(C.shieldRefillThreat(u,{units:[u],missiles:[]},100),true,'locked 2 s ago');assert.equal(C.shieldRefillThreat(u,{units:[u],missiles:[]},110),false,'the lock long gone');});

test('an enemy out of reach now but able to close into it before the refill is done is a threat; one farther is not',()=>{
 const u=unit('u',0,[0,0,0]),R=gunReach(P),T=C.shieldRefillSecondsEst(u),top=P.maxSpeed;assert.ok(R>0&&T>0&&top>0,`${R} ${T} ${top}`);
 const at=d=>{const x=unit('x',1,[d,0,0]);x.p.modules.forEach((m,i)=>{if(m.k==='launcher')x.mods[i]=0;});return x;};
 const inside=R+top*T*.9,outside=R+top*T*1.1+C.shieldThreatLauncherReach(unit('y',1,[0,0,0]));
 assert.equal(C.bandFireAt(P,inside),0,'out of gun reach now');assert.equal(C.shieldRefillThreat(u,{units:[u,at(inside)],missiles:[]},0),true,`closes from ${inside.toFixed(0)} m into its ${R.toFixed(0)} m in ${T.toFixed(1)} s`);
 assert.equal(C.shieldRefillThreat(u,{units:[u,at(outside)],missiles:[]},0),false,'too far to close in time');
 // a ship with no gun reach and no launcher reach (an unarmed transport) is no threat however near (physics review 2026-12-04)
 const bare=unit('t',1,[100,0,0]/* close enough to be on it within the refill */,{...copy(P),gunBands:null,gunArcs:[0,0,0,0],ionArcs:[0,0,0,0],modules:P.modules.filter(m=>m.k!=='launcher'),msl:0});
 assert.equal(C.bandFireAt(bare.p,0),0,'no gun reach');assert.equal(C.shieldThreatLauncherReach(bare),0,'no launcher reach');assert.equal(C.shieldRefillThreat(u,{units:[u,bare],missiles:[]},0),false,'unarmed');
 // the ship's own way towards the enemy counts too
 const v=unit('v',0,[0,0,0]);v.velocity=[top,0,0];assert.equal(C.shieldRefillThreat(v,{units:[v,at(R+top*T*1.5)],missiles:[]},0),true,'both closing');});

test('launchers count by their real guided reach and only with rounds left',()=>{
 const L=(o={})=>({k:'launcher',missileKind:'shipMsl',salvo:4,cycle:2,tt:1,...o}),x=(mods,ammo,extra=[])=>({p:{cls:{},trackModel:true/* slots from its sensors' tracking volume */,modules:[...mods,...extra]},mods:[...mods,...extra].map(()=>1),ammo});
 assert.equal(C.shieldThreatLauncherReach(x([L()],[8])),10000,'a cell launcher\'s small missiles: the heat seeker\'s 10 km');
 assert.equal(C.shieldThreatLauncherReach(x([L({heavy:true})],[8])),10000,'a large missile without a tracking slot: 10 km');
 assert.equal(C.shieldThreatLauncherReach(x([L({heavy:true})],[8],[{k:'sensor',trackVol:C.SHIP_MSL_GUIDE.refVol}])),C.SHIP_MSL_GUIDE.radarRange,'with a slot: radar-guided to 50 km');
 assert.equal(C.shieldThreatLauncherReach(x([L({torp:true,range:30000})],[2])),30000,'a torpedo: its own reach');
 assert.equal(C.shieldThreatLauncherReach(x([L()],[0])),0,'empty');const stopped=x([L()],[8]);stopped.mods[0]=0;assert.equal(C.shieldThreatLauncherReach(stopped),0,'stopped');
 assert.equal(C.shieldThreatLauncherReach(x([L({launchBlocked:true})],[8])),0,'blocked');
 assert.equal(C.shieldThreatLauncherReach({p:{modules:[],msl:5,profileVersion:1}}),C.missileMaxRange({modules:[],msl:5,profileVersion:1}),'a profile without launcher parts: its own reach');});

test('an armed squadron of the strategic map within the craft missiles\' reach in the refill time is a threat; an unarmed one or a far one is not',()=>{
 const u=unit('u',0,[0,0,0]);u.side=0;const T=C.shieldRefillSecondsEst(u),sq=(d,o={})=>({id:'s',side:1,n:12,pos:[d,0,0],speed:2000,armed:true,...o});
 const near=C.SHIELD_THREAT.squadReachM+2000*T*.9,far=C.SHIELD_THREAT.squadReachM+2000*T*1.1;
 assert.equal(C.shieldRefillThreat(u,{units:[u],missiles:[],squads:[sq(near)]},0),true,'comes in reach');assert.equal(C.shieldRefillThreat(u,{units:[u],missiles:[],squads:[sq(far)]},0),false,'too far');
 assert.equal(C.shieldRefillThreat(u,{units:[u],missiles:[],squads:[sq(near,{armed:false})]},0),false,'a transport');assert.equal(C.shieldRefillThreat(u,{units:[u],missiles:[],squads:[sq(near,{side:0})]},0),false,'a friend');});

test('a craft keeps the craft\'s rule: rounds coming at it, not the ships\' reach',()=>{
 const c=unit('c',0,[0,0,0],{...copy(P),craftShield:true}),x=unit('x',1,[500,0,0]);assert.equal(C.shieldRefillThreat(c,{units:[c,x],missiles:[]},0),false);assert.equal(C.shieldRefillThreat(c,{units:[c,x],missiles:[{target:'c',n:1}]},0),true);});

// regression review 2026-12-05: sceneOf caches a step's list by time, ship count and round count, which do not see a squadron launch,
// return or lose craft within the step; its squadrons are read afresh each time (before: a string match on the source only).
test('the strategic map gives its squadrons out on a sortie to the look round, as they are when it looks',()=>{
 const R=vm.runInContext('Rts',cx);
 const w=R.createWorld({region:'kuat',seed:3,sensors:false,designs:[{key:'own',name:'Own',p:copy(P),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'own',air:[],ground:[],troops:0}]]});
 const sys=[...w.units.values()][0].sys;w.squads.set('qa',{id:'qa',sys,side:1,state:'docked',n:4,pos:[100,0,0],craft:'xwing'});w.squads.set('qb',{id:'qb',sys,side:1,state:'out',n:3,pos:[200,0,0],craft:'ywing'});
 const ids=()=>R.sceneOf(w,sys).squads.map(q=>q.id+':'+q.n).sort().join(',');
 assert.equal(ids(),'qb:3','only the squadron out on a sortie');
 w.squads.get('qa').state='out';assert.equal(ids(),'qa:4,qb:3','one launched within the same step is seen');
 w.squads.get('qb').n=1;assert.equal(ids(),'qa:4,qb:1','craft lost within the step');
 w.squads.get('qb').n=0;w.squads.get('qa').state='docked';assert.equal(ids(),'','lost and landed');
 assert.ok(R.sceneOf(w,sys).squads.length===0&&w._scene.m.size===1,'the ships and rounds stay listed once a step');});
