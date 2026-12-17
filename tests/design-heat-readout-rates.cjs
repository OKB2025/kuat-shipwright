const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
// 2026-12-07 Q-20 (user「設計画面の給電見積り自体をなくして」「反応炉の最大出力分」): the designer's 戦闘 load estimate is a hidden sizing case now; the
// heat figures these cases read are the reactor's full output (S.heat.presets.reactor), the warning's basis. Nothing else in them changed.
// 2026-12-05 parts consolidation (decision 1, P-1): the reactant feed ('pump') is merged into the hypermatter tank ('fuel'), and a reactor runs
// while a tank holds fuel, with no feed cap. The fixtures' feed is now a tank of the same size and place; nothing else in them changed.
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const C=vm.runInContext('Core',context),plain=value=>JSON.parse(JSON.stringify(value)),near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1,Math.abs(b))*1e-10,`${a} differs from ${b}`);
// 2026-11-16 PR #112: converter capacity per volume x0.25 (HEAT.disK.hdis 2 → .5). The lightly loaded 0.6 m converter keeps
// its former 2.3e18 W rating with four times the volume (edge × ∛4).
// 2026-12-10 #103 (fixture changed): every ship now draws the built-in attitude control of its own mass while turning (5e14 W a tonne),
// and the design's heat figures take the turning case: this 17,869 t fixture asks 8.9e18 W more, beyond its 5.1e18 W reactor, so the
// 2.3e18 W converter was no longer lightly loaded. It is four times the volume again (9.0e18 W); what is tested is unchanged.
const LIGHT_HDIS_D=.6*Math.cbrt(16);
function fixture({cooler=false,power=true,pathCapacity=null}={}){
 const ship=C.newShip({L:40,W:24,H:20,plan:'rect',sec:'rect'},'Thermal readout fixture');
 ship.parts=[...(power?[{id:1,k:'gen',c:[30,10,0],d:2},{id:4,k:'fuel',c:[30,10,3],d:.5}]:[]),...(cooler?[{id:2,k:'hdis',c:[20,10,0],d:LIGHT_HDIS_D}]:[])];ship.fits=[];ship.nextId=5;
 if(pathCapacity!=null)ship.links=[{kind:'heat',from:'p1',to:'p2',cap:pathCapacity}];
 return {ship,stats:C.computeStats(ship)};
}

test('thermal specifications retain real sink ratings rather than the much smaller present heat flow',()=>{
 const {stats}=fixture({cooler:true}),H=stats.heat,before=C.publicJSON(stats),rates=C.heatReadoutRates(H);
 assert.equal(H.mode,'strict');assert.ok(rates.equipmentMaxHeatW>0);near(rates.rejectionCapacityW,H.disCap+H.skin);
 // 2026-11-12 user decision: the hull skin removes no heat; only the installed converter is represented.
 assert.ok(H.disCap>0);assert.equal(H.skin,0);assert.ok(!H.net.dis.some(d=>d.k==='skin'));
 assert.ok(rates.rejectionCapacityW>H.presets.reactor.out,'a lightly loaded sink retains spare rated capacity '); // 2026-11-12: the fixture's 0.2 m hdis (8.4e16 W) cannot take its 1.6e18 W hotel heat once the hull skin (×100 of it) is gone; 0.6 m (2.3e18 W) restores a lightly loaded sink, so the margin is >1× instead of the skin's >100×);
 assert.equal(C.publicJSON(stats),before,'reading a specification does not change operating loads, warnings or heat paths');
});

test('rated total does not turn a missing converter into usable cooling; a narrow heat path does not limit a converter',()=>{
 for(const options of [{},{cooler:true,pathCapacity:1e6}]){
  const {stats}=fixture(options),H=stats.heat,before=C.publicJSON(stats),rates=C.heatReadoutRates(H);
  // 2026-11-12: without the hull skin a ship with no converter has zero rejection capacity.
  if(!options.cooler)assert.equal(rates.rejectionCapacityW,0);
  // 2026-11-14 (user decision 2026-11-12: the capacity of a heat path is not a constraint): the case with a converter and
  // a 1e6 W path used to expect accumulation and the "add heat paths" warning. A path that exists now carries what its
  // converter can take, so that ship sheds its heat; the ship with no converter still accumulates.
  if(options.cooler){assert.equal(H.presets.reactor.stored||0,0,'a narrow path no longer limits the converter');assert.ok(!stats.warnings.some(w=>w.code==='heat'&&/熱輸送路を足してください/.test(w.text)));continue;}
  assert.ok(H.presets.reactor.stored>0,'waste still accumulates without a converter');
  assert.ok(stats.warnings.some(w=>w.code==='heat'&&/(甲板の熱変換室を約 .+ m³ 足すと解消します|熱エネルギー変換装置を約 .+ m³ 追加すると解消します)/.test(w.text)),JSON.stringify(stats.warnings.filter(w=>w.code==='heat').map(w=>w.text)));/* 2026-12-16 #117: the converter is a zone kind again (user「区画の種類に戻す」), so the warning names the heat converter zone (was 熱エネルギー変換装置) *//* 2026-12-16 #135: no heat-converter zone any more — a ship on decks is told of the deck converter rooms, a craft without decks of the converter part */
  assert.equal(C.publicJSON(stats),before);
 }
});

test('an unpowered installed cooler contributes no powered rejection capacity',()=>{
 const {stats}=fixture({cooler:true,power:false}),H=stats.heat,rates=C.heatReadoutRates(H);
 assert.equal(H.disCap,0);assert.ok(H.dis.some(d=>d.id===2&&d.cap===0));near(rates.rejectionCapacityW,H.skin);
 assert.ok(stats.warnings.some(w=>w.code==='heat'&&/給電経路のない設備/.test(w.text)));
});

test('equipment maxima include overload and preserve independently peaking equipment ratings',()=>{
 // Existing engineering `size` excludes overload. The two devices below
 // also peak at different presets, so a simultaneous-load maximum is not
 // the requested sum of their separate equipment maxima.
 const H={net:{src:[{rated:{cruise:1,max:10,hold:3},size:3},{rated:{cruise:20,max:2,hold:4},size:20}]},disCap:7,skin:8},before=plain(H);
 assert.deepEqual(plain(C.heatReadoutRates(H)),{equipmentMaxHeatW:30,rejectionCapacityW:15});assert.deepEqual(H,before);
});

test('missing, old and invalid thermal caches remain unavailable instead of becoming fabricated zero ratings',()=>{
 for(const H of [null,undefined,{}, {net:{}}, {net:{src:[{rated:{}}]}}, {net:{src:[{rated:{combat:NaN}}]}}, {net:{src:[{rated:{combat:-1}}]}}, {net:{src:[{rated:{combat:Infinity}}]}}]){
  const rates=C.heatReadoutRates(H);assert.equal(rates.equipmentMaxHeatW,null);assert.equal(rates.rejectionCapacityW,null);
 }
 const partial=C.heatReadoutRates({disCap:4,skin:6});assert.equal(partial.equipmentMaxHeatW,null);assert.equal(partial.rejectionCapacityW,10);
 for(const H of [{net:{src:[]},disCap:NaN,skin:1},{net:{src:[]},disCap:1,skin:-1},{net:{src:[]},disCap:1e308,skin:1e308}]){
  const rates=C.heatReadoutRates(H);assert.equal(rates.equipmentMaxHeatW,0);assert.equal(rates.rejectionCapacityW,null);
 }
 assert.equal(C.heatReadoutRates({net:{src:[{rated:{max:1e308}},{rated:{max:1e308}}]},disCap:0,skin:0}).equipmentMaxHeatW,null);
 assert.deepEqual(plain(C.heatReadoutRates({net:{src:[]},disCap:0,skin:0})),{equipmentMaxHeatW:0,rejectionCapacityW:0});
});
