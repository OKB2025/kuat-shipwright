// 2026-12-27 (user「各艦の地上車両の重量やその補給物資も想定搭載で出させて」, docs/planned-vehicle-supplies-2026-12-27.md) The planned load weighs the ground vehicles and the droids and what is stowed for them; a battle weighs the vehicles a ship really carries.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,t,m)=>assert.ok(Math.abs(a-b)<=t,`${m||''} ${a} vs ${b}`),read=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',f))));
const P=C.PLANNED_STORES,LOOSE=C.SPARE_ROUND.massT/C.SPARE_ROUND.volumeM3,plan=(heavy,more={})=>C.plannedLoadFigures({plannedGround:[{kind:'troops',count:100,heavy,...more.unit}],...more.ship},null);

test('the table of vehicle loads is what the bundled designs weigh and hold',()=>{
 const keys=Object.keys(data.blueprints).filter(k=>data.blueprints[k].ground);assert.ok(keys.length>=34);
 for(const k of Object.keys(C.VEHICLE_LOADS))assert.ok(keys.includes(k),k+' is bundled');
 for(const k of keys){const q=C.VEHICLE_LOADS[k];assert.ok(q,`${k}: add it to VEHICLE_LOADS (js/core.js)`);
  const p=read(k+'/battle.json.gz').profile,g=data.blueprints[k].ground,s=p.systems,rounds={};for(const o of C.craftOrdnance(C.deserialize(read(k+'/design.json.gz'))))rounds[o.kind]=(rounds[o.kind]||0)+o.n;
  const like=(a,b,w)=>assert.ok(Math.abs(a-b)<=.05*Math.max(a,b)+1e-9,`${k} ${w}: the table has ${a}, its design ${b}. Set VEHICLE_LOADS (js/core.js) by the design, bump EXAMPLE_PROFILE_VERSION and refresh the examples`);
  like(q.massT,g.mass,'mass');q.dims.forEach((d,i)=>like(d,g.dims[i],'size'));like(q.gasM3,s.laserGasSeconds*s.gasTTs/C.LASER_GAS_TT_M3,'laser gas');like(q.fuelM3||0,p.fuel?.volumeM3||0,'fuel m³');like(q.fuelT||0,(p.fuel?.massKg||0)/1000,'fuel t');assert.deepEqual(plain(q.rounds||{}),rounds,k+' rounds');}
});
test('a vehicle is known by its name or type; one without a design is estimated and says so; an entered mass wins',()=>{
 const of=(name,more)=>{const v=C.vehicleLoad({name,dims:[8,4,3],...more});return [v.source,v.ref];};
 for(const [n,k] of [['AT-AT 全地形対応装甲トランスポート','at_at'],['AT-ACT','at_act'],['AT-ST/A','at_st_a'],['AT-ST 全地形偵察トランスポート','at_st'],['ヘイルファイア級','ig_227'],['OG-9 ホームワールド・スパイダー・ドロイド','og_9'],['SPHA-T','spha_t'],['A6 ジャガーノート','havw_a6'],['MAVr A7 Broadsword (Railcannon)','broadsword_mavr_rail']])assert.deepEqual(of(n),['same',k],n);
 assert.deepEqual(of('x',{type:'atte'}),['same','at_te']);assert.equal(of('自分の戦車')[0],'near');
 const bike=C.vehicleLoad({name:'74-Z スピーダー・バイク',dims:[3.3,1.5,1.5]}),q=C.VEHICLE_LOADS.barc_speeder,k=3.3*1.5*1.5/q.dims.reduce((a,b)=>a*b,1);assert.equal(bike.source,'near');assert.equal(bike.ref,'barc_speeder');near(bike.massT,q.massT*k,.06);assert.deepEqual(plain(bike.ord),[]);
 const typed=C.vehicleLoad({name:'AT-AT',dims:[20,7,22],massT:500});assert.equal(typed.massT,500);assert.equal(typed.source,'given');assert.equal(typed.gasM3,C.VEHICLE_LOADS.at_at.gasM3,'what it holds stays the design\'s');
});
test('a design loaded into the row gives its own mass and load',()=>{
 const d=C.deserialize(read('at_pt/design.json.gz')),snap=C.designCraftSnapshot(d,C.computeStats(d),'save:own'),v=C.vehicleLoad({name:'Mine',dims:snap.dims,design:snap}),q=C.VEHICLE_LOADS.at_pt;
 assert.equal(v.source,'design');near(v.massT,q.massT,.05*q.massT);near(v.gasM3,q.gasM3,.05*q.gasM3);assert.equal(v.ord.reduce((n,[,m])=>n+m,0),2);
});
test('the vehicles, their rounds, gas, fuel and spare parts are in the planned load, each once',()=>{
 const L=plan([{name:'IG-227',dims:[9,11,8],count:10},{name:'SPHA-T',dims:[60,25,25],count:2}]),bare=plan(undefined),h=C.VEHICLE_LOADS.ig_227,s=C.VEHICLE_LOADS.spha_t,cmsl=C.ORDNANCE.cmsl.mass,vT=10*h.massT+2*s.massT;
 near(L.vehicleT,vT,1e-6);assert.equal(L.need.rounds.count,10*30*P.missileSorties);near(L.need.rounds.t,10*30*P.missileSorties*cmsl,1e-9);near(L.need.rounds.m3,L.need.rounds.t/LOOSE,1e-9);
 near(L.need.gas.m3,(10*h.gasM3+2*s.gasM3)*P.gasSorties,1e-9);near(L.need.gas.t,L.need.gas.m3*C.STORE_KINDS.gas.tM3,1e-6);near(L.need.fuel.t,2*s.fuelT*P.fuelSorties,1e-6);near(L.need.fuel.m3,2*s.fuelM3*P.fuelSorties,1e-6);
 near(L.need.parts.t,vT*P.partsPct/100*P.groundDays,1e-6);near(L.need.parts.m3,L.need.parts.t/LOOSE,1e-6);
 // rounds, gas and supplies lie in shares of the stores that the design's mass holds already; the fuel and the parts in the free share, which weighs nothing
 near(L.addT-bare.addT,vT+L.need.fuel.t+L.need.parts.t,1e-6);assert.deepEqual(plain(L.need.supply),plain(bare.need.supply),'the crews are among the troops');
 assert.deepEqual(plain(L.vehicleNeed.fuel),plain(L.need.fuel));
});
test('droids weigh, and their spare parts; soldiers\' supplies are not for them',()=>{
 const L=C.plannedLoadFigures({plannedGround:[{kind:'droids',count:1000}]},null);near(L.droidT,1000*P.droidT,1e-9);near(L.need.parts.t,L.droidT*P.partsPct/100*P.groundDays,1e-9);near(L.addT,L.droidT+L.need.parts.t,1e-9);assert.equal(L.need.supply.t,0);assert.deepEqual(plain(L.missing.mass),[]);
});
test('the share of spare parts is set per design; the parts lie in what the fuel leaves free',()=>{
 const heavy=[{name:'SPHA-T',dims:[60,25,25],count:2}],stores=(o,S)=>C.plannedLoadFigures({plannedGround:[{kind:'troops',count:0,heavy}],plannedStores:o},S);
 assert.equal(stores({partsPct:0}).need.parts.t,0);near(stores({partsPct:1}).need.parts.t,2*C.VEHICLE_LOADS.spha_t.massT*.15,1e-6);assert.equal(C.plannedStoresOf({plannedStores:{partsPct:500}}).partsPct,100);
 const s=C.newShip({L:600,W:200,H:100},'T');s.plannedGround=C.normalizeGroundForces([{kind:'troops',count:0,heavy}]);s.plannedStores={partsPct:.5};assert.equal(C.deserialize(plain(C.serialize(s))).plannedStores.partsPct,.5,'saved and read back');
 const need=stores().need,S=free=>({mass:1e6,stores:{freeM3:free,fuelM3:free}}),just=need.fuel.m3+need.parts.m3;assert.equal(stores(undefined,S(just+1)).short.parts,undefined);assert.ok(stores(undefined,S(just-1)).short.parts>0);assert.equal(stores(undefined,S(just-1)).short.fuel,undefined,'the fuel goes in first');
});
test('in a battle a ship weighs the vehicles it carries, and its own manifest starts with those its design plans',()=>{
 const rec=data.designs.venator,ship=ground=>{const w=R.createWorld({mode:'test',region:'kuat',seed:3,sensors:false,designs:[rec],sides:[{faction:'republic',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'a',tgs:[{name:'b',ships:[{design:'venator',name:'V',ground}]}]}]},{ctgs:[]}]});return [...w.units.values()][0];};
 const heavy=[{name:'AT-TE 全地形戦術攻撃トランスポート',dims:[22,6,10],count:20},{name:'SPHA-T',dims:[60,25,25],count:2}],plan=C.designPlannedLoad({plannedGround:[{kind:'troops',count:0,heavy}]}).ground,rows=R.canonGround(plan,'republic',0),t={};
 for(const r of rows)for(const [k,n] of Object.entries(R.regimentTotals(r).vehicles))t[k]=(t[k]||0)+n;assert.deepEqual(t,{atte:20,spha:2});
 const L=C.plannedLoadFigures({plannedGround:plan},null),none=ship([]),some=ship(rows);near(some.loadTonnes-none.loadTonnes,L.addT,1,'as much as the plan puts in');assert.ok(some.p.propulsion.massKg>none.p.propulsion.massKg);
 const other=R.canonGround(C.designPlannedLoad({plannedGround:[{kind:'droids',count:0,heavy:[{name:'LAAT/i',dims:[17,17,6],count:1},{name:'自分の戦車',dims:[8,4,3],count:1},{name:'A6 ジャガーノート',dims:[50,14,31],count:1}]}]}).ground,'republic',0);
 assert.deepEqual(plain(Object.assign({},...other.map(r=>R.regimentTotals(r).vehicles))),{juggernaut:1},'a gunship is no AAT, and a vehicle nobody knows stays out');
});
test('the panel shows the vehicles and their supplies, in English too, and takes figures made before them',()=>{
 const vm=require('node:vm'),cx=vm.createContext({navigator:{language:'en-US'}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),a=app.indexOf('let plannedSaves=null;'),b=app.indexOf('function plannedEdit(',a),jp=/[぀-ヿ㐀-鿿]/;assert.ok(a>0&&b>a);
 vm.runInContext(`const C=Core,esc=s=>String(s),num=(v,d)=>Number(v).toFixed(d||0),fMass=t=>Number(t).toFixed(1)+' t',ja=v=>String(Math.round(v));var ship,S;const savedFoldOptions=(l,f)=>l.map(f).join(''),foldPick=s=>s;`+app.slice(a,b),cx);
 const s=C.newShip({L:600,W:200,H:100},'T');s.plannedGround=C.normalizeGroundForces([{kind:'troops',name:'A',count:100,heavy:[{name:'AT-AT',dims:[20,7,22],count:4},{name:'Tank',dims:[8,4,3],count:2},{name:'Own',dims:[8,4,3],massT:30,count:1}]},{kind:'droids',name:'B',count:50}]);
 const S=C.computeStats(s);assert.equal(S.plannedLoadT,S.planned.addT);near(S.planned.full.massT,S.mass,1e-6*S.mass);cx.ship=s;cx.S0=S;vm.runInContext('ship=globalThis.ship;S=S0;',cx);
 const html=vm.runInContext('plannedLoadHTML()',cx);for(const w of ['地上車両の重さと補給物資','17978.6 t','71914.4 t'/* 2026-12-27 the AT-AT with the solids of #191; was 18188.9 and 72755.6 */,'作例「AT-AT」','入力した値','車両とドロイドの予備部品'])assert.ok(html.includes(w),w);assert.match(html,/推定（大きさの近い作例/);
 for(const text of html.split(/<[^>]*>/))if(text.trim())assert.doesNotMatch(cx.KSI18n.t(text.trim()),jp,text);for(const w of S.warnings.filter(w=>/^planned/.test(w.code||'')))assert.doesNotMatch(cx.KSI18n.t(w.text),jp,w.text);
 const old=plain(S);for(const k of ['vehicleRows','vehicleNeed','droids','droidT'])delete old.planned[k];delete old.planned.need.parts;delete old.planned.have.parts;cx.S0=old;vm.runInContext('S=S0;',cx);assert.match(vm.runInContext('plannedLoadHTML()',cx),/想定搭載/);
});
test('the hyperdrive classes the user set hold on the bundled designs as they weigh now',()=>{
 // user 2026-12-11「ハイパードライブはこのサイズで2.0に合わせて」 (the Dreadnought), 2026-12-27「インペリアルは2に、ヴェネターは1に作り直して」. A change of the ships' mass moves every class (docs/hyperdrive-baseline-2026-12-27.md): set ISD_HYPER_BASELINE by the Dreadnought's new mass then.
 for(const [k,want] of [['dreadnaught',2],['imperial',2],['imperial2',2],['venator',1]]){const got=read(k+'/prepared.json.gz').displayStats.hyperClass;near(got,want,.01*want,k);}
});
test('the Venator holds the vehicles of its nine air assault battle groups',()=>{
 // user 2026-12-27「共和国の主要な戦力投射はアクラメイターとヴェネター」; a battle group is 10 TX-130, 2 AT-TE, 4 AV-7, 4 BARC and 4 AT-RT.
 const S=read('venator/prepared.json.gz').displayStats,v=S.plannedAviation.vehicles;
 assert.deepEqual(plain(v.map(r=>[r.count,r.embarked])),[[90,90],[18,18],[36,36],[36,36],[36,36]]);assert.deepEqual(Object.keys(S.planned.short),['rounds']);near(S.planned.short.rounds,17760.83,.01,'rounds');/* 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」, docs/table-craft-to-designs-2026-12-28.md): the forty LAAT/i and ten LAAT/c are designs, whose 14 and 4 missiles a sortie are counted for ten sorties; the rows of figures had none. Everything else has its room, as before. Was: nothing short. */near(S.planned.vehicleT,115810.2,1,'vehicles');/* 2026-12-27 (expectation changed): the vehicles with the solids of #191, the AT-TE 3,640.3 t (was 4,379.8); was 132,197.4 */
});
