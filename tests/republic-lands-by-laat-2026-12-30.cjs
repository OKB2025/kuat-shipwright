// 2026-12-30 (user「共和国はシャトルではなくLAAT/iでは？」; docs/republic-lands-by-laat-2026-12-30.md): wherever the game chooses what the Republic lands its men with, it is the LAAT/i.
// Run: node --test tests/republic-lands-by-laat-2026-12-30.cjs
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root);run('voyEnsureExamples()');
const js=s=>JSON.parse(run(`JSON.stringify((()=>{${s}})())`)),FLAT='{at:()=>[0,null]}';
run(`globalThis.refsOf=l=>[...new Set((l||[]).filter(q=>C.craftLift(q.craft||q.key)?.troops>0).map(q=>R.CRAFT[q.craft||q.key].example))]`);

test('the exercise, the campaign\'s exercise and the battles between battle groups: no other craft that carries men',()=>{
 assert.deepEqual(js(`return refsOf(Ground.drillConfig({faction:'republic',land:${FLAT}}).sides[0].lift.craft)`),['laat_i_gunship']);
 assert.deepEqual(js(`return refsOf(Ground.campaignDrill(${FLAT}).sides[0].lift.craft)`),['laat_i_gunship']);
 for(const m of ['assault','behead','sweep',''])assert.deepEqual(js(`return refsOf(Ground.clashConfig('republic','cis',{seed:3,kind:6,land:${FLAT}${m?`,mission:'${m}'`:''}}).sides[0].lift?.craft)`),['laat_i_gunship'],m);
});
test('every ship of the Republic with a ground force, by any of the three ways it is loaded, and it all goes into the hangar',()=>{
 const l=js(`return [...new Set(voy.designs.values())].filter(d=>d.info&&d.src==='example'&&d.faction==='republic'&&!d.p?.cls?.station).flatMap(d=>[['auto',voyAutoLoad(d,'republic')],['siege',voySiegeLoad(d,'republic')],['land',voyLandLoad(d,'republic')]].filter(([,L])=>L?.ground?.length).map(([how,L])=>{const air=L.landers||L.air,st=d.info.stow?R.shipStow(d.info,air,[],L.ground):null;return {key:d.key,how,refs:refsOf(air),n:air.filter(q=>R.CRAFT[q.craft].example==='laat_i_gunship').reduce((n,q)=>n+q.n,0),out:st?st.wings.reduce((n,q)=>n+q.unembarked,0)+st.vehicles.reduce((n,v)=>n+v.count-v.embarked,0):0};}))`);
 assert.ok(l.length>=10,JSON.stringify(l));for(const q of l){assert.deepEqual(q.refs,['laat_i_gunship'],q.key+' '+q.how);assert.equal(q.out,0,q.key+' '+q.how);}
 assert.ok(l.find(q=>q.key==='venator'&&q.how==='auto').n>=40,'a Venator has its forty');
});
test('the fleets of 「自動で選ぶ」 that attack a planet',()=>{
 const l=js(`return ['standard','large'].flatMap(sc=>{const s=voyObShips(voyAutoOrbat('republic',sc,R.rng(7),{land:true}));voySiegeFit(s,'republic',2);return s.filter(x=>x.ground?.length).map(x=>refsOf(x.air));})`);
 assert.ok(l.length>0);for(const r of l)assert.deepEqual(r,['laat_i_gunship']);
});
test('the other navies choose as they did: what is cheapest of their own',()=>{
 assert.deepEqual(js(`return ['empire','rebel'].map(f=>refsOf(Ground.drillConfig({faction:f,land:${FLAT}}).sides[0].lift.craft))`),[['jv7_shuttle'],['u_wing']]);assert.equal(js(`return Ground.drillConfig({faction:'cis',land:${FLAT}}).sides[0].lift.craft[0].key`),'c9979');
 assert.deepEqual(js(`return R.troopLanders('empire',['a','b'])`),['a','b']);
});
test('a saved fleet: the Kappas of an お任せ load become LAAT/is with as many seats, those that somebody chose stay',()=>{
 const air=(key,rows,f='republic')=>js(`return R.storedDesignsIn({factions:{${f}:{ctgs:[{tgs:[{ships:[{key:'${key}',air:${JSON.stringify(rows)}.map(q=>({...q,craft:R.exampleCraftKeys[q.craft]})),ground:[{battalions:[{companies:[{troops:2304,vehicles:{atte:20}}]}]}]}]}]}]}}}).factions.${f}.ctgs[0].tgs[0].ships[0].air.map(q=>[R.CRAFT[q.craft].example,q.n,q.name])`);
 const c={craft:'laat_c_carrier',n:12,name:'第1輸送中隊'},k=name=>({craft:'kappa_shuttle',n:6,name});
 const now=air('venator',[c,k('第2輸送中隊')]);assert.deepEqual(now.map(q=>q[0]),['laat_c_carrier','laat_i_gunship','laat_i_gunship']);assert.equal(now.slice(1).reduce((n,q)=>n+q[1],0),22);assert.equal(now[1][2],'第2輸送中隊');
 for(const [key,row,f] of [['venator',k('輸送中隊')],['venator',k('連絡便')],['save:1',k('第2輸送中隊')],['imperial',k('第2輸送中隊'),'empire']])assert.deepEqual(air(key,[row],f),[['kappa_shuttle',6,row.name]],key+' '+row.name);
});
test('a company that comes down in several gunships is one company again soon after: those of the later waves go after it',()=>{
 const q=js(`const L=voySiegeLoad(voyDesign('imperator'),'republic'),craft=Ground.liftCraft(L.landers.map(q=>({craft:q.craft,n:q.n}))),b=Ground.createBattle({seed:5,planet:{kind:2,name:'x'},land:{free:true,at:()=>[0,null]},sides:[{faction:'republic',ai:true,role:'attack',forces:Ground.landingForces('republic',[{id:'x',ground:L.ground}]),lift:{...Ground.liftOf(L.landers.map(q=>[q.craft,q.n])),craft}},{faction:'cis',ai:true,role:'defend',forces:Ground.garrison('cis',2)}]});Ground.start(b);
  const men=()=>b.units.filter(u=>u.side===0&&u.kind==='inf'),was=men().length,all=men().reduce((n,u)=>n+u.n0,0);let most=0;while(b.time<4500&&!b.result){Ground.step(b,1);most=Math.max(most,men().filter(u=>u.n>0).length);}
  return {was,most,all,now:men().filter(u=>u.n>0).length,sum:men().reduce((n,u)=>n+u.n0,0)};`);
 assert.ok(q.most>q.was,'later waves come down as parts of their own '+JSON.stringify(q));assert.ok(q.now<=q.was*1.5,JSON.stringify(q));assert.equal(q.sum,q.all,'nobody is lost or counted twice in it');
});
test('a task group that follows a unit of the 編成 still follows it after its Kappas have become LAAT/is',()=>{
 const q=js(`const K=R.exampleCraftKeys.kappa_shuttle,g=[{name:'a',faction:'republic',battalions:[{name:'b',companies:[{name:'c',type:'infantry',troops:144,vehicles:{}}]}]}],u=R.normalizeCadre({id:'u1',name:'x',kind:'tg',faction:'republic',body:{formation:'abreast',ships:[{src:'venator',key:'venator',air:[{craft:K,n:6,name:'第1輸送中隊',groupNo:1,wingNo:1,design:R.CRAFT[K].snapshot}],ground:g,carried:[]}]}}),s=R.cadreSig('tg',u.body),t={...JSON.parse(JSON.stringify(u.body)),id:'t',name:'x',cadre:{id:'u1',name:'x',from:s,sig:s}},ob={ctgs:[{tgs:[t]}]},lib={units:[u]};R.storedDesignsIn(lib);R.storedDesignsIn({factions:{republic:ob}});let i=0;const n=R.syncCadres(ob,()=>lib.units[0],{uid:()=>'i'+i++,name:()=>'n'});return {freed:n.freed,link:!!t.cadre,refs:refsOf(t.ships[0].air)};`);
 assert.deepEqual(q,{freed:0,link:true,refs:['laat_i_gunship']});
});
test('men of a later wave whom the player orders by themselves do as they are told, and do not run after their company',()=>{
 const q=js(`const L=voySiegeLoad(voyDesign('imperator'),'republic'),craft=Ground.liftCraft(L.landers.map(q=>({craft:q.craft,n:q.n}))),b=Ground.createBattle({seed:5,planet:{kind:2,name:'x'},land:{free:true,at:()=>[0,null]},sides:[{faction:'republic',ai:true,role:'attack',forces:Ground.landingForces('republic',[{id:'x',ground:L.ground}]),lift:{...Ground.liftOf(L.landers.map(q=>[q.craft,q.n])),craft}},{faction:'cis',ai:true,role:'defend',forces:Ground.garrison('cis',2)}]});Ground.start(b);
  let u=null;while(b.time<2500&&!u){Ground.step(b,1);u=b.units.find(u=>u.side===0&&u.kind==='inf'&&u.join&&!(u.pending>0)&&!(u.aboard>0));}Ground.command(b,0,'hand');Ground.order(b,[u.id],{type:'hold'});const p=[...u.pos],n=u.n;for(let i=0;i<60;i++)Ground.step(b,1);return {there:b.units.includes(u),far:Math.hypot(u.pos[0]-p[0],u.pos[1]-p[1]),order:u.order.type};`);
 assert.ok(q.there);assert.ok(q.far<1,JSON.stringify(q));assert.equal(q.order,'hold');
});
