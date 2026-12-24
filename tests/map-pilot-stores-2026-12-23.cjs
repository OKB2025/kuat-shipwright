// 2026-12-23 #198 The stores of a ship flown on the strategic map (launch tubes, pylons, launchers whose load the design names; every launcher of a
// small craft) go round by round. On the map their rounds were put into the list of the pilot's view, which nothing flies: the round was spent, the
// sound played, and it stood still at the ship. They fly in the system's flight now (Rts.pilotStoreFire), as the ship's salvoes do since 2026-12-04, and they are the
// fleet battle's own rounds (Core.fleetAirRelease): the same kind, load and guidance, guided in flight by the same rules.
// Run: node --test tests/map-pilot-stores-2026-12-23.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const {C,R,data}=require(path.join(fs.realpathSync(root+'/scripts'),'update-ship-examples.cjs')).loadRuntime(root),plain=x=>JSON.parse(JSON.stringify(x));
const line=start=>{const l=app.split('\n').find(x=>x.startsWith(start));assert.ok(l,start);return l;};
const cut=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>=0,name);const j=app.indexOf('\nfunction ',i+1);return app.slice(i,j);};
const I=[1,0,0,0,1,0,0,0,1];
/* a hull with a reactor, a tank, an engine, a cockpit, a launch tube at the bow and two missile launchers on its back; the first one's load is named */
function design(L){const s=C.newShip({L,W:14,H:9,assembly:true},'Corvette');C.placePart(s,'struct',[L/2,4.5,0],[L*.8,6,10],{form:'box'},false);
 const put=(k,c,more={})=>{const id=s.nextId++;s.parts.push({id,k,c,...more});return id;},gen=put('gen',[L*.35,4.5,0],{d:4});put('fuel',[L*.55,4.5,0],{d:3});put('engine',[L*.12,4.5,0],{d:3,dir:[-1,0,0],reactor:gen,engineLength:6});C.placePart(s,'cockpit',[L*.8,7.6,0]);
 for(const [k,p,n] of [['ctorp',[L,4.5,0],[1,0,0]],['cmsl',[L*.33,60,0],[0,1,0]],['shipMsl',[L*.5,60,0],[0,1,0]]]){const h=C.rayEnv(s,p,C.mul(n,-1),{structOnly:true}),r=C.placeFit(s,k,h.p,h.n,0,false);assert.ok(r.fit,k);}
 s.fits.find(f=>f.k==='cmsl').load={k:'cmsl',n:6};return s;}
const profile=s=>plain(C.fleetProfile(C.computeStats(s),s.name,s)),SHIP=design(90),CRAFT=design(50),ship=profile(SHIP),craft=profile(CRAFT),munificent=plain(data.designs.munificent.p);
const listOf=s=>s.fits.map(f=>({id:f.id,kind:f.k==='ctorp'?'ptorp':f.k,ion:false,tt:1,range:10000,axis:[1,0,0],origin:[0,0,0],salvo:1,cycle:1,reload:0,queue:0,next:0,ammo:6,ammo0:6,cells:1}));
/* the flown vessel at the middle of a system, bow on +x, an enemy at rest d metres ahead of it (tail: its stern to it) */
function world(own,his,d=5000,{tail=false,sensors=false,seed=5}={}){
 const w=R.createWorld({region:'kuat',seed,sensors,designs:[['own',own],['his',his]].map(([key,p])=>({key,name:key,p:plain(p),info:{capital:false}})),sides:[{faction:'rebel',ai:false},{faction:'cis',ai:false}],fleets:[['own'],['his']].map(L=>L.map(k=>({design:k,air:[],ground:[],troops:0})))});
 const us=[...w.units.values()],u=us.find(x=>x.side===0),e=us.find(x=>x.side===1),home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const [x,pos] of [[u,[0,0,0]],[e,[d,0,0]]]){const g=[...w.groups.values()].find(q=>q.units.includes(x.id));g.sys=home;g.transit=g.inbound=null;g.order={type:'hold'};Object.assign(x,{sys:home,pos,velocity:[0,0,0],warp:null,jump:null});x.order={...x.order,fire:false,autoPointDefense:false};}
 for(let i=0;i<4;i++)R.tick(w,.25);/* the grids have run: the launchers have their power */for(const [x,pos,yaw] of [[u,[0,0,0],0],[e,[d,0,0],tail?0:Math.PI]])Object.assign(x,{pos,yaw,velocity:[0,0,0],manual:true});return {w,u,e,home};}
/* js/app.js's trialMissiles on that world, as voyPilotInit sets it up */
function flown(s,p,X){const told=[],view={get units(){return R.systemUnits(X.w,X.home);},get time(){return X.w.time;}},cx=vm.createContext({C,Rts:R,R,Math,console,trial:null,sndAt(){},toast(t){told.push(t);},spaceSync(){},trialLauncherPowered:()=>true,
  spaceAmmo:(l,spend=true,n=1)=>{if(l.ammo<n)return false;if(spend)l.ammo-=n;return true;},trialMissileCells:()=>[1],trialLauncherModule:()=>null,trialAimPart:()=>null,trialRot:v=>v});
 vm.runInContext([line('const tv='),line('const trialApply='),line('const TRIAL_MSL='),cut('trialBattleMissiles'),line('function trialStoreLauncher('),cut('trialMissiles')].join('\n')+'\nthis.f={trialMissiles};',cx);
 cx.trial={p,rts:{w:X.w,sys:X.home,uid:X.u.id},battle:{rts:true,b:view,me:X.u,O:[0,0,0],E:I},launchers:listOf(s),missiles:[],fx:[],gun:{missiles:0},mslOrder:true,mslAim:'auto',R:I,P:[0,0,0],V:[0,0,0],asset:{geometry:{center:[0,0,0]}},aim:null};
 return {trial:cx.trial,view,told,order(){cx.trial.mslOrder=true;cx.f.trialMissiles(.25,{alive:true,unit:X.e,pos:X.e.pos,vel:[0,0,0]});}};}
const load=k=>{const o=C.ORDNANCE[k];return {kind:k,ion:!!o.ion,range:C.missileRange({kind:k,range:o.range,speed:o.speed}),release:0,seekMode:o.seeker==='radar'?'radar':o.seeker==='heat'?'heat':'passive'};};

test('the stores of a ship flown on the map fly in the system\'s flight and strike; nothing is left in the pilot\'s view',()=>{
 for(const [s,p,salvo] of [[SHIP,ship,1],[CRAFT,craft,0]]){assert.equal(!!p.cls?.craft,!salvo);const X=world(p,munificent),T=flown(s,p,X);T.order();
  const mine=X.w.missiles.filter(m=>m.from===X.u.id);assert.deepEqual(Array.from(mine,m=>m.kind).sort(),['cmsl','ptorp','shipMsl'],`${s.dims?.L||p.len} m: the tube's torpedo, the named round and the third launcher's missile`);
  assert.equal((T.view.missiles||[]).length,0,'no round in a list nothing flies');assert.equal(T.trial.missiles.length,0);assert.equal(T.trial.gun.missiles,3);
  assert.deepEqual(Array.from(T.trial.launchers,l=>l.ammo),salvo?[5,5,6]:[5,5,5],'one round each (the salvo\'s own is counted by the battle)');
  for(const m of mine){assert.equal(m.side,X.u.side);assert.equal(m.sys,X.home);assert.equal(m.target,X.e.id);}assert.equal(new Set(X.w.missiles.map(m=>m.id)).size,X.w.missiles.length);
  const was=X.u.dmgDone||0;for(let i=0;i<160&&X.w.missiles.length;i++)R.tick(X.w,.25);assert.deepEqual(Array.from(mine,m=>m.hit),[1,1,1],'every one of them strikes');assert.ok(X.u.dmgDone>was,'and the damage is the flown ship\'s');}
});

test('it is the fleet battle\'s round: the same kind, load and guidance, for every store and either size of launcher',()=>{
 for(const p of [ship,craft])for(const his of [munificent,craft])for(const k of ['ptorp','itorp','etorp','cmsl','rmsl'])for(const aim of [null,'engine']){const {w,u,e,home}=world(p,his),seed=123456789,b={time:w.time,seed};
  C.fleetAirRelease(b,u,e,k,1,load(k),aim);w.rand=()=>seed/4294967296;const m=R.pilotStoreFire(w,u,e,k,load(k),aim),{id:i0,...one}=plain(b.missiles[0]),{id:i1,side,sys,...other}=plain(m);
  assert.deepEqual(other,one,`${k} at ${his===craft?'a craft':'a ship'}`);assert.equal(side,0);assert.equal(sys,home);assert.equal(w.missiles.at(-1),m);}
});

test('where the ship may not launch (committed to its jump, the enemy not located) no round is spent, as for its salvoes',()=>{
 const X=world(ship,munificent),T=flown(SHIP,ship,X);X.u.jump={phase:'burst'};assert.equal(C.hyperspaceCommitted(X.u.jump),true);T.order();
 assert.equal(X.w.missiles.length,0);assert.deepEqual(Array.from(T.trial.launchers,l=>l.ammo),[6,6,6]);assert.equal(R.pilotStoreFire(X.w,X.u,X.e,'ptorp',load('ptorp')),null);
 X.u.jump=null;for(let i=0;i<8;i++)T.order();assert.ok(X.w.missiles.length>0,'once it is not, the launchers fire');
 const far=world(ship,munificent,5e6,{sensors:true});assert.equal(R.contactStage(far.w,0,far.e),0);assert.equal(R.pilotStoreFire(far.w,far.u,far.e,'ptorp',load('ptorp')),null);assert.equal(R.pilotMissileFire(far.w,far.u,far.e,.25).reason,'unknown');
});

/* a round of kind k let go, turned over to act after a second, then flown to its end */
function shot(p,his,k,d,o={},act=null){const X=world(p,his,d,o),m=R.pilotStoreFire(X.w,X.u,X.e,k,load(k)),speeds=[];if(o.rand!=null)X.w.rand=()=>o.rand;for(let i=0;i<800&&X.w.missiles.includes(m);i++){if(i===4&&act)act(X);R.tick(X.w,.25);speeds.push(m.s);}return {m,speeds,...X};}
test('in flight they are guided as in the fleet battle: a small craft\'s radar round only while the craft keeps its target within the radar\'s cone',()=>{
 const away=X=>{X.u.yaw=Math.PI/2;},aside=X=>{X.u.yaw=(C.MISSILE_SEEK.radarCone-1)*Math.PI/180;};
 assert.ok(!shot(craft,munificent,'rmsl',8000).m.unguided);assert.ok(!shot(craft,munificent,'rmsl',8000,{},aside).m.unguided,'29 degrees off the bow');assert.equal(shot(craft,munificent,'rmsl',8000,{},away).m.unguided,true,'the craft has turned away');
 assert.equal(shot(craft,munificent,'rmsl',8000,{},X=>{X.u.dead=true;}).m.unguided,true,'the craft is lost');assert.ok(!shot(ship,munificent,'rmsl',8000,{},away).m.unguided,'a ship\'s round is not held by its bow');
});
test('a torpedo is guided at a ship, not at a craft (its seeker sees a ship\'s mass)',()=>{
 for(const k of ['ptorp','itorp']){assert.equal(shot(craft,craft,k,3000).m.unguided,true,k);assert.ok(!shot(craft,munificent,k,3000).m.unguided,k);}
});
test('an ion torpedo has no motor, as the others: it slows on the way',()=>{
 for(const k of ['ptorp','itorp']){const {m,speeds}=shot(craft,munificent,k,3000);assert.equal(m.hit,1,k);assert.ok(speeds.every((v,i)=>v<=(speeds[i-1]??200)+1e-9),k+': '+speeds.slice(0,4).map(v=>v.toFixed(0)));assert.ok(speeds.at(-1)<185,k+' '+speeds.at(-1).toFixed(0)+' m/s');}
});
test('a heat seeker holds a craft to the end by the chance of its aspect, or loses it and flies past',()=>{
 const head=o=>shot(craft,craft,'cmsl',3000,o),p=C.MISSILE_SEEK.heatBase;assert.ok(Math.abs(head({rand:0}).m.heatP-p)<1e-6,'head-on');
 assert.equal(head({rand:p-.01}).m.hit,1);const lost=head({rand:p+.01}).m;assert.equal(lost.hit,undefined,'lost at the last');assert.equal(lost.unguided,true);
 const astern=head({rand:p+.01,tail:true}).m;assert.ok(astern.heatP>.99);assert.equal(astern.hit,1,'from astern it holds');assert.equal(shot(craft,munificent,'cmsl',3000,{rand:.99}).m.hit,1,'a ship is always held');
});
