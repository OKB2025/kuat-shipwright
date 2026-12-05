const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx);
function profile(native=true){
 const launcher={k:'launcher',fit:2,port:'f2',domain:'main',name:'Launcher',size:1,share:1,at:.5,powerConnected:true,stock:native?6:60,...(native?{missileKind:'cmsl',salvo:1,cycle:1.2,tt:25,launchPowerW:1e15,muzzle:[10,2,3],launchDir:[Math.SQRT1_2,Math.SQRT1_2,0]}:{ion:1})};
 return {name:'Clearance fixture',hp:1e6,D:0,shieldBuffer:0,reserve:0,wCap:0,crewNeed:1,crewMax:1,len:100,width:20,height:10,maxSpeed:0,turnRate:0,accel:0,acc:1,aa:0,gunArcs:[0,0,0,0,0,0],ionArcs:[0,0,0,0,0,0],gunBands:{long:[0,0,0,0,0,0],mid:[0,0,0,0,0,0],close:[0,0,0,0,0,0]},msl:native?25*20/1.2:0,imsl:native?0:80,modules:[{k:'reactor',part:1,port:'p1',domain:'main',size:1,share:1,at:.5},launcher],grid:{P:1e18,Pgen:1e18,Paux:0,fixed:native?1e15:0,cooling:0,De:0,Ds:0,Dw:0,...(native?{fixedLoads:[{id:'f2',port:'f2',domain:'main',weight:1e15}]}:{})}};
}
function battle(native=true){
 const p=profile(native),targetProfile=profile();targetProfile.msl=0;targetProfile.imsl=0;targetProfile.modules=targetProfile.modules.slice(0,1);targetProfile.grid.fixed=0;targetProfile.grid.fixedLoads=[];
 const design=(key,p)=>({key,p,info:{mass:1000,hyper:null,capital:false,sensor:0}}),a=design('clearance-a',p),b=design('clearance-b',targetProfile),w=R.createWorld({mode:'test',sensors:false,convoyMode:false,designs:[a,b],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:a.key}],[{design:b.key}]]});
 const u=[...w.units.values()].find(q=>q.side===0),t=[...w.units.values()].find(q=>q.side===1);t.sys=u.sys;w.groups.get(t.group).sys=u.sys;
 u.pos=[0,1000,0];u.yaw=0;t.pos=[-200,1000,0];u.order={...u.order,type:'attack',target:t.id};t.order={...t.order,type:'hold',fire:false};return {w,u,t};
}

test('a nearby rear target cannot be hit while a native missile is still clearing a forward-pointing tube',()=>{
 const {w,u,t}=battle(),hp=t.hp,integrity=C.fleetIntegrity(t);
 R.battleTick(w,u.sys,.1);u.order.fire=false;
 let missile=w.missiles.find(m=>m.from===u.id);assert.ok(missile,'the round must remain in flight instead of hitting a target behind the tube');const launched=missile;
 assert.equal(u.ammo[1],5,'exactly one physical round leaves the magazine');assert.equal(missile.n,1);assert.ok(missile.launchClearance>0);
 const axis=C.norm(missile.vel);axis.forEach((v,i)=>assert.ok(Math.abs(v-[Math.SQRT1_2,Math.SQRT1_2,0][i])<1e-10,'velocity follows the physical launch axis'));
 assert.ok(missile.pos[0]>missile.launchOrigin[0]&&missile.pos[1]>missile.launchOrigin[1]);
 for(let i=0;i<2;i++){assert.equal(t.hp,hp);assert.equal(C.fleetIntegrity(t),integrity);assert.equal(u.dmgDone,0);assert.equal(missile.hit,undefined);R.battleTick(w,u.sys,.1);missile=w.missiles.find(m=>m.from===u.id);assert.ok(missile);assert.ok(missile.launchClearance>0);}
 assert.equal(t.hp,hp);assert.equal(C.fleetIntegrity(t),integrity);assert.equal(u.dmgDone,0);
 let cleared=false,back=false,lastX=C.norm(missile.vel)[0],clearMet=false;for(let i=0;i<40&&!u.dmgDone;i++){const was=missile.pos.slice();R.battleTick(w,u.sys,.1);missile=w.missiles.find(m=>m.from===u.id)||launched;if(!u.dmgDone&&w.missiles.includes(missile)&&!(missile.launchClearance>0)&&C.roundMeetsHull(t,was,missile.pos)!=null)clearMet=true;const x=C.norm(missile.vel)[0];if(!(missile.launchClearance>0)){cleared=true;if(x<lastX-1e-6)back=true;}lastX=x;}
 assert.ok(cleared,'the physical exit phase ends before homing');assert.ok(back,'the cleared missile turns back toward its rear target');/* 2026-11-27 expectation changed (docs/missile-design-spec-2026-11-27.md, stage 2): was that its velocity points back (vel[0] < 0) in every step after clearing. A designed round turns at its lateral acceleration (450 m/s² for the missile preset), so it comes round over several steps; the target, 250 m behind, is within its 300 m burst reach before it has turned past 90°. Now: after clearing it turns toward the target (its heading's x falls) *//* 2026-12-04 expectation changed (user「古い判定、誤った判定を全て作り直して」; Core roundMeetsHull): was that the cleared round reaches the target (u.dmgDone > 0) within 4 s, by the 300 m burst reach above. A round now strikes a ship only where its path meets the hull: this one comes round 129 m over the 10 m tall target and goes on circling it (0.6 rad/s at 809 m/s), a miss. Now: it strikes only on a path that meets the hull */assert.equal(clearMet,false,'a cleared path that met the hull was not counted as a strike');
 /* regression review 2026-12-04: the miss stated, not only the bookkeeping. It circled 110–130 m from the target until its 10 km were spent (a pursuit with a 1.5 km turn radius, v²/a, never closes on a target inside its circle: docs/judgment-audit-2026-12-04.md M-11). 2026-12-04 M-11 fixed (Core roundExtendDir): its motor spent, it flies on and comes back, striking at about 13.1 s, its range nearly spent (tests/missile-extend-return.cjs); within these 4 s it is still on its way, so the assertions below are unchanged */assert.equal(u.dmgDone,0,'within 4 s it has not struck');assert.equal(t.hp,hp);assert.ok(w.missiles.includes(missile),'it is still homing');assert.equal(u.ammo[1],5,'homing does not launch or restore extra rounds');
});

/* 2026-12-04 renamed (physics review: the strike is no longer in the launch step; see the expectation note below): was 'legacy ion missiles without a
   clearance flag retain their immediate close-range impact' */
test('legacy ion missiles without a clearance flag are not delayed, and strike when they reach the hull',()=>{
 const {w,u}=battle(false);R.battleTick(w,u.sys,.1);
 /* 2026-11-27 expectation changed (user「ミサイルは基本1発ずつ発射されるように」): the legacy tube releases one round a launch, 20/8 s apart (was its eight-round salvo, ammo 52) */assert.equal(u.ammo[1],59,'the legacy tube releases one round');
 /* 2026-12-04 expectation changed (user「古い判定、誤った判定を全て作り直して」; Core roundMeetsHull): was a strike in the launch step (u.dmgDone > 0 after 0.1 s) by the 300 m reach, the target 200 m off. A round now strikes where its path meets the hull (the target's stern 150 m off): about 0.5 s. What the test keeps: no clearance phase holds an old guided round back */
 assert.ok(w.missiles.filter(m=>m.from===u.id).every(m=>!(m.launchClearance>0)),'undefined clearance cannot delay old guided missiles');for(let i=0;i<10&&!u.dmgDone;i++){R.battleTick(w,u.sys,.1);assert.ok(w.missiles.filter(m=>m.from===u.id).every(m=>!(m.launchClearance>0)));}
 assert.ok(u.dmgDone>0,'it strikes as soon as it reaches the hull');assert.equal(w.missiles.filter(m=>m.from===u.id).length,0);
});
