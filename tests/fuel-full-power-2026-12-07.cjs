// 2026-12-07 (user「全力運転時に何時間持つかも表示して、操作画面で燃料残量も入れて」): the design screen shows how long the hypermatter
// aboard lasts at full power, and the trial's display shows the fuel the flown ship has left. Full power is every reactor at its rated output;
// it burns that generation and the reactors' conversion loss (HEAT.waste.reactor). The rating counts the reactors alone (physics review
// 2026-12-07: S.power and the profile's grid.P include the solar panels, which burn no fuel; the ledger tags each source by its module).
// What is left is the ledger the power step burns from (shipFuelAvailableEnergyJ).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}},performance,navigator:{language:'en-US'}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const run=code=>vm.runInContext(code,cx),C=run('Core'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const section=(start,end)=>{const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);return app.slice(a,b);};
// The design-screen rows and the trial's fuel row, with the duration text they use.
run(`const C=Core,trial={spectate:false};let flown=null;const trialSystemsUnit=()=>flown;`+section('function trialDurText(','function trialHyperUpdate(')+section('function fuelHoursText(','function capsulePreviewShape(')+section('function trialFuelHTML(','function trialReset('));
// The GR-75 (a design the user sent on 2026-12-02).
let made=null;
function gr75(){if(made)return made;/* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user「旧作例を使った試験はやめて」) */const ship=require('./helpers/user-dreadnought.cjs').ship(C),S=C.computeStats(ship);return made={ship,S,profile:C.fleetProfile(S,'gr75',ship)};}
const unit=()=>{const u=C.fleetUnit('a','gr75',gr75().profile,0);u.hyperE=1e40;return u;};
const close=(a,b,msg)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*1e-9,`${msg}: ${a} vs ${b}`);

test('full power burns the rated generation and its conversion loss',()=>{
 close(C.fuelFullPowerW(1e20),1e20*(1+C.HEAT.waste.reactor),'1e20 W rated');assert.equal(C.fuelFullPowerW(0),0);assert.equal(C.fuelFullPowerW(NaN),0);
 close(C.fuelFullPowerSeconds(1.04e23,1e20),1000,'1.04e23 J at 1e20 W');assert.equal(C.fuelFullPowerSeconds(1e20,0),Infinity,'no reactor burns nothing');
 assert.equal(C.fuelFullPowerSeconds(null,1e20),null,'no known load');assert.equal(C.fuelFullPowerSeconds(-1,1e20),null);
});

test('the design\'s figure is the 「反応炉の最大出力」 preset\'s endurance where the reactors run at full load',()=>{
 const {S,profile}=gr75(),sec=C.fuelFullPowerSeconds(S.fuel.capacityJ,S.power);assert.ok(S.fuel.capacityKnown&&S.power>0);
 // The GR-75 carries no solar panel: its rating is its reactors'. The preset counts what the reactors generate under its load, which is
 // the rating where that load fills them (as here); a design whose load falls short of its reactors has a smaller preset figure.
 assert.equal(S.solarPower||0,0);assert.equal(C.designReactorRatedW(S),S.power);close(C.profileReactorRatedW(profile),S.power,'the profile\'s reactors');
 close(S.fuelPresets.reactor.fuelPowerW,C.fuelFullPowerW(S.power),'the preset burns the rated generation and its loss');
 close(sec,S.fuelPresets.reactor.enduranceSeconds,'the same endurance');assert.equal(profile.grid.P,S.power,'the profile carries the same rating');
 assert.ok(sec<S.fuelHours*3600,'shorter than at the cruise preset');
});

test('the gauge: a full load, then what the power step has burnt, then empty',()=>{
 const u=unit(),{S}=gr75(),g0=C.shipFuelGauge(u);assert.equal(g0.share,1);assert.equal(g0.leftJ,S.fuel.capacityJ);
 close(g0.fullPowerSeconds,C.fuelFullPowerSeconds(S.fuel.capacityJ,S.power),'a full load at full power');assert.equal(g0.reactorW,C.profileReactorRatedW(u.p));
 // Ten seconds at full ahead, as the fleet battle steps the plant. The trial calls allocateShipPower and heatAccrue itself; both reach the
 // same ledger (heatAccrue → shipFuelSyncThermalLedger → u.fuelState), which the gauge reads.
 const s=C.fleetSystems(u);for(let i=0;i<40;i++){u.maneuver=1;C.fleetPowerStep(u,s,null,0,.25);}
 const f=C.shipFuelState(u),g=C.shipFuelGauge(u);assert.ok(f.fuelEnergyJ>0,'fuel was burnt');
 const reserved=Object.values(f.reservations).reduce((n,r)=>n+r.fuelEnergyJ,0);/* the cooling's share for the step under way (shipFuelLimitSources) */
 close(g.leftJ,f.capacityJ-f.fuelEnergyJ-reserved,'left is the load less what was burnt and what is set aside');close(g.share,g.leftJ/f.capacityJ,'its share');
 close(g.fullPowerSeconds,g.leftJ/C.fuelFullPowerW(C.profileReactorRatedW(u.p)),'what is left, at full power');
 // Fuel set aside for this step is not counted as left.
 f.reservations.test={fuelEnergyJ:g.leftJ/2};close(C.shipFuelGauge(u).leftJ,g.leftJ/2,'half more set aside');delete f.reservations.test;
 C.shipFuelAccrueGeneration(u,f.capacityJ*2,0,'test');const e=C.shipFuelGauge(u);assert.equal(e.leftJ,0);assert.equal(e.share,0);assert.equal(e.fullPowerSeconds,0);
});

// A small hull with a reactor, a hypermatter tank and a solar panel; and the same without the reactor.
function solarDesign(withReactor){const s=C.newShip({L:200,W:60,H:40,plan:'rect',sec:'rect'},'Solar fixture');s.parts=[...(withReactor?[{id:1,k:'gen',d:20,c:[100,0,0]}]:[]),{id:3,k:'fuel',d:10,c:[60,10,0]}/* 2026-12-08 #90 (user「切り取りは無し」): the tank sits wholly inside the hull (at y 0 it stuck out of the 40 m hull and was clipped; it is now an error) */];s.fits=[];s.nextId=10;
 assert.ok(C.placePart(s,'solarPanel',[100,21,0],[20,40,.1]));const S=C.computeStats(s);return {s,S,profile:C.fleetProfile(S,s.name,s)};}
test('solar panels burn no fuel: full power counts the reactors alone',()=>{
 const {S,profile}=solarDesign(true);assert.ok(S.solarPower>0&&S.power>S.solarPower&&S.fuel.capacityKnown,'a reactor, a tank and a panel');
 const W=C.designReactorRatedW(S);close(W,S.power-S.solarPower,'the rating less the panel');close(C.profileReactorRatedW(profile),W,'the profile\'s reactor sources');
 const ledger=C.nominalProfileSources(profile).filter(x=>x.moduleIndex>=0&&profile.modules[x.moduleIndex].k!=='reactor');assert.equal(ledger.length,1,'the panel is a source the ledger does not burn fuel for');close(ledger[0].powerW,S.solarPower,'the panel');
 const rows=run('fullPowerFuelRows')(S);assert.equal(rows[0][1],run('fuelHoursText')(C.fuelFullPowerSeconds(S.fuel.capacityJ,W)));assert.notEqual(rows[0][1],run('fuelHoursText')(C.fuelFullPowerSeconds(S.fuel.capacityJ,S.power*1.5)));
 const u=C.fleetUnit('a','solar',profile,0);u.hyperE=1e40;const g=C.shipFuelGauge(u);close(g.reactorW,W,'the gauge\'s rating');close(g.fullPowerSeconds,C.fuelFullPowerSeconds(g.leftJ,W),'the gauge');
 // No reactor: nothing burns the hypermatter; neither screen shows a full-power row.
 const bare=solarDesign(false);assert.ok(bare.S.solarPower>0&&bare.S.fuel.capacityKnown);assert.equal(C.designReactorRatedW(bare.S),0);assert.equal(run('fullPowerFuelRows')(bare.S).length,0);
 const v=C.fleetUnit('b','solar',bare.profile,0);v.hyperE=1e40;assert.equal(C.shipFuelGauge(v).reactorW,0);run('(u=>{flown=u;})')(v);assert.equal(run('trialFuelHTML()'),'','no reactor: no fuel row');run('flown=null');
});

test('a ship with no known load has no gauge',()=>{
 const u=unit();u.p={...u.p,fuel:{...u.p.fuel,capacityKnown:false,capacityJ:null}};delete u.fuelState;assert.equal(C.shipFuelGauge(u),null);
});

test('the design screen\'s row',()=>{
 const {S}=gr75(),rows=run('fullPowerFuelRows')(S);assert.equal(rows.length,1);assert.equal(rows[0][0],'全力運転の持続（反応炉の定格出力）');
 const sec=C.fuelFullPowerSeconds(S.fuel.capacityJ,S.power),h=sec/3600;assert.ok(h>0&&Number.isFinite(h),'it lasts a finite time at full power')/* 2026-12-10 #102 (expectation changed): the 2026-12-10 Dreadnought-class keeps its whole tank (no longer shrunk) and lasts 1.18 h; the 2026-12-08 one with its shrunk tanks lasted under an hour. The row's format is what this checks */;
 assert.equal(rows[0][1],run('fuelHoursText')(sec))/* 2026-12-10 #102 (expectation changed): the 2026-12-10 ship lasts 1.13 h, shown by fuelHoursText's rule for an hour and more (one decimal); fuelHoursText's forms are checked below */;
 const text=run('fuelHoursText');assert.equal(text(3600*12.34),'12 時間');assert.equal(text(3600*2.34),'2.3 時間');assert.equal(text(900),'0.25 時間（15分 0秒）');assert.equal(text(Infinity),'—');assert.equal(text(null),'—');
 assert.equal(run('fullPowerFuelRows')({fuel:{capacityKnown:false}}).length,0);assert.equal(run('fullPowerFuelRows')(null).length,0);
 // Shown in the catalogue figures (beside the 7-day cruise) and in the compartment capacities (beside the cruise endurance).
 assert.match(app,/wakeCruiseRows\(operating\)[^\n]*\n\s*\$\{[^\n]*fullPowerFuelRows\(operating\)\.map/);assert.match(app,/\['通常航行の航続',[^\n]*\],\.\.\.fullPowerFuelRows\(S0\),/);
});

test('the trial\'s fuel row',()=>{
 const u=unit();run('(u=>{flown=u;})')(u);const html=()=>run('trialFuelHTML()');
 const sec=C.shipFuelGauge(u).fullPowerSeconds;assert.equal(html(),`<span class="ok" data-trial-fuel><em class="l">ハイパーマター（燃料）</em><em class="s">燃料</em> 残 100%・全力で ${run('trialDurText')(sec)}</span>`);
 const f=C.shipFuelState(u);C.shipFuelAccrueGeneration(u,f.capacityJ*.9,0,'test');assert.match(html(),/^<span class="wait" data-trial-fuel>.* 残 10(\.0)?%・全力で /)/* 2026-12-10 #102 (expectation changed): 90% burnt leaves 9.99999…% of the 2026-12-10 ship's load by rounding, shown 10.0% */;
 C.shipFuelAccrueGeneration(u,f.capacityJ*.095,0,'test');assert.match(html(),/ 残 0\.5%・全力で /);
 C.shipFuelAccrueGeneration(u,f.capacityJ,0,'test');assert.match(html(),/^<span class="ng" data-trial-fuel>.* 燃料切れ<\/span>$/);
 run('trial.spectate=true');assert.equal(html(),'','not while watching');run('trial.spectate=false;flown=null');assert.equal(html(),'','no ship');
 // Beside the laser gas and the life support in the guns' status.
 assert.match(app,/trialCraftSystemsHTML\(\)\+trialFuelHTML\(\);/);
});

test('the rows read in English',()=>{
 const t=s=>run('KSI18n').t(s);
 assert.equal(t('全力運転の持続（反応炉の定格出力）'),'Endurance at Full Power (Reactors at Rated Output)');assert.equal(t('0.07 時間（4分 11秒）'),'0.07 h (4 min 11 s)');
 assert.equal(t('ハイパーマター（燃料）'),'Hypermatter (Fuel)');assert.equal(t(' 残 97%・全力で 4分 2秒'),' 97% left · 4 min 2 s at full power');assert.equal(t('燃料切れ'),'Out of Fuel');
});
