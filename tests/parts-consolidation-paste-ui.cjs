// Parts consolidation of 2026-12-05 (docs/parts-consolidation-2026-12-05.md): a clipboard copied before the consolidation stays in
// localStorage (yard.clipboard1) and is pasted with the editor's multiPaste. The save-format review of 2026-12-05 found the paste put the
// retired kinds (auxiliary reactor, feed equipment, scanning array, bridge pods) back into the design; it now converts them as a load does
// and gives the same notice.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');

function setup(clip){
 const context=vm.createContext({console,setTimeout:f=>f()});
 for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 const run=code=>vm.runInContext(code,context);
 context.clipSource=clip;
 run(`
 const C=Core;
 let ship=C.newShip({L:400,W:120,H:60},'Paste target');ship.parts=[{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[150,30,0],d:10}];ship.fits=[];ship.nextId=10;
 const st={pasteMode:'same',multi:{parts:new Set(),fits:new Set()}},messages=[];
 const clipRead=()=>JSON.parse(JSON.stringify(clipSource)),toast=message=>messages.push(message),mutate=(label,action)=>action(),designEntityEditable=()=>true,T=s=>String(s)/* 2026-12-08 the notice translates each name itself; Japanese passes through */;
 `);
 const extract=(start,end)=>{const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);run(app.slice(a,b));};
 extract('function consolidationNotice(', '\n');
 extract('function copyWingLinks(', 'function multiPaste(');
 extract('function multiPaste()', 'function multiMove(');
 return run;
}

test('an older clipboard pastes the merged parts, drops the retired ones with their links, and says what it converted',()=>{
 const clip={v:1,from:{L:400,H:60,W:120},
  parts:[{id:1,k:'aux',c:[260,30,0],d:6,label:'補助反応炉'},{id:2,k:'pump',c:[100,30,0],d:3},{id:3,k:'scanner',c:[300,30,0],d:4},{id:4,k:'targetComputer',c:[80,30,0],d:1}],
  fits:[{id:5,k:'podAir',p:[200,60,0],n:[0,1,0],a:1}],netLinks:[{kind:'power',from:'p1',to:'p3',cap:1e20},{kind:'power',from:'p1',to:'p4',cap:1e20}]};
 const run=setup(clip);run('multiPaste()');
 const kinds=JSON.parse(run('JSON.stringify(ship.parts.map(p=>p.k))'));
 assert.deepEqual(kinds,['gen','fuel','gen','fuel','firecontrol'],'the auxiliary reactor, the feed equipment and the targeting computer come in as the merged parts; the array does not');
 assert.equal(run('ship.fits.length'),0,'the pod does not come in');
 const aux=JSON.parse(run('JSON.stringify(ship.parts[2])'));assert.equal(aux.hullClipped,true);assert.equal(aux.label,undefined,'the retired default name goes');
 /* 2026-12-08 #90 (user「カプセル型」「体積を保つ」): the feed box becomes a capsule tank of the same 27 m³ (here a sphere); was room [3,3,3] */const tank=JSON.parse(run('JSON.stringify(ship.parts[3])'));assert.equal(tank.room,undefined);assert.equal(tank.capsule,true);assert.ok(Math.abs(Math.PI/6*tank.d**3-27)<1e-6*27,'the same 27 m³: d '+tank.d);
 const messages=JSON.parse(run('JSON.stringify(messages)'));assert.equal(messages.length,2);assert.match(messages[0],/貼り付けました：区画・構造物 3・装備 0/);
 assert.match(messages[1],/部品の整理（2026-12-05）に合わせて置き換えました/);assert.match(messages[1],/補助反応炉→反応炉 1/);assert.match(messages[1],/艦橋ポッド（廃止） 1/);assert.match(messages[1],/円筒・箱型のハイパーマター貯蔵庫→同じ容積のカプセル型（[^）]*） 1/)/* 2026-12-08 #90 */;
});

test('a current clipboard pastes as before, with no notice',()=>{
 const run=setup({v:1,from:{L:400,H:60,W:120},parts:[{id:1,k:'gen',c:[260,30,0],d:6}],fits:[]});run('multiPaste()');
 assert.deepEqual(JSON.parse(run('JSON.stringify(ship.parts.map(p=>p.k))')),['gen','fuel','gen']);assert.equal(run('messages.length'),1);
});

test('a clipboard of retired parts alone pastes nothing and says why',()=>{
 const run=setup({v:1,from:{L:400,H:60,W:120},parts:[{id:1,k:'scanner',c:[300,30,0],d:4}],fits:[{id:2,k:'podBridge',p:[200,60,0],n:[0,1,0],a:1}]});run('multiPaste()');
 assert.equal(run('ship.parts.length'),2);assert.equal(run('ship.fits.length'),0);const messages=JSON.parse(run('JSON.stringify(messages)'));assert.equal(messages.length,1);assert.match(messages[0],/指向性通信・走査アレイ（廃止） 1/);
});
// extra review 2026-12-06: a box reactor in an older clipboard is pasted as the capsule it loads as (Core.migrateReactorRooms), with the notice,
// so a later undo or redo (which reloads) does not change it again.
test('an older clipboard box reactor pastes as the capsule and says so',()=>{
 const run=setup({v:1,from:{L:400,H:60,W:120},parts:[{id:1,k:'gen',c:[100,30,0],d:30,room:[60,30,30],corner:0}],fits:[]});run('multiPaste()');
 const g=JSON.parse(run('JSON.stringify(ship.parts[2])'));assert.equal(g.k,'gen');assert.equal(g.room,undefined);assert.equal(g.length,60);assert.equal(g.d,30);
 const again=JSON.parse(run('JSON.stringify(C.deserialize(JSON.parse(JSON.stringify(C.serialize(ship)))).parts.find(p=>p.id==='+g.id+'))'));assert.equal(again.length,60);assert.equal(again.d,30);
 const messages=JSON.parse(run('JSON.stringify(messages)'));assert.equal(messages.length,2);assert.match(messages[1],/箱型の反応炉→箱に内接するカプセル型/);
});

// 2026-12-10 the withdrawn empty-zone box (user「空き区画の箱はいらない」): an older clipboard pastes without it and says so; a zone box of
// another kind comes in as it is (regression review: the paste went past the load's own drop).
test('an older clipboard drops the empty-zone box and keeps the other zone boxes',()=>{
 const clip={v:1,from:{L:400,H:60,W:120},parts:[{id:1,k:'zoneEmpty',c:[100,30,0],d:10,room:[10,10,10]},{id:2,k:'zoneCrew',c:[250,30,0],d:10,room:[10,10,10]}],fits:[],netLinks:[]};
 const run=setup(clip);run('multiPaste()');
 assert.deepEqual(JSON.parse(run('JSON.stringify(ship.parts.map(p=>p.k))')),['gen','fuel']);/* 2026-12-16 #135 expectation changed (user: zone kinds are only empty, hangar and storage, plus command and control systems; crew quarters are given out over the decks): the crew-zone box is retired too, so it leaves with the empty-zone box; it was ['gen','fuel','zoneCrew'] */
 const messages=JSON.parse(run('JSON.stringify(messages)'));assert.ok(messages.some(m=>/乗員区画の箱→削除（乗員は甲板の空きへ自動で割り当てます） 1/.test(m)),messages.join(' | '))/* #135: and says so */;assert.ok(messages.some(m=>/空き区画（箱）→削除（区画割の空き区画と同じで働きがないため） 1/.test(m)),messages.join(' | '));
});
