// 2026-12-28 (user「パーツ1つ設置したり設定弄る度に3〜5秒くらい固まるのはなぜ？」「先に置いて計算はバックグランドで動かすようにして」「前の計算を終えてから次にではなく直接今の状態を計算するようにして」「一つ動かして戻るを押したら計算がキャンセルされて元に戻るように
// して」, docs/editor-freeze-2026-12-28.md): what keeps the design screen from stopping at every edit again. The figures themselves must not change by any of it: each is compared with the plain way.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test'),{performance}=require('node:perf_hooks');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const line=start=>{const l=app.split('\n').find(l=>l.startsWith(start));assert.ok(l,start);return l;};
function load(own=false){
 const cx=vm.createContext({console,performance,setTimeout,clearTimeout,structuredClone,...require('./helpers/example-reader.cjs')(root)});
 for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
 vm.runInContext('const C=Core;'+line('function engineShipState('),cx);
 const {C,E,W,state}=vm.runInContext('({C:Core,E:YardEngine,W:YardWire,state:engineShipState})',cx),messages=[],waiting=[];
 if(!own)E.listenWorker({postMessage(msg){if(msg.type==='ready')return;const m=structuredClone(msg);messages.push(m);for(const w of waiting.slice())if(w.ok(m)){waiting.splice(waiting.indexOf(w),1);w.done(m);}},set onmessage(f){this.f=f;},get onmessage(){return this.f;}});
 return {C,E,W,state,messages,cx,scope:null,until:ok=>new Promise((resolve,reject)=>{const seen=messages.find(ok);if(seen)return resolve(seen);const t=setTimeout(()=>reject(Error('no answer')),240000);waiting.push({ok:m=>m.type==='error'||ok(m),done:m=>{clearTimeout(t);m.type==='error'?reject(Error(m.message+m.stack)):resolve(m);}});})};
}
// the engine's receiver, kept by a scope of our own
function engine(){const f=load(true),scope={postMessage:null};const got=f.messages,waits=[];scope.postMessage=msg=>{if(msg.type==='ready')return;const m=structuredClone(msg);got.push(m);for(const w of waits.slice())if(m.type==='error'||w.ok(m)){waits.splice(waits.indexOf(w),1);clearTimeout(w.t);m.type==='error'?w.reject(Error(m.message+m.stack)):w.resolve(m);}};f.E.listenWorker(scope);
 f.send=data=>scope.onmessage({data:structuredClone(data)});f.until=ok=>new Promise((resolve,reject)=>{const w={ok,resolve,reject,t:setTimeout(()=>reject(Error('no answer')),240000)};waits.push(w);});return f;}
const plain=v=>JSON.stringify(v,(k,x)=>k[0]==='_'?undefined:ArrayBuffer.isView(x)?Array.from(x):x instanceof Map||Object.prototype.toString.call(x)==='[object Map]'?[...x]:x);
const figures=S=>{const {structuralRecord,...rest}=S;return plain(rest);};
const VIEW={coded:false,deferSurfaces:true,structureFirst:true,plates:false};
const KEY='cr90';
const pushGun=(C,ship)=>{const f=ship.fits.find(f=>C.FITS[f.k]?.cat==='w'&&!C.isTrenchBatteryGroup?.(f)),g=JSON.parse(C.publicJSON(f));g.id=ship.nextId++;delete g.tw;delete g.vt;delete g.placement;g.p=[g.p[0]-ship.hull.L*.01,g.p[1],g.p[2]];ship.fits.push(g);return g;};
const widen=(C,ship)=>{const p=ship.parts.filter(p=>C.isShapePart(p)&&!C.isHullStructure(p)&&Array.isArray(p.s)).at(-1);p.s=[p.s[0]*1.07,p.s[1],p.s[2]];return p;};
const again=(f,text)=>f.C.deserialize(vm.runInContext('(t=>({...JSON.parse(t),format:"starship-yard",v:3}))',f.cx)(text));
const example=async f=>f.C.deserialize(vm.runInContext('('+require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'data/examples',KEY,'design.json.gz')))+')',f.cx));

test('an answer is put together again whole, and the next one carries only what is new',()=>{
 const {W}=load(),enc=W.encoder(),dec=W.decoder(),big=n=>Float32Array.from({length:n},(_,i)=>i*1.5),mesh={pos:big(9000),nor:big(9000),idx:Uint32Array.from({length:3000},(_,i)=>i)},shared={list:Array.from({length:600},(_,i)=>({i,v:i/7}))};
 const send=body=>{const c=enc.encode(body);return structuredClone(Object.assign(c.body,{type:'stats',$wire:c.wire}));};
 const first=()=>({gen:1,geos:{hull:mesh,struct:{pos:big(500),nor:null,idx:null}},caches:{a:shared,b:{same:shared},ref:{$r:'parts',id:7},text:'x'.repeat(5000)},n:NaN,u:undefined});
 const a=send(first()),bytesA=a.$wire.bytes,A=dec.decode(a);assert.deepEqual(Array.from(A.geos.hull.pos),Array.from(mesh.pos));assert.equal(A.caches.a,A.caches.b.same,'a piece named twice is one object');assert.equal(A.caches.text.length,5000);assert.ok(Number.isNaN(A.n));
 W.relink(A.$marks,(list,id)=>list+id);assert.equal(A.caches.ref,'parts7');
 const two=first();two.gen=2;two.geos.struct={pos:big(777),nor:null,idx:null};const b=send(two),bytesB=b.$wire.bytes,B=dec.decode(b);
 for(const k of ['pos','nor','idx'])assert.equal(B.geos.hull[k],A.geos.hull[k],'the same mesh has the same arrays: the screen need not upload it again');assert.equal(B.geos.struct.pos.length,777);assert.ok(bytesA>70000&&bytesB<bytesA*.1,`${bytesB} of ${bytesA} bytes`);
});

test('the figures in steps, a pass dropped half way and the heat converters settled in one pass are the figures of the plain way',async()=>{
 const f=load(),{C}=f,make=async()=>{const s=await example(f);C.remount(s,{keepFitPose:true});C.syncCompartments(s);return s;};
 const plainShip=await make();pushGun(C,plainShip);C.syncCompartments(plainShip);const want=C.settleDeckHeat(plainShip,5);
 const ship=await make();C.computeStats(ship);pushGun(C,ship);
 for(const stopAt of [1,7,40,160]){const w=C.steppedWork(C.statsWork(ship,{settleHeat:true}));let n=0;while(n++<stopAt&&!w.next().done);w.stop();assert.equal(ship._lockedCache,undefined,'a pass that is dropped lets go of what it held');}
 const w=C.steppedWork(C.statsWork(ship,{settleHeat:true}));let step,n=0,longest=0;for(;;){const t=performance.now();step=w.next();longest=Math.max(longest,performance.now()-t);if(step.done)break;n++;}
 assert.ok(n>60,`the pass can be left at ${n} places`);assert.equal(ship.deckHeatM3||0,plainShip.deckHeatM3||0);assert.equal(figures(step.value),figures(want));assert.equal(C.deckHeatSettle(ship,step.value),null,'nothing is left for a second pass');
});

test('after a structure is changed the decks are those of a design read anew',async()=>{
 const f=load(),{C}=f,ship=await example(f);C.remount(ship,{keepFitPose:true});C.settleDeckHeat(ship);widen(C,ship);const kept=C.computeStats(ship);
 const anew=again(f,C.publicJSON(ship));if(ship.deckHeatM3)anew.deckHeatM3=ship.deckHeatM3;const fresh=C.computeStats(anew);assert.equal(plain(kept.deckPlan),plain(fresh.deckPlan));assert.equal(kept.mass,fresh.mass);assert.equal(plain(kept.info),plain(fresh.info));
});

test('an edit in the middle of a calculation: the old one is dropped, the present state is worked out at once and rightly',async()=>{
 const f=engine(),{C,state}=f,ship=await example(f);let gen=0;const send=(what,extra={})=>f.send({type:'update',designId:'d',gen:++gen,reset:gen===1,state:state(ship),what,view:VIEW,...extra});
 send(['all']);const opened=await f.until(m=>m.type==='stats'&&m.gen===1);if(opened.deckHeatM3)ship.deckHeatM3=opened.deckHeatM3;
 pushGun(C,ship);send(['fits']);await f.until(m=>m.type==='surfaceGeometry'&&m.gen===2);await new Promise(r=>setTimeout(r,500));
 ship.fits.pop();const t=performance.now();widen(C,ship);send(['all']);await new Promise(r=>setTimeout(r,0));const last=await f.until(m=>m.type==='stats');
 assert.equal(last.gen,3,'no figures of the design before');assert.ok(!f.messages.some(m=>m.type==='stats'&&m.gen===2));assert.ok(f.E.abandoned.some(a=>a.gen===2),'the calculation of the gun was left');
 const cold=again(f,state(ship));C.remount(cold,{keepFitPose:true});C.syncCompartments(cold);const S=C.settleDeckHeat(cold,5);assert.equal(last.stats.mass,S.mass);assert.equal(last.stats.cost,S.cost);assert.equal(last.stats.crew,S.crew);assert.equal(plain(last.stats.warnings.map(w=>w.text)),plain(S.warnings.map(w=>w.text)));
});

test('one gun more sends a small part of the design, and its figures come in one answer',async()=>{
 const f=engine(),{C,state,W}=f,ship=await example(f),dec=W.decoder();let gen=0;const bytes=[];const answer=async(what,reset)=>{const from=f.messages.length;f.send({type:'update',designId:'d',gen:++gen,reset,state:state(ship),what,view:{...VIEW,wire:true}});await f.until(m=>m.type==='stats'&&m.gen===gen);let n=0,stats=null;for(const m of f.messages.slice(from)){const d=dec.decode(m);n+=d.$bytes||0;if(d.type==='stats')stats=d;}bytes.push(n);return stats;};
 const open=await answer(['all'],true);if(open.deckHeatM3)ship.deckHeatM3=open.deckHeatM3;pushGun(C,ship);const got=await answer(['fits'],false);
 assert.equal(C.deckHeatSettle({...ship,deckHeatM3:got.deckHeatM3||undefined},got.stats),null,'the converters are settled: no second calculation');
 assert.ok(bytes[1]<bytes[0]*.35,`${bytes[1]} bytes after ${bytes[0]}`);
});

test('元に戻す shows the kept results and asks the engine for no figures; the oldest results go first',()=>{
 const cx=vm.createContext({heavyPage:()=>false/* 2026-12-30 not a phone */}),run=c=>vm.runInContext(c,cx),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
 run(`let ship={_client:true,_geoProxy:{surfaces:[]},parts:[{id:1,k:'a',_clip:{n:1}}],fits:[],hatches:[]},S={mass:1},prevS=null,view=null,editorPartsRevision=0,uploads=[],shown=[],finished=0,editorMountCache=1;const editorBounds={},editorCraft={},live={active:false},eng={gen:4,geoGen:4,adoptedGen:4,statsGen:4,error:null,profile:{p:1},interior:{i:1}},meshStore={geos:{hull:{m:1}},ranges:{r:1}};
 const C={placementDraftStatus:()=>({pending:[]}),isHullStructure:()=>false},currentEditorGeometryContext=()=>'c',hydrateEditorHull=()=>true,clearPreview=()=>{},applyGeometry=m=>{uploads.push(m);for(const k in m.geos)meshStore.geos[k]=m.geos[k];},onEngineStats=m=>{shown.push(m);S=m.stats;eng.statsGen=m.gen;},finishEngineAdoption=()=>finished++,requestDraw=()=>{};`);
 run(cut('const KEPT_BYTES','let dragResults'));
 run(`const before=resultsNow(),clip=ship.parts[0]._clip,part=ship.parts[0];keepResults('A',before);
 ship.parts=[{id:1,k:'a',_clip:{n:2}}];S={mass:2};meshStore.geos={hull:{m:2},fits:{m:3}};eng.gen=6;const ok=showKept(keptResults.get('A'));`);
 assert.equal(run('ok'),true);assert.equal(run('ship.parts[0]===part&&part._clip===clip'),true,'the very item its caches speak of');assert.equal(run('S.mass'),1);assert.equal(run('meshStore.geos.fits'),undefined);assert.deepEqual(JSON.parse(run('JSON.stringify([eng.geoGen,eng.adoptedGen,eng.statsGen,eng.settledGen,finished])')),[6,6,6,6,1]);
 assert.equal(run('eng.statsGen=5,resultsNow().S'),null,'figures that are still coming are not kept as those of the design');assert.equal(run('eng.geoGen=5,resultsNow()'),null);
 assert.match(app,/if \(eng\.settledGen === eng\.gen\) Object\.assign\(msg, \{stats: false,/);
 run(`eng.geoGen=6;for(let i=0;i<30;i++)keepResults('s'+i,{bytes:10e6});`);assert.ok(run('keptResults.size')<=10);assert.equal(run("keptResults.has('s29')"),true);assert.equal(run("keptResults.has('A')"),false);
});

test('after 元に戻す the Worker meshes the earlier design with its own overlaps, and sends the decks a partition stands on',async()=>{
 const f=engine(),{C,state,W}=f,ship=await example(f),dec=W.decoder();let gen=0;const ask=async(what,extra={},last='stats')=>{const from=f.messages.length;f.send({type:'update',designId:'d',gen:++gen,reset:gen===1,state:state(ship),what,view:{...VIEW,wire:true},...extra});await f.until(m=>m.type===last&&m.gen===gen);await new Promise(r=>setTimeout(r,50));const out={};for(const m of f.messages.slice(from)){const d=dec.decode(m);out[d.type]=d;}return out;};
 const mesh=g=>Object.fromEntries(Object.entries(g).filter(([k,v])=>v&&!/hull/i.test(k)).map(([k,v])=>[k,plain([v.pos,v.col])]));
 const first=await ask(['all']);const rooms=ship.parts.filter(p=>Array.isArray(p.room)&&!C.isShapePart(p)),a=rooms.find(p=>p.k==='gen')||rooms[0],b=rooms.find(p=>p.k!==a.k),was=b.c;
 b.c=a.c.slice();const over=await ask(['parts']);assert.ok(Object.values(over.stats.stats.info).some(i=>i.overlap>0),'the edit makes an overlap');
 b.c=was;const back=await ask(['all'],{stats:false,kept:true,info:first.stats.stats.info},'surfaceGeometry');assert.equal(back.stats,undefined,'no figures');
 const plainWay=await ask(['view']);/* the figures of this design, worked out again */const now=mesh(back.geometry.geos),want=mesh({...back.geometry.geos,...plainWay.geometry.geos,...plainWay.stats.geos});for(const k in now)assert.equal(now[k],want[k],k);assert.ok(back.geometry.geos.hull,'the hull is sent again: another one was on the screen');
 ship.zoning='decks';ship.zones={...(ship.zones||{}),root:{axis:1,at:9.3,a:{},b:{}}};const cut=await ask(['all']);const at=cut.geometry.patch.deckCuts;assert.equal(at?.length,1);assert.ok(Math.abs(at[0]-9.3)<=2+1e-9&&at[0]!==9.3,'on the nearest deck: '+at);
});

test('a hull whose profile was edited in place is ready again after 元に戻す, and what the Worker sent stays as it was',()=>{
 const i=app.indexOf('const ownHullViews='),cx=vm.createContext({C:{isHullStructure:()=>true}});vm.runInContext(line('function editorPublicKey(')+app.slice(i,app.indexOf('function copyEditorHullCache(',i)),cx);
 const ok=vm.runInContext(`const sent={hull:{W:10},_hullData:{cuts:[]},_cache:{geo:{}}},p={hullProfile:{W:10},hullData:{cuts:[]},_hullShip:sent},first=hydrateEditorHull(p),view=p._hullShip;p.hullProfile.W=12;[first,view!==sent,sent.hull.W,view.hull.W,hydrateEditorHull(p),p._hullShip===view]`,cx);assert.deepEqual([...ok],[true,true,10,12,true,true]);
 assert.match(app,/p\._hullShip = \{\.\.\.p\._hullShip, hull: p\.hullProfile, _hullData: p\.hullData\}/);
});
