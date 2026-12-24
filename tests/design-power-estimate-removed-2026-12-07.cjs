// 2026-12-07 Q-20 (docs/judgment-audit-2026-12-04.md; user「設計画面の給電見積り自体をなくして」「反応炉の最大出力分」「艦隊戦の健全時の加速」):
// the designer no longer shows the 戦闘 / 最大出力 power estimates of the old power rules (reactor 120% / 140%, weapons ×1.25 first);
// its heat warning is judged at the reactor's full output under the battle's own power policy; its acceleration (S.aEff, S.accelG) is
// the fleet battle's healthy acceleration. This replaces tests/ui-phase1-power-bar-ui.cjs, whose 戦闘時 power bar is gone.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function extract(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let end=app.indexOf('}',m.index);end>=0;end=app.indexOf('}',end+1)){const s=app.slice(m.index,end+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),plain=x=>JSON.parse(JSON.stringify(x));
// Guns and a shield that the old 戦闘 estimate fed first (weapons ×1.25 at 120%): it left the engines nothing (on 7eb24f04 this design's
// S.aEff is 0 while the battle's healthy plan is 75.6 m/s²). The reactor is d 4: at d 1 it cannot feed even the ship's own systems in battle.
function armed(){const ship=C.newShip({L:80,W:50,H:30,plan:'rect',sec:'rect'},'Q-20 fixture');
 ship.parts=[{id:1,k:'gen',c:[60,15,0],d:4},{id:2,k:'engineCore',c:[30,15,0],d:4,length:8,dir:[-1,0,0],reactor:1,ratedInputW:1e20,propulsionModelVersion:1,driveProfileId:'standard',machineryGradeId:'dense'},{id:3,k:'engine',c:[1,15,0],d:2,nozzleLength:2,dir:[-1,0,0],machineryId:2,propulsionModelVersion:1},{id:4,k:'shield',c:[45,15,8],d:4},{id:11,k:'fuel',c:[60,15,-3],d:.3}];
 ship.fits=[{id:5,k:'twin40',p:[50,30,0],a:2,ped:0},{id:6,k:'twin40',p:[40,30,0],a:2,ped:0}];ship.nextId=12;return ship;}
const S=C.computeStats(armed());

test('Core: the designer sees the cruise and the reactor\'s full output; the old 戦闘 / 最大出力 are hidden sizing cases',()=>{
 const R=C.HEAT_PRESETS.reactor;assert.equal(R.name,'反応炉の最大出力');assert.equal(R.hidden,undefined);assert.deepEqual(plain({mode:R.mode,eng:R.eng,sh:R.sh,wpn:R.wpn,sw:R.sw}),{mode:'systems-first',eng:1,sh:1,wpn:1,sw:1});
 assert.equal(C.POWER_MODES['systems-first'].max,1,'the reactor at 100%, as in battle');assert.equal(C.HEAT_PRESETS.combat.hidden,true);assert.equal(C.HEAT_PRESETS.max.hidden,true);
 assert.deepEqual(Object.keys(S.heat.presets).sort(),['cruise','reactor']);
 const e=S.heat.presets.reactor;assert.ok(e.supplyW>0);assert.ok(Math.abs(e.drawW-e.supplyW)<=e.supplyW*1e-9,`the reactor is at its full output: ${e.drawW} of ${e.supplyW}`);
});
test('Core: the heat warning is at the reactor\'s full output only',()=>{
 const heat=S.warnings.filter(w=>w.code==='heat').map(w=>w.text);assert.ok(heat.some(t=>t.startsWith('反応炉の最大出力で廃熱')),heat.join('\n'));
 assert.ok(!heat.some(t=>/戦闘負荷|^最大出力で/.test(t)),'no 戦闘負荷 warning and no 最大出力 note');
});
test('Core: the design\'s acceleration is the fleet battle\'s healthy acceleration',()=>{
 assert.equal(S.propulsion.basis,'healthy-battle');assert.equal(S.propulsion.preset,undefined);
 const battle=C.healthyMotionPlan(C.fleetProfile(S,'Q-20 fixture',armed())).accelerationMps2;assert.ok(battle>0,'the guns and shield do not starve the engines in battle');
 assert.equal(S.aEff,S.propulsion.fundedAccelerationMps2);assert.ok(Math.abs(S.aEff-battle)<=battle*1e-12,`${S.aEff} vs ${battle}`);assert.equal(S.accelG,S.aEff/C.G0);
 assert.ok(Math.abs(S.propulsion.actualAccelMps2-S.aEff)<=S.aEff*1e-12,'the preview shows that same solution');
});
test('UI: no 戦闘時 power bar, no 運転状態, no 運転時の兵装充電; the 性能 panel shows the battle\'s acceleration',()=>{
 for(const gone of ['function combatPowerBarHTML','function combatPowerSegments','COMBAT_ENGINE_SHARE','data-design-metric="power-bar"','運転時の兵装充電','運転状態（選択中の条件）','電力配分（戦闘時）','機関は戦闘時の想定負荷'])assert.ok(!app.includes(gone),gone);
 const spec=extract('specHTML');assert.match(spec,/<h4>艦隊戦（健全時）<\/h4>\s*<dl class="kv" data-operating-specs><div><dt>加速<\/dt><dd>\$\{fG\(operating\.accelG\)\}/);
 const m=extract('designUIMetrics');assert.doesNotMatch(m,/combatPower|戦闘時の電力配分/);
});
test('UI: the propulsion preview is S.propulsion without a Worker request; no preset buttons; the heat panel offers cruise and the reactor\'s full output',()=>{
 assert.ok(!/request\('propulsionPreview'/.test(app),'no request to the Worker');assert.ok(!fs.readFileSync(path.join(root,'js/engine.js'),'utf8').includes("'propulsionPreview'"),'and no handler');
 const ui=vm.createContext({});vm.runInContext(`let S={propulsion:{basis:'healthy-battle',actualInputW:7}},ship={};const eng={gen:2,statsGen:2},enginePending=()=>false,st={heatPreset:'max'};${extract('propulsionPreviewForUI')}`,ui);
 assert.equal(vm.runInContext('propulsionPreviewForUI()===S.propulsion',ui),true);vm.runInContext('eng.statsGen=1',ui);assert.equal(vm.runInContext('propulsionPreviewForUI()',ui),null,'stale statistics show nothing');
 assert.doesNotMatch(extract('propulsionFiguresHTML'),/data-heat-preset/);
 const heat=extract('heatHTML');assert.match(app,/const HEAT_PANEL_PRESETS=\['cruise','reactor'\];/);assert.match(heat,/HEAT_PANEL_PRESETS\.includes\(st\.heatPreset\)\?st\.heatPreset:'reactor'/,'an old 戦闘 / 最大出力 choice opens on the reactor\'s full output');
});
// 2026-12-07 physics review of Q-20 (a39d6990): at the reactor's full output the draw is the supply, so supply − draw left a rounding
// remainder (2.01e8 W of a 3.84e23 W plant) in the heat panel's 反応炉の余力 and the warning; the turret room still showed a 再充電の目安
// from S.rc (the old combat estimate's weapon share); English entries of the removed labels were left (regression review).
test('the reactor\'s spare output has no rounding remainder; no 再充電の目安; no English entries for the removed labels',()=>{
 assert.equal(C.heatSpareW({supplyW:3.84e23,drawW:3.84e23-2.01e8}),0,'a remainder within 1e-9 of the supply is 0');assert.equal(C.heatSpareW({supplyW:1e10,drawW:4e9}),6e9);assert.equal(C.heatSpareW({supplyW:1e10,drawW:2e10}),0);assert.equal(C.heatSpareW(null),0);
 assert.equal(C.heatSpareW(S.heat.presets.reactor),0,'this fixture uses its whole reactor at full output');
 const at=app.indexOf("'反応炉の余力'"),panel=app.slice(at,at+80);assert.match(panel,/^'反応炉の余力',fW\(C\.heatSpareW\(e\)\)/);/* 2026-12-23 #192 (user「反応炉は基本車両には搭載しない方針で」): the row is named 充電区画の余力 in a design without a reactor, so the label is one side of a choice; the figure is the same */
 const room=extract('turretCompartmentHTML');assert.ok(!room.includes('再充電の目安')&&!/\bS\.rc\b/.test(room),'no recharge estimate from S.rc');
 const en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');for(const gone of ['"電力配分（戦闘時）"','"戦闘時の電力配分"','"戦闘時の電力配分：{0}"','"兵装充電 {51}"','"兵装充電 {5}"',"'運転状態（選択中の条件）'","'実加速'","'シールド実出力'","'運転時の兵装充電'",'機関は戦闘時の想定負荷','再充電の目安 {1}'])assert.ok(!en.includes(gone),gone);
});
