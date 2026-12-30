// 2026-12-30 The third text review (「ゲーム内の日本語校正 第3版」; docs/text-review-3-2026-12-30.md): what the screen says of the controls and the rules is what the game does.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),core=read('js/core.js'),page=read('index.html');
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)+'\n';};
const x=vm.createContext({console,structuredClone,performance,navigator:{language:'en-US'}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),x,{filename:f});
const run=s=>vm.runInContext(s,x),T=run('KSI18n.t'),noJa=s=>{assert.doesNotMatch(T(s),/[\u3040-\u30ff\u3400-\u9fff]/,`${s} => ${T(s)}`);};run('var C=Core,R=Rts;');
test('the gamepad help names the buttons as they are bound',()=>{
 const l=app.split('\n').find(l=>l.includes("prev: 'wnext'"));assert.match(l,/select: 'pause'/);assert.match(l,/l3: trialRolls\(\) \? 'wnext' : 'missile'/);
 assert.match(page,/ゲームパッドは、R2 が射撃、B が射撃2、L1 が次の武装、Back が一時停止。/);assert.ok(!page.includes('Back が次の武装'));
});
test('the list of weapons says of 「すべて」 that the trench rows go on by themselves, where there are any',()=>{
 const src=app.match(/k==='all'\?(trialShipGuns\(\)\?.*?'第1・第2の引き金の砲をまとめて撃つ')/)[1],say=(ship,trench)=>{x.trialShipGuns=()=>ship;x.trialShipGun=()=>true;x.trial={turrets:[{},...(trench?[{trenchAggregate:true}]:[])]};return run(src);};
 assert.equal(say(true,true),'手動で撃てる砲をまとめて撃つ（トレンチ砲列は自動射撃）');assert.equal(say(true,false),'積んでいる砲をすべて撃つ（自動射撃なし）');noJa(say(true,true));
 run(cut('function trialGunAuto(t)','\n'));x.trial={weapon:'all'};assert.equal(run('trialGunAuto({trenchAggregate:true})'),true);assert.equal(run('trialGunAuto({})'),false);
});
test('the button that leaves a room says before the second press what that press does',()=>{
 run(cut('function roomLeaveSaid(v)','\n'));const f=v=>{x.v=v;return JSON.parse(run('JSON.stringify(roomLeaveSaid(v))'));};
 assert.deepEqual(f({fleets:[1,1],seat:1}),['この戦いを降りる（敗北）','もう一度押すと敗北が決まります']);assert.deepEqual(f({fleets:[1,0],seat:1}),['部屋を出る','もう一度押すと部屋を出ます']);
 for(const v of [{fleets:[1,0],seat:0},{fleets:[1,1],seat:1,result:{}}])assert.deepEqual(f(v),['部屋を消す','もう一度押すと部屋を消します']);for(const v of [{fleets:[1,1]},{fleets:[1,0],seat:1},{fleets:[1,0],seat:0}])f(v).forEach(noJa);
});
test('the first officer says 「被弾しました」 only when his ship was hit',()=>{
 assert.match(app,/campPause\(camp\.struck \? CAMP_LINES\.struck : CAMP_LINES\.silent/);const L=run('('+app.match(/const CAMP_LINES = (\{[\s\S]*?\n\});/)[1]+')');
 assert.match(L.struck[0][1],/^被弾しました！/);assert.match(L.silent[0][1],/^警告に応じません。/);for(const l of [L.struck,L.silent])noJa(l[0][1]);assert.ok(!app.includes('撃ってきました！'));
});
test('the numbers in the texts are those of the rules',()=>{
 const F=run('('+app.match(/const FO_LIMIT = (\{[^}]*\})/)[1]+')'),M=run('R.FO_MISSION.limit');for(const k of ['light','half'])assert.equal(F[k],`戦力${M[k]*100}%未満で後退`);
 const far=+app.match(/const GD_FAR = (\d+)/)[1],line=app.match(/`(降下地点：目標か今の降下地点から\$\{GD_FAR \/ 1000\} km未満.*?)`/)[1].replace('${GD_FAR / 1000}',far/1000);assert.match(line,/60 km未満/);noJa(line);
 assert.match(app,/砲座が\$\{C\.LOB_MOUNT\}度以上まで上がる場合/);assert.ok(run('C.shellThrow')&&core.includes('!(up>=LOB_MOUNT)'));
});
test('a place among the examples that goes by one of two figures names that figure',()=>{
 const src=app.match(/place=(!rank\|\|!s\.n\?.*?);\n/)[1],say=(figs,rank)=>{Object.assign(x,{rank,s:{n:5},m:{n:78,unit:'隻'},figs,HEX_FIG:{shield:['シールドの容量']}});return run(src);};
 assert.equal(say(['shield','arm'],3),'シールドの容量：作例78隻中3位');assert.equal(say(['shield'],3),'作例78隻中3位');assert.equal(say(['shield','arm'],79),'シールドの容量：作例78隻のどれよりも下');for(const u of ['隻','機','両'])for(const t of [`シールドの容量：作例78${u}中3位`,`作例78${u}中3位`,`シールドの容量：作例78${u}のどれよりも下`])noJa(t);
});
test('point defence is said to stop craft and missiles only, and the tables in the key of the stored figures keep their words',()=>{
 const l=Object.entries(run('C.FITS')).filter(([,d])=>/対艦射撃と艦載機・ミサイル迎撃を兼ねる|艦載機・ミサイル迎撃と対艦射撃を兼ねる/.test(d.desc||''));assert.ok(l.length>=2);
 for(const [k,d]of l){assert.equal(run('C.fitSpec')({k,scale:1}).pointDefense,true,k);const now=run('KSI18n.today')(d.desc);assert.match(now,/敵の艦載機とミサイルを自動で迎撃する。/);assert.doesNotMatch(now,/対艦射撃/);noJa(d.desc);}
});
test('every action card, cue and mission text reads in English',()=>{
 for(const m of core.matchAll(/ does: '([^']+)', arena/g))noJa(m[1]);for(const s of Object.values(run('R.MISSION_CUES')))noJa(s);for(const n of ['CARD_CUE','RELIEF_CUE'])for(const m of core.match(new RegExp(`const ${n} = Object\\.freeze\\((\\{.*?\\})\\);`))[1].matchAll(/'([^']+)'/g))noJa(m[1]);
 for(const s of ['識別のため接近中','未識別の反応 3','未識別の艦','惑星シールドに阻まれている','敵の発見を待つ','目標の戦闘不能を待つ','味方の戦力低下まで待つ','補給航路を確保できず待機中','敵のキャリアを識別した？','前線の任務群が弱った？'])noJa(s);
});
