// 2026-12-30 (user「強襲するのはウォーカー部隊のストームトルーパー兵団では？ 陸軍はすでに上陸して拠点化した状態から進むのでは？」「ATATはシータ級を使えばいい」
// 「インペリアル級に陸軍部隊は搭載してないのでは？」; docs/storm-first-2026-12-30.md): the Empire's stormtroopers come down in the face of the enemy, with their walkers and out of the
// ships that carry them; its Army comes down behind them, where they have taken a place, and drives out from there.
// Run: node --test tests/storm-first-2026-12-30.cjs
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
const cx=vm.createContext({console,structuredClone,performance,navigator:{language:'en-US'}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,G,D,I}=vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs,I:globalThis.KSI18n})',cx),FLAT={at:()=>[0,null]};
const has=(l,k)=>l.some(q=>q.kind==='veh'&&q.key===k),clash=(m,o={},a='empire',d='cis')=>G.clashConfig(a,d,{seed:3,kind:6,land:FLAT,...(m?{mission:m}:{}),...o}),ref=q=>q.ref||R.CRAFT[q.key]?.example||q.key;
const SCYTHE='dv_scythe_havr',tpl=v=>Object.keys(R.regimentTotals(v).vehicles);

test('who comes down against an enemy is of the Stormtrooper Corps, who fights on land that is held is of the Army; the other sides are as they were',()=>{
 for(const m of [null,'assault','behead','stronghold']){assert.equal(G.armyFor(m,'empire'),'empire',String(m));if(m!=='stronghold')assert.equal(G.armyFor(m,'empire','defend'),'empireArmy',`${m}, defending`);}
 for(const m of ['sweep','front','push','maneuver'])for(const r of ['attack','defend'])assert.equal(G.armyFor(m,'empire',r),'empireArmy',`${m} ${r}`);
 for(const f of ['cis','republic','rebel'])for(const m of [null,...Object.keys(G.MISSIONS)])for(const r of ['attack','defend'])assert.equal(G.armyFor(m,f,r),G.armiesOf(f)[0],`${f} ${m}`);
 for(const m of [null,'assault','behead']){const c=clash(m);assert.ok(has(c.sides[0].forces,'atat')&&!has(c.sides[0].forces,SCYTHE),String(m));assert.ok(!c.field&&!c.sides[0].post);}
 for(const m of ['assault','sweep']){const f=clash(m,{armies:[m==='assault'?'empireArmy':'empire',null]}).sides[0].forces;assert.equal(has(f,'atat'),m==='sweep','what is chosen by hand stays chosen');}
});
test('the walkers come down with what one Imperial-class ship holds beside them: AT-ATs under Theta barges only, in two trips',()=>{
 const c=clash('assault'),n={};for(const q of c.sides[0].lift.craft)n[ref(q)]=(n[ref(q)]||0)+(q.n||1);
 assert.deepEqual(n,{theta_barge:6,zeta_carryall:8,gamma_transport:3});
 const key=e=>Object.keys(R.CRAFT).find(k=>R.CRAFT[k].example===e);for(const k of ['imperial','imperial2']){const st=R.shipStow(D[k].info,Object.entries(n).map(([e,m])=>({craft:key(e),n:m})),[],[G.makeArmy('empire','empire')]);assert.ok(st.wings.every(w=>!(w.unembarked>0))&&st.vehicles.every(v=>v.embarked===v.count),k+' holds them all');}
 const b=G.createBattle(c);G.start(b);const at=[],up=()=>b.units.reduce((n,u)=>n+(u.side===0&&u.key==='atat'?u.pending:0),0);let left=up();
 while(b.time<900&&!b.result){G.step(b,1);const n=up();for(;left>n;left--)at.push(b.time);}
 assert.equal(at.length,8);const [a,z]=[at[5],at[6]];assert.ok(a<200&&z-a>360&&z-a<600,'the seventh about eight minutes after the first six: '+at.map(Math.round));
});
test('the Army is there when a landing without a storm begins: a wide field, its trains and post, and no craft; whoever flies still flies',()=>{
 const c=clash('sweep');assert.deepEqual(plain(c.field),plain(G.BASE.field));assert.equal(c.sides[0].post,true);assert.equal(c.sides[1].post,undefined);assert.ok(!c.sides[0].lift);assert.equal(c.air?.alert,'ready');
 const b=G.createBattle(c);assert.ok(b.units.some(u=>u.side===0&&u.train!=null)&&b.sides[0].depth&&!b.sides[1].depth);assert.ok(b.units.filter(u=>u.side===0).every(u=>!(u.pending>0)),'all are on the ground');
 const d=G.createBattle(clash('sweep',{land:null}));G.start(d);for(let i=0;i<60;i++)G.step(d,1);assert.ok(!d.sides[0].depth,'without real land no trains, and it is fought all the same');
 const near=q=>{const f=b.units.filter(u=>u.side===1&&u.n>0);return Math.min(...f.map(e=>Math.hypot(e.pos[0]-q.pos[0],e.pos[1]-q.pos[1])));};assert.ok(b.units.filter(u=>u.side===0&&u.train!=null).every(u=>near(u)>1200),'its base is behind it');
 for(const f of ['cis','republic']){const o=clash('sweep',{},f,'empire');assert.ok(o.sides[0].lift&&!o.sides[0].post&&!o.field,f);}
 assert.ok(!G.fromBase('sweep','empire','empire')&&!G.fromBase('assault','empire')&&!G.fromBase('front','empire')&&!G.fromBase(null,'empire'),'only the Army, only where it would have come by craft');
});
test('a ship brings the men it carries: an Imperial class its stormtroopers, the ship that is planned for the Army the Army',()=>{
 const isd=[{kind:'troops',count:9700},{kind:'vehicle',type:'atat',count:20},{kind:'vehicle',type:'atst',count:30}],army=[{kind:'troops',count:9216},{kind:'vehicle',type:SCYTHE,count:16}];
 assert.equal(R.armyShip(isd),false);assert.equal(R.armyShip(army),true);assert.equal(R.armyShip([...isd,...army]),false);assert.equal(R.armyShip([]),false);assert.equal(R.armyShip(null),false);
 for(const l of [isd,[],null])assert.equal(R.regimentOf('empire',l),R.STORM_REGIMENT);assert.equal(R.regimentOf('empire',army),R.REGIMENT_TEMPLATES.empire);for(const f of ['cis','republic','rebel'])assert.equal(R.regimentOf(f,army),R.REGIMENT_TEMPLATES[f]);
 assert.ok(R.canonGround(isd,'empire').every(r=>!tpl(r).includes(SCYTHE)));assert.ok(R.canonGround(army,'empire').some(r=>tpl(r).includes(SCYTHE))&&R.canonGround(army,'empire').every(r=>!tpl(r).includes('atat')));
 const drill=G.drillConfig({faction:'empire',land:FLAT}).sides[0].forces;assert.ok(has(drill,'atat')&&!has(drill,SCYTHE),'the drill');
 for(const k of ['imperial','imperial2'])assert.equal(R.armyShip(C.builtinComplement(k)?.ground||D[k].ground||[]),false,k);
 assert.ok(tpl(G.makeArmy('empire','empireArmy')).includes(SCYTHE));for(const [r,late] of [[G.makeArmy('empire','empireArmy'),true],[G.makeArmy('empire','empire'),false]])assert.ok(G.landingForces('empire',[{id:'x',ground:[r]}]).every(q=>!!q.second===late),r.name);
});
test('over a planet the Army waits aboard until the stormtroopers hold a place, or have none left',()=>{
 const storm=R.makeRegiment('empire','S',R.STORM_REGIMENT),army=R.makeRegiment('empire','A'),l=G.landingForces('empire',[{id:'a',ground:[army]},{id:'s',ground:[storm]}]);
 assert.ok(l.filter(q=>q.second).length&&l.filter(q=>!q.second).length);const k=l.findIndex(q=>q.second);assert.ok(l.slice(k).every(q=>q.second),'the stormtroopers are first');assert.ok(l.filter(q=>q.second).every(q=>q.src.tag==='a')&&!has(l.filter(q=>q.second),'atat')&&!has(l.filter(q=>!q.second),SCYTHE));
 for(const f of ['cis','republic','rebel'])assert.ok(G.landingForces(f,[{id:'x',ground:[R.makeRegiment(f,'x')]}]).every(q=>!q.second),f);
 const run=(forces,t)=>{const c=clash('assault');c.sides[0].forces=forces;c.sides[1].forces=[{kind:'inf',troops:10,n:1,obj:2},{kind:'inf',troops:10,n:1,obj:1}/* 2026-12-30 a second post, or the battle is over before the next craft is down */];delete c.mission;const b=G.createBattle(c);G.start(b);while(b.time<t&&!b.result){G.step(b,1);}return b;},down=b=>b.units.filter(u=>u.side===0&&u.second).reduce((n,u)=>n+u.n,0);
 const inf={kind:'inf',troops:36,n:1},two=[...Array.from({length:6},()=>({...inf})),{...inf,second:true}];
 const a=run(two,300);assert.ok(a.units.some(u=>u.side===0&&u.n>0)&&a.map.objectives.every(o=>o.owner!==0));assert.equal(down(a),0,'nothing is held yet');const b=run(two,1000/* 2026-12-30 they walk there (it was 600) */);assert.ok(b.map.objectives[0].owner===0&&down(b)>0,'behind the place that is held');assert.ok(b.log.some(q=>/を拠点にし、陸軍の降下を始める/.test(q.text)));
 const stuck=(()=>{const c=clash('assault');c.sides[0].forces=two;delete c.mission;const b=G.createBattle(c);G.start(b);while(b.time<900&&!b.result)G.step(b,1);return b;})();assert.ok(stuck.log.some(q=>/降りた場所を拠点にし、陸軍の降下を始める/.test(q.text)),'where they take no place it does not wait for ever');
 const alone=run([{...inf,second:true}],400);assert.ok(down(alone)>0);assert.ok(alone.log.some(q=>/先に降りる部隊が無く、陸軍だけで降下する/.test(q.text)));
});
test('an AT-AT comes by the barge that is made for it, and what a ship of the Republic brings is as it was',()=>{
 const theta=Object.keys(R.CRAFT).find(k=>R.CRAFT[k].example==='theta_barge'),l=C.craftLift(theta);assert.ok(l?.hung&&R.madeFor(l.box,[...l.box])&&!R.madeFor(l.box,l.box.map(x=>x/2)));
 const got=R.landingCraftFor({},'empire',[R.makeRegiment('empire','S',R.STORM_REGIMENT)],1e4).map(q=>R.CRAFT[q.craft].example||q.craft);assert.ok(got.includes('theta_barge'),got.join());
 const rep=R.landingCraftFor({},'republic',[R.makeRegiment('republic','R')],1e4).map(q=>R.CRAFT[q.craft].faction);assert.ok(rep.every(f=>f!=='empire'));
});
test('the screen says it, in English too',()=>{
 const app=read('js/app.js');/* 2026-12-30 (docs/battle-prep-2026-12-30.md) the button that added a regiment is gone: ground units are chosen from the 編成 menu */assert.match(app,/function voySiegeLoad[\s\S]{0,400}R\.regimentOf\(faction, R\.plannedGround\(d\)\)/);assert.match(app,/GD\.landingForces\(st\.faction, L\.ships\)/);
 for(const s of ['帝国：目標Aを拠点にし、陸軍の降下を始める','帝国：先に降りる部隊が無く、陸軍だけで降下する','帝国：降りた場所を拠点にし、陸軍の降下を始める',app.match(/const GD_BASE = '([^']+)'/)[1]]){const t=I.t(s);assert.ok(!/[぀-ヿ㐀-鿿]/.test(t),t);}
});
