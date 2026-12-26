// 2026-12-26 (user「艦隊戦と並行して攻略戦を行う形／片方の陣営が防御、惑星の要塞を守っていて片方の陣営が攻撃、惑星の攻略を目指す。」; docs/ground-battle-3d-2026-12-26.md): the siege on the page. The choice on 出撃準備,
// the load an attacker is given, the line over the fleet's views and its button, the texts of the end, and the models of the ground that go ahead of the ships'.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),plain=v=>JSON.parse(JSON.stringify(v));
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)+'\n';};
const said=[],x=vm.createContext({console,structuredClone,performance,navigator:{language:'ja-JP'},said});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),x,{filename:f});
const run=s=>vm.runInContext(s,x);
run(`var C=Core,R=Rts,GD=Ground,esc=s=>String(s),num=v=>Math.round(v).toLocaleString('en-US'),toast=t=>said.push(t),voy={designs:new Map(),w:null},shown=null,voyLandingShow=L=>{shown=L;},voyDraftSave=()=>{},voyRenderSetup=()=>{},voyObChanged=()=>{},
 voySector=s=>R.makeSector('kuat',7),voyShipDesign=sh=>voy.designs.get(sh.key),voySortieShips=s=>s.own_,voyFoeTgs=s=>[{ships:s.foe_}],voyStow=(sh,d)=>R.shipStow(d.info,sh.air,sh.carried||[],sh.ground||[]);
 for(const [k,d] of Object.entries(YardFleetData.designs))voy.designs.set(k,{key:k,name:d.name,info:d.info,faction:R.FACTIONS[d.faction]?d.faction:{帝国:'empire',共和国:'republic',独立星系連合:'cis',同盟:'rebel'}[d.side],p:d.p});`);
run(cut('const VOY_FORTS','// The models of the vehicles and landing craft'));
const ship=(key,i=0)=>{x.k=key;return run(`({id:'s${i}'+k,key:k,name:k,air:R.defaultAir(voy.designs.get(k).info,'empire',YardFleetData.designs[k].air||[]),ground:[],carried:[]})`);};

test('the kind of battle is a field of the setup: neither, our attack or our defence, with the planet and its fortress',()=>{
 x.s=run(`({own:'empire',foe:'republic',siege:null,own_:[],foe_:[]})`);
 run(`voySiegeSet(s,'kind','0')`);assert.deepEqual(plain(x.s.siege),{attacker:0,sys:null,fort:2});run(`voySiegeSet(s,'fort','3')`);run(`voySiegeSet(s,'sys','0')`);run(`voySiegeSet(s,'kind','1')`);assert.deepEqual(plain(x.s.siege),{attacker:1,sys:0,fort:3},'the planet and the fortress stay when the sides change');
 assert.match(run('voySiegeHTML(s)'),/惑星攻略戦（自軍が防御）/);run(`voySiegeSet(s,'kind','')`);assert.equal(x.s.siege,null);const h=run('voySiegeHTML(s)');assert.match(h,/data-voysiege="kind"/);assert.doesNotMatch(h,/data-voysiege="fort"/,'an ordinary battle asks for no fortress');
});
test('an attacker without troops is told so, and is given what its hangars take: troops, vehicles and craft that land them',()=>{
 x.s=run(`({own:'empire',foe:'republic',siege:{attacker:0,sys:null,fort:2},own_:[],foe_:[]})`);x.s.own_=[ship('imperial',1),ship('imperial2',2),ship('procursator',3)];
 assert.match(run('voySiegeHTML(s)'),/陸戦隊がいません/);run('voySiegeLoadUp(s)');const f=plain(run('voySiegeForce(s.own_)'));assert.ok(f.troops+60*f.vehicles>=2000,'a force to match the garrison: '+JSON.stringify(f));assert.ok(f.landers>0);
 assert.ok(x.s.own_.filter(q=>q.ground.length).length<=2,'half of the ships at most');assert.doesNotMatch(run('voySiegeHTML(s)'),/陸戦隊がいません|揚陸艇がありません/);
 for(const sh of x.s.own_.filter(q=>q.ground.length)){x.sh=sh;const st=run('voyStow(sh,voyShipDesign(sh))');assert.ok(!st.wings.some(q=>q.unembarked>0),sh.key+': every craft is aboard');assert.ok(!st.vehicles.some(v=>v.embarked<v.count),sh.key+': every vehicle is aboard');}
 const again=JSON.stringify(x.s.own_);run('voySiegeLoadUp(s)');assert.equal(JSON.stringify(x.s.own_),again,'a second press loads nothing twice');
});
test('a fleet that cannot carry a landing force is told which ships could',()=>{
 x.s=run(`({own:'empire',foe:'republic',siege:{attacker:0,sys:null,fort:2},own_:[],foe_:[]})`);x.s.own_=[ship('dreadnaught',1)];said.length=0;run('voySiegeLoadUp(s)');assert.equal(x.s.own_[0].ground.length,0);assert.match(said[0],/を加えてください$/);assert.match(said[0],/Imperial|Procursator|Victory|Tector/);
});
test('over the fleet’s views: what is left on both sides, a warning while enemy ships are overhead, and the button to the ground',()=>{
 const q={sys:0,name:'クワット',attacker:0,defender:1,own:'attack',state:'open',landing:null,garrison:{troops:1872,vehicles:14,forts:5,keep:true},aboard:{troops:2304,vehicles:36},ashore:{troops:0,vehicles:0},objectives:null,contested:true};x.q=q;
 run(`R={...R,siegeInfo:()=>q};w={time:10,siege:{sys:0,attacker:0,state:'open'},units:new Map()}`);run('voy.sgcK=2;voy.sgcW=w;voy.sgc=[1]');
 let h=run('voySiegeHud(w)');assert.match(h,/攻略目標/);assert.match(h,/守備隊 1,872 名/);assert.match(h,/クワットへ降下 ▸/);assert.match(h,/上空に敵艦/);
 q.contested=false;run('voy.sgK=null');assert.doesNotMatch(run('voySiegeHud(w)'),/上空に敵艦/);
 const L={id:1,done:false};Object.assign(q,{landing:L,state:'fight',objectives:[0,1,1]});run('voy.sgK=null');h=run('voySiegeHud(w)');assert.match(h,/地上戦 ■□□/);run('voySiegeGo(w)');assert.equal(run('shown'),L,'the button leads to the battle under way');
 run('w.siege.attacker=1;voy.sgK=null');q.own='defend';assert.match(run('voySiegeHud(w)'),/防衛目標.*敵の上陸 0 名/s);
});
test('the end says why, from the player’s side',()=>{
 run(`w={siege:{sys:0,attacker:0},sector:{systems:[{name:'クワット'}]}}`);const t=(a,r)=>{x.a=a;x.r=r;return run('w.siege.attacker=a,voySiegeSaid(w,{reason:r})');};
 const all=[0,1].flatMap(a=>['taken','break','spent','held'].map(r=>t(a,r)));assert.equal(new Set(all).size,8);assert.ok(all.every(Boolean));assert.match(t(0,'taken'),/攻略しました/);assert.match(t(1,'taken'),/奪われました/);run('w.siege=null');assert.equal(run(`voySiegeSaid(w,{reason:'taken'})`),'');
 const e=vm.createContext({console,navigator:{language:'en'},localStorage:{getItem(){return null;}}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),e);
 for(const s of [...all.map(q=>q+' 経過 12:30'),'上空に敵艦。いま降ろすと降下中に撃たれます','地上戦 ■□□ · 守備隊 1,872 名 · 14 両 · 艦内 2,304 名','惑星攻略戦（自軍が攻撃）','耐久 63%'])assert.doesNotMatch(e.KSI18n.english(s),/[ぁ-んァ-ヶ一-龠]/,s);
});
test('the engine makes a model for the ground before the ships that wait, and nothing else changes places',()=>{
 const eng=read('js/engine.js'),i=eng.indexOf('function receive(msg) {'),j=eng.indexOf('\n}\n',i)+3;assert.ok(i>0&&j>i);const e=vm.createContext({queue:[],placementGeneration(){},isPlacementJob:()=>false,wakeStats:null,pump(){},view:{}});vm.runInContext(eng.slice(i,j),e);
 for(const m of [{type:'update',id:0,gen:1},{type:'fleet',id:1},{type:'fleet',id:2},{type:'fleet',id:3,picture:true},{type:'build',id:4},{type:'fleet',id:5,picture:true}]){e.m=m;vm.runInContext('receive(m)',e);}
 assert.deepEqual(plain(e.queue.map(q=>q.id)),[0,3,5,1,2,4]);
});
test('the texts of the bombardment before a landing read in English',()=>{
 const y=vm.createContext({console,performance,navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),y,{filename:f});y.t='';const en=t=>{y.t=t;return vm.runInContext('KSI18n.t(t)',y);},jp=/[ぁ-んァ-ヶ一-龠]/;
 for(const t of ['上陸前の艦砲射撃中。降下まで 2:54','上陸前の航空攻撃中。降下まで 0:12','艦砲射撃','すぐ降ろす','艦砲射撃の地点をタップ（味方も巻き込みます）','艦砲射撃の目標を指定しました（約1分間、ここを撃ちます）','揚陸艇を降ろします','敵艦と交戦中。艦砲射撃ができず、降下中に撃たれます'])assert.doesNotMatch(en(t),jp,t);
 const was=x.R;for(const [own,sup] of [['attack',{ships:2,busy:0,cover:36}],['attack',{ships:0,busy:1,cover:0}],['defend',{ships:1,busy:0,cover:12}]]){
  x.R={...was,systemUnits:()=>[],siegeInfo:()=>({own,support:sup,aboard:{troops:1200},ashore:{troops:300}})};x.w={time:0,sector:{systems:[{name:'Kuat'}]},siege:{sys:0,attacker:0,state:own}};let line;try{line=run('voySiegeSky(w)');}finally{x.R=was;}
  assert.match(line,sup.ships?/艦砲射撃 \d 隻 · /:/上空/);assert.doesNotMatch(en(line),jp,line+' → '+en(line));}
});
