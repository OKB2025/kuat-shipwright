// 2026-12-07 Q-20 (user: 「設計画面の給電見積り自体をなくして」「艦隊戦の健全時の加速」): the operating section's 実加速 row (the selected
// power preset) is now the single 加速 row of 艦隊戦（健全時）. Test 3 still fails before this line on the older harness gap (renderStrip
// calls designUIMetrics, which setup() does not extract; failing on main 42e46e1c too).
// 2026-12-05 fixture changed (parts consolidation, decision 1 and P-1): the feed pump (k 'pump') is retired and only a hypermatter tank
// feeds a reactor, so the underpowered ship carries a small tank (k 'fuel') where it had the pump; with none its reactor gives no power.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function setup(){
 const c=vm.createContext({console,navigator:{language:'en-US'}}),manifest=JSON.parse(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/window\.KS_FILES=(\{[^\n]+\});/)[1]);
 for(const f of [...manifest.data,manifest.core,'js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c,{filename:f});const run=code=>vm.runInContext(code,c);
 c.document={addEventListener(){},querySelectorAll:()=>[]};/* 2026-12-28 the hexagon listens */
 run(`const C=Core;let ship=C.newShip({L:80,W:50,H:30,plan:'rect',sec:'rect'},'Underpowered catalogue');ship.parts=[{id:1,k:'gen',c:[60,15,0],d:1},{id:2,k:'engineCore',c:[30,15,0],d:4,length:8,dir:[-1,0,0],reactor:1,ratedInputW:1e20,propulsionModelVersion:1,driveProfileId:'standard',machineryGradeId:'dense'},{id:3,k:'engine',c:[1,15,0],d:2,nozzleLength:2,dir:[-1,0,0],machineryId:2,propulsionModelVersion:1},{id:4,k:'shield',c:[45,15,8],d:4},{id:9,k:'inertial',c:[68,15,12],d:8},{id:10,k:'integrity',c:[68,15,-12],d:8},{id:11,k:'fuel',c:[60,15,-3],d:.3}];ship.fits=[{id:5,k:'twin40',p:[50,30,0],a:2,ped:0},{id:6,k:'ion',p:[40,30,0],a:2,ped:0},{id:7,k:'pd',p:[30,30,0],a:2,ped:0},{id:8,k:'twin40',p:[20,30,0],a:2,float:true}];ship.links=[{kind:'power',from:'p1',to:'p2',cap:1e20}];ship.nextId=9;let S=C.computeStats(ship);const st={tab:'mod'},elements={statstrip:{innerHTML:''},pinfo:{innerHTML:''}},$=q=>elements[q.slice(1)]||null,renderInspBar=()=>{},renderSelStrip=()=>{},selItem=()=>null,armMode=()=>false,esc=String,num=(n,d=0)=>Number(n).toFixed(d),ja=String,sci=String,fLen=v=>v+' m',fMass=v=>v+' t',fW=v=>v+' W',fG=v=>Math.round(v)+' G',fTT=v=>v+' TT',fPct=v=>Math.round(v*100)+'%',fCr=v=>v+' cr',rgb=()=>'',inspectionHTML=()=>'',craftCombatHTML=()=>'',craftSystemsHTML=()=>'',bandRatesHTML=()=>'',skinFacesHTML=()=>'',referenceAircraftSettingHTML=()=>'';`);
 for(const [start,end]of [['function renderStrip()','// v22 Store stations'],['function renderPanelInfo()','function '],['function referenceStatsHTML()','// Fire per second']]){const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);run(app.slice(a,b));}
 return run;
}
const plain=v=>JSON.parse(JSON.stringify(v));
test('underpowered COMBAT propulsion stays stopped while catalogue acceleration uses the installed engineering maximum',()=>{
 const run=setup();assert.equal(run('S.accelG'),0);assert.equal(run('C.engineTransmission(ship).routes.every(r=>r.ok)'),true);assert.equal(run('C.engineDriveRoutes(ship).routes.every(r=>r.ok)'),true);assert.equal(run('S.info[3].vent'),true);assert.equal(run('S.propulsion.engines[0].reasons.includes("power-shortage")'),true);assert.ok(run('S.ratedAccelMps2')>0);const before=run('C.publicJSON({stats:S,design:ship})'),actual=run('S.propulsion.actualInputW'),rated=run('Math.min(S.ratedAccelMps2,S.maximumAccelMps2)/C.G0');assert.ok(rated>0);assert.equal(run('catalogStats(S).accelG'),rated);assert.equal(run('catalogStats(S).power'),run('ship.parts.filter(C.isReactor).reduce((n,p)=>n+C.reactorPower(p),0)'));assert.equal(run('S.propulsion.actualInputW'),actual);assert.equal(run('C.publicJSON({stats:S,design:ship})'),before);
});
test('maximum shield capacity and every valid mounted barrel volley are independent of charge and operating allocation',()=>{
 const run=setup();const max=plain(run('catalogStats(S)'));assert.equal(max.shieldCapacity,run('C.SHIELD_FIELD.capacityS*catalogStats(S).power'))/* 2026-11-30 expectation changed (shield redesign; physics review: the catalogue showed the generators' load): the field is ten seconds of the plant's output (was C.shieldLoad of the generator) */;assert.equal(max.shieldP,max.power)/* 2026-12-11 expectation changed (user「シールドのサイズで変わるのは発生時の排熱量」, then「予約をやめる」): the refill draw is the plant's whole output; the generator's volume × K.shieldW no longer caps it (was C.partVolume(ship.parts[3])*C.K.shieldW) */;const volley=run('ship.fits.filter(f=>!f.float).reduce((n,f)=>n+(C.fitSpec(f).tt||0)+(C.fitSpec(f).ion||0),0)');assert.equal(max.allGunVolleyTT,volley);assert.equal(max.heavyAlpha,430);assert.ok(max.allGunVolleyTT>=run('S.alphaTot+S.ionTot'));assert.ok(max.shieldCapacity>=run('S.shieldCapacity'));
 run('S.coreRate=0;S.rc=0;S.shieldP=0;S.shieldCapacity=0;S.alphaTot=0;S.ionTot=0;S.chargeInfo={};');assert.equal(run('catalogStats(S).allGunVolleyTT'),volley);assert.equal(run('catalogStats(S).shieldCapacity'),max.shieldCapacity);
});
test('header, basic specifications, editor facts and reference card consistently show MAX while the operating section remains actual',()=>{
 const run=setup(),maxG=run('fG(catalogStats(S).accelG)'),before=run('C.publicJSON(S)');run('renderStrip();renderPanelInfo()');assert.match(run('elements.statstrip.innerHTML'),new RegExp('最大加速</i><b>'+maxG));assert.ok(run('elements.pinfo.innerHTML').includes('最大加速 '+maxG));const html=run('specHTML(S)'),catalogue=html.match(/data-catalog-specs>([\s\S]*?)<\/dl>/)[1],operating=html.match(/data-operating-specs>([\s\S]*?)<\/dl>/)[1];assert.ok(catalogue.includes(maxG));assert.doesNotMatch(catalogue,/実加速/);assert.match(operating,/<dt>加速<\/dt><dd>0 G/);assert.ok(run('referenceStatsHTML()').includes(maxG));assert.equal(run('C.publicJSON(S)'),before);
});
test('catalogue acceleration respects both rated and structural limits and the explanatory labels translate',()=>{
 const run=setup();assert.equal(run('designAccelerationG({propulsion:{ratedAccelMps2:100,accelerationLimitMps2:200}})'),run('100/C.G0'));assert.equal(run('designAccelerationG({propulsion:{ratedAccelMps2:200,accelerationLimitMps2:100}})'),run('100/C.G0'));
 // 2026-12-07 Q-20 expectation changed (physics and regression reviews of Q-20): '運転時の兵装充電 25%', '運転状態（選択中の条件）' and
 // 'シールド実出力' are no longer shown (the operating estimate is gone) and their English entries are removed; the section that
 // replaces them, 艦隊戦（健全時） with its 加速 row and note, is checked instead.
 // 2026-12-11 expectation changed (user「シールドについては固定の強度なのでシールドジェネレーターの警告文が違う」): the row 'シールド強度（最大）' with
 // '<shield power> · 蓄積 <J> J' (the retired area × target strength) is now 'シールド容量' (ten seconds of output) and 'シールドの再充填の熱'; their texts are checked instead.
 for(const text of ['最大加速','シールド容量','反応炉出力の 10 秒分（発生器の大きさによらない）','再充填の熱','充填の 12%','発生器が小さいほど熱い · 余裕の 0.50 倍','定格推力・構造強度・慣性制御の上限','艦隊戦（健全時）','加速','艦内設備・冷却へ給電した残りで機関を全開にしたとき','艦のカタログ最大性能','カタログ最大性能。各装置を個別に最大出力で使用した値です。同時運転時は給電・伝達・冷却の制限を受けます。'])assert.doesNotMatch(run('KSI18n.t('+JSON.stringify(text)+')'),/[\u3040-\u30ff\u3400-\u9fff]/,text);
});

// 2026-12-28 expectation changed (user「性能の六角形のグラフは今のシステムに即してないのでは？」, 「この形で作る」): scores(S) and its axis 耐久 are gone; the hexagon reads the design's battle profile (tests/stat-hexagon-2026-12-28.cjs). What this
// test kept, that the figures shown do not follow the thrust the editor happens to run at, is checked on the hexagon's own.
test('the performance hexagon reads the battle profile, not the thrust the editor runs at',()=>{
 const run=setup();assert.match(run('hexHTML()'),/計算しています/,'no profile yet: no figures are made up');run(`const listedSaves=[],savesSeen=true,undoStack=[],LS={get:()=>null,set(){}},eng={profile:C.fleetProfile(S,ship.name,ship),profileGen:1,statsGen:1},R=Rts,YardEngineClient={request:()=>new Promise(()=>{})};`);
 const expected=plain(run('hexModel().mine'));run('S.aThrust=1e99;S.thrustG=1e99;S.accelG=1e99;HEX.rec.p=null;');assert.deepEqual(plain(run('hexModel().mine')),expected);
});
