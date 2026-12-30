const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const B=require('./helpers/bundled-craft.cjs');// 2026-12-20 #163 C: the retired built-in craft types' bundled designs
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function section(start,end){const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);return app.slice(a,b);}
function setup(){const c=vm.createContext({console});vm.runInContext(`
 const C={PARTS:{lifeSupport:{name:'生命維持'},ejectSeat:{name:'射出座席'},navComputer:{name:'航法'},targetComputer:{name:'照準'},maneuver:{name:'姿勢制御'},laserGas:{name:'レーザーガス'},landingGear:{name:'着陸脚'}},COST_CATS:{power:'動力',crew:'乗員'},isCraft:()=>true,clamp:(n,a,b)=>Math.max(a,Math.min(b,n))};
 const num=(n,d=0)=>Number(n).toFixed(d),esc=s=>String(s).replace(/[<>]/g,''),fPct=n=>Math.round(n*100)+'%',fW=n=>n+' W',fCr=n=>n+' cr';
 const ship={parts:[{id:1,k:'cockpit',seats:1},{id:2,k:'laserGas'}]},st={sel:{list:'parts',id:1}},history=[];
 const selItem=()=>ship.parts[0],editSel=fn=>fn(selItem()),mutate=(label,fn)=>{history.push(JSON.stringify(ship));fn();},renderPanel=()=>{};
 const R={craftPrice:()=>({source:'blueprint',total:12000,build:11000,crew:1000,by:{power:11000,crew:1000}})};
 `,c);vm.runInContext(section('const CRAFT_SYSTEM_KEYS=','function renderSpecTargets()'),c);return code=>vm.runInContext(code,c);}
test('systems card exposes endurance and equipment without claiming a TIE has a hyperdrive',()=>{
 const run=setup(),html=run(`craftSystemsHTML({craftSystems:{managed:true,crew:1,suitSeats:1,lifeSupportHours:4,ejectionSeats:1,targetRatio:1,maneuverRatio:1,laserGasSeconds:600,power:12,landingReady:true,landingSupport:14.3,navReady:true}})`);
 assert.match(html,/4\.0 時間/);assert.match(html,/600\.0 秒の連続射撃/);assert.match(html,/ハイパードライブなし/);assert.match(html,/乗員物資/);assert.doesNotMatch(html,/宇宙服で運用|生命維持/);/* 2026-12-08 #82 (user「生命維持装置は…廃止」「「生命維持」の概念は乗員物資と燃料による制限に切り替わる」): was /宇宙服で運用/; with no life-support device there is nothing a suit does without, and the row reads 乗員物資 */assert.doesNotMatch(html,/NaN|undefined/);
});
test('cockpit seats and suit edits persist through the normal undo transaction',()=>{
 const run=setup();assert.doesNotMatch(run('cockpitEquipmentHTML(selItem())'),/data-cockpit-suit/);/* 2026-12-08 #82: was match; the suit switch is no longer shown (it changed only what the retired life-support device had to carry). The stored flag is still edited and undone as before, for saved designs. */
 assert.equal(run('editCockpitEquipment({dataset:{cockpitSuit:""},checked:true})'),true);assert.equal(run('selItem().suit'),true);assert.equal(run('history.length'),1);
 run('editCockpitEquipment({dataset:{cockpitSeats:""},value:"3.4"})');assert.equal(run('selItem().seats'),3);
 run('editCockpitEquipment({dataset:{cockpitSeats:""},value:""})');assert.equal(run('history.length'),2);
 run('editCockpitEquipment({dataset:{cockpitSuit:""},checked:false})');assert.equal(run('selItem().suit'),undefined);
 assert.equal(run('JSON.parse(history[0]).parts[0].suit'),undefined);
});
// 2026-12-30 (user「航空隊の編成や地上部隊は数を入れるのではなく部隊単位で入れる」; docs/battle-prep-2026-12-30.md): the price of a squadron by itself left the preparation with the squadron's own row; a ship's cost with its craft is still told (voyShipCostHTML).
