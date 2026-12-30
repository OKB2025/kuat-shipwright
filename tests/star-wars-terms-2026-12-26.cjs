// 2026-12-26 (user「巡洋戦艦ではなく「バトルクルーザー」その辺のスターウォーズ用語などを確認して直して」): the names on the screen follow the Japanese
// Star Wars terms (docs/star-wars-terms-2026-12-26.md). Saved designs, saved lists and the example files keep the names they were
// written with; the screen shows today's in their place, and a name the player typed is left as it is.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=process.env.KS_TEST_ROOT||path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const load=(language,catalog=true)=>{const x={navigator:{language}};x.globalThis=x;vm.createContext(x);for(const f of catalog?['js/lang-en.js','js/i18n.js']:['js/i18n.js'])vm.runInContext(read(f),x,{filename:f});return x.KSI18n;};
// 2026-12-30 (user「英語で揃えて」): the ships, craft and vehicles in this table are shown in English now (docs/example-names-2026-12-30.md); the other terms stay in Japanese.
const OLD=[['高速／巡洋戦艦・2,200 m','高速／バトルクルーザー・2,200 m'],['歩行機降下バージ','Walker Barge'],['歩行機降下バージ（単機用） ×6','Walker Barge (Single Walker) ×6'],['LAAT/c 歩行機輸送隊','LAAT/c Walker Transport Wing'],['センチネル級揚陸艇','Sentinel-class Landing Craft'],
 ['AT-AT 全地形装甲トランスポート','AT-AT All Terrain Armored Transport'],['AT-ST 全地形偵察トランスポート','AT-ST All Terrain Scout Transport'],['AT-RT 全地形偵察トランスポート','AT-RT All Terrain Recon Transport'],['AT-TE 全地形戦術攻撃トランスポート','AT-TE All Terrain Tactical Enforcer'],
 ['74-Z スピーダーバイク','74-Z Speeder Bike'],['OG-9 ホームワールド・スパイダー・ドロイド','OG-9 Homing Spider Droid'],['IG-227 ヘイルファイア級ドロイド戦車','IG-227 Hailfire-class Droid Tank'],['T2-B 反重力戦車','T2-B Repulsor Tank'],['TX-130 ホバータンク','TX-130 Saber-class Fighter Tank'],
 ['トラクタービーム管制装置（ISD II 型）','トラクター・ビーム管制装置（ISD II 型）'],['トラクター・ビーム投射機','トラクター・ビーム投射装置'],['C中隊（歩行機中隊）','C中隊（ウォーカー中隊）'],['S0：S1を牽引ビームで捕捉','S0：S1をトラクター・ビームで捕捉'],['S0：牽引ビームを解除（牽引艦が損傷）','S0：トラクター・ビームを解除（牽引艦が損傷）']];
test('a name saved before reads as today\'s on the screen, in Japanese and in English',()=>{
 const ja=load('ja',false),en=load('en');
 for(const [was,now]of OLD){assert.equal(ja.t(was),now);assert.equal(ja.t(now),now,'today\'s name stays');assert.equal(en.t(was),en.t(now),was);}
 for(const [,now]of OLD.slice(3))assert.doesNotMatch(en.t(now),/[\u3040-\u30ff\u3400-\u9fff]/,now);
});
test('a name the player typed is left alone',()=>{
 const ja=load('ja',false);for(const s of ['金剛型巡洋戦艦','巡洋戦艦','歩行機','スピーダーバイク格納庫・物資庫','空母 赤城','F04｜自分の牽引ビーム管制器'/* 2026-12-30 was the label of a bundled design's part (F04｜牽引ビーム管制器Ⅱ・低架): the user calls such numbers names of the making, and they are not shown now; one the player typed stays */])assert.equal(ja.t(s),s);
});
test('the class kept in a saved list reads as today\'s, wherever the list is shown',()=>{
 const app=read('js/app.js'),src=app.match(/function classWord\(cls\) \{.*\}/)[0],word=vm.runInNewContext('('+src+')');
 assert.equal(word('巡洋戦艦'),'バトルクルーザー');assert.equal(word('高速／巡洋戦艦'),'高速／バトルクルーザー');assert.equal(word('旧型巡洋戦艦の練習艦'),'旧型巡洋戦艦の練習艦');assert.equal(word(undefined),'');
 assert.doesNotMatch(app,/esc\(r\.cls/,'no list shows the stored word as it is');/* 2026-12-27 the two lists of saves show it through savedClassText, which puts classWord over the stored word and names a small vehicle 車両; the examples' list as before. Was: 3 of the first. *//* 2026-12-30 one list holds both: designItems takes a saved design's class through savedClassText, and each of the three lists shows it through classWord. Was: 1 and 2 of the older lists' own. *//* 2026-12-30 (docs/battle-prep-2026-12-30.md) the squadron editor inside the battle's preparation, the third list, is gone: air units are chosen from the 編成 menu. Was: 3. */assert.equal(app.match(/esc\(classWord\(\w\.cls\)\)/g).length,2);assert.match(app,/cls: savedClassText\(r\)/);assert.match(app,/const savedClassText = r => \{[^\n]*classWord\(r\.cls\)/);
});
test('the game\'s own words: the old ones are gone from the code, and the class table has the new one',()=>{
 // Comments quote the user, so only the text outside them counts.
 const text=f=>read(f).replace(/function classWord.*/,'').replace(/\/\*[\s\S]*?\*\//g,'').replace(/^\s*\/\/.*$/gm,'');
 for(const f of ['js/core.js','js/app.js','index.html'])for(const word of ['巡洋戦艦','歩行機','牽引ビーム','戦列艦','空母','反重力','ホームワールド','全地形装甲','全地形偵察','全地形戦術','スピーダーバイク'])assert.ok(!text(f).includes(word),`${f}: ${word}`);
 assert.match(read('js/core.js'),/\[12000, 'バトルクルーザー'\]/,'the same line between the classes');
 // The part and fitting tables keep their wording: they are hashed into the key of the stored figures. The screen shows today's.
 const ja=load('ja',false);for(const [was,now]of [['2門×720TT。弩級艦向け。','2門×720TT。ドレッドノート向け。'],['円筒形の超空間航行装置。','円筒形のハイパースペース航行装置。'],['超空間の航路を計算する機器。','ハイパースペースの航路を計算する機器。'],['航法が足りないと跳躍できません。','航法が足りないとジャンプできません。']]){assert.ok(read('js/core.js').includes(was),was);assert.equal(ja.t(was),now);}
 const c=JSON.parse(read('data/examples/allegiance/combat.json'));assert.equal(c.cls,'バトルクルーザー');assert.equal(c.p.cls.name,'バトルクルーザー');
});
