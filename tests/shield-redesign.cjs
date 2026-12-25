// Shield redesign (docs/shield-redesign-spec-2026-11-29.md, 2026-11-29): ten seconds of the plant's output, only the dissipation in battle,
// the refill (dropped, filled with what the engines leave, its heat by the generator's size), the main field's bearing (4 cos θ, 30°/s),
// the ISD's local fields under its ISD-72x domes, and no small-field debit curve.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),F=vm.runInContext('YardFleetData',cx).designs,copy=x=>JSON.parse(JSON.stringify(x)),near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(a),Math.abs(b)),`${a} != ${b}`);
const unit=(key,team=0)=>C.fleetUnit(key+team,key,copy(F[key].p),team);

test('the field holds ten seconds of the plant\'s output, whatever its generators\' size',()=>{
 for(const key of ['imperial','venator','cr90','acclamator','mc75']){const p=F[key].p;near(p.shieldBuffer*C.TT,C.SHIELD_FIELD.capacityS*p.grid.P,1e-6);const u=unit(key);near(u.shieldMax,p.shieldBuffer,1e-12);}
 for(const k of [1e-8,1e-3,1,1e3])assert.equal(C.shieldDebitK(k),C.SHIELD_MODEL.debit,'one debit for every field');
});

test('in battle the field regains only its dissipation, whatever power reaches it',()=>{
 const u=unit('imperial');u.shield=u.shieldMax*.5;u.pw={...(u.pw||{}),sh:1e30};const before=u.shield;C.shieldRechargeStep(u,C.fleetSystems(u),1,{});
 near(u.shield-before,u.shieldMax*C.SHIELD_FIELD.dissipationPerJ*1,1e-6);assert.ok(u.shield-before<1e-15*u.shieldMax,'2,390 W on 1e26 J is nothing');
 near(u.shieldMax*C.TT*C.SHIELD_FIELD.dissipationPerJ,2390,1e-2);
});

test('a refill drops the field, fills it with the power it is given, and puts the generator\'s share of it into the heat',()=>{
 const u=unit('imperial'),s=C.fleetSystems(u),h0=C.heatOf(u).qJ;u.shield=u.shieldMax*.4;assert.equal(C.shieldRefillStart(u,null),true);assert.equal(u.shield,0);
 let t=0;const ctx={sunk:()=>{},ev:()=>{},time:0,rand:Math.random};while(u.shieldRefill&&t<60&&!u.dead){C.allocateShipPower(u,s,{throttle:0},.25)/* the refill takes what the hotel load and the cooling leave */;C.heatTick(ctx,u,.25)/* the cooling runs every battle step (combatResolve) */;C.shieldRechargeStep(u,s,.25,{ctx});t+=.25;}
 assert.equal(u.shieldRefill,null);near(u.shield,u.shieldMax,1e-12);assert.ok(t>=C.SHIELD_FIELD.capacityS&&t<=C.SHIELD_FIELD.capacityS*1.1,`a standing ship: ten seconds and a little (${t})`);
 const share=C.shieldRefillHeatShare(F.imperial.p);near(share,C.SHIELD_FIELD.refillHeatK,.02/* the ISD's generator is the reference */);assert.equal(u.dead,false);
 // the allocator gives the refill what the engines leave, before the weapons
 assert.deepEqual([...C.SHIELD_REFILL_POWER_POLICY.order],['fixed','cooling','engines','shields','weapons']);
 const w=unit('imperial');C.shieldRefillStart(w,null);w.shieldRefill.J=0;const want=C.shipCombatPowerDemand(w,{shields:0,weapons:0},.25);near(want.shields,w.shieldMax*C.TT/.25,1e-9);
 const x=unit('imperial');assert.equal(C.shipCombatPowerDemand(x,{shields:1e30,weapons:0},.25).shields,0,'a field not being refilled asks for nothing');
});

test('a generator too small for its field destroys the ship when a refill fills the heat store',()=>{
 const share=C.shieldRefillHeatShare(F.acclamator.p);assert.ok(share>5*C.SHIELD_FIELD.refillHeatK,`the Acclamator's generator is a seventh of the reference (${share})`);
 const u=unit('acclamator'),s=C.fleetSystems(u),events=[];const ctx={sunk:(x,why)=>events.push(why),ev:()=>{}};C.shieldRefillStart(u,ctx);
 ctx.time=0;ctx.rand=Math.random;for(let i=0;i<80&&!u.dead&&u.shieldRefill;i++){C.allocateShipPower(u,s,{throttle:0},.25);C.heatTick(ctx,u,.25);C.shieldRechargeStep(u,s,.25,{ctx});}assert.equal(u.dead,true);assert.equal(u.fate,'shield');assert.deepEqual(events,['シールド発生器過熱爆発']);
 assert.equal(C.shieldRefillSafe(unit('acclamator')),false,'the automatic rule will not start it');assert.equal(C.shieldRefillSafe(unit('imperial')),true,'an ISD may refill');
});

test('the automatic refill: a quiet ship under 90 %, a craft under 50 % that nobody locks; an order starts one, hold stops the automatic one',()=>{
 const u=unit('imperial');u.shield=u.shieldMax*.8;u.shieldQuietS=10;assert.equal(C.shieldRefillWanted(u,100),false,'under fire not long ago');u.shieldQuietS=31;assert.equal(C.shieldRefillWanted(u,100),true);
 u.firingAt='x';assert.equal(C.shieldRefillWanted(u,100),false,'not while firing');u.firingAt=null;u.order={...u.order,shield:'hold'};assert.equal(C.shieldRefillWanted(u,100),false);/* 2026-12-22 #185 (expectation changed; user「シールド収納、展開ボタンがあるので再展開ボタンは要らない」): the order to refill is gone; an old save's 'refill' reads as 自動 */u.order={...u.order,shield:'refill'};u.shieldQuietS=0;u.shield=u.shieldMax;assert.equal(C.shieldRefillWanted(u,100),false,'a full field is not refilled');
 assert.deepEqual([...C.SHIELD_FIELD.modes],['auto','hold']);/* 2026-12-22 #185 (expectation changed; user「シールド収納、展開ボタンがあるので再展開ボタンは要らない」) */
});

test('the main field is 4 cos θ towards its bearing and nothing behind; it turns 30° a second towards what the ship tracks',()=>{
 const u={pos:[0,0,0],shieldFace:[1,0,0]};near(C.shieldFaceK(u,[100,0,0]),4);near(C.shieldFaceK(u,[100,100,0]),4*Math.SQRT1_2);assert.equal(C.shieldFaceK(u,[0,100,0]),0);assert.equal(C.shieldFaceK(u,[-100,0,0]),0);assert.equal(C.shieldFaceK({pos:[0,0,0]},[1,0,0]),null);
 // strength: a field at 30 % faced head-on stands at full strength (4 × 0.3, at most 1); behind it lets everything through
 const E=1e24,S=.3*1e26,cap=1e26,front=C.shieldPacketEnergyJ(E,0,S,Number.MAX_VALUE,cap,Infinity,4),back=C.shieldPacketEnergyJ(E,0,S,Number.MAX_VALUE,cap,Infinity,0),old=C.shieldPacketEnergyJ(E,0,S,Number.MAX_VALUE,cap,Infinity,null);
 const ionBack=C.shieldPacketEnergyJ(E,E,S,Number.MAX_VALUE,cap,Infinity,0);near(ionBack.blockedIonJ,0);near(ionBack.shieldAfterJ,S);near(ionBack.ionLeakJ,E)/* ion from behind passes too (physics review) */;near(front.shieldStrength,1);near(front.deflectedJ,E*C.SHIELD_MODEL.deflectMax);near(back.beamLeakJ,E);near(back.shieldAfterJ,S);near(old.shieldStrength,.3);
 const a={id:'a',pos:[0,0,0],yaw:0,order:{target:'t'}},t={id:'t',pos:[0,0,1000]},b={units:[a,t],missiles:[]};C.shieldFaceStep(b,a,1);near(Math.acos(a.shieldFace[0]),Math.PI/6,1e-6);for(let i=0;i<3;i++)C.shieldFaceStep(b,a,1);near(a.shieldFace[2],1,1e-9);
 // a craft faces the missile coming for it first
 const c={id:'c',pos:[0,0,0],yaw:0,order:{target:'t'},p:{cls:{craft:true}}},m={target:'c',pos:[0,1000,0]},b2={units:[c,t],missiles:[m],time:5};c.shieldFace=[0,1,0];C.shieldFaceStep(b2,c,.1);near(c.shieldFace[1],1,1e-9);
});

test('fire is met bin by bin: what comes from behind passes the field untouched',()=>{
 const u=unit('imperial'),inc=C.combatIncoming();u.pos=[0,0,0];u.shieldFace=[1,0,0];const ahead=[9000,0,0],behind=[-9000,0,0];
 C.combatAdd(inc,u,behind,{sf:10,hull:10},null,'b');const before=u.shield,rec=C.combatShieldReceive(null,u,inc);near(rec.beamLeak,10,1e-9);near(u.shield,before,1e-12);near(rec.leakByKey['0'],1);
 const inc2=C.combatIncoming();C.combatAdd(inc2,u,ahead,{sf:10,hull:10},null,'a');assert.equal(Object.keys(inc2.shieldBins).length,1);assert.equal(Object.values(inc2.shieldBins)[0].k,4);
 const merged=C.combatIncoming();C.combatMerge(merged,u,inc);C.combatMerge(merged,u,inc2);assert.deepEqual(Object.keys(merged.shieldBins).sort(),['0','4'],'merging keeps the bins');const r2=C.combatShieldReceive(null,u,merged);near(r2.beamLeak,10+r2.leakByKey['4']*10,1e-9);assert.ok(r2.leakByKey['4']<1e-9,'what is faced is held');
});

/* 2026-12-25 #209 (user「作例はこれを使って」, KUAT_Fleet_R69.zip; expectation changed): the delivered Imperials' generators are 14.715 m, not 15: the field reaches ten times that, 147.15 m (was 150), and holds 30 TT × (14.715/15)³ = 28.32 TT (was 30) */
const ISD_FIELD={radiusM:147.15,TT:30*(14.715/15)**3};
test('the ISD carries a local field under each ISD-72x dome: 147 m, 28 TT, lost with its dome, passed only by what gets inside',()=>{
 const p=F.imperial.p;assert.equal(p.localFields?.length,2,'two local fields');for(const f of p.localFields){near(f.radiusM,ISD_FIELD.radiusM,1e-6);near(f.capacityTT,ISD_FIELD.TT,1e-6);assert.ok(Number.isInteger(f.sensorPart));}
 const u=unit('imperial');C.localFieldState(u).forEach((_,i)=>near(u.localFieldTT[i],ISD_FIELD.TT,1e-6));assert.equal(u.localFieldTT.length,2);
 const f=p.localFields[1],laser=C.localFieldReceive(u,f.center,1.5e-7,null);assert.equal(laser.left,0,'a craft laser does not get through');
 const far=C.localFieldReceive(u,[f.center[0]+400,f.center[1],f.center[2]],10,null);assert.equal(far.left,10,'outside the sphere');
 let volleys=0;while(u.localFieldTT[1]>0&&volleys<20){C.localFieldReceive(u,f.center,175,null);volleys++;}assert.ok(volleys>=3&&volleys<=5,`three or four 175 TT volleys break it (${volleys})`);
 const dome=u.p.modules.findIndex(m=>m.part===p.localFields[0].sensorPart);assert.ok(dome>=0);u.mods[dome]=0;C.localFieldState(u);assert.equal(u.localFieldTT[0],0,'the dome destroyed takes its local field');
});

test('the strategic map takes the shield order for a ship and a task group',()=>{
 const p={...copy(F.cr90.p)},w=R.createWorld({region:'kuat',seed:17,sensors:false,designs:[{key:'test',name:'t',p,info:{mass:1000,capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'test',air:[],ground:[],troops:0},{design:'test',air:[],ground:[],troops:0}],[{design:'test',air:[],ground:[],troops:0}]]});
 const own=[...w.units.values()].filter(u=>u.side===0),g=w.groups.get(own[0].group);assert.equal(R.orderUnit(w,own[0].id,{shield:'hold'}),true);assert.equal(own[0].order.shield,'hold');assert.equal(R.orderUnit(w,own[0].id,{shield:'now'}),false);
 assert.equal(R.orderGroup(w,g.id,{shield:'refill'}),false);/* 2026-12-22 #185 (expectation changed; user「シールド収納、展開ボタンがあるので再展開ボタンは要らない」): no such order */assert.equal(R.orderGroup(w,g.id,{shield:'hold'}),true);assert.ok(own.every(u=>u.order.shield==='hold'));
});

test('a copy of a unit keeps its own refill, bearing and local fields; a refill never starts automatically into the step\'s fire; hold stops one part-way',()=>{
 const u=unit('imperial');u.shieldFace=[0,0,1];C.localFieldState(u);C.shieldRefillStart(u,null);u.shieldRefill.J=1e25;const c=C.combatClone(u);c.shieldRefill.J+=1e25;c.localFieldTT[0]=0;c.shieldFace[2]=-1;
 near(u.shieldRefill.J,1e25);near(u.localFieldTT[0],ISD_FIELD.TT,1e-6);near(u.shieldFace[2],1);
 const v=unit('imperial');v.shield=v.shieldMax*.5;v.shieldQuietS=100;const fire=C.combatIncoming();v.pos=[0,0,0];C.combatAdd(fire,v,[9000,0,0],{sf:1,hull:1},null,'x');const ctx={time:200,rand:()=>.5,ev:()=>{},sunk:()=>{},out:()=>{},hit:()=>{},damage:1};
 C.combatResolve(ctx,v,fire,.25,C.fleetSystems(v));assert.equal(v.shieldRefill,undefined,'not under the first shot');assert.ok(v.shield>0);
 const w=unit('imperial');C.shieldRefillStart(w,null);w.shieldRefill.J=w.shieldMax*C.TT*.3;w.order={...w.order,shield:'hold'};C.shieldRechargeStep(w,C.fleetSystems(w),.25,{});assert.equal(w.shieldRefill,null);near(w.shield,w.shieldMax*.3,1e-9);
});
test('the ISD\'s generators sit inside its bridge under their domes, and a link to a dome no longer on the ship is dropped',()=>{
 const p=F.imperial.p;for(const f of p.localFields)assert.ok(Math.abs(f.center[1]+249.89-419.89)<.05,`centre y ${f.center[1]+249.89}`);/* 2026-12-25 #209 (user「作例はこれを使って」, KUAT_Fleet_R69.zip): the delivered Imperial's stand at 419.89, within the height of its command structure (y 368.6–444.3 m), and the middle of its bounds is 249.89; were 411.72 and 247.30 *//* 2026-12-04 the dome's own generator at half the size: its top 2.6 m under the dome's foot (403.5 before, the 30 m × 33 m one). The bounds' centre is 247.30 (403.5 − 156.2 before, 411.72 − 164.42 after); 247.35 left the check 0.05 from its limit (physics review 2026-12-04) */
 const ship={parts:[{id:1,k:'localField',c:[0,0,0],d:30,length:33,dir:[0,1,0],fieldSensorId:99}]};const F2=C.localFieldsOf(ship,{bounds:[-1,-1,-1,1,1,1]},[]);assert.equal(F2.length,1);assert.equal(F2[0].sensorPart,undefined);near(F2[0].capacityTT,30,1e-9);
});
