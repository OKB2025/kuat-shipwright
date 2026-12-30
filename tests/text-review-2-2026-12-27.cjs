// 2026-12-27 The second text review (「ゲーム内の日本語校正 第2版」; docs/text-review-2-2026-12-27.md): what the screen says of a battle's end, its limits and its orders is what the game does.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js');
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)+'\n';};
const x=vm.createContext({console,structuredClone,performance,navigator:{language:'en-US'}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),x,{filename:f});
const run=s=>vm.runInContext(s,x);run('var C=Core,R=Rts,esc=s=>String(s);'+cut('function voyResultSaid','function voyShowResult'));
const T=run('KSI18n.t'),noJa=s=>{assert.doesNotMatch(T(s),/[\u3040-\u30ff\u3400-\u9fff]/,`${s} => ${T(s)}`);};
// A battle of one ship a side, each with a share of its strength left when the clock or the limit is looked at (Rts checkResult through R.tick).
function end(a,b,{breakAt=.25,time=0}={}){
 const D=run('YardFleetData.designs'),k='imperial',design={key:k,name:k,faction:'empire',p:run('C.emptyDesignProfile')(run('C.referenceSpeedProfile')(D[k].p,k)),info:D[k].info},fleet=n=>({ctgs:[{name:n,tgs:[{name:n,ships:[{design:k,name:n+'1',air:[],ground:[],troops:0,landers:[]}]}]}]});
 const w=run('R.createWorld')({region:'kuat',seed:7,designs:[design],victory:{breakAt,timeLimit:time},sides:[{faction:'empire'},{faction:'cis'}],fleets:[fleet('甲'),fleet('乙')]});
 // What each side began with is set so that what it has now is the share wanted.
 run('R.tick')(w,.001);assert.equal(w.result,null===w.result?null:undefined,'nobody has won yet');w.sides[0].initial=w.sides[0].now/a;w.sides[1].initial=w.sides[1].now/b;if(time)w.time=time;run('R.tick')(w,.001);return w;
}
const said=w=>{x.w=w;return run('voyResultSaid(w,w.result)');};
test('a gap of exactly 5 points is a draw when time runs out, whatever the rounding; more is a win',()=>{
 for(const [a,b,winner]of [[.55,.5,-1],[.6,.55,-1],[.5,.55,-1],[.95,.9,-1],[.3,.35,-1],[.6,.57,-1],[.8,.65,0],[.65,.8,1],[.56,.5,0],[.5,.5502,1]])assert.equal(end(a,b,{time:600}).result?.winner,winner,`${a} ${b}`);
});
test('the result names why the battle ended, with the limit that was set and what is left',()=>{
 const E=(...a)=>said(end(...a));
 assert.equal(E(.8,.65,{time:600}),'制限時間に達しました。残存戦力の割合は自軍80%、敵軍65%で、自軍の判定勝ちです。');
 assert.equal(E(.65,.8,{time:600}),'制限時間に達しました。残存戦力の割合は自軍65%、敵軍80%で、敵軍の判定勝ちです。');
 assert.equal(E(.6,.55,{time:600}),'制限時間に達しました。残存戦力の割合は自軍60%、敵軍55%で、差が5ポイント以内のため引き分けです。');
 assert.equal(E(.554,.5,{time:600}),'制限時間に達しました。残存戦力の割合は自軍55.4%、敵軍50%で、自軍の判定勝ちです。','as many decimals as the verdict takes');
 assert.equal(E(1,.24),'敵艦隊の戦闘力が開戦時の25%を下回りました。');assert.equal(E(.78,.45,{breakAt:.5}),'敵艦隊の戦闘力が開戦時の50%を下回りました。');assert.equal(E(.2,1),'自軍の戦闘力が開戦時の25%を下回りました。');assert.equal(E(.49,.49,{breakAt:.5}),'両軍とも戦闘力が開戦時の50%を下回りました。');
 assert.equal(end(1,.25).result,null,'at exactly a quarter it goes on');
 x.q={victory:{breakAt:0},sides:[{now:5,initial:10},{now:0,initial:10}]};assert.equal(run(`voyResultSaid(q,{winner:0,reason:'break'})`),'敵艦隊に戦闘可能な艦がなくなりました。');assert.equal(run(`voyResultSaid(q,{winner:-1,reason:'break'})`),'両軍が同時に敗北条件を満たしました。');
});
test('every way a battle ends reads in English',()=>{
 for(const [a,b,o]of [[.8,.65,{time:600}],[.65,.8,{time:600}],[.6,.55,{time:600}],[.7,.7,{time:600}],[1,.24],[.2,1],[.49,.49,{breakAt:.5}]])noJa(said(end(a,b,o))+' 経過 12:34');
 for(const s of ['敵艦隊に戦闘可能な艦がなくなりました。 経過 1:00','自軍に戦闘可能な艦がなくなりました。 経過 1:00','両軍が同時に敗北条件を満たしました。 経過 1:00','両軍が同時に敗北条件を満たしました。引き分けです'])noJa(s);
});
test('no time limit means six hours in a siege, and the setup says so; the rules under it are those of the kind of battle',()=>{
 assert.equal(run('R.SIEGE.timeLimit'),21600)/* 2026-12-30 expectation changed (user「事実上無制限にするべきでは？」, 「この形で作る」; docs/ground-unlimited-2026-12-30.md): six hours, as a landing on ground without an edge may take; was two */;const line=app.split('\n').find(l=>l.includes('data-scvic="timeLimit"')&&l.includes('VOY_TIME.map')),src=line.match(/<select data-scvic="timeLimit">(\$\{.*?\.join\(''\)\})<\/select>/)[1];
 run(cut('const VOY_BREAK','function voyScenarioHTML'));const opts=siege=>{x.s={siege,victory:{breakAt:.25,timeLimit:0}};return run('`'+src+'`');};
 assert.match(opts(null),/>なし</);assert.match(opts({attacker:0}),/>指定なし（惑星攻略戦は6時間）</);noJa('指定なし（惑星攻略戦は6時間）');
 const rules=app.match(/<p class="note">(\$\{s\.siege \? \(s\.siege\.attacker \? .*?'\})<\/p>/)[1]/* 2026-12-30 (text review, 3rd edition) the attacker's second way to win is told where it is the player's */;for(const siege of [null,{attacker:0},{attacker:1}]){x.s={siege};const t=run('`'+rules+'`');noJa(t);assert.equal(t.includes('ベース・デルタ・ゼロ'),siege?.attacker===0);}
});
test('the stores of a squadron are not named twice',()=>{
 x.said=null;run('var stationStoreOf=st=>st;');const src=cut('const said = p =>','const opts = [[\'auto\''),f=(p,s)=>{x.p_=p;x.s_=s;return run(`(()=>{const sum=()=>s_;${src} return said(p_);})()`);};
 assert.equal(f({id:'none',name:'搭載なし'},'なし'),'搭載なし');assert.equal(f({id:'full:etorp',name:'イオン魚雷を満載'},'イオン魚雷 2'),'イオン魚雷を満載（2発）');assert.equal(f({id:'full:ptorp',name:'プロトン魚雷を満載'},'プロトン魚雷 2・爆弾 4'),'プロトン魚雷を満載（プロトン魚雷 2・爆弾 4）');
});
test('the words of the part tables are replaced on the screen, and the key of the stored figures stays what it was',()=>{
 for(const [k,was,now]of [['shield','容積が艦全体のシールド容量に加わります','反応炉が10秒間に供給できるエネルギー量'],['gen','低いほど安く、同じ出力に大きな炉が要ります','単位体積あたりの費用は下がります'],['fuel','圧縮率の倍だけ多く','圧縮前の2倍の量を貯蔵できます']]){assert.ok(run(`C.PARTS.${k}.desc`).includes(was),'the table is as it was: '+k);const d=run(`C.partDescription('${k}')`);assert.ok(d.includes(now)&&!d.includes(was),k);noJa(d);}
 const row=run('YardFleetData.designs.imperial');if(row.model?.modelKey)assert.equal(run('C').profileModelKey(run('C').storedKinds(row.model)),row.model.modelKey);
});
test('sentences of the check kept in stored figures read as today\'s',()=>{
 const was='戦闘では必要な乗員が各部品に乗りますが、住む場所の無い乗員の分だけ居住が足りません。';assert.ok(!read('js/core.js').includes(was));assert.equal(run('KSI18n.today')(was),'戦闘時の要員は確保されていますが、全員分の居住スペースがありません。');
});
test('the note on what the main guns aim at takes its numbers from the battle rules, and reads in English',()=>{
 const src=app.match(/aim === 'auto' \? ('自動：ふだんは.*?') : aim === 'bridge'/)[1],s=run(src);assert.match(s,/敵艦の全長が自艦の2\.5倍以上で、シールド残量が92%以下の場合/);assert.doesNotMatch(s,/\$\{/);noJa(s);
});
test('texts that came in beside the review: the spare ships of the campaign and the hoop wheels',()=>{
 assert.ok(!app.includes('級重巡洋艦'));noJa('ドレッドノート級重クルーザー');noJa('ドレッドノート級重クルーザー · Z-95 6機');
 const src=read('js/core.js').match(/S\.roll\?\.wheels\) add2\('info', (`ノズルはありません。.*?0 です。`)\)/)[1];
 for(const hoop of [true,false])for(const circleM of [24,0]){x.S={roll:{hoop,wheels:2,speedMps:12.5,circleM}};noJa(run(src));}
});
