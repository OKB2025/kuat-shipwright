// 2026-12-30 Five faults found by reading all the code (docs/code-audit-fixes-2026-12-30.md): an edit of a structure's shape alone left the outer area as it was; an answer for the design before was taken into one put back
// unopened; a design saved again went on with its first fleet figures; a large STL could not be read; orders of a battle by turns were lost.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),plain=v=>JSON.parse(JSON.stringify(v)),app=read('js/app.js');
const section=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
const files=['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/room.js'].map(f=>new vm.Script(read(f),{filename:f}));
const load=()=>{const x=vm.createContext({console:{...console,warn(){}},structuredClone,performance,navigator:{language:'ja-JP'}});for(const s of files)s.runInContext(x);return x;};
const X=load(),C=vm.runInContext('Core',X);

test('1: the outer area follows an edit of the shape alone, whatever field of the shape it is',()=>{
 const make=(form,o={})=>{const s=C.newShip({L:200,W:80,H:40,assembly:true},'Shape');s.parts=[{id:1,k:'struct',form:'box',taper:0,c:[100,20,0],s:[200,80,40]},{id:2,k:'struct',form,taper:0,c:[100,60,0],s:[60,30,20],...o}];s.fits=[];s.hatches=[];s.nextId=3;return s;};
 const area=s=>C.surfacePatches(s).reduce((n,p)=>n+p.area,0);
 for(const [form,k,v] of [['trap','taper',.4],['trap','angles',[20,20,20,20]],['trap','offsetX',6],['trap','offsetZ',4],['chamfer','corner',.4],['chamfer','foreWidth',.5],['chamfer','aftWidth',.4],['loft','ridge',5],['loft','wallInset',.4],['outline','deckSlope',8],['arc','arcInner',.7],['arc','arcStart',40],['arc','arcSweep',120],['shell','shellCurve',.3],['shell','shellThick',6],['shell','shellFlip',true],['dish','shellThick',6]]){
  const s=make(form),was=area(s);s.parts[1][k]=v;const now=area(s),fresh=area(make(form,{[k]:v}));assert.notEqual(fresh,was,k+' changes the area');assert.equal(now,fresh,form+' '+k);}
 // a corner of 0 is not the usual one left unsaid
 const s=make('chamfer'),d=area(s);s.parts[1].corner=0;assert.equal(area(s),area(make('chamfer',{corner:0})));assert.notEqual(area(s),d);
});

test('1: and the mass of the armour with it',()=>{
 const make=t=>{const s=C.newShip({L:200,W:80,H:40,assembly:true},'Shape');s.parts=[{id:1,k:'struct',form:'trap',taper:t,c:[100,20,0],s:[200,80,40]}];s.fits=[];s.hatches=[];s.nextId=2;s.armor={...s.armor,hull:.5};return s;},plating=s=>C.computeStats(s).armorMass;
 const s=make(0),was=plating(s);assert.ok(was>0);s.parts[0].taper=.6;assert.equal(plating(s),plating(make(.6)));assert.ok(plating(s)<was);
});

test('2: an answer for the design before is not taken into one put back unopened',()=>{
 const x=vm.createContext({console,setTimeout:()=>1}),run=s=>vm.runInContext(s,x);
 run(`const posts=[],dirty={};let ship=null,S=null,prevS=null,dragSnap=null,n=0;const st={multi:{}},live={active:false},undoStack=[],redoStack=[],view=null,C={},YardEngineClient={post:m=>posts.push(m)},fleet={mode:'design'};
  const clearPreview=()=>{},resetSolidCutter=()=>{},hideInspect=()=>{},updateName=()=>{},renderPanel=()=>{},updateUndo=()=>{},autosave=()=>{},engineStatus=()=>{},syncHullEditor=()=>{},previewDraft=()=>{},requestDraw=()=>{},scheduleStats=()=>{},showBusyOverlay=()=>{},snap=()=>'',newSaveId=()=>'s'+(++n),toast=()=>{};
  const make=name=>({name,hull:{L:9,W:9,H:9},parts:[],fits:[],hatches:[],saveId:name});`);
 run(section('const eng = {','function enginePending()'));run(section('function setShip(s, opts)','function snap('));
 run("eng.ready=true;setShip(make('lesson'),{keepHistory:true});eng.sentGen=eng.gen;eng.waiting=true;const late=eng.gen;setShip(make('mine'),{keepHistory:true,deferPreparation:true});");
 assert.ok(run('late<eng.gen'),'the answer under way is of an older design');assert.ok(run('late<eng.designGen'));
 assert.equal(run('eng.statsGen===eng.gen&&eng.geoGen===eng.gen&&eng.adoptedGen===eng.gen'),true,'and nothing is waited for');
 run('sendEngineUpdate()');assert.equal(run('posts.length'),0);assert.ok(run('eng.adoptedGen<eng.designGen'),'its shapes are still to be worked out');
 run('prepareDeferredDraft()');assert.ok(run('eng.gen>=eng.designGen&&eng.sentGen<eng.gen'),'opened, it is asked for');
});

test('3: a design saved again sails as it is saved now, and the one on the board as it stands now',async()=>{
 const x=vm.createContext({console:{...console,warn(){}}}),run=s=>vm.runInContext(s,x);
 run(`const asked=[],view=null,rec=(id,t,v)=>({id,savedAt:t,kind:'ship',name:id,data:{v}});let ship=null,busy=0,said=[];
  const C={emptyDesignProfile:p=>({...p}),DESIGN_FACTIONS:{},serialize:s=>({v:s.v}),setHullRadial(){},isCraft:()=>false,designPlannedLoad:()=>null,cleanDoctrine:()=>null},R={designInfo:S=>({v:S.v}),withDoctrine:i=>i,CRAFT:{}},Rts={CRAFT:{}};
  const fleet={assets:new Map(),saves:[rec('a',1,'old')],figures:new Map()},voy={designs:new Map(),pending:new Map(),saves:[rec('a',1,'old')],setup:{},screen:'setup',open:true,poolGen:0};
  const draftDesignKey=d=>'draft-'+d.v,unpack=async d=>d,Store={list:async()=>voy.saves},VOY_COST_SIGNATURE=null,voyModelNow=()=>({}),voyProfileStale=()=>false,voyRefreshFleetPrices=()=>{},voyRenderSetup=()=>{},toast=t=>said.push(t),showBusyOverlay=()=>busy++,hideBusyOverlay=()=>busy--;
  const LocalExamples={kept:new Set(),sha:()=>'',check:async()=>{},said:async(k,e)=>e},YardEngineClient={request:async(t,p)=>{asked.push(p.design.v);return {design:p.design,stats:{name:'n',v:p.design.v},profile:{v:p.design.v}};}};
  const voyDesign=k=>voy.designs.get(k),voyShipDesign=sh=>voyDesign(sh.key)||voyDesign(sh.src)||null,voyObShips=ob=>ob.ships,obs=[null,null],voySideOb=(s,i)=>obs[i];`);
 run(section('function findSave(list,source)','// v13 LOAD opts.lite'));run(section('async function fleetAsset(source','// 2026-12-22 #170'));run(section('const voyPlainKey=','const voyModelNow='));run(section('// 2026-12-30 One of the player\'s own that was saved','// Fleet data is a fast catalogue'));
 run(section('async function voyEnsureDesigns(ob)','// People and materials a ship draws'));run(section('const voySaveKey =','function voyPlayerDesigns()'));
 run("obs[0]={ships:[{key:'save:a',src:'save:a'},{key:'x',src:'x',carried:[{key:'save:a-1',src:'save:a'}]}]};voy.designs.set('x',{key:'x',src:'example'});");
 await run('voyEnsureDesigns(obs[0])');await run("voyPrepare('save:a')");assert.deepEqual(plain(run('obs[0].ships.map(s=>s.key)')),['save:a-1','x']);
 run("obs[0].ships[0].key='save:a-1';voy.saves=[rec('a',2,'new')];");/* the workshop's own list is not read again */
 assert.equal(await run('voyNewestShips(voy.setup)'),true);assert.equal(run('obs[0].ships[0].key'),'save:a-2');assert.equal(run('obs[0].ships[1].carried[0].key'),'save:a-2');assert.equal(run('voyShipDesign(obs[0].ships[0]).p.v'),'new');assert.equal(run("voyDesign('save:a-1').p.v"),'old','a battle under way keeps the one it began with');
 assert.equal(run('voy.poolGen'),1);assert.equal(run('busy'),0);const n=run('asked.length');assert.equal(await run('voyNewestShips(voy.setup)'),true);assert.equal(run('asked.length'),n,'asked for once');
 // the board
 run("ship={v:'b1',saveId:'b'};");run("obs[0].ships=[{src:'current',key:'current'}]");await run("voyPrepare('current').then(d=>{obs[0].ships[0].key=d.key;})");assert.equal(run('voyShipDesign(obs[0].ships[0]).p.v'),'b1');
 run("ship.v='b2'");assert.equal(await run('voyNewestShips(voy.setup)'),true);assert.equal(run('voyShipDesign(obs[0].ships[0]).p.v'),'b2');
 run("ship={v:'other',saveId:'z'}");assert.equal(run('voyShipAgain(obs[0].ships[0])'),null,'another design on the board does not take its place');
 run('ship={v:\'b2\',saveId:\'b\'};let written=0;const w0=C.serialize;C.serialize=s=>{written++;return w0(s);};');run('for(let i=0;i<30;i++)voyShipAgain(obs[0].ships[0])');assert.equal(run('written'),1,'written out once for a whole fleet');
 // one that cannot be read
 run("obs[0].ships=[{src:'save:a',key:'save:a-2'}];voy.saves=[rec('a',3,'broken')];YardEngineClient.request=async()=>{throw new Error('no');};");assert.equal(await run('voyNewestShips(voy.setup)'),true);assert.equal(run('said.length'),1);assert.equal(run('obs[0].ships[0].key'),'save:a-2');
});

test('3: saved once more while it is made ready, the newest sails; the board changing meanwhile is no failure',async()=>{
 const x=vm.createContext({console:{...console,warn(){}}}),run=s=>vm.runInContext(s,x);
 run(`const asked=[],view=null,rec=(id,t,v)=>({id,savedAt:t,kind:'ship',name:id,data:{v}});let ship=null,busy=0,said=[];
  const C={emptyDesignProfile:p=>({...p}),DESIGN_FACTIONS:{},serialize:s=>({v:s.v}),setHullRadial(){},isCraft:()=>false,designPlannedLoad:()=>null,cleanDoctrine:()=>null},R={designInfo:S=>({v:S.v}),withDoctrine:i=>i,CRAFT:{}},Rts={CRAFT:{}};
  const fleet={assets:new Map(),saves:[rec('a',1,'old')],figures:new Map()},voy={designs:new Map(),pending:new Map(),saves:[rec('a',1,'old')],setup:{},screen:'setup',open:true,poolGen:0};
  const draftDesignKey=d=>'draft-'+d.v,unpack=async d=>d,Store={list:async()=>voy.saves},VOY_COST_SIGNATURE=null,voyModelNow=()=>({}),voyProfileStale=()=>false,voyRefreshFleetPrices=()=>{},voyRenderSetup=()=>{},toast=t=>said.push(t),showBusyOverlay=()=>busy++,hideBusyOverlay=()=>busy--;
  const LocalExamples={kept:new Set(),sha:()=>'',check:async()=>{},said:async(k,e)=>e},YardEngineClient={request:async(t,p)=>{asked.push(p.design.v);return {design:p.design,stats:{name:'n',v:p.design.v},profile:{v:p.design.v}};}};
  const voyDesign=k=>voy.designs.get(k),voyShipDesign=sh=>voyDesign(sh.key)||voyDesign(sh.src)||null,voyObShips=ob=>ob.ships,obs=[null,null],voySideOb=(s,i)=>obs[i];`);
 run(section('function findSave(list,source)','// v13 LOAD opts.lite'));run(section('async function fleetAsset(source','// 2026-12-22 #170'));run(section('const voyPlainKey=','const voyModelNow='));run(section('// 2026-12-30 One of the player\'s own that was saved','// Fleet data is a fast catalogue'));
 run(section('async function voyEnsureDesigns(ob)','// People and materials a ship draws'));run(section('const voySaveKey =','function voyPlayerDesigns()'));
 run("const gates=[];YardEngineClient.request=(t,p)=>new Promise(ok=>gates.push(()=>ok({design:p.design,stats:{name:'n',v:p.design.v},profile:{v:p.design.v}})));");
 const tick=async()=>{for(let k=0;k<40;k++)await null;},all=async()=>{await tick();while(run('gates.length')){run('gates.shift()()');await tick();}};
 run("fleet.saves=voy.saves=[rec('a',1,'v1')];obs[0]={ships:[{key:'save:a',src:'save:a'}]};");let p=run('voyEnsureDesigns(obs[0])');await all();await p;assert.equal(run('obs[0].ships[0].key'),'save:a-1');
 run("voy.saves=[rec('a',2,'v2')]");const e=run('voyEnsureDesigns(obs[0])');await tick();run("voy.saves=[rec('a',3,'v3')]");const s=run('voyNewestShips(voy.setup)');await all();await e;assert.equal(await s,true);assert.equal(run('obs[0].ships[0].key'),'save:a-3');assert.equal(run('said.length'),0);
 run("ship={v:'b1',saveId:'b'};obs[0]={ships:[{src:'current',key:'current'}]};");p=run("voyPrepare('current').then(d=>{obs[0].ships[0].key=d.key;})");await all();await p;
 run("ship.v='b2'");const q=run('voyNewestShips(voy.setup)');await tick();run("ship.v='b2+heat'");await all();assert.equal(await q,true);assert.equal(run('voyShipDesign(obs[0].ships[0]).p.v'),'b2');assert.equal(run('said.length'),0);
});

test('3: a second press on the start while the designs are read starts nothing',async()=>{
 const x=vm.createContext({}),run=s=>vm.runInContext(s,x);
 run("let go,asked=0,worlds=0;const voy={setup:{},open:true},voyCraftPricesBlocked=()=>false,voyScenarioOf=()=>({sides:[]}),voyNewestShips=()=>{asked++;return new Promise(ok=>{go=ok;});};"+section('async function voyStartBattle()',' // Refresh only the ships that will sail')+'worlds++;}');
 const a=run('voyStartBattle()'),b=run('voyStartBattle()');await b;assert.equal(run('asked'),1);run('go(true)');await a;assert.equal(run('worlds'),1);
 const c=run('voyStartBattle()');run('go(false)');await c;assert.equal(run('worlds'),1);const d=run('voyStartBattle()');run('go(true)');await d;assert.equal(run('worlds'),2,'and the next press is taken');
});

test('4: a shape of more points than a call takes arguments is read, and made smaller',()=>{
 const N=420,v=[],f=[];for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){const a=i/N*Math.PI,b=j/N*2*Math.PI;v.push([10*Math.sin(a)*Math.cos(b),10*Math.sin(a)*Math.sin(b),10*Math.cos(a)]);}
 for(let i=0;i<N;i++)for(let j=0;j<N;j++){const p=i*(N+1)+j;f.push([p,p+1,p+N+2],[p,p+N+2,p+N+1]);}assert.ok(v.length>170000);
 const r=C.meshImportPart({v,f});assert.equal(r.error,undefined);assert.ok(r.tris>100&&r.verts>50);for(const s of r.size)assert.ok(s>18&&s<=20.01);assert.match(r.issues.join(),/簡略化しました/);
 const x=vm.createContext({console:{error(){}},C:{meshImportPart(){throw new RangeError('x');}},st:{importRaw:{parsed:{}},importOpt:{}},importCache:null});vm.runInContext(section('function importResult()','function importCardHTML()'),x);assert.match(vm.runInContext('importResult()',x).error,/取り込めませんでした/,'one that fails says so, and stops nothing');
});

test('5: in a battle by turns the relief and what the adjutant proposes are orders, the same on both devices',()=>{
 const KEYS=['venator','munificent'],PREP=Object.fromEntries(KEYS.map(k=>[k,JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'prepared.json.gz')))).profile]));
 const device=seat=>{const x=load(),run=s=>vm.runInContext(s,x);x.PREP=PREP;x.seat_=seat;run(`var R=Rts,D=YardFleetData.designs,side=(n,k)=>({ctgs:[{name:n,tgs:[0,1,2].map(i=>({name:n+i,ships:[{design:k,name:k+i,troops:400}]}))}]});
   var w=R.createWorld({seed:11,region:'corellia',designs:Object.keys(PREP).map(k=>({key:k,name:k,p:PREP[k],info:D[k].info})),victory:{breakAt:.25,timeLimit:0},sides:[{faction:'republic',ai:false,start:2},{faction:'cis',ai:false,start:2}],fleets:[side('甲','venator'),side('乙','munificent')]});w.rand=RoomPlay.chance(77);
   var B=new RoomPlay.Battle(w,seat_,5);B.listen();var mine=()=>[...B.w.groups.values()].filter(g=>g.side===0);`);
  return {x,run,go(both){x.both_=both;run('B.run(both_)');for(let i=0;i<999&&!run('B.over');i++)run('B.step(1,8)');return plain(run('B.done()'));}};};
 const A=device(0),B=device(1);for(let n=0;n<30&&!(A.run('B.plan();var e=R.engaged(B.w,0,mine()[0].sys);e')&&B.run('B.plan();R.engaged(B.w,0,mine()[0].sys)'));n++)assert.equal(A.go([[],[]]).hash,B.go([[],[]]).hash);
 assert.equal(A.run('R.engaged(B.w,0,mine()[0].sys)'),true);
 A.run('B.plan();var id=mine()[0].id');assert.equal(A.run("R.orderRelief(B.w,id,'out')"),true);assert.equal(A.run('R.orderGroup(B.w,id,{autoConvoy:false})'),true);assert.equal(A.run("R.orderRelief(B.w,[...B.w.groups.values()].find(g=>g.side===1).id,'out')"),false,'the friend’s are his own');assert.deepEqual(plain(A.run('B.list')).map(e=>e[0]),['orderRelief','orderGroup']);
 B.run("B.plan();var was=R.advise,gid=mine()[1].id;R.advise=()=>({st:'even',moves:[{group:gid,do:'wait'},{group:mine()[2].id,do:'out'}]});");assert.equal(B.run('R.takeAdvice(B.w,0,mine()[0].sys)'),2);B.run('R.advise=was');const gid=B.run('gid');
 const both=[plain(A.run('B.list')),plain(B.run('B.list'))];assert.deepEqual(both[1].map(e=>[e[0],e[1][1]]),[['orderRelief','wait'],['orderRelief','out']]);
 for(const d of [A,B]){d.x.both_=both;d.run('B.run(both_);B.show(false)');d.x.g_=gid;assert.deepEqual(plain(d.run("(()=>{const a=B.w.groups.get(both_[0][0][1][0]),b=B.w.groups.get(g_);return [a.relief.st,a.noAutoConvoy,b.relief.st,b.role];})()")),['out',true,'wait','reserve']);d.run('B.show()');}
 assert.equal(A.go(both).hash,B.go(both).hash);
 A.run('B.run([[],[]])');assert.equal(A.run("R.orderRelief(B.w,id,'in')"),false,'nothing while the time runs');assert.equal(A.run('R.takeAdvice(B.w,0,mine()[0].sys)'),0);A.run('B.hush()');assert.equal(A.run('R.takeAdvice.length'),3);
});
