const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),c=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),c,{filename:file});
const C=vm.runInContext('Core',c),plain=x=>JSON.parse(JSON.stringify(x));
function fixture(){const s=C.newShip({L:20,W:12,H:8},'Systems design');s.parts=[{id:1,k:'cockpit',c:[10,3,0],d:1,seats:1,room:[1.1,.7,1.2]},{id:2,k:'gen',c:[16,3,0],d:3}];s.nextId=3;return s;}
function basicStats(s){return {mass:100,power:1e25,draw:{hotel:1e20,ray:0},crew:1,seats:1,accuracy:1,info:{},warnings:[],jumpOK:true,canLand:true};}
// 2026-12-08 #81 (user「旧姿勢制御スラスターは廃止パーツに移行」「面の面積でスラスタの能力を決める」): attitude control comes from thrusters laid on a
// face; the tests that fitted the attitude thruster part (0.2 m³ = 200 t) now lay a 1 m × 1 m thruster on the hull's top (1 m² open = 500 t).
function thruster(s){const top=C.rayEnv(s,[s.hull.L/2,1e4,0],[0,-1,0],{});assert.ok(top,'the hull top');return C.placePart(s,'thruster',[top.p[0],top.p[1]+.25,top.p[2]],[1,1,.5]/* 2026-12-10 the depth is free now (C.THRUSTER.height is gone): the fixture keeps the 1 × 1 × 0.5 m it had */,{surfaceNormal:[0,1,0],allowOverlap:true});}
function add(s,k,v){const d=Math.cbrt(v);s.parts.push({id:s.nextId++,k,c:[3+s.parts.length*.6,3,1.8],d,room:[d,d,d]});}
test('explicit equipment uses the shared capacity coefficients and cannot stack targeting bonuses',()=>{
 const s=fixture();/* 2026-12-08 #82 (user「生命維持装置は…廃止」「座席に含まれ制限がない」「レーザーガスを貯蔵区画に統合」): the life-support device (.05 m³) and the laser-gas device (.02 m³) are no longer fitted; was lifeSupportHours 12 from the device, now null (a seated crew with no supplies has no limit of its own) */for(const [k,v]of [['ejectSeat',.021],['navComputer',.01],['targetComputer',.02],['landingGear',.5]])add(s,k,v);thruster(s);
 const st=basicStats(s);C.craftSystemsStats(s,st);const a=st.craftSystems;
 assert.ok(a.managed);assert.equal(a.lifeSupportCapacity,1);assert.equal(a.lifeSupportHours,null);assert.equal(a.ejectionSeats,1);assert.equal(a.navReady,true);assert.equal(a.maneuverRatio,a.maneuverSupport/st.mass);assert.ok(a.maneuverRatio>1,'the thruster adds to the built-in control')/* 2026-12-10 #103 (expectation changed): was 1 (capped); every design controls its own mass and the thrusters add on top, no cap */;assert.equal(a.landingReady,true);
 add(s,'targetComputer',10);C.craftSystemsStats(s,st);assert.equal(st.craftSystems.fireK,1);assert.equal(st.accuracy,1);
});
// 2026-12-05 parts consolidation, decision 12 (「大型艦と小型機の区別をなくす。部品も計算規則も一本化する」, P-10 by the proposal): every design
// takes the systems check, a legacy save and a capital ship too; they were exempt (managed false) before. The two tests below now say so.
test('legacy saves take the systems check too (decision 12) and a managed design stays managed after equipment removal',()=>{
 const s=fixture(),old=C.serialize(s);delete old.systemsVersion;const legacy=C.deserialize(old),st=basicStats(legacy);C.craftSystemsStats(legacy,st);assert.equal(st.craftSystems.managed,true);assert.equal(st.craftSystems.laserGasSeconds,null,'no gun, so no gas figure');
 add(s,'ejectSeat',.05);s.parts=s.parts.filter(p=>p.k!=='ejectSeat');/* 2026-12-08 #82: the fitted-then-removed device was the retired life support; lifeSupportHours was 0, now null (seated, no supplies) */const loaded=C.deserialize(C.serialize(s)),next=basicStats(loaded);C.craftSystemsStats(loaded,next);assert.equal(next.craftSystems.managed,true);assert.equal(next.craftSystems.lifeSupportHours,null);
});
test('capital ships take the same systems check as craft (decision 12): no attitude control turns slowly until it is fitted',()=>{
 const s=C.newShip({L:1200,W:400,H:200},'Capital'),st=basicStats(s);C.craftSystemsStats(s,st);assert.equal(st.craftSystems.managed,true);assert.equal(st.craftSystems.turnK,1)/* 2026-12-10 #103 (expectation changed): was .2; with no thruster the built-in control turns the ship's own mass (ratio 1) */;assert.equal(st.accuracy,1);assert.equal(st.jumpOK,true);
 /* 2026-12-08 #82: was the life-support capacity warning (decision 10); a crew not in seats is now asked for crew supplies */assert.ok(st.warnings.some(w=>/乗員物資を積んでいません/.test(w.text||w)),'crew supplies are asked of a ship whose crew is not seated');assert.equal(st.craftSystems.lifeSupportHours,0);
 thruster(s);C.craftSystemsStats(s,st);assert.equal(st.craftSystems.managed,true);assert.equal(st.craftSystems.maneuverSupport,st.mass+.5*C.THRUSTER.supportTPerM3,'the mass + 0.5 m³')/* 2026-12-10 #103 (expectation changed): the built-in control of the mass is added *//* 2026-12-10 by volume (was C.THRUSTER.supportTPerM2 for 1 m² of open face) */;const ratio=1+.5*C.THRUSTER.supportTPerM3/st.mass;assert.ok(Math.abs(st.craftSystems.turnK-Math.sqrt(ratio))<1e-12*ratio,'0.5 m³ of thruster turns 3,082 t on top of the fixture\'s own 100 t')/* 2026-12-10 #103 (expectation changed): was 1 (capped) *//* 2026-12-23 #183 (expectation changed): was √6; a cubic metre turns 6,164.5 t (1,000 before), as the engines' thrust rose on 2026-12-21 */;
});
test('TIE suit operation and unmanned craft stay distinct from cabin life support',()=>{
 const s=fixture();s.parts[0].suit=true;const copy=C.deserialize(C.serialize(s));assert.equal(copy.parts[0].suit,true);let st=basicStats(copy);C.craftSystemsStats(copy,st);assert.equal(st.craftSystems.suitSeats,1);assert.equal(st.craftSystems.lifeSupportHours,null)/* 2026-12-08 #82: was 4 (suit hours); the suit flag is kept in the save and limits nothing */;
 copy.parts=copy.parts.filter(p=>p.k!=='cockpit');copy.parts.push({id:8,k:'droidbrain',c:[12,3,0],d:.5});st={...basicStats(copy),crew:0,seats:0};C.craftSystemsStats(copy,st);assert.equal(st.craftSystems.crew,0);assert.equal(st.craftSystems.lifeSupportHours,null);
});
test('equipment warnings link to a real part or a valid catalogue item in the editor',()=>{
 const s=fixture();s.parts[0].suit=true;const st={...basicStats(s),power:.5e20}/* 2026-12-10 #103 (fixture changed): the warning this fixture raised was the attitude support's (no thruster); the built-in control covers the mass now, so the fixture is given half its hotel power, which raises the attitude warning that links to the reactor */;C.craftSystemsStats(s,st);
 assert.ok(st.warnings.length);assert.ok(st.warnings.some(w=>w.targets.some(t=>t.list==='parts'&&t.id===2)),'the attitude warning links to the reactor');
 for(const w of st.warnings)for(const target of w.targets){
  if(target.list)assert.ok(s.parts.some(p=>target.list==='parts'&&p.id===target.id));
  if(target.part)assert.equal(typeof target.part,'string');
 }
});
test('new equipment contributes mass, cost, hotel power and heat exactly once',()=>{
 const s=fixture(),before=C.computeStats(s);add(s,'navComputer',.02);const after=C.computeStats(s),delta=C.craftSystemsPower(s,after.info)-C.craftSystemsPower(fixture(),before.info);
 assert.ok(after.mass>before.mass);assert.ok(after.cost>before.cost);assert.ok(delta>0);/* 2026-11-26: the systems demand also holds the repulsorlift carried for the mass (C.REPULSORLIFT, no part), and the new equipment's mass raises it a little; both are counted here. Was: hotel difference = delta and systems = delta, to 1e-12. */const liftDelta=after.repulsorlift.power-before.repulsorlift.power+(after.draw.attitude-before.draw.attitude)/* 2026-12-10 #103: and the built-in attitude control of the mass (5e14 W a tonne), which the new mass raises too */;assert.ok(liftDelta>0);assert.ok(Math.abs((after.draw.hotel-before.draw.hotel)-delta-liftDelta)<delta*1e-9);assert.ok(Math.abs(after.draw.systems-before.draw.systems-delta-liftDelta)<delta*1e-9);
 assert.ok(after.heat.net.src.some(x=>x.k==='hotel'));const a=after.accuracy;C.craftSystemsStats(s,after);assert.equal(after.accuracy,a);
});
test('systems metadata survives a blueprint snapshot and rejects nonfinite capacities',()=>{
 const s=fixture(),st=C.computeStats(s),d=C.designCraftSnapshot(s,st),copy=C.cleanDesignCraft(plain(d));assert.equal(copy.blueprint.systemsVersion,1);assert.ok(copy.craft.systems.managed);
 const clean=C.cleanCraftSystems({...copy.craft.systems,power:Infinity,lifeSupportHours:NaN,turnK:-1,suitSeats:999});assert.equal(clean.power,0);assert.equal(clean.lifeSupportHours,0);assert.equal(clean.turnK,.2);assert.ok(clean.suitSeats<=clean.crew);
});
