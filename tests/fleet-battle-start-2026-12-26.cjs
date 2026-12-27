// 2026-12-26 (user「直して」, on「作例の艦を使う艦隊戦が始まらない不具合」): a battle with a bundled example stopped at「艦艇の性能を更新できません」. Since #178 (part kinds
// added later) a model that names no kinds reads as made before them, and the model voyPrepare writes for a row it has just refreshed named none, so the
// fresh row was refused as stale every time. The earlier test (tests/fleet-profile-refresh.cjs) stands in for Core and has no signatures, so it could not see it.
// Here the page's own functions run on the real Core, the real rows of data/fleet.js and the figures the worker sends (prepared.json.gz).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js');
const section=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
const need=['venator','dreadnaught_vwing','munificent'];/* the ships of the fleet battle's tutorial; 2026-12-27 the Republic's own, red-banded Dreadnought (user「共和国のドレッドノートも赤線を入れて」) */
function page(){
 const cx=vm.createContext({console:{log(){},warn(){},error:console.error},setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},structuredClone,performance,URL,Blob,TextDecoder,TextEncoder,crypto:globalThis.crypto});
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
 cx.reply=key=>{const f=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${key}/prepared.json.gz`))).toString('utf8'));return JSON.stringify({stats:f.displayStats,p:f.profile});};
 vm.runInContext(`const C=Core,R=Rts,asked=[],messages=[],titles=[],opened=[];
 const voy={designs:new Map(),pending:new Map(),setup:{own:'republic',foe:'cis'},screen:'title',ops:{},sel:{}},fleet={assets:new Map()},view=null;
 const fleetAsset=async key=>{asked.push(key);const {stats,p}=JSON.parse(reply(key));return {key,design:{faction:'republic'},stats,p};};
 const showBusyOverlay=()=>{},hideBusyOverlay=()=>{},voyRenderSetup=()=>{},toast=s=>messages.push(s),showTitle=s=>titles.push(s),hideTitle=()=>{},voyNewSetup=()=>voy.setup;
 const voyOnHit=()=>{},voyOpen=s=>opened.push(s),voyShow=()=>{},voyNote=()=>{},vtutGo=()=>{},vtutTick=()=>{},vtutHiStart=()=>{},vtutRender=()=>{},voyCan3D=()=>false,voyWarm=()=>{},vtut={};`,cx);
 vm.runInContext(section('function voyExampleDesigns(','function voyProfileStale('),cx);
 vm.runInContext(section('function voyProfileStale(','// Fleet data is a fast catalogue'),cx);
 vm.runInContext(section('function voyProfilesStale(','const voyShort ='),cx);
 vm.runInContext(section('async function voyTutStart(','function vtutStop('),cx);
 vm.runInContext('voyEnsureExamples();',cx);
 return x=>vm.runInContext(x,cx);
}
test('an example refreshed for a battle is current: the same rule that asked for the refresh accepts it',async()=>{
 const run=page();
 for(const k of need)assert.equal(run(`voyProfileStale(voyDesign('${k}'))`),true,k+' is a catalogue row until it is refreshed');
 assert.equal(await run(`voyRequireProfiles(${JSON.stringify(need)})`),true);
 for(const k of need){assert.equal(run(`voyProfileStale(voyDesign('${k}'))`),false,k);assert.equal(run(`voyCostStale(voyDesign('${k}'))`),false,k+': its price is current too');}
 assert.equal(run('messages.length'),0);
 assert.equal(await run(`voyRequireProfiles(${JSON.stringify(need)})`),true);assert.equal(run('asked.length'),3,'each ship is asked for once');
});
test('a row refreshed under another cost table is still refused',async()=>{
 const run=page();await run("voyRequireProfiles(['munificent'])");
 assert.equal(run("voyCostStale({...voyDesign('munificent'),model:{...voyDesign('munificent').model,costSignature:'other'}})"),true);
});
test('the fleet battle tutorial begins: its world is made and the map opens',async()=>{
 const run=page();await run('voyTutStart()');
 assert.deepEqual(JSON.parse(run('JSON.stringify({messages,titles,opened})')),{messages:[],titles:[],opened:['ops']});
 assert.equal(run('voy.w.units.size'),5);assert.equal(run('vtut.on'),true);
});
