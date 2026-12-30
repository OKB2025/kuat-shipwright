const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const snapAt=app.indexOf('async function embarkedSnapshot(asset,source){'),snapSource=app.slice(snapAt,app.indexOf('\n}\n',snapAt)+3);assert.ok(snapAt>=0)/* 2026-12-22 #170: the snapshot of a taken-aboard design is made by this function */;
const helperSource=snapSource+app.slice(app.indexOf('const EXAMPLES = Object.entries('),app.indexOf('const titleState = '))+'const voyEdFac=()=>null;'/* 2026-12-27 the lists fold by kind and faction: the harness loads that section too */+app.slice(app.indexOf('function voyEmbarkedSources()'),app.indexOf('// ---- the order of battle of one ship (air wing and embarked troops) ----'));
function harness(){
 const c=vm.createContext({console,setTimeout});
 vm.runInContext(`
 const esc=s=>String(s).replace(/[<>\"]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;'}[c])),num=v=>String(v),fCr=v=>String(v),voySqLoadHTML=()=>'';
 let ship={name:'Current design'},records=[{id:'fighter',name:'Saved fighter'},{id:'corvette',name:'Saved corvette'}],assetCalls=[],renders=0,saves=0,messages=[],assetJob=null;
 const sh={air:[]},setup={editing:'carrier'},voy={setup,saves:records.slice(),sel:{wing:null}},fleet={saves:[],assets:new Map()},Store={list:async()=>records};
 const R={RULES:{maxSquadSize:72},ROLE_NAME:{fighter:'戦闘機',transport:'輸送機'},CRAFT:{tie_ln:{name:'TIE',role:'fighter',cost:12}},registerDesignCraft:d=>{const k='custom-'+d.name;R.CRAFT[k]={name:d.name,role:'fighter',design:true,snapshot:d};return k;},craftCost:k=>R.CRAFT[k]?.cost||1,WING_PHASE:{docked:'待機'}};
 const C={DESIGN_FACTIONS:{any:'全陣営'},cleanFamily:v=>v||'',exampleFamily:k=>'ex:'+k,exampleOneOff:()=>false,clamp:(n,lo,hi)=>Math.max(lo,Math.min(n,hi)),designCraftSnapshot:(design,stats,ref)=>({ref,name:design.name,dims:[12,8,4],craft:{role:'fighter',speed:1200,aa:1,strike:12,armor:1},blueprint:design})};
 const LocalExamples={sha:()=>'',at:()=>'here'};/* 2026-12-30 every design says whether it is on the device */const voyFindShip=id=>id==='carrier'?{sh}:null,voyOrbatSheet=()=>renders++,voyObChanged=()=>saves++,toast=t=>messages.push(t),voyWingOrderText=()=> '待機';
 const fleetAsset=async source=>{assetCalls.push(source);if(assetJob)return await assetJob;return {design:{name:source},stats:{}};};
 const eventListeners={},eventRoot={addEventListener:(name,fn)=>eventListeners[name]=fn},$=()=>eventRoot,voyEdOb=()=>({});
 `,c);
 vm.runInContext(helperSource,c);
 // Exercise the real setup change handler, stopping before click binding to keep its unrelated dependencies out.
 const start=app.indexOf(" root.addEventListener('change', async e => {",app.indexOf('function voyBindSetup()'));
 const end=app.indexOf(" root.addEventListener('click', async e => {",start);
 assert.ok(start>=0&&end>start);vm.runInContext('const root=eventRoot;\n'+app.slice(start,end),c);
 return {c,run:code=>vm.runInContext(code,c),plain:value=>JSON.parse(JSON.stringify(value))};
}

test('the craft of one\'s own are every saved class plus the current design, without preparing assets',()=>{
 const h=harness(),own=h.plain(h.run('voyEmbarkedSources().map(r=>r.source)'));/* 2026-12-30 the 編成 menu lists them (fmAirHTML); the lists of the preparation page are gone */
 assert.deepEqual(own.sort(),['current','save:corvette','save:fighter']);
 assert.equal(h.run('assetCalls.length'),0);
});








// 2026-12-22 #170 (user「想定搭載として組み込まれるものも重量として加算して」): a design's figures hold its planned load; aboard as a craft it brings none, so the engine is asked for its figures without it.
test('a saved ship with a planned load is taken aboard with the figures it has without it',async()=>{
 const h=harness();h.run("var asked=[];var YardEngineClient={request:async(kind,job)=>{asked.push({kind,job});return {stats:{plain:true}};}};var given=[];C.designCraftSnapshot=((f)=>(d,s,r)=>{given.push(s);return f(d,s,r);})(C.designCraftSnapshot);");
 const plainAsset=h.run("embarkedSnapshot({design:{name:'a'},stats:{plannedLoadT:0}},'save:a')");await plainAsset;assert.equal(h.run('asked.length'),0,'nothing planned: no second job');
 await h.run("embarkedSnapshot({design:{name:'b',plannedAir:[{n:12}],plannedGround:[{n:1}],airWings:[1],groundForces:[1]},stats:{plannedLoadT:50}},'save:b')");
 const a=h.plain(h.run('asked[0]'));assert.equal(a.kind,'fleet');assert.equal(a.job.statsOnly,true);for(const k of ['plannedAir','plannedGround','airWings','groundForces'])assert.deepEqual(a.job.design[k],[],k);assert.equal(h.run('given[1].plain'),true);
});
// 2026-12-30 (user「航空隊の編成や地上部隊は数を入れるのではなく部隊単位で入れる」; docs/battle-prep-2026-12-30.md): the squadron and vehicle numbers of a ship are no longer typed in on the preparation page, so the tests of those fields left with them. The player's own designs go into a wing in the 編成 menu (formations-2026-12-28), and a wing goes aboard whole (battle-prep-2026-12-30).
