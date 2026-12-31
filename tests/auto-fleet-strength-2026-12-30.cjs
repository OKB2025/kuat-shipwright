// 2026-12-30 The automatic fleets: as strong in every navy, one flagship (docs/auto-fleet-strength-2026-12-30.md). Run: node --test tests/auto-fleet-strength-2026-12-30.cjs
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),{run}=require(path.join(root,'tests/helpers/trial-page.cjs'))(root),app=s=>JSON.parse(run(`JSON.stringify(${s})`)),NAVIES=['empire','republic','cis','rebel'];
run(`voy.store[CADRE_KEY]={version:1,list:[]};voyStoreSave=(k,o)=>{voy.store[k]=o;return Promise.resolve(true);};voyEnsureExamples();`);
const fleet=(f,scale,o='{}')=>app(`(()=>{const o=voyAutoOrbat('${f}','${scale}',R.rng(7),${o}),l=voyObShips(o),t=voyShipsTotals(l);return {str:voyShipsStrength(l),people:t.people,supply:t.supply,n:l.length,groups:voyObTgs(o).map(g=>({role:g.role,k:g.ships.map(s=>s.src)}))};})()`),count=(x,k)=>x.groups.flatMap(g=>g.k).filter(q=>q===k).length;

for(const scale of ['small','standard','large'])test(`${scale}: every navy's fleet comes to the strength of the scale, within its people and materials`,()=>{
 const cap=app(`VOY_SCALES.${scale}`);for(const f of NAVIES){const x=fleet(f,scale);assert.ok(Math.abs(x.str/cap.str-1)<.2,`${f} ${Math.round(x.str)} of ${cap.str}`);assert.ok(x.people<=cap.people&&x.supply<=cap.supply,f);assert.ok(x.n<=60,f);}
});
test('Home One leads a New Republic fleet, one to a fleet and a group by herself (user「複数隻のホームワンを置いてたりしない？」)',()=>{
 for(const scale of ['small','standard','large'])for(const st of ['attack','control','defend']){const x=fleet('rebel',scale,`{stance:'${st}'}`);assert.equal(count(x,'mc80home'),1,`${scale} ${st}`);assert.deepEqual(x.groups.find(g=>g.k.includes('mc80home')),{role:'line',k:['mc80home']},`${scale} ${st}`);}
 assert.equal(count(fleet('rebel','standard','{target:3000}'),'mc80home'),0,'not where she would be most of it');
});
test('the player who takes four of them has a group of the line of four',()=>{
 const p=data.designs.mc80home.p,row=(id,flag)=>({id,key:'mc80home',p,info:{...data.designs.mc80home.info,doctrine:C.EXAMPLE_DOCTRINES.mc80home,...(flag?{flag:true}:{})},str:2600}),deal=l=>JSON.parse(JSON.stringify(R.dealGroups(l,{stance:'attack'})));
 assert.deepEqual(deal(['a','b','c','d'].map(i=>row(i,true))).map(g=>g.ids.length),[4]);
});
test('no great ship without craft in a small fleet',()=>{for(const T of [6000,14000])assert.equal(count(fleet('cis','standard',`{target:${T}}`),'lucrehulk'),0,String(T));assert.equal(count(fleet('cis','standard'),'lucrehulk'),1);});
