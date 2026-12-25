// User decisions of 2026-11-12 (docs/heat-converters.md): the hull skin removes no heat; heat-energy
// converters (hdis inside the hull, wing discharge surfaces outside) take every heat grade; a wing's
// capacity scales with its exposed discharge area; converters draw electricity in proportion to the
// heat they actually convert, and that input is heat aboard counted once.
// 2026-12-05 parts consolidation (decision 1, P-1): the reactant feed ('pump') is merged into the hypermatter tank ('fuel'), and a reactor runs
// while a tank holds fuel, with no feed cap. The fixtures' feed is now a tank of the same size and place; nothing else in them changed.
// 2026-12-07 Q-20 (user「設計画面の給電見積り自体をなくして」「反応炉の最大出力分」): the designer's 戦闘 load estimate is a hidden sizing case now; the
// heat figures these cases read are the reactor's full output (S.heat.presets.reactor), the warning's basis. Nothing else in them changed.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),context,{filename:f});
const C=vm.runInContext('Core',context),near=(a,b,k=1e-9,m='')=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1e-30,Math.abs(a),Math.abs(b))*k,`${m} ${a} != ${b}`);
function wingShip(){
 const s=C.newShip({L:8,W:4,H:2,assembly:true});
 const w=C.placePart(s,'struct',[4,1,3],[2,3,.06],{form:'box',wing:{thermal:'high',foil:true,axis:'x',open:15,stow:0,T:1}},false);
 C.placePart(s,'gen',[4,1,0],.5,{allowOverlap:true},false);C.placePart(s,'struct',[5.2,1,0],[.4,.4,.4],{form:'box'},false);C.placePart(s,'fuel',[5.2,1,0],.15,{allowOverlap:true},false);
 return {s,w};
}
// 2026-11-16 PR #112: converter capacity per volume x0.25 (HEAT.disK.hdis 2 → .5). The lightly loaded 0.6 m converter of
// these cases keeps its former rating with four times the volume (edge × ∛4); the 0.2 m shortfall case is unchanged.
// 2026-12-10 #103 (fixture changed): every ship now draws the built-in attitude control of its own mass while turning (5e14 W a tonne),
// and the design's heat figures take the turning case: this 17,869 t fixture asks 8.9e18 W more, beyond its 5.1e18 W reactor, so the
// 2.3e18 W converter was no longer lightly loaded. It is four times the volume again; what is tested is unchanged.
const LIGHT_HDIS_D=.6*Math.cbrt(16);
function boxShip(hdisD){
 const ship=C.newShip({L:40,W:24,H:20,plan:'rect',sec:'rect'},'Converter fixture');
 ship.parts=[{id:1,k:'gen',c:[30,10,0],d:2},{id:4,k:'fuel',c:[30,10,3],d:.5},...(hdisD?[{id:2,k:'hdis',c:[20,10,0],d:hdisD}]:[])];ship.fits=[];ship.nextId=5;return ship;
}

test('the hull skin removes no heat and is not a sink in any network',()=>{
 assert.equal(C.HEAT.skinW,0);
 const S=C.computeStats(boxShip(0));assert.equal(S.heat.skin,0);assert.equal(S.heat.net.dis.length,0);
 const e=S.heat.presets.reactor;assert.ok(e.gen>0);near(e.shortfallW,e.gen,1e-9,'all the heat is short');
});

test('hotel (low-grade) heat reaches an hdis converter, and every converter accepts every grade',()=>{
 const S=C.computeStats(boxShip(LIGHT_HDIS_D)),N=S.heat.net,j=N.dis.findIndex(d=>d.k==='hdis');
 assert.equal(N.dis[j].grade,'all');
 const hotel=N.src.map((s,i)=>[s,i]).filter(([s])=>s.k==='hotel').map(([,i])=>i);assert.ok(hotel.length);
 assert.ok(N.links.some(l=>hotel.includes(l.s)&&l.d===j),'a hotel source has a path to the converter');
 assert.equal(S.heat.presets.reactor.shortfallW,0);
});

test('a heat shortfall names the converter volume and its electrical input',()=>{
 const S=C.computeStats(boxShip(.2)),e=S.heat.presets.reactor,K=C.HEAT.disPowerK.hdis,density=C.REACTOR_POWER_DENSITY*C.HEAT.disK.hdis;
 assert.ok(e.shortfallW>0);const capW=e.shortfallW/(1-K*(1+C.HEAT.waste.reactor));
 near(e.addConverterCapW,capW);near(e.addConverterM3,capW/density);near(e.addConverterW,capW*K);
 const w=S.warnings.find(w=>w.code==='heat'&&/不足/.test(w.text));assert.ok(w,'the inspection reports the shortfall');assert.match(w.text,/(甲板の熱変換室を約 .* m³ 足す|熱エネルギー変換装置を約 .* m³ 追加)/)/* 2026-12-16 #135 expectation changed: no heat-converter zone any more; a ship on decks is told of the deck converter rooms, a craft without decks of the converter part */;assert.match(w.text,/消費電力/);/* 2026-12-16 #117: the converter is a zone kind again (user「区画の種類に戻す」), so the warning names the heat converter zone (was 熱エネルギー変換装置) */
 const big=C.converterShortfall(1e20,{supplyW:1e18,drawW:1e18-1});assert.ok(big.powerShortW>0,'the added converters can exceed the plant spare output');
});

test('a wing converter capacity scales with its discharge area, not its volume',()=>{
 const {s,w}=wingShip(),S=C.computeStats(s),A=C.wingDischargeArea(w);
 near(C.wingCap(w,S,1),A*C.wingDischargeW(),1e-12,'rating per m²');
 near(C.wingDischargeW(),C.REACTOR_POWER_DENSITY*C.HEAT.disK.hdis*C.WING.dischargeDepthM,1e-12);
 const wide=JSON.parse(C.publicJSON(w));wide.s[1]*=2;near(C.wingCap(wide,S,1)/C.wingCap(w,S,1),C.wingDischargeArea(wide)/A,1e-12,'area ratio');
 const thick=JSON.parse(C.publicJSON(w));thick.s[2]*=4;assert.ok(C.partVolume(thick)>C.partVolume(w)*3);
 assert.ok(C.wingCap(thick,S,1)/C.wingCap(w,S,1)<C.partVolume(thick)/C.partVolume(w),'thickening the wing does not scale capacity with volume');
 near(C.wingCap(w,S,.5),C.wingCap(w,S,1)/2,1e-12,'exposed share');
});

test('an S-foil converts less with its foils closed than open',()=>{
 const {s,w}=wingShip(),S=C.computeStats(s),N=S.heat.net,d=N.dis.find(d=>d.part===w.id);
 assert.ok(d&&d.fo>=0&&d.cs<1);const row=S.wings.find(x=>x.id===w.id);assert.ok(row.capStow<row.capOpen);near(row.capStow,row.capOpen*C.WING.stowK.wing);
 for(const pr of ['cruise','reactor'])if(S.heat.presets[pr].stow)/* Q-20: the presets the designer shows */assert.ok(S.heat.presets[pr].stow.cap<S.heat.presets[pr].cap);
});

test('converter input follows the heat actually converted and is itself heat aboard',()=>{
 // 2026-12-07 Q-20 (physics review): S.dissipatorPower is still the converter input of the hidden 戦闘 sizing case (presetPower.combat,
 // recorded in the audit's Q-20 record); this box has no guns, shield or engines, so the 戦闘 and 反応炉の最大出力 loads are the same
 // fixed loads and the two inputs agree. The comparison below holds for this fixture only, not as a rule of the two cases.
 // 2026-12-10 #103 (fixture changed): with the built-in attitude control (8.9e18 W while turning for this 17,869 t box) the fixed loads ask
 // 1.05e19 W of its 5.1e18 W reactor, so nothing was left for the converter (its input 0). The box is given a 3 m reactor (1.7e19 W) and a
 // converter of 64 times the 0.6 m one's volume (3.6e19 W), lightly loaded again; what is tested is unchanged.
 /* 2026-12-21 #170 (fixture changed; user「8 倍」): the hull weighs eight times as much, so its built-in attitude control (5e14 W a tonne) alone asked more than the old reactor gave: the reactor is 6 m (was 3), the converter 512 times the 0.6 m one's volume (was 64), the tank clear of the reactor */
 const lit=boxShip(.6*Math.cbrt(512));lit.parts[0].d=6;lit.parts.find(p=>p.k==='fuel').c=[30,10,5];
 const S=C.computeStats(lit),e=S.heat.presets.reactor,K=C.HEAT.disPowerK.hdis,rated=S.dissipatorRatedPower;
 assert.ok(e.converterW>0&&e.converterW<rated*.99,'the input is below the rating when the converter is lightly loaded');
 assert.ok(Math.abs(e.converterW-K*e.out)<=K*K*e.out*1.5,'input = K × converted heat, within the one-pass error K² of the heat');near(S.dissipatorPower,e.converterW);
 assert.ok(['hdis','wing','radiator','solar'].every(k=>C.HEAT.disPowerK[k]===K),'one coefficient for every converter');
});

// User decision 2026-11-20「近くのに繋がるとかではなくて熱量は合算して、変換量も合算して出す形に変更」: the expectations below were
// changed with the rule. Before, the hdis linked to the guns took all the gun heat and the wing took the rest; now all heat is
// one pool and each converter takes it in proportion to its capacity (the links in H.ln no longer decide anything; since 2026-12-25 profiles carry none, and a list left in an old one, as below, is not read).
test('battle: the reservation follows this step\'s requested loads, pooled over the converters by capacity, not the rating',()=>{
 const K=C.HEAT.disPowerK.hdis,hd=C.HEAT.coolingHeadroom;
 // a wing far from the guns and an hdis on the guns' own path (auto links): the hdis must not be starved
 const H={src:[{k:'weapon',sh:1},{k:'hotel',sh:1}],dis:[{k:'hdis',id:'p1',cap:100,power:100*K,m:0},{k:'wing',id:'p2',cap:1e6,power:1e6*K,m:1}],ln:[{s:0,d:0,cap:1e9},{s:1,d:1,cap:1e9}]};
 const u={p:{grid:{P:1000,fixed:10,cooling:0,De:0}},ht:{qJ:0}},d=Array.from(C.coolingDemandW(u,H,{weapons:200,shields:0,throttle:0}));
 const gun=200*C.HEAT.waste.weapon,reactor=C.HEAT.waste.reactor*210;
 const all=gun+10+reactor,capAll=100+1e6;
 near(d[0],all*100/capAll*K*hd,1e-3,'the hdis is funded for its share (by capacity) of all the heat');
 near(d[1],all*1e6/capAll*K*hd,1e-3,'the wing is funded for its share (by capacity) of all the heat');
 near(d[0]+d[1],all*K*hd,1e-3,'together they are funded for all the heat');
 // a converter rated at .4 of the gun heat (20 when the guns left .25 aboard; 2026-11-18 the share is .05, docs/weapon-heat-share.md)
 const lim=gun*.4,small=Array.from(C.coolingDemandW(u,{...H,dis:[{...H.dis[0],cap:lim,power:lim*K},H.dis[1]]},{weapons:200,shields:0,throttle:0}));
 assert.ok(small[0]<=lim*K*(1+1e-12),'never above the rating');
 // when the pooled capacity is short of the heat, every converter is funded at its rating and no more
 const short=Array.from(C.coolingDemandW(u,{...H,dis:[{...H.dis[0],cap:lim,power:lim*K},{...H.dis[1],cap:lim,power:lim*K}]},{weapons:200,shields:0,throttle:0}));
 near(short[0],lim*K,1e-12,'short of capacity: at the rating');near(short[1],lim*K,1e-12,'short of capacity: at the rating');
 assert.ok(d[0]+d[1]<(H.dis[0].power+H.dis[1].power)*1e-3,'a large wing rating does not hold power away from propulsion');
 const idle=Array.from(C.coolingDemandW({p:{grid:{P:1000,fixed:0,De:0}},ht:{qJ:0}},H,{}));assert.deepEqual(idle,[0,0],'no heat, no reservation');
});

test('battle: the converters\' own input heat is removed by the next solve and leaves no 20 s store floor',()=>{
 // physics review of 8ee306e: the input was added to the store after the solve and only left through
 // qJ/drainS, so the store settled at drainS × input (gozanti 77% full). It is now offered again to the
 // converters' spare capacity on the next solve.
 const {unit,allocate,tick,P}=require('./helpers/global-energy-runtime.cjs'),u=unit({coolingW:.02*P});
 for(let i=0;i<120;i++){allocate(u,{throttle:1});tick(u);}
 const input=u.ht.cooling.lastDraw;assert.ok(input>0);
 assert.ok(u.ht.qJ<2*input*(1+C.HEAT.waste.reactor),`store ${u.ht.qJ} stays within one step of converter input ${input}, not ${C.HEAT.drainS}× it`);
});

test('a ship blacked out by a full store restarts only while a friendly ship tows it',()=>{
 const {unit,allocate,tick,P}=require('./helpers/global-energy-runtime.cjs'),ctx={time:0,ev(){}};
 const run=(towing)=>{const tower=unit({coolingW:.02*P}),towed=unit({coolingW:.02*P});tower.side=towed.side=0;towed.crew=towed.p.crewCapacity;
  C.shipHeatAdd(towed,towed.ht.capacityJ*1.01,ctx);assert.equal(towed.ht.online,false);let moved=0;
  for(let i=0;i<400;i++){allocate(tower,{throttle:0});tick(tower);if(towing)moved+=C.towHeatRelief(tower,towed,1);C.shipHeatRecoveryTick(towed,1,ctx);}
  return {tower,towed,moved};};
 const alone=run(false);assert.equal(alone.towed.ht.online,false,'on its own a ship at 100% stays dead');assert.ok(alone.towed.ht.qJ>=alone.towed.ht.capacityJ);
 const towed=run(true);assert.ok(towed.moved>0);assert.equal(towed.towed.ht.online,true,'towing lets the store fall to 90% and the crew restart it');
 assert.ok(towed.tower.ht.qJ<C.HEAT.governStart*towed.tower.ht.capacityJ*(1+1e-9),'the tower is never pushed into its own governor');
 const enemy=unit({coolingW:.02*P}),victim=unit({coolingW:.02*P});enemy.side=1;victim.side=0;C.shipHeatAdd(victim,victim.ht.capacityJ*1.01,ctx);allocate(enemy,{throttle:0});tick(enemy);
 assert.equal(C.towHeatRelief(enemy,victim,1),0,'only a friendly tower relieves heat');
});

// User decision 2026-11-20「近くのに繋がるとかではなくて熱量は合算して、変換量も合算して出す形に変更」. User report: a design with
// 6.4e22 W of converters against 2e21 W of heat overheated 11 s after the engines started, because the engine's two nearest
// converters were two small wings (1e18 W together).
test('the ship is one heat pool: all heat against all conversion capacity, whatever is linked to what',()=>{
 // the engine (100) is linked only to a small wing (1); the large converter (1000) is linked to nothing
 const r=C.heatSolve([100,50],[1,1000],[{s:0,d:0,cap:1e9}]);
 near(r.out[0],100,1e-12,'all the engine heat leaves');near(r.out[1],50,1e-12);near(r.used[0]+r.used[1],150,1e-12);
 near(r.used[0]/r.used[1],1/1000,1e-12,'converters are loaded in proportion to their capacity');
 // short of capacity: every source keeps the same share of its heat, every converter is full
 const s=C.heatSolve([80,40],[30,30],[]);near(s.out[0],40,1e-12);near(s.out[1],20,1e-12);near(s.used[0],30,1e-12);near(s.used[1],30,1e-12);
 const z=C.heatSolve([10],[],[]);assert.deepEqual(Array.from(z.out),[0],'no converter, nothing leaves');
});
