const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',context),copy=x=>JSON.parse(JSON.stringify(x)),profiles=new Map();
const near=(a,b,label)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=Math.max(1,Math.abs(b))*1e-9,`${label}: ${a} != ${b}`);
function profile(kind){
 if(!profiles.has(kind)){
  const ship=C.newShip({L:500,W:300,H:160,plan:'rect',sec:'rect'},'Automatic defence control');
  ship.parts=[{id:1,k:'gen',d:100,c:[250,80,0]},{id:3,k:'fuel',d:40,c:[100,80,0]},{id:4,k:'pump',d:21,c:[250,80,-75]}/* 2026-12-05 parts consolidation decision 11: point defence is a gun and runs on laser gas (docs/parts-consolidation-2026-12-05.md) */];ship.fits=[{id:2,k:kind,p:[250,160,0],a:2,ped:0,base:0,low:0,float:false}];ship.nextId=6;/* 2026-12-08 #82 (user「レーザーガスを貯蔵区画に統合」): the laser-gas device is retired; the same 64000 m³ of gas is held by a storage zone */require('./helpers/store-gas.cjs').loadGas(C,ship,64000);
  profiles.set(kind,C.fleetProfile(C.computeStats(ship),ship.name,ship));
 }
 return copy(profiles.get(kind));
}
function battle(kind='pd'){
 const p=profile(kind),w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:copy(p),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]}),[u,e]=[...w.units.values()],sys=u.sys;
 for(const g of w.groups.values()){g.sys=sys;g.inbound=null;g.order={type:'hold'};}
 for(const x of [u,e])Object.assign(x,{sys,pos:x===u?[0,0,0]:[5000,0,0],yaw:x===u?0:Math.PI,velocity:[0,0,0],warp:null,jump:null,order:{type:'hold',fire:true,power:'balanced',aim:'auto',volley:'stream'}});
 e.manual=true;return {w,u,e,sys};
}
function incoming(f,pos=[4500,0,0]){const m={id:'incoming',sys:f.sys,side:1,from:f.e.id,target:f.u.id,n:8,pos,vel:[-220,0,0],s:220,life:45};f.w.missiles.push(m);return m;}

// 2026-12-07 expectation changed (Q-3, user 2026-12-05「A」after「点防御は自動迎撃のみで」2026-11-30; docs/judgment-audit-2026-12-04.md): a point-defence or dual-purpose gun never fires at a ship or a craft unit; with automatic interception OFF it is idle. Was: OFF, it stayed an aimed weapon and fired at the ship target.
test('OFF stops actual missile interception for both installed PD families and the gun fires nothing at the ship either (Q-3)',()=>{
 for(const kind of ['pd','monCalPD']){
  // 2026-11-24 gun rules: a laser reaches its own range. The ball PD's 133 kt bolt is gone at about 1.7 km, so for a gun that does not
  // reach the 5 km the ship target stood at, the target stands inside the gun's range; the missile stays where it was.
  const reach=C.FITS[kind].gunRule.rangeM,f=battle(kind),m=incoming(f);assert.equal(C.FITS[kind].gunRule.kind,'turbolaser'/* 2026-12-17 R24 turret swap (user「1MTの軽ターボレーザーという扱いにして」「撃ち方は通常の砲の式の通り」): old 'laser', now 'turbolaser' because pd (1 MT) and monCalPD (182 kt) are light turbolasers fired by the normal gun rule */);if(reach<=5000)f.e.pos=[reach*.6,0,0];assert.equal(C.setAutomaticPointDefense(f.u,false),true);R.tick(f.w,.25);
  near(m.n,8,kind+' incoming rounds');assert.equal(f.u.dualDefense,false);assert.equal(f.u.aaLeft,undefined,'OFF does not consume an interception channel');
  /* 2026-11-26 expectation changed (user「命中する砲弾のみを1発1発シミュレーションする」, C.fleetRounds): fire is whole rounds, so one step may fire none yet (the part of a round is carried in u.roundAcc) or land none (they missed). The gun firing at the target is read as: rounds fired or landed in this step, or fire carried toward the next round. Was: lastShot.gun > 0 (rate x chance landed every step). */assert.equal((u=>(u.lastShot?.gun||0)+(u.lastShot?.fired||0)+(u.roundAcc?.gun||0)+(u.roundAcc?.ion||0))(f.u),0,kind+' is idle (Q-3)');
 }
});
test('reenabling automatic interception uses the existing unit and resumes actual defence on the next step',()=>{
 const f=battle(),m=incoming(f,[1000,0,0])/* 2026-11-27 expectation changed (user「点防御は点防御で近い目標を勝手に処理する(枠に関係ない)ので撃ち漏らしはその担当になる」): the round comes in at 1 km, within close range, where point defence takes it on its own without a channel (was 4.5 km, taken with the close-in channel; the check that a channel was used is now that none was) */;C.setAutomaticPointDefense(f.u,false);f.u.order.fire=false;R.tick(f.w,.25);near(m.n,8,'disabled interception');
 C.setAutomaticPointDefense(f.u,true);R.tick(f.w,.25);assert.ok(m.n<8&&m.downed>0);assert.ok(m.n+m.downed>7.5&&m.n+m.downed<=8+1e-9,'every round is left or downed')/* 2026-12-30 (docs/point-defence-rate-2026-12-30.md) at the guns' own pace a step may leave a part of a round, and what interception leaves under half a round is gone (missileTick); was: exactly 8, all of them downed at once *//* 2026-12-17 R24 turret swap (user「威力を下げなくていい、1MTの軽ターボレーザーという扱いにして」「撃ち方は通常の砲の式の通り、それで持って自動戦闘を行う」): old 0 < m.n < 8 (the 800 kt laser downed 0.40 of 8 rounds in the step), now m.n may reach 0 because the 1 MT light turbolaser at the normal gun rate downs all 8 rounds at 1 km in one step; the check is that defence resumed (rounds downed) on the next step */;assert.equal(f.u.dualDefense,true);assert.ok(!(f.u.aaLeft<Math.max(1,f.u.p.aaCh)),'close in, no channel is taken')/* 2026-11-24 expectation changed: a ship without sensor domes has 0 tracking channels and keeps the one close-in channel (user「対空交戦枠もセンサー外容積で」) */;
});
test('an OFF incoming threat adds no shot, capacitor debit, generation or weapon heat over the same idle ship',()=>{
 const plain=battle(),threatened=battle();for(const f of [plain,threatened]){C.setAutomaticPointDefense(f.u,false);f.u.order.fire=false;}incoming(threatened);
 R.tick(plain.w,.25);R.tick(threatened.w,.25);
 assert.equal(threatened.u.lastShot,null);assert.equal(threatened.u.surfaceLastFire?.spent||0,0);
 near(threatened.u.energy,plain.u.energy,'stored weapon energy');near(threatened.u.pw.wpn,plain.u.pw.wpn,'ordinary idle charging');
 near(threatened.u.ht.actualGeneratedElectricalJ,plain.u.ht.actualGeneratedElectricalJ,'actual generation');near(threatened.u.ht.operatingHeatJ,plain.u.ht.operatingHeatJ,'actual operating heat');
 near(threatened.u.ht.e.weapon||0,plain.u.ht.e.weapon||0,'pending weapon heat');
});
// 2026-12-07 expectation changed (Q-3, user 2026-12-05「A」after「点防御は自動迎撃のみで」2026-11-30; docs/judgment-audit-2026-12-04.md): a point-defence or dual-purpose gun never fires at a ship or a craft unit; with automatic interception OFF it is idle. Was: OFF, an attack order on a small craft
// fired the point-defence gun at it and spent charge and heat. The case now checks the order is taken and the gun stays idle and spends nothing.
test('OFF point defence stays idle under an attack order on a small craft (Q-3)',()=>{
 const f=battle();C.setAutomaticPointDefense(f.u,false);Object.assign(f.e.p,{len:10,width:7,height:6,craft:true});f.e.pos=[1000,0,0];
 assert.equal(R.orderUnit(f.w,f.u.id,{type:'attack',target:f.e.id}),true);const before=f.u.energy;R.tick(f.w,.25);
 assert.equal(f.u.order.type,'attack');assert.equal(f.u.firingAt,null,'no gun takes the craft (Q-3); was f.e.id');/* 2026-11-26 expectation changed (user「命中する砲弾のみを1発1発シミュレーションする」, C.fleetRounds): fire is whole rounds, so one step may fire none yet (the part of a round is carried in u.roundAcc) or land none (they missed). The gun firing at the target is read as: rounds fired or landed in this step, or fire carried toward the next round. Was: lastShot.gun > 0 (rate x chance landed every step). */assert.equal((u=>(u.lastShot?.gun||0)+(u.lastShot?.fired||0)+(u.roundAcc?.gun||0)+(u.roundAcc?.ion||0))(f.u),0,'idle (Q-3)');assert.equal(f.u.dualDefense,false);
 assert.equal(f.u.surfaceLastFire?.spent||0,0,'no charge spent on the craft (Q-3)');assert.ok(f.u.ht.reactorHeatJ>0,'real reactor generation remains accounted');
});
test('raw restored OFF orders: stale diversion is ignored and the point-defence gun adds no aimed fire in surface or aggregate queries (Q-3)',()=>{
 for(const surface of [true,false]){
  const p=profile('pd');if(!surface)delete p.surface;const u=C.fleetUnit('restored','restored',p,0),t={pos:[1000,0,0],p:{len:100,width:50,height:20},yaw:0};
  u.order.autoPointDefense=false;u.dualDefense=true;u.dualDivert=copy(p.dualPurpose);u.dualWeights=p.dualPurpose?.tiers?.map(()=>1);/* 2026-12-07 expectation changed (Q-3, user 2026-12-05「A」; docs/judgment-audit-2026-12-04.md): with automatic interception OFF a point-defence gun is idle, so stale diversion state cannot matter and it adds nothing to aimed fire. Was: fleetFire(...).gun > 0 (the gun returned to aimed fire). */assert.equal(C.fleetFire(u,t,1000).gun,0,surface?'surface mount':'aggregate battery');
  near(R.pdToward(u,t.pos,true),0,'active automatic AA');assert.ok(R.pdToward(u,t.pos)>0,'the fitting retains its intrinsic tracking capability');
 }
});
test('the toggle never turns ordinary tracking cannons into automatic point defence',()=>{
 for(const enabled of [false,true]){
  const f=battle('triple40'),m=incoming(f);C.setAutomaticPointDefense(f.u,enabled);R.tick(f.w,.25);near(m.n,8,'ordinary gun interception');assert.equal(f.u.dualDefense,false);/* 2026-11-26 expectation changed (user「命中する砲弾のみを1発1発シミュレーションする」, C.fleetRounds): fire is whole rounds, so one step may fire none yet (the part of a round is carried in u.roundAcc) or land none (they missed). The gun firing at the target is read as: rounds fired or landed in this step, or fire carried toward the next round. Was: lastShot.gun > 0 (rate x chance landed every step). */assert.ok((u=>(u.lastShot?.gun||0)+(u.lastShot?.fired||0)+(u.roundAcc?.gun||0)+(u.roundAcc?.ion||0))(f.u)>0);
 }
});
