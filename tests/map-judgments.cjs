// 2026-12-04 (user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」): the strategic map judged several events in its own,
// older way than the fleet battle (docs/judgment-audit-2026-12-04.md). Each test names the item of that list it checks.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),copy=x=>JSON.parse(JSON.stringify(x)),P=copy(vm.runInContext('YardFleetData.designs.cr90.p',cx)),INFO=copy(vm.runInContext('YardFleetData.designs.cr90.info',cx));
const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),rts=core.slice(core.indexOf('function battleTick('));
const near=(a,b,m='')=>assert.ok(Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b)),`${m} ${a} != ${b}`);
function ship(id,team,pos){const u=C.fleetUnit(id,id,copy(P),team);u.pos=pos;u.yaw=0;u.shield=u.shieldMax=Math.max(1,u.shieldMax||0);return u;}
// the strategic map's own helper (it is not exported); taken from the source as it stands
function strafeAmount(){const i=core.indexOf('function strafeAmount('),j=core.indexOf('\n}\n',i);assert.ok(i>0&&j>i,'strafeAmount');return new Function('C',core.slice(i,j+3)+'\nreturn strafeAmount;')(C);}

test('C-1 a strafe strikes the ship itself only from inside its field; from outside it meets the field (it struck the ship from 3 km)',()=>{
 const f=strafeAmount(),t=ship('t',1,[0,0,0]),semi=C.shieldShellSemi(t.p),energy={gun:10,gunShots:5,ion:0};
 const inside=f(t,[semi[0]*.8,0,0],8,2,energy),outside=f(t,[3000,0,0],8,2,energy);
 assert.deepEqual(copy(inside),{direct:8,ionDirect:2,beamIn:8,shot:2},'inside the field: the ship itself (beamIn: a local field still meets the lasers)');
 assert.deepEqual(copy(outside),{sf:8+C.COMBAT.ionShield*2,hull:8+C.COMBAT.ionHull*2,ion:2,shot:2},'outside: the field, kept by its strength towards the craft (combatAdd bins it by bearing)');
 t.shield=0;assert.deepEqual(copy(f(t,[3000,0,0],8,2,energy)),{direct:8,ionDirect:2,beamIn:8,shot:2},'no field up: the ship itself');
 assert.ok(!/C\.combatAdd\([^;]*\{direct: ?gun, ?ionDirect: ?ion/.test(rts),'no strafe books its guns straight onto the ship any more');
 assert.equal((rts.match(/strafeAmount\(t, ?[sq]\.pos/g)||[]).length,2,'the squad\'s run and each craft\'s run both judge where the craft is');
});

test('S-7 a field never turns to a friend named by an escort or docking order; it turns to the foe it fires at',()=>{
 const u=ship('u',0,[0,0,0]),f=ship('f',0,[0,0,-1000]),e=ship('e',1,[1000,0,0]),b={units:[u,f,e],missiles:[],time:0};
 u.shieldFace=[1,0,0];u.order={type:'escort',target:'f'};u.firingAt=null;C.shieldFaceStep(b,u,10);assert.deepEqual(copy(u.shieldFace),[1,0,0],'its ward is not a threat: the field holds');
 u.shieldFace=[0,0,1];u.firingAt='e';C.shieldFaceStep(b,u,10);assert.ok(C.dot(u.shieldFace,[1,0,0])>.999,'faces the foe it fires at: '+u.shieldFace);
 // the strategic map tells sides apart by side, not team
 const m=x=>({...x,team:undefined}),a=m(u),g={...m(f),side:'A'},h={...m(e),side:'B'};a.side='A';a.shieldFace=[0,0,1];a.firingAt=null;C.shieldFaceStep({units:[a,g,h]},a,10);assert.deepEqual(copy(a.shieldFace),[0,0,1],'map: the ward is not faced');
 assert.ok(/ct && alive\(ct\) && ct\.sys === sys && ct\.side !== u\.side/.test(rts),'the map hands no friend to it as the commanded target');
});

test('S-13/G-3 the guns meet the field only from outside it, judged where they fire from, and are booked once',()=>{
 const t=ship('t',1,[0,0,0]),semi=C.shieldShellSemi(t.p),far=ship('a',0,[3000,0,0]),close=ship('b',0,[semi[0]*.8,0,0]),out={sf:20,hull:17,ion:3},inside={direct:17+4,ionDirect:3};
 let inc=C.combatIncoming();C.combatAddWeapons(inc,t,far,out,17,3,1,null);near(inc.sf,20,'sf');near(inc.hull,17,'hull');near(inc.ion,3,'ion');near(inc.direct,0,'direct');
 // the strategic map always handed the guns over as field fire, also from inside the field
 inc=C.combatIncoming();C.combatAddWeapons(inc,t,close,out,17,3,1,null);near(inc.direct,17,'direct');near(inc.ionDirect,3,'ionDirect');near(inc.sf,0,'sf');near(inc.hull,0,'hull');near(inc.ion,0,'ion');
 // a caller that judged the ship inside (fleetTick, at the ship's centre) while the guns fire from outside: the guns go to the field, the
 // rest of its direct fire (4: missiles, the craft's stores) stays direct, nothing twice
 inc=C.combatIncoming();C.combatAddWeapons(inc,t,far,inside,17,3,1,null);near(inc.sf,20,'sf');near(inc.hull,17,'hull');near(inc.ion,3,'ion');near(inc.direct,4,'direct');near(inc.ionDirect,0,'ionDirect');
 inc=C.combatIncoming();C.combatAddWeapons(inc,t,close,inside,17,3,1,null);near(inc.direct,21,'direct');near(inc.ionDirect,3,'ionDirect');near(inc.sf,0,'sf');
 t.shield=0;inc=C.combatIncoming();C.combatAddWeapons(inc,t,close,out,17,3,1,null);near(inc.sf,20,'no field: as before, the field form (nothing to keep it)');
});

test('G-2 / M-3 the map takes a ship whose power is lost as a target and keeps a warhead\'s aim, as the fleet battle does',()=>{
 const u=ship('u',0,[0,0,0]);u.out='電源喪失';assert.equal(C.fleetEffective(u),true,'power lost is still in the battle');u.out='撃沈';u.dead=true;assert.equal(C.fleetEffective(u),false);
 assert.ok(/live = foes\.filter\(C\.fleetEffective\)/.test(rts),'gun targets');assert.ok(/C\.fleetEffective\(x\)[^&]*&&known\(w,u\.side,x,4\)/.test(rts),'missile targets');
 /* 2026-12-04 pattern changed (M-9 on the map, physics review: the warhead now also hands over where its path met the hull, strikeAt): was
    `..., m.aimRange)` */
 assert.ok(/C\.combatBlastAdd\(inc\.get\(t\.id\), amt\.blastRounds, amt\.blastTT, m\.from, typeof m\.aim === 'string' \? m\.aim : null, m\.aimRange, strikeAt\)/.test(rts),'the warhead keeps its aim');
});

test('G-1 a strategic map ship\'s aim settles while it holds fire and is thrown off by its volleys (it never moved from the start)',()=>{
 const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[{key:'a',name:'A',p:copy(P),info:copy(INFO)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'a',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const [U,pos] of [[u,[0,0,0]],[e,[3000,0,0]]]){const G=[...w.groups.values()].find(q=>q.units.includes(U.id));G.sys=home;G.transit=null;G.inbound=null;G.order={type:'hold'};Object.assign(U,{sys:home,pos,velocity:[0,0,0],warp:null,jump:null});}
 u.order={...u.order,type:'hold',fire:false};e.order={...e.order,fire:false};const seen=[];
 for(let i=0;i<8;i++){R.tick(w,.25);seen.push(u.aim);}
 assert.ok(seen.every(Number.isFinite),'kept: '+seen);assert.ok(seen[7]>C.AIM_MODEL.start&&seen[7]>seen[0],'settles while the guns hold: '+seen);
 u.order={...u.order,type:'attack',target:e.id,fire:true};const before=u.aim;let low=before;for(let i=0;i<40;i++){R.tick(w,.25);low=Math.min(low,u.aim);}
 assert.ok(low<before,'a volley throws it off: '+before+' → '+low);
});

test('M-7 the flown ship\'s missiles on the strategic map fly in the system\'s flight and keep their aim (they never left it)',()=>{
 const A=copy(vm.runInContext('YardFleetData.designs.arquitens',cx));
 const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[{key:'a',name:'A',p:A.p,info:A.info},{key:'b',name:'B',p:copy(P),info:copy(INFO)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'b',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const [U,pos] of [[u,[0,0,0]],[e,[5000,0,0]]]){const G=[...w.groups.values()].find(q=>q.units.includes(U.id));G.sys=home;G.transit=null;G.inbound=null;G.order={type:'hold'};Object.assign(U,{sys:home,pos,velocity:[0,0,0],warp:null,jump:null});}
 e.order={...e.order,fire:false};u.order={...u.order,fire:false};for(let i=0;i<4;i++)R.tick(w,.25);/* its plant comes up as the map steps it; the flown ship's own power step (the trial's, allocateShipPower) keeps it after */u.manual=true;
 assert.equal(R.pilotMissileFire(w,u,{...e,pos:[5e7,0,0]},.25).reason,'range','out of reach');
 u.warp={to:1};assert.equal(R.pilotMissileFire(w,u,e,.25).reason,'none','in hyperspace (regression review 2026-12-04)');u.warp=null;
 let rounds=[];for(let i=0;i<400&&!rounds.length;i++){rounds=R.pilotMissileFire(w,u,e,.25,{aim:'bridge'}).rounds;R.tick(w,.25);}
 assert.ok(rounds.length>0,'a launch');for(const m of rounds){assert.equal(m.from,u.id);assert.equal(m.target,e.id);assert.equal(m.aim,'bridge');assert.ok(Math.abs(m.aimRange-5000)<1,'the aim\'s range: '+m.aimRange);}
 assert.ok(rounds.every(m=>w.missiles.includes(m))||rounds.some(m=>m.hit>0),'in the system\'s flight');
 for(let i=0;i<400&&rounds.some(m=>w.missiles.includes(m));i++)R.tick(w,.25);
 assert.ok(rounds.every(m=>!w.missiles.includes(m)),'each ends (hit, intercepted or spent)');assert.ok(rounds.every(m=>m.traveled>0||m.hit>0),'each flew');
 assert.ok(rounds.some(m=>m.hit>0)||rounds.every(m=>m.n===0),'met: '+JSON.stringify(rounds.map(m=>({hit:m.hit,n:m.n,life:m.life}))));
});

// regression review 2026-12-04: a launch the crew made short (fleetCrewEff, never under 0.4, on launchers other than the concussion and ship
// missile ones: torpedoes, heavy missiles) is a share of a round, as in the fleet battle; the map's flight dropped every round under half at
// once, so a ship short of crew spent its magazine and nothing flew. (The fleet's examples carry ship missile launchers only, so the share is
// made here as launchRound makes it: packet.n × fleetCrewEff.)
test('M-2 a round the crew made short flies as its share; what interception leaves under half is gone',()=>{
 const A=copy(vm.runInContext('YardFleetData.designs.arquitens',cx));
 const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[{key:'a',name:'A',p:A.p,info:A.info},{key:'b',name:'B',p:copy(P),info:copy(INFO)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'b',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const [U,pos] of [[u,[0,0,0]],[e,[5000,0,0]]]){const G=[...w.groups.values()].find(q=>q.units.includes(U.id));G.sys=home;G.transit=null;G.inbound=null;G.order={type:'hold'};Object.assign(U,{sys:home,pos,velocity:[0,0,0],warp:null,jump:null});}
 e.order={...e.order,fire:false};u.order={...u.order,fire:false};for(let i=0;i<4;i++)R.tick(w,.25);u.manual=true;
 let rounds=[];for(let i=0;i<400&&!rounds.length;i++){rounds=R.pilotMissileFire(w,u,e,.25).rounds;if(!rounds.length)R.tick(w,.25);}
 assert.ok(rounds.length>=2,'a launch');const [short,hit]=rounds;short.n=.4;/* a crew factor of 0.4 on one round */hit.n=.4;hit.downed=.6;/* interception took 0.6 of it */
 R.tick(w,.25);assert.ok(w.missiles.includes(short)&&short.n===.4&&short.traveled>0,'the short launch flies: '+JSON.stringify({n:short.n,tr:short.traveled}));
 assert.ok(!w.missiles.includes(hit)||hit.n===0,'the remainder of an interception under half a round is gone');
});
