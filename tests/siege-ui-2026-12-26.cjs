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
 x.s=run(`({own:'empire',foe:'republic',siege:{attacker:0,sys:null,fort:2},own_:[],foe_:[]})`);x.s.own_=[ship('allegiance',1)];said.length=0;run('voySiegeLoadUp(s)');assert.equal(x.s.own_[0].ground.length,0);assert.match(said[0],/を加えてください$/);assert.match(said[0],/Imperial|Procursator|Victory|Tector|Gladiator|Immobilizer|Enforcer|ドミネーター/)/* 2026-12-28 the Dominator is bundled and comes first; 2026-12-27 it names the first three that can: with the nine ships, the Immobilizer and the Enforcer (#358) bundled, those come first; 2026-12-28 the Enforcer, which has a hangar for a landing force too, comes before the Immobilizer */;x.s.own_=[ship('enforcer',1)];said.length=0;run('voySiegeLoadUp(s)');assert.ok(x.s.own_[0].ground.length>0,'the Enforcer it names does take a landing force');x.s.own_=[ship('allegiance',1)];said.length=0;run('voySiegeLoadUp(s)');assert.doesNotMatch(said[0],/ゴラン/);/* 2026-12-27 a station goes nowhere */
});
test('over the fleet’s views: what is left on both sides, a warning while enemy ships are overhead, and the button to the ground',()=>{
 const q={sys:0,name:'クワット',attacker:0,defender:1,own:'attack',state:'open',landing:null,garrison:{troops:1872,vehicles:14,forts:5,keep:true},aboard:{troops:2304,vehicles:36},ashore:{troops:0,vehicles:0},objectives:null,contested:true};x.q=q;
 run(`R={...R,siegeInfo:()=>q};w={time:10,siege:{sys:0,attacker:0,state:'open'},units:new Map()}`);run('voy.sgcK=2;voy.sgcW=w;voy.sgc=[1]');
 let h=run('voySiegeHud(w)');assert.match(h,/攻略目標/);assert.match(h,/守備隊 1,872 名/);assert.match(h,/クワットへ降下 ▸/);assert.match(h,/上空に敵艦/);
 q.contested=false;run('voy.sgK=null');assert.doesNotMatch(run('voySiegeHud(w)'),/上空に敵艦/);
 const L={id:1,done:false};Object.assign(q,{landing:L,state:'fight',objectives:[0,1,1]});run('voy.sgK=null');h=run('voySiegeHud(w)');assert.match(h,/地上戦 ■□□/);run('voySiegeGo(w)');assert.equal(run('shown'),L,'the button leads to the battle under way');
 run('w.siege.attacker=1;voy.sgK=null');q.own='defend';assert.match(run('voySiegeHud(w)'),/防衛目標.*敵の上陸 0 名/s);
});
// 2026-12-28 (docs/shield-gate-2026-12-27.md) the planet's shield generator on the ground
test('a shield generator on the planet: the choice, how the attack on it stands, and the way to that battle',()=>{
 x.s=run(`({own:'empire',foe:'republic',siege:{attacker:0,sys:null,fort:2},own_:[],foe_:[]})`);assert.match(run('voySiegeHTML(s)'),/data-voysiege="shield"/);assert.doesNotMatch(run('voySiegeHTML(s)'),/先遣隊/);run(`voySiegeSet(s,'shield','1')`);assert.equal(x.s.siege.shield,true);
 const h=[run('voySiegeHTML(s)')];assert.match(h[0],/先に降りていた先遣隊/);run(`voySiegeSet(s,'kind','1')`);assert.equal(x.s.siege.shield,true,'it stays when the sides change');h.push(run('voySiegeHTML(s)'));assert.match(h[1],/敵の先遣隊/);run(`voySiegeSet(s,'shield','')`);assert.equal('shield' in x.s.siege,false);
 const q={sys:0,name:'クワット',attacker:0,defender:1,own:'attack',state:'open',landing:null,garrison:{troops:1872,vehicles:14},aboard:{troops:2304,vehicles:36},ashore:{troops:0,vehicles:0},objectives:null,contested:false,van:{landing:null,tries:0,lost:false,won:false,wait:180}};x.q=q;const was=x.R;
 x.gdT=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`;
 try{run(`R={...R,siegeInfo:()=>q};w={time:10,siege:{sys:0,attacker:0,state:'open'},units:new Map()}`);const hud=(own,v)=>{q.own=own;Object.assign(q.van,{landing:null,tries:0,lost:false,won:false,wait:0},v);run('voy.sgK=null;voy.sgcK=2;voy.sgcW=w;voy.sgc=[]');const t=run('voySiegeHud(w)');h.push(t);return t;};
  assert.match(hud('attack',{wait:180}),/先遣隊の攻撃まで/);assert.match(hud('defend',{wait:90,tries:1}),/敵の先遣隊の次の攻撃まで/);assert.match(hud('attack',{lost:true,tries:2}),/ステーションを壊せば/);assert.match(hud('defend',{lost:true,tries:2}),/無事です/);assert.doesNotMatch(hud('attack',{won:true,tries:1}),/先遣隊/);
  const L={id:2,done:false,van:true};assert.match(hud('attack',{landing:L,tries:1}),/発生装置の地上戦 ▸.*発生装置を攻撃中/s);run('voySiegeGo(w)');assert.equal(run('shown'),L);q.contested=true;assert.doesNotMatch(hud('attack',{landing:L,tries:1}),/いま降ろすと/,'nobody comes down now');q.contested=false;const M={id:3,done:false};q.landing=M;q.objectives=[1,1,1];run('voy.sgK=null');run('voySiegeGo(w)');assert.equal(run('shown'),M,'the landing itself comes first');
 }finally{x.R=was;}
 run(`w={siege:{sys:0,attacker:0},sector:{systems:[{name:'クワット'}]}}`);const said=[0,1].map(a=>{x.a=a;return run(`w.siege.attacker=a,voySiegeSaid(w,{reason:'sealed'})`);});assert.ok(said[0]&&said[1]&&said[0]!==said[1]);
 const e=vm.createContext({console,navigator:{language:'en'},localStorage:{getItem(){return null;}}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),e);
 for(const t of [...said,...h.flatMap(t=>t.replace(/<select[\s\S]*?<\/select>/g,'').split(/<[^>]*>/)).filter(t=>/先遣隊|発生装置|惑星シールド/.test(t)),'地上の発生装置','クワットの攻略戦：シールドの発生装置と要塞を守り切ってください。','クワット・シールド発生装置の地上戦'])assert.doesNotMatch(e.KSI18n.english(t).replace('クワット',''),/[ぁ-んァ-ヶ一-龠]/,t);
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
test('a mission’s landing begins the same way: the ships over the planet fire, their aircraft fly, and what is shot down is missing afterwards',()=>{
 run(`var msReadyShips=t=>t.ships,msSysName=k=>k,msAdvance=()=>{},msSave=()=>{},msLog=()=>{},msScreenRender=()=>{},msUI={},gdT=s=>String(s),T=s=>s;`);run(cut('// What the task groups over the planet give a landing','\n}\n\n// ---------- PLAN-007 landings in the fleet battle')+'}');
 const crafts=plain(run('Object.entries(R.CRAFT).map(([k,c])=>[k,c.role,c.strike,c.gun>0,!!(c.role==="transport"&&C.craftLift(k))])')),bomber=crafts.find(c=>c[1]==='bomber'&&c[2]>=12)[0],fighter=crafts.find(c=>c[1]==='fighter'&&c[3])[0],boat=run(`globalThis.TEST_LANDER=R.registerDesignCraft(${require('./helpers/test-lander.cjs').json})`)/* 2026-12-29 the game's Walker Landing Craft is gone; the tests keep its figures */;
 const troops=ship('procursator',1),guns=ship('imperial',2);troops.air=[{craft:boat,n:4},{craft:fighter,n:2}];troops.ground=[];guns.air=[{craft:bomber,n:2},{craft:fighter,n:1}];x.L={tgs:[{ships:[troops,guns]}],ships:[troops]};
 const F=plain(run('msLandingSupport(L)'));assert.equal(F.side,0);assert.deepEqual(F.ships.map(q=>q.id),[troops.id,guns.id]);assert.ok(F.ships.every(q=>q.guns>5&&q.sigma>100&&q.sigma<250&&Math.abs(q.fall-run('GD.SUPPORT.altM/2060'))<1),JSON.stringify(F.ships));assert.deepEqual([F.strike,F.cover,F.craft],[2,3,{strike:bomber,cover:fighter}],'the landing craft themselves count for neither');
 x.b=run(`(()=>{const b=GD.createBattle({seed:5,planet:{kind:2},sides:[{faction:'empire',role:'attack',forces:[{kind:'inf',troops:144,name:'A'}],air:{sorties:4},lift:{craft:GD.liftCraft([[TEST_LANDER,1]])}},{faction:'cis',role:'defend',ai:true,forces:GD.garrison('cis',2)}]});b.support=msLandingSupport(L);GD.start(b);return b;})()`);
 assert.equal(x.b.sides[0].hold,run('GD.SUPPORT.open'),'the craft wait for the guns (no gun position there: the shorter fire on the places the enemy holds)');run('for(let i=0;i<30;i++)GD.step(b,1)');assert.equal(x.b.landers.length,0);assert.equal(x.b.shells?.length>0||x.b.sides[0].air.used>0,false,'a side led by hand alone fires where it is told to');assert.ok(run('GD.bombard(b,0,[1500,700])'));run('for(let i=0;i<8;i++)GD.step(b,1)');assert.ok(x.b.shells.length>0);assert.ok(run('GD.landNow(b,0)'));
 x.b.result={winner:0,reason:'objectives',sides:[{troopsLost:0},{troopsLost:0}]};x.b.sides[0].air.lost=1;x.b.sides[0].coverLost=2;x.st={stats:{}};run('msLandingDone(st,"kuat",L,b)');
 assert.deepEqual([...troops.air,...guns.air].map(q=>[q.craft,q.n]),[[boat,4],[bomber,1],[fighter,1]],'one bomber and two of the three fighters are gone');
});

test('where the enemy has no gun position the ships fire on the places he holds, and the craft come down after the shorter time',()=>{
 for(const [pop,time] of [[2,'open'],[4,'prep']]){
  x.pop=pop;x.b=run(`(()=>{const b=GD.createBattle({seed:5,planet:{kind:2},sides:[{faction:'empire',ai:true,role:'attack',forces:[{kind:'inf',troops:144,name:'A'}],air:{sorties:4},lift:{craft:GD.liftCraft([[TEST_LANDER,1]])}},{faction:'cis',role:'defend',ai:true,forces:GD.garrison('cis',pop)}]});b.support={side:0,ships:[{id:'a',name:'a',guns:17,sigma:160,fall:6}],busy:0,strike:2,cover:3,craft:{}};if(pop===2)b.units=b.units.filter(u=>u.side===0||u.kind!=='veh')/* 2026-12-27 a gun that fires at the aircraft gives itself away, and the ships fire at it */;GD.start(b);return b;})()`);
  assert.equal(x.b.sides[0].hold,run('GD.SUPPORT.'+time),'garrison '+pop);x.shots=new Set();run('for(let i=0;i<45;i++){GD.step(b,1);for(const s of b.shells||[])shots.add(s);}');assert.ok(x.shots.size>=17*3,'garrison '+pop+': the guns fire ('+x.shots.size+')');assert.equal(x.b.landers.length,0);
  if(time==='open'){const near=plain(run('b.map.objectives.map(o=>[...shots].filter(s=>Math.hypot(s.at[0]-o.pos[0],s.at[1]-o.pos[1])<450).length)'));assert.ok(near.every(n=>n>=12),'at every place he holds: '+near);}
 }
});
