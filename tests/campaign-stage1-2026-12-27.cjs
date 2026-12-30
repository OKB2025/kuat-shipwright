// 2026-12-27 (user「またまだ行ってない部分など並列的に実装を進めて」) PLAN-011/018/019/020: the campaign's start, its save, and the first three stages. The worlds and the exercise
// are Core's; the pages of the save and the steps are the app's own, run whole (tests/helpers/trial-page.cjs).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const cx=vm.createContext({console,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),K=R.CAMPAIGN_OPENING.design;
const p=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${K}/prepared.json.gz`)))).profile,ship=()=>({key:K,name:'ドレッドノート級重クルーザー',p,info:D[K].info});
const plain=v=>JSON.parse(JSON.stringify(v)),own=w=>[...w.units.values()].filter(u=>u.side===0&&!u.fixed)/* the harbour of the ring and its gates (docs/kuat-ring-berths-2026-12-28.md) are no ships */,foe=w=>[...w.units.values()].filter(u=>u.side===1),group=w=>[...w.groups.values()].find(g=>g.side===0);
const until=(w,f,max)=>{while(!f()&&w.time<max){const t=w.time;R.step(w,1,100);if(w.time===t)break;/* the fight is over, and its clock stands */}return f();};
const said=w=>w.events.map(e=>e.text).join('\n');

test('a new campaign stands at the first of twelve stages, with four ships and their fighters,',()=>{
 const st=R.campaignNew(1);assert.equal(st.stage,'assign');assert.equal(st.year,-24);assert.equal(st.system,'kuat');
 const ships=st.fleet.ctgs.flatMap(c=>c.tgs.flatMap(t=>t.ships));assert.equal(ships.length,4);assert.equal(new Set(ships.map(s=>s.name)).size,4);
 assert.equal(R.CAMPAIGN_STAGES.slice(0,12).length,12);/* 2026-12-28 all of them can be played: tests/campaign-stages-2026-12-28.cjs */
 const back=R.normalizeCampaign(plain(st));assert.equal(back.stage,'assign');assert.equal(back.fleet.ctgs[0].tgs[0].ships.length,4);
 R.campaignAdvance(back,'assign');assert.equal(back.stage,'helm');assert.deepEqual(plain(back.done),['assign']);R.campaignAdvance(back,'helm');R.campaignAdvance(back,'mock');assert.deepEqual(plain(back.done),['assign','helm','mock']);
 assert.equal(R.normalizeCampaign(plain(back)).stage,back.stage);
});
test('the way to the exercise ground is a trunk route to a stop and a branch lane from it; the 55th waits there',()=>{
 const M=R.campaignMap(),w=R.campaignWorld(R.campaignNew(1),'helm',ship),S=w.sector.systems;
 assert.equal(S[M.home].name,'クワット');assert.notEqual(M.stop,M.field);assert.equal(group(w).sys,M.home);assert.equal(own(w).length,4);assert.equal(foe(w).length,4);
 R.campaignCharge(w);assert.equal(R.orderJump(w,group(w).id,M.field).ok,true);assert.ok(until(w,()=>group(w).sys===M.stop&&!group(w).transit,4000),'the first leg ends at the stop');
 const t1=w.time;R.campaignCharge(w);assert.equal(R.orderJump(w,group(w).id,M.field).ok,true);assert.ok(until(w,()=>group(w).sys===M.field&&!group(w).transit,8000),'the second at the exercise ground');assert.ok(w.time>t1);
 R.campaignStand(w);until(w,()=>false,w.time+20);assert.equal(foe(w).every(u=>u.sys===M.field),true);assert.equal(own(w).concat(foe(w)).every(u=>!u.judged&&!(u.dmgDone>0)),true,'nobody fires before the exercise begins');
 assert.ok(foe(w).every(u=>R.contactStage(w,0,u)>=4),'the sensors hold all four before it begins');
});
test('the exercise: a ship judged out stops whole, is fired on no more, and the group cannot leave; the side brought down to a quarter loses',()=>{
 const w=R.campaignWorld(R.campaignNew(1),'mock',ship);until(w,()=>false,20);let t=foe(w)[0];assert.equal(w.exercise,undefined);
 R.orderGroup(w,group(w).id,{type:'attack',target:t.id});R.campaignBegin(w);assert.ok(w.exercise);assert.equal(R.orderJump(w,group(w).id,w.campaign.stop).ok,false);
 /* 2026-12-30 the first that is judged out, of either side: which one the chances of the shots settle, and a few tonnes more in the stores turned them */assert.ok(until(w,()=>(t=own(w).concat(foe(w)).find(u=>u.judged)),400),'a ship is judged out');assert.equal(!!t.dead,false);assert.equal(t.out,'撃破認定');assert.ok(R.alive(t)&&!R.fighting(t));
 const hull=()=>C.unitIntegrity?C.unitIntegrity(t):null,h0=hull();until(w,()=>!!w.result,700);assert.ok(w.result);assert.equal(hull(),h0,'whole, and not hit again');
 assert.equal([...w.units.values()].some(u=>u.dead),false,'no ship is lost');const r=R.campaignRecord(w);assert.equal(r.sides[0].ships,4);assert.equal(r.sides[1].ships,4);assert.ok(r.sides[t.side].judged>=1);assert.ok([0,1,null].includes(r.winner??null));
 assert.match(said(w),/撃破認定/);assert.doesNotMatch(said(w),/轟沈|撃沈/);
});
test('the exercise is ten minutes from its own beginning, however late, and a ship judged out cannot be scuttled',()=>{
 const w=R.campaignWorld(R.campaignNew(1),'mock',ship);until(w,()=>false,12);w.time=90000;R.campaignBegin(w);assert.equal(w.victory.timeLimit,90600);
 R.step(w,1,100);assert.equal(w.result??null,null);const t=foe(w)[1];t.out='電源喪失';R.step(w,.25,100);assert.equal(t.judged?true:false,true);assert.equal(R.orderScuttle(w,t.id).ok,false);assert.equal(!!t.dead,false);
});
// 2026-12-27 (user「キャンペーンにて、固まって動かない」): two judged on each side, the rest side by side behind shields that no longer wear down, until the ten minutes were up.
test('the exercise goes on to its end: a ship without engines or main guns is judged after 20 s, and two minutes without a ship judged end it',()=>{
 const start=()=>{const w=R.campaignWorld(R.campaignNew(1),'mock',ship);until(w,()=>false,12);R.campaignBegin(w);return w;},strip=(u,k)=>{u.p.modules.forEach((m,i)=>{if(m.k===k&&!m.pd)u.mods[i]=0;});};
 for(const [k,why] of [['engine','航行不能'],['weapon','主砲沈黙']]){const w=start(),u=foe(w)[2];strip(u,k);const t0=w.time;until(w,()=>false,t0+15);assert.ok(!u.judged,k+': not at once');until(w,()=>u.judged,t0+25);assert.equal(u.judged?.why,why);}
 const w=start(),end=w.victory.timeLimit;assert.equal(end,w.exercise.t0+600);for(const u of [own(w)[0],own(w)[1],foe(w)[0],foe(w)[1]])u.out='乗員不足';R.step(w,.25,100);
 assert.equal([...w.units.values()].filter(u=>u.judged).length,4);assert.ok(w.victory.timeLimit<=w.time+120&&w.victory.timeLimit>w.time+110);
 R.orderGroup(w,group(w).id,{type:'hold'});const last=()=>Math.max(...[...w.units.values()].filter(u=>u.judged).map(u=>u.judged.t));until(w,()=>!!w.result,w.exercise.t0+400);assert.ok(w.result);assert.ok(w.result.time<=last()+121);
});
test('a battle that is no exercise is as it was: nothing of it is asked of an ordinary world',()=>{
 const core=read('js/core.js');assert.match(core,/w\.exercise \? Object\.assign\(ctx, exerciseCtx\(w, sys\)\) : ctx/);
 const w=R.campaignWorld(R.campaignNew(1),'mock',ship);assert.equal(own(w).concat(foe(w)).some(u=>u.judged),false);
 const u=foe(w)[0];u.p.modules.forEach((m,i)=>{if(m.k==='engine')u.mods[i]=0;});until(w,()=>false,w.time+30);assert.ok(!u.judged&&!u.out,'an ordinary battle keeps a ship without engines in it');
});

const {x,run}=require('./helpers/trial-page.cjs')(root);
run(`globalThis.kept={};LS.get=k=>kept[k]??null;LS.set=(k,v)=>{kept[k]=v;return true;};renderTitle=()=>{};globalThis.opened=[];campOpen=(slot,st,stage)=>opened.push([slot,st.stage,stage]);`);
test('the pages: a campaign starts in a slot, is taken up from it, asks twice before it is written over or erased',()=>{
 assert.equal(run('campSlots().some(Boolean)'),false);run(`campTitleAct('list')`);assert.match(run('campPanelHTML()'),/data-camp="start:0"[^>]*>初めから/)/* 2026-12-30 one page of records (docs/campaign-screens-2026-12-30.md): was 初めから and 続きから, two pages */;
 run(`campTitleAct('start:0')`);assert.deepEqual(plain(run('opened')),[[0,'assign','assign']]);assert.equal(run('campSlots()[0].stage'),'assign');assert.ok(run('kept[CAMP_KEY].length')<60000,'the craft of the fleet are not copied into the save');
 run(`{const s=campSlots()[0];camp.slot=0;camp.st=s;campDone('assign','着任');}`);assert.equal(run('campSlots()[0].stage'),'helm');
 run(`campTitleAct('list');campTitleAct('more:0')`);const h=run('campPanelHTML()');assert.match(h,/<b>操艦とハイパードライブ<\/b><small>2 \/ 12/);assert.match(h,/data-camp="play:0:assign"/);assert.match(h,/data-camp="load:0"/);
 run(`opened.length=0;campTitleAct('load:0');campTitleAct('play:0:assign')`);assert.deepEqual(plain(run('opened')),[[0,'helm','helm'],[0,'helm','assign']]);
 run(`{const s=campSlots()[0];camp.st=s;campDone('assign','もう一度');}`);assert.equal(run('campSlots()[0].stage'),'helm','a stage played again leaves the campaign where it stands');
 run(`opened.length=0;campTitleAct('start:0')`);assert.equal(run('opened.length'),0);run(`campTitleAct('start:0')`);assert.equal(run('opened.length'),1);
 run(`campTitleAct('del:0')`);assert.ok(run('!!campSlots()[0]'));run(`campTitleAct('del:0')`);assert.equal(run('campSlots().some(Boolean)'),false);
 run(`kept[CAMP_KEY]='{"slots":[{"format":"x"},5]}'`);assert.equal(run('campSlots().some(Boolean)'),false,'a save that cannot be read is an empty slot');
 assert.match(run(`camp.page='list';campPanelHTML()`),/読み込めない記録/);run(`opened.length=0;campTitleAct('start:0')`);assert.equal(run('opened.length'),0,'and is not written over by one press');
 run(`campSave(1,R.campaignNew(2))`);assert.equal(run(`JSON.parse(kept[CAMP_KEY]).slots[0].format`),'x','nor lost when another slot is saved');run('delete kept[CAMP_KEY]');
 assert.equal(run(`campRecordText({sides:{}})`),'');
});
test('leaving a stage while its lines are up goes no further: neither the save nor the next stage',async()=>{
 run(`globalThis.done=[];campDone=(s)=>done.push(s);voy.w={campaign:{stage:'assign'}};camp.stage='assign';globalThis.p0=campAssign(voy.w);voy.w=null;campHush();`);
 await run('p0');assert.deepEqual(plain(run('done')),[]);assert.equal(run('camp.stage'),'assign');
});
test('the guide: every step has its words, its way of being done and its place; the fleet battle\'s tutorial keeps its own steps',()=>{
 for(const l of ["CAMP_HELM_STEPS('トーロン','M10-325')",'CAMP_MOCK_STEPS'])assert.equal(run(`${l}.every(s=>s.title&&s.text&&typeof s.done==='function'&&(s.focus||s.done()===true))&&${l}.at(-1).last===true`),true,l);
 assert.equal(run('vtut.steps=null;vtutList()===VTUT_STEPS'),true);assert.equal(run('vtut.steps=CAMP_MOCK_STEPS;vtutList()===CAMP_MOCK_STEPS'),true);run('vtut.steps=null');
});
test('what the campaign says is in English too',()=>{
 const all=plain(run(`[...Object.values(CAMP_LINES).flat().flat(),...CAMP_MOCK_STEPS.flatMap(s=>[s.title,s.text]),...CAMP_HELM_STEPS('{1}','{0}').flatMap(s=>[s.title,s.text])]`)).map(s=>s.replace('<b>{1}</b>で一度止まる','<b>{0}</b>で一度止まる'));
 const src=read('js/lang-en.js');for(const s of [...all,...R.CAMPAIGN_STAGES.slice(0,12).map(k=>R.CAMPAIGN_STAGE_INFO[k].name)])assert.ok(src.includes(JSON.stringify(s)+':'),s);
});
