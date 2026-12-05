// 2026-12-04 M-11 (docs/judgment-audit-2026-12-04.md; user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」): a round turns at most so fast,
// so on a circle of radius speed ÷ turn rate. Chasing a target inside that circle it circled the target until its range was spent
// (tests/missile-launcher-clearance.cjs: 200 m behind its launcher, at 110–130 m, never struck). Core roundExtendDir: once its motor no
// longer speeds it up, where its circle passes clear of the target it flies straight on, then turns back to it; while it speeds up, or
// where its circle meets the target, it chases as before. Both flight paths use it, for designed rounds at ships: the fleet battle
// (fleetMissilesFly: the fleet screen and the trial) and the strategic map (Rts).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),plain=x=>JSON.parse(JSON.stringify(x));

test('roundExtendDir: on, off, and the chase kept where the circle meets the target or the round still speeds up',()=>{
 // a round at 800 m/s turning at 0.5 rad/s: a 1600 m circle. Its centre on the target's side is 1600 m to its left (+z).
 const round=()=>({s:800,vel:[800,0,0],extendS:800}),chase=[0,0,1],on=(v,msg)=>assert.ok(Array.isArray(v)&&v.length===3&&Math.abs(v[0]-1)<1e-12&&v[1]===0&&v[2]===0,msg+': '+JSON.stringify(v));
 let m=round();on(C.roundExtendDir(m,[0,0,300],chase,.5,50),'300 m to its left, 1300 m from the circle\'s centre: inside and clear of a 50 m reach, it flies on');assert.equal(m.extend,true);
 on(C.roundExtendDir(m,[-900,0,300],chase,.5,50),'1581 m from the centre: past the edge (1550 m: the circle 1600 m less the 50 m reach) but within the margin (160 m): still on');
 assert.equal(C.roundExtendDir(m,[-3500,0,300],chase,.5,50),chase,'well outside its circle: it turns back');assert.equal(m.extend,false);
 m=round();assert.equal(C.roundExtendDir(m,[0,0,300],chase,.5,400),chase,'a 400 m reach: its circle passes 300 m from the centre, within it: the chase stays');assert.ok(!m.extend,'not flying on');
 m=round();m.extendS=700;assert.equal(C.roundExtendDir(m,[0,0,300],chase,.5,50),chase,'speeding up (700 → 800 m/s): the chase stays');
 m=round();assert.equal(C.roundExtendDir(m,[0,0,300],chase,0,50),chase,'no turn left: unchanged');
 m=round();const ahead=[1,0,0];assert.equal(C.roundExtendDir(m,[3000,0,0],ahead,.5,50),ahead,'dead ahead: the chase');
 // a designed round (m.rd, the only kind the games pass since the physics review of 2026-12-04): speeding up is read from its motor's
 // 'accel' propellant, not from its speed, which can fall while it burns (pushing along a body turned far from its velocity)
 const designed=(use,acc)=>({s:800,vel:[800,0,0],extendS:900,rd:{use,acc,lat:400,ctl:1}});
 m=designed('accel',10);assert.equal(C.roundExtendDir(m,[0,0,300],chase,.5,50),chase,'its motor still burns, though slower than last step (900 → 800 m/s): the chase stays');assert.ok(!m.extend);
 m=designed('accel',0);on(C.roundExtendDir(m,[0,0,300],chase,.5,50),'its accelerating propellant spent: it flies on');assert.equal(m.extend,true);
 m=designed('sustain',10);on(C.roundExtendDir(m,[0,0,300],chase,.5,50),'its motor only sustains: it flies on');
 m={...designed('accel',0),extendS:700};on(C.roundExtendDir(m,[0,0,300],chase,.5,50),'burnt out, its speed risen since (700 → 800 m/s): the motor, not the speed, decides: it flies on');
});

// tests/missile-launcher-clearance.cjs's fixture: a 100 m launcher whose tube points up and forward, its target placed by the caller.
function profile(native=true){
 const launcher={k:'launcher',fit:2,port:'f2',domain:'main',name:'Launcher',size:1,share:1,at:.5,powerConnected:true,stock:native?6:60,...(native?{missileKind:'cmsl',salvo:1,cycle:1.2,tt:25,launchPowerW:1e15,muzzle:[10,2,3],launchDir:[Math.SQRT1_2,Math.SQRT1_2,0]}:{ion:1})};
 return {name:'Clearance fixture',hp:1e6,D:0,shieldBuffer:0,reserve:0,wCap:0,crewNeed:1,crewMax:1,len:100,width:20,height:10,maxSpeed:0,turnRate:0,accel:0,acc:1,aa:0,gunArcs:[0,0,0,0,0,0],ionArcs:[0,0,0,0,0,0],gunBands:{long:[0,0,0,0,0,0],mid:[0,0,0,0,0,0],close:[0,0,0,0,0,0]},msl:native?25*20/1.2:0,imsl:native?0:80,modules:[{k:'reactor',part:1,port:'p1',domain:'main',size:1,share:1,at:.5},launcher],grid:{P:1e18,Pgen:1e18,Paux:0,fixed:native?1e15:0,cooling:0,De:0,Ds:0,Dw:0,...(native?{fixedLoads:[{id:'f2',port:'f2',domain:'main',weight:1e15}]}:{})}};
}
function mapShot(targetPos){
 const p=profile(),targetProfile=profile();targetProfile.msl=0;targetProfile.imsl=0;targetProfile.modules=targetProfile.modules.slice(0,1);targetProfile.grid.fixed=0;targetProfile.grid.fixedLoads=[];
 const design=(key,p)=>({key,p,info:{mass:1000,hyper:null,capital:false,sensor:0}}),a=design('clearance-a',p),b=design('clearance-b',targetProfile),w=R.createWorld({mode:'test',sensors:false,convoyMode:false,designs:[a,b],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:a.key}],[{design:b.key}]]});
 const u=[...w.units.values()].find(q=>q.side===0),t=[...w.units.values()].find(q=>q.side===1);t.sys=u.sys;w.groups.get(t.group).sys=u.sys;
 u.pos=[0,1000,0];u.yaw=0;t.pos=targetPos;u.order={...u.order,type:'attack',target:t.id};t.order={...t.order,type:'hold',fire:false};
 R.battleTick(w,u.sys,.1);u.order.fire=false;let m=w.missiles.find(x=>x.from===u.id),time=.1,extended=false;const launched=m;
 while(m&&time<60&&!u.dmgDone){R.battleTick(w,u.sys,.1);time+=.1;m=w.missiles.find(x=>x.from===u.id);if(m?.extend)extended=true;}
 return {struck:u.dmgDone>0,time,extended,traveled:launched.traveled,range:launched.range};
}

test('the strategic map: a round fired at a target 200 m behind flies on, comes back and strikes before its range is spent',()=>{
 const r=mapShot([-200,1000,0]);
 assert.ok(r.extended,'it flew on past the target');assert.ok(r.struck,'and struck it: '+JSON.stringify(r));assert.ok(r.traveled<r.range,'with range to spare: '+JSON.stringify(r));
 // physics review 2026-12-04: the margin is thin (about 13.1 s, near the end of its 10 km; docs/benchmarks/judgments-2026-12-04/README.md M-11):
 // a small change in its flight may turn this strike into a miss, which is then a change to look at, not a fault of this rule alone.
 // before (aa275497): it circled the target at 77–130 m until its 10 km were spent, 13.2 s
});

test('the strategic map: a round that struck by turning while still slow strikes as before',()=>{
 const r=mapShot([-1000,1000,0]);assert.ok(r.struck,JSON.stringify(r));assert.equal(r.extended,false,'it never flew on');assert.ok(Math.abs(r.time-2.4)<.15,'at 2.4 s, as before: '+r.time);
});

test('the fleet battle: a salvo at a ship 800 m abeam of the launcher now arrives',()=>{
 // tests/fleet-missiles-arrive.cjs's duel: an MC75 whose cell launchers fire the air missile (guns removed) and a tough Dreadnaught
 // holding fire. Before (aa275497): none of its 72 rounds struck a Dreadnaught 800 m abeam; they circled it.
 const pa=plain(F.designs.mc75.p);pa.gunArcs=pa.gunArcs.map(()=>0);pa.ionArcs=(pa.ionArcs||[]).map(()=>0);
 pa.modules=[...pa.modules,{k:'sensor',name:'ISD-72x-sized dome (test fixture)',size:31527,trackVol:30340,share:1,at:.5,domain:'main'}];
 const a=C.fleetUnit('a','mc75',pa,0),b=C.fleetUnit('b','dreadnaught',plain(F.designs.dreadnaught.p),1);b.pos=[0,0,800];b.yaw=Math.PI;for(const x of b.sec){x.max*=1e6;x.s=x.max;}
 a.order={...a.order,type:'hold',target:'b',fire:true};b.order={...b.order,type:'hold',fire:false,autoPointDefense:false};
 const B=C.fleetBattle([a,b],true);B.seed=7;const rounds=a.ammo.reduce((n,v)=>n+(v||0),0);
 for(let t=0;t<60;t+=.25)C.fleetTick(B,.25,{});
 assert.equal(B.missiles.length,0);assert.equal(B.missileLog?.hit,rounds,'every round arrived: '+JSON.stringify(B.missileLog));
});
