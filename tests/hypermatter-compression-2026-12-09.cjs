'use strict';
/* 2026-12-09 #98 (user「対消滅と考えるとどこまで増やせるか」「艦の排熱コストが事実上の上限となるのでは」): the hypermatter tank's compression has no
   Lawson ceiling any more. Its holding coefficient is unchanged; the setting stops only where a cubic metre of tank would give off, in
   holding heat, what a cubic metre of the best reactor puts out (about 220.9). What limits a design is the heat (converters), the reactor
   volume that feeds the holding, and the fuel the holding eats. docs/hypermatter-compression-2026-12-09.md. */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const rel=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol*Math.abs(b),`${msg||''} ${a} vs ${b}`);
const T=C.HYPERMATTER_TANK,J=C.FUEL_MODEL.energyDensityJPerM3,GRADE=1.22e18,CONV=C.REACTOR_POWER_DENSITY*C.HEAT.disK.hdis,KP=C.HEAT.disPowerK.hdis;
// One cubic metre of tank (a sphere of that volume) at compression k.
const cube=k=>({id:1,k:'fuel',c:[0,0,0],d:Math.cbrt(6/Math.PI),...(k>1?{compress:k}:{})});
const hold=k=>C.tankHoldWPerM3(k),reactorM3=k=>hold(k)*(1+KP)/GRADE/* the holding and its converters' power (0.015 W/W) from the best grade */;

test('per cubic metre of tank: holding heat, reactor volume and days until holding alone empties it (the user\'s table)',()=>{
 /* k, holding heat W, reactor m³, days — the user's figures (2026-12-09), to their printed digits */
 for(const [k,W,R,days] of [[3.9,1.31e15,.0011,70.0],[49,9.90e16,.082,11.6],[100,3.25e17,.271,7.2],[145,6.05e17,.503,5.6],[220,1.21e18,1.01,4.3]]){
  const p=cube(k);rel(C.partVolume(p),1,1e-12,'one cubic metre');rel(C.tankHoldPower(p),W,6e-3,'holding heat at '+k);rel(reactorM3(k),R,5e-2,'reactor volume at '+k);
  rel(C.tankHoldEmptySeconds(p)/86400,days,1e-2,'days at '+k);rel(C.tankHoldEmptySeconds(p),k*J/hold(k),1e-12,'stored energy over holding power');}
 assert.equal(C.tankHoldEmptySeconds(cube(1)),Infinity,'uncompressed: holding draws nothing');assert.equal(C.tankHoldConverterM3(cube(1)),0);
});

test('the converter volume shown is the holding heat over what a converter really carries (HEAT.disK.hdis × REACTOR_POWER_DENSITY)',()=>{
 /* The user's table has 0.0021 / 0.162 / 0.533 / 0.991 / 1.99 m³, which is the holding heat over 0.5 × 1.22e18 W/m³ (the reactor grade's
    density). A converter in this game carries 0.5 × REACTOR_POWER_DENSITY (5.24e18) = 2.62e18 W/m³ (dissipatorCap), 4.29 times that, so the
    volume a design really needs is the table's figure ÷ 4.29. The screen shows the real one; the difference is reported to the user. */
 rel(CONV,.5*5.237003711698832e18,1e-12,'a converter\'s capacity a cubic metre');const conv={k:'hdis',c:[0,0,0],d:3};rel(C.dissipatorCap(conv),C.partVolume(conv)*CONV,1e-12,'as the heat model has it');
 for(const [k,table] of [[3.9,.0021],[49,.162],[100,.533],[145,.991],[220,1.99]]){const v=C.tankHoldConverterM3(cube(k));rel(v,hold(k)/CONV,1e-12,'at '+k);rel(v*CONV/(.5*GRADE),table,2.5e-2/* the table's two printed digits */,'the table\'s figure is this at the grade density, k '+k);}
});

test('the energy left after a week of holding is greatest near k = 49',()=>{
 const left=k=>k*J-hold(k)*T.holdHours*3600,best=Math.pow(J/(T.holdWPerM3*T.holdHours*3600*5/3),3/2)/* d/dk [kJ − h(k^(5/3) − 1)t] = 0 */;
 rel(best,48.65,1e-3,'the stationary point');assert.ok(Math.abs(best-49)<.5);
 assert.ok(left(best)>left(best-1)&&left(best)>left(best+1),'a maximum');rel(left(best)/J,best*.4+T.holdWPerM3*T.holdHours*3600/J,1e-9,'what is left there, in uncompressed cubic metres (2/5 of k, plus the −1 term)');
 assert.ok(left(T.kMax)<0,'at the ceiling a week of holding eats more than the tank holds (it empties in 4.3 days)');
});

test('fuel per cubic metre of tank + converters + reactor: greatest near k = 145 by the table\'s converter, beyond the ceiling by the real one',()=>{
 const opt=c=>Math.pow((1-c)/(c*2/3),3/5)/* d/dk [k / (1 + c(k^(5/3) − 1))] = 0 */,density=(k,c)=>k/(1+c*(Math.pow(k,5/3)-1));
 const cTable=T.holdWPerM3*(1/(.5*GRADE)+(1+KP)/GRADE),cReal=T.holdWPerM3*(1/CONV+(1+KP)/GRADE);
 rel(opt(cTable),145.28,1e-3,'the user\'s figure (k ≈ 145)');rel(density(opt(cTable),cTable),58,2e-2,'about 58 times uncompressed');
 assert.ok(density(145,cTable)>density(144,cTable)*.99999&&density(opt(cTable),cTable)>=density(140,cTable)&&density(opt(cTable),cTable)>=density(150,cTable));
 rel(opt(cReal),222.59,1e-3,'with the game\'s converters the best point is just beyond the ceiling');assert.ok(opt(cReal)>T.kMax);
 assert.ok(density(T.kMax,cReal)>density(T.kMax-10,cReal),'so within the setting, more compression always packs more fuel');rel(density(T.kMax,cReal),89,2e-2,'about 89 times at the ceiling');
});

// A box hull with a reactor, a tank and a heat converter of the diameter given.
const ship=(k,conv,gen=16)=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Tank');s.parts=[{k:'gen',c:[40,40,30],d:gen},{k:'fuel',c:[150,40,0],d:10,length:30,dir:[1,0,0],capsule:true,...(k>1?{compress:k}:{})},{k:'hdis',c:[220,40,0],d:conv}].map((p,i)=>({id:i+1,...p}));s.nextId=9;return s;};
const heatWarn=S=>S.warnings.filter(w=>w.code==='heat').map(w=>w.text).join(' / ');

test('the holding heat reaches the heat calculation: converters that were enough fall short, more converters clear it',()=>{
 /* 2026-12-10 #103 (fixture and bounds changed): every ship draws the built-in attitude control of its mass while turning (5e14 W a tonne) and the design's
    heat takes the turning case. The compressed tank weighs 1.36e6 t more, so its attitude draw rises by 6.8e20 W beside the 9.1e19 W holding heat: the
    rise is now bounded by the holding heat plus that attitude rise, and the converters are 7 m (enough before, 9.0e20 W) and 9 m (1.9e21 W) — were 5 and 6 m */
 /* 2026-12-21 #170 (fixture changed; user「8 倍」): the hull weighs eight times as much, so its built-in attitude control (5e14 W a tonne) alone asked more than the old reactor gave: the reactor is 24 m (was 16), the converters 10.6 m (enough before) and 14 m (was 7 and 9) */
 /* 2026-12-23 #183, #187 (fixture changed; user「燃料タンクの密度により外装の重量が変わるように」): turning draws a sixth of what it did (THRUSTER.supportTPerM3 follows the engines' thrust scale) and the hull's weight
    follows the tank, so the reactor is 16 m again and the converters 5.5 m (enough before: 4.4e20 W for 3.4e20) and 7 m (9.0e20 W for 6.1e20) — were 24, 10.6 and 14 m */
 const A=C.computeStats(ship(1,5.5)),B=C.computeStats(ship(30,5.5)),D=C.computeStats(ship(30,7));
 assert.equal(heatWarn(A),'','uncompressed: the converters carry the ship\'s heat');
 const W=C.tankHoldPower(ship(30,5.5).parts[1]),dA=B.draw.attitude-A.draw.attitude;rel(B.draw.tankHold,W,1e-9,'the holding power');assert.ok(B.draw.tankHold<B.heat.presets.reactor.supplyW,'the reactor can feed it');assert.ok(dA>0,'the heavier ship turns with more power');
 const a=A.heat.presets.reactor,b=B.heat.presets.reactor;assert.ok(b.gen-a.gen>=(W+dA)*(1-1e-6),`the heat to carry away rose by the holding heat (and the attitude rise) at least: ${b.gen-a.gen} vs ${W}+${dA}`);assert.ok(b.gen-a.gen<=(W+dA)*(1+C.HEAT.waste.reactor+KP)*1.1,`and by no more than it with what making it wastes (physics review 2026-12-09: not counted twice): ${b.gen-a.gen} vs ${W}+${dA}`);assert.ok(a.gen<a.cap&&b.gen>b.cap&&a.cap===b.cap,'the same converters: enough before, short with the holding heat');
 assert.match(heatWarn(B),/不足/,'the existing shortage warning');assert.equal(heatWarn(D),'','more converters: cleared');
});

test('compression clears the one-hour full-power warning',()=>{
 const code='full-power-fuel',A=C.computeStats(ship(1,22)),B=C.computeStats(ship(30,22));
 assert.ok(A.warnings.some(w=>w.code===code),'uncompressed: under an hour');assert.ok(A.fullPowerSeconds<3600);
 assert.ok(!B.warnings.some(w=>w.code===code),'compressed 30 times: over an hour');rel(B.fullPowerSeconds/A.fullPowerSeconds,30,1e-9,'thirty times the hours');
});

test('a saved compression: under the ceiling it stays, beyond it loads at the ceiling',()=>{
 const blank=JSON.parse(JSON.stringify(C.serialize(C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Tank')))),load=k=>C.deserialize({...blank,parts:[{id:1,k:'fuel',c:[150,40,0],d:10,length:30,dir:[1,0,0],capsule:true,compress:k}],nextId:2});
 for(const k of [2.25,3.9,4.5,100,220.92]){const s=load(k);assert.equal(s.parts[0].compress,k);assert.equal(s.consolidatedParts?.tankCompression,undefined);assert.equal(C.deserialize(JSON.parse(JSON.stringify(C.serialize(s)))).parts[0].compress,k,'round trip '+k);}
 for(const k of [220.93,500,1e9]){const s=load(k);assert.equal(s.parts[0].compress,T.kMax);assert.equal(s.consolidatedParts?.tankCompression,1);}
});

test('the new wording has English, and the Lawson wording is gone',()=>{
 const fs=require('node:fs'),g={};require('node:vm').runInNewContext(fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8'),{window:g,globalThis:g});const E=g.KS_EN,has=k=>Object.hasOwn(E.messages||{},k)||Object.hasOwn(E.terms||{},k);
 for(const k of [C.PARTS.fuel.desc,'上限を超える圧縮率→上限の圧縮率','圧縮率は {0} 倍までです。これを超えると、保持の熱が同じ容積の反応炉の出力を上回ります。','貯蔵量 {0} m³（圧縮していない状態の容積）。保持電力 {1}（同じだけの熱が貯蔵庫で出ます）。この熱に要る熱変換装置 {2} m³。保持だけで空になるまで {3} 日。上限は {4} 倍です。','貯蔵量 {0} m³。圧縮していないので、保持電力は要りません。上限は {1} 倍です。'])assert.ok(has(k),k);
 assert.match(C.PARTS.fuel.desc,/圧縮で点火することはありません/);
 for(const f of ['js/app.js','js/lang-en.js'])assert.ok(!/ローソン|Lawson/.test(fs.readFileSync(path.join(root,f),'utf8')),f+' no longer speaks of the Lawson criterion');
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(app,/data-tanklog/,'the logarithmic slider');
 /* regression review 2026-12-09: letting go of the slider (change) must end the drag; its range has no data-sl, so the change listener names it */
 assert.match(app,/addEventListener\('change', e => \{\s*const k = e\.target\.dataset\.sl; if \(!k && e\.target\.dataset\.tanklog == null\) return;[^\n]*\n\s*if \(dragSnap\) \{ endDrag\(\);/,'the change listener ends the slider\'s drag');assert.ok(!/C\.tankLawson/.test(app));
});
