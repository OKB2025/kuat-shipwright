const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
function setup(){
 const c=vm.createContext({console,navigator:{language:'en-US'}}),run=s=>vm.runInContext(s,c);
 for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])run(fs.readFileSync(path.join(root,file),'utf8'));
 run(`const C=Core,CRAFT_OPEN=false,esc=s=>String(s??''),fLen=n=>n+' m';let fleet={source:'imperial2',saves:[]},delConfirm=null;globalThis.ship=null;const I18N=null,LS={get:()=>null,set:()=>true},voyFacName=k=>k,LocalExamples={sha:k=>YardFleetData.blueprints[k]?.sha256||'',at:()=>'here',need:async()=>true,said:async(k,e)=>e};/* 2026-12-30 one list for every design */`);
 function section(start,end){const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);run(app.slice(a,b));}
 section('// The examples are listed by class, size and purpose only.','const titleState =');/* 2026-12-20 (user「何故ただの設計なのにコアに取り込む必要がある？」): the per-example EXAMPLE_PURPOSE table is gone; the list starts at this comment */section('const shipPic = (key','\n');section('function fleetOptions(', 'function fleetRoster()');/* 2026-11-18: fleetOptions(all=false) since the trial's spawn list also offers hidden examples (the Death Star) */
 return {run,c,section};
}
test('Imperial I and II have exactly one distinct native editor example each',()=>{
 const {run}=setup(),rows=plain(run(`exampleList(false).filter(e=>['imperial','imperial2'].includes(e.key))`));
 assert.deepEqual(rows.map(r=>r.key).sort(),['imperial','imperial2']);
 assert.equal(rows.find(r=>r.key==='imperial').name,'インペリアルI級');assert.equal(rows.find(r=>r.key==='imperial2').name,'インペリアルII級');assert.ok(rows.every(r=>r.side==='銀河帝国'&&r.purpose&&r.len===1600));
 run("filesState.tab='ex'");const html=run('filesHTML()');for(const key of ['imperial','imperial2'])assert.equal((html.match(new RegExp('data-file-pick="'+key+'"','g'))||[]).length,1,key+' native example button');
 assert.equal(run('exampleList(true).some(e=>e.key==="imperial"||e.key==="imperial2")'),false);
});
test('fleet selection retains separate canonical keys and names for the two Imperial variants',()=>{
 const {run}=setup(),html=run('fleetOptions()');
 assert.match(html,/<option value="imperial" data-dl="[a-f0-9]{64}" data-at="here">インペリアルI級<\/option>/);assert.match(html,/<option value="imperial2" selected data-dl="[a-f0-9]{64}" data-at="here">インペリアルII級<\/option>/);
 for(const key of ['imperial','imperial2'])assert.equal((html.match(new RegExp('<option value="'+key+'"','g'))||[]).length,1);
 run('fleet.source="imperial"');const changed=run('fleetOptions()');assert.match(changed,/<option value="imperial" selected /);assert.doesNotMatch(changed,/<option value="imperial2" selected /);
});
test('native editor example requests preserve the selected variant through the worker boundary',async()=>{
 const {run,section}=setup();run(`const calls=[],messages=[],st={};const showBusyOverlay=()=>{},hideBusyOverlay=()=>{},syncHud=()=>{},autosave=()=>{},toast=s=>messages.push(s);let opened=null;const setShip=s=>{ship=s;opened=s;},showTitle=()=>{},YardEngineClient={request:async(kind,payload)=>{calls.push({kind,payload});return{state:JSON.stringify({reference:payload.key,name:C.DESIGNS[payload.key].name})};}};`);
 section('async function openExample(', 'async function fillHangarsRemote(');
 for(const key of ['imperial','imperial2']){const s=await run('openExample('+JSON.stringify(key)+')');assert.equal(s.reference,key);assert.equal(run('opened.reference'),key);}
 assert.deepEqual(plain(run('calls')),[{kind:'build',payload:{key:'imperial'}},{kind:'build',payload:{key:'imperial2'}}]);
});
test('Imperial variant selector and source metadata retain English coverage',()=>{
 const {run}=setup(),texts=plain(run(`['インペリアルI級','インペリアルII級','インペリアルI級｜重砲戦艦','インペリアルII級｜重砲戦艦',/* 2026-12-20: EXAMPLE_PURPOSE.imperial2 ('艦隊主力・重砲撃戦') is gone with the per-example purpose table; kept as text */'艦隊主力・重砲撃戦',...Object.values(C.SHIP_EXAMPLES).filter(d=>d.key==='imperial'||d.key==='imperial2').flatMap(d=>[d.name,d.role,d.author,d.note])].filter(Boolean)`));
 for(const text of texts){const translated=run('KSI18n.t('+JSON.stringify(text)+')');assert.doesNotMatch(translated,/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,text);}
 assert.match(run('KSI18n.t("インペリアルII級｜重砲戦艦")'),/Imperial II-class/);
});
// v25 (PR #112): the Executor example is now the user's uploaded design, registered in SHIP_EXAMPLES like the Imperials.
// The retired DREADNOUGHT_EXAMPLES model card no longer shows; its provenance is the registered credit/source.
test('modern Imperial metadata suppresses the obsolete model credit without hiding Executor provenance',()=>{
 const {run,section}=setup();run(`let ship={reference:'imperial2'},S=null,st={tab:'hull'},cards=[];const hullEditorShip=()=>({hullSkin:null}),panel={insertAdjacentHTML:(where,html)=>cards.push(html)};`);section('function referencePanel(panel)', 'function referenceStatsHTML()');
 for(const key of ['imperial','imperial2'])for(const tab of ['hull','systems']){run('ship.reference='+JSON.stringify(key)+';st.tab='+JSON.stringify(tab)+';cards=[];referencePanel(panel)');assert.equal(run('cards.length'),0,'registered '+key+' cannot inherit a retired model source');}
 run('ship.reference="executor";st.tab="hull";cards=[];referencePanel(panel)');assert.equal(run('cards.length'),0,'registered executor cannot inherit the retired model source');
 const exe=run('JSON.stringify(C.SHIP_EXAMPLES.executor)');assert.match(exe,/Executor_1230G_ISD_Bridge\.json/);assert.match(exe,/ユーザー/);
});
