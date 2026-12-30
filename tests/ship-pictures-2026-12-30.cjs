// 2026-12-30 (user「写真のない艦は何故？自作艦とかには作られない？」): every design in the lists has a picture, the shipped ones in their folders and the player's own taken by the game (docs/ship-pictures-2026-12-30.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),{listed,missing}=require(path.join(root,'scripts/ship-pictures.cjs'));
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
test('every design in the lists has its picture (a new one: node scripts/ship-pictures.cjs --missing)',()=>{
 assert.ok(listed().length>150);assert.deepEqual(missing(),[],'these have no data/examples/<key>/pic.webp');
 for(const k of listed()){const b=fs.readFileSync(path.join(root,'data/examples',k.split('#')[0],'pic.webp'));assert.equal(b.toString('latin1',0,4)+b.toString('latin1',8,12),'RIFFWEBP',k);
  const at=b.toString('latin1',12,16),size=at==='VP8 '?[b.readUInt16LE(26)&0x3fff,b.readUInt16LE(28)&0x3fff]:at==='VP8X'?[1+b.readUIntLE(24,3),1+b.readUIntLE(27,3)]:[1+(b.readUInt32LE(21)&0x3fff),1+(b.readUInt32LE(21)>>14&0x3fff)];assert.deepEqual(size,[320,160],k);}
});
// The part of the page that keeps the pictures, with a page and a store made of nothing.
function setup(store=new Map()){
 const c=vm.createContext({console:{...console,warn(){}},setTimeout:(f,ms)=>ms===400?0/* the pump is turned by hand */:setTimeout(f,ms),clearTimeout,Promise,store,shown:[],workers:[],tab:new Map(),posted:[],addEventListener(){}});const run=s=>vm.runInContext(s,c);
 run(`var full=false,shots=0,delay=5,listedSaves=[],voy={saves:[]},ship=null,undoStack=[],dirty={},live={},st={coded:true},S=null,performance={now:()=>clock},clock=0,trial={},now=1;const window=globalThis,meshStore={bounds:[0,0,0,1,1,1]},renderHealth={mode:'webgl'},esc=s=>String(s),exampleOf=k=>k==='alpha'?{key:'alpha'}:undefined,requestDraw=()=>{},previewInputBusy=()=>false,motionShown=()=>false,xfUnion=()=>null,
  eng={gen:3,geoGen:3,statsGen:3,adoptedGen:3},C={},filesOpen={on:true},$=q=>q==='#sheet'?{hidden:!filesOpen.on}:null,titleVisible=()=>true,unpack=async s=>JSON.parse(s),view={fleetCache:new Map(),loadFleet(k,g){this.fleetCache.set(k,g);},pruneFleet(keep){for(const k of [...this.fleetCache.keys()])if(!keep.has(k))this.fleetCache.delete(k);}},
  document={hidden:false,querySelectorAll:()=>[]},sessionStorage={getItem:k=>tab.get(k)??null,setItem:(k,v)=>tab.set(k,v),removeItem:k=>tab.delete(k)},Store={local:'idb',db:null},LocalDB={get:async(s,id)=>listedSaves.find(r=>r.id===id)&&{id,data:JSON.stringify(designs[id])}},designs={};
  window.KSBoot={createBackgroundWorker:async()=>{const w={ended:false,terminate(){this.ended=true;},postMessage(m){posted.push(m.design.name);setTimeout(()=>this.ended||this.onmessage({data:{type:'fleet',id:m.id,geometry:{of:m.design.name}}}),delay);}};workers.push(w);return w;}};
  const indexedDB={open(){const q={};setTimeout(()=>{q.result={transaction:(_,mode)=>{const t={objectStore:()=>({getAll:()=>({result:[...store.values()]}),put(r){if(full)throw Object.assign(new Error('full'),{name:'QuotaExceededError'});store.set(r.id,JSON.parse(JSON.stringify(r)));return {};},delete(id){store.delete(id);return {};}})};setTimeout(()=>t.oncomplete?.());return t;}};q.onsuccess();});return q;}};`);
 run(cut('const shipPic = (key','// Patrol: one ship flown'));run('designPicture=k=>{shots++;return "data:image/webp;base64,"+(k||"view");}');run('PIC.rest=0');return {run,c,store};
}
const until=async f=>{for(let i=0;i<200&&!f();i++)await new Promise(r=>setTimeout(r,10));assert.ok(f());};
test('a save is taken from the view as it stands, once, and given up when the design is edited first',async()=>{
 const {run,store}=setup();run("ship={saveId:'a',_geoProxy:true,parts:[{k:'hull'}]};undoStack.push('one');designPics.ask('a',7);eng.geoGen=2;designPics.step()");assert.equal(run('shots'),0,'the shape is still being worked out');
 run('eng.geoGen=3;designPics.step();designPics.step()');assert.equal(run('shots'),1);assert.equal(run('dirty.draw'),true,'the view is drawn again');await until(()=>store.has('a'));assert.deepEqual([store.get('a').at,run("designPics.fresh('a',7)"),run("designPics.fresh('a',8)")],[7,true,false]);
 run("designPics.ask('a',9);undoStack.push('two');designPics.step()");assert.equal(run('shots'),1);assert.equal(run('designPics.want'),null);
 assert.match(run("shipPic('save:a')"),/data-own-pic="a" src="data:image\/webp/);assert.match(run("shipPic('save:none')"),/data-own-pic="none" hidden/);assert.match(run("shipPic('alpha')"),/data\/examples\/alpha\/pic\.webp/);
 run("listedSaves=[{id:'c',example:'alpha'}]");assert.match(run("shipPic('save:c')"),/examples\/alpha\/pic/,'an untouched copy looks as the design it was made of');
});
test('a device with no room keeps the picture for the visit, and the save is written before its picture is asked for',async()=>{
 const {run,store}=setup();run('full=true');await run("designPics.put('a',1,'data:x')");assert.equal(run("designPics.has('a')"),true);assert.equal(store.size,0);
 const save=cut('async function saveCurrent()','let delConfirm');assert.ok(save.indexOf('await Store.save(')<save.indexOf('pics?.ask('));assert.doesNotMatch(save,/await (designPics|pics)/);
});
test('saves of before are made one at a time while the list is shown; a very heavy one is left alone',async()=>{
 const {run,store,c}=setup();run(`Object.assign(designs,{a:{name:'A',fits:[],parts:[]},b:{name:'B',fits:[],parts:[]},h:{name:'H',fits:Array(PIC.fits+1).fill(0),parts:[]}});listedSaves=[{id:'h',savedAt:9,here:true},{id:'a',savedAt:5,here:true},{id:'b',savedAt:4,here:true},{id:'p',savedAt:3,here:true,provisional:true},{id:'e',savedAt:2,here:true,example:'alpha'}]`);
 run('designPics.pump()');assert.equal(c.workers.length,0,'what is kept is read first');await run('designPics.load()');run('designPics.pump()');await until(()=>!run('!!designPics.job'));assert.equal(c.workers.length,0,'heavy');
 run('designPics.pump()');assert.equal(run('!!designPics.job'),true);run('designPics.pump()');await until(()=>store.has('a')&&!run('!!designPics.job'));assert.equal(c.workers.length,1);assert.equal(c.workers[0].ended,true);assert.equal(run('view.fleetCache.size'),0,'its model does not stay');assert.equal(c.tab.size,0);
 run('designPics.pump()');await until(()=>store.has('b')&&!run('!!designPics.job'));run('designPics.pump()');assert.equal(run('!!designPics.job'),false,'nothing is left to do');assert.deepEqual([...c.posted],['A','B']);
 run("delay=60;store.clear();designPics.map.clear();designPics.tried.clear();listedSaves=listedSaves.slice(1,2);designPics.pump()");await until(()=>c.workers.length===3);run('filesOpen.on=false;designPics.pump()');await until(()=>!run('!!designPics.job'));assert.equal(c.workers[2].ended,true,'left: its Worker ends');assert.equal(store.size,0);
 run("filesOpen.on=true;designPics.pump()");await until(()=>store.has('a'));run('clearTimeout(designPics.timer);filesOpen.on=false');await until(()=>!run('!!designPics.job'));run('clearTimeout(designPics.timer)');
});
test('a page that was ended while a picture was being made does not try that design again',async()=>{
 const {run,c}=setup();c.tab.set('yard.picture',JSON.stringify({id:'a',at:5}));await run('designPics.load()');run("designs.a={name:'A'};listedSaves=[{id:'a',savedAt:5,here:true}];designPics.pump()");assert.equal(run('!!designPics.job'),false);assert.equal(run("designPics.has('a')"),false);run('clearTimeout(designPics.timer)');
 const again=setup(c.store);await again.run('designPics.load()');assert.equal(again.run("designPics.fresh('a',5)"),true,'nor on a later visit, until it is saved again');
});
test('a picture that cannot be taken just now is tried again and not kept as none; one in the kinds\' colours stands until the list has made its own; a copy takes only the picture of the state it copies',async()=>{
 const {run,store}=setup();run("var answers=[null,null,'data:u'];designPicture=()=>{shots++;return answers.shift()};ship={saveId:'a',_geoProxy:true,parts:[{k:'hull'}]};designPics.ask('a',7);designPics.step()");assert.equal(run('shots'),1);assert.equal(run("designPics.map.has('a')"),false);
 run('designPics.step()');assert.equal(run('shots'),1,'not in every frame');run('clock+=PIC.again;designPics.step();clock+=PIC.again;designPics.step()');assert.equal(run('shots'),3);assert.equal(run("designPics.fresh('a',7)"),true);assert.equal(run('designPics.want'),null);
 run("answers=['data:v'];ship.parts.push({k:'wing'});designPics.ask('a',8);designPics.step()");assert.deepEqual([run("designPics.has('a')"),run("designPics.fresh('a',8)")],[true,false]);
 run("answers=['data:w'];ship.fits=Array(PIC.fits+1).fill(0);designPics.ask('a',9);designPics.step()");assert.equal(run("designPics.fresh('a',9)"),true,'the list never makes a very heavy one');
 run("designPics.copy('a',8,'c',10)");assert.equal(run("designPics.map.has('c')"),false);run("designPics.copy('a',9,'c',10)");assert.equal(run("designPics.fresh('c',10)"),true);
 run("answers=[null,null,'data:x'];Object.assign(designs,{l:{name:'L',fits:[],parts:[]}});listedSaves=[{id:'l',savedAt:5,here:true}]");await run('designPics.load()');run('designPics.pump()');await until(()=>store.has('l'));assert.equal(store.get('l').u,'data:x');await until(()=>!run('!!designPics.job'));run('clearTimeout(designPics.timer)');
});
test('the view stands as before once its picture is taken: its table of meshes, what each holds, its camera',()=>{
 const c=vm.createContext({console}),run=s=>vm.runInContext(s,c);
 run(`var xfUnion=b=>b[0]||[NaN],missing=0,lost=false,ok=true,lit=200,seen=null;const PIC={W:320,H:160,th:.74,ph:1.13,fx:.92,fy:.88},C={hullLights:()=>null},meshStore={districts:{}},ship={hull:{L:9}},bb=[-1,-1,-1,1,1,1],document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:new Uint8Array(320*160*4).fill(lit)})}),toDataURL:t=>'data:'+t})};
  const I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],meshes={hull:{count:9,bb},preview:{count:4,bb},ghostA:{count:5,bb},empty:{count:0}},cam={fov:.7,r:50,target:[1,2,3]},view={meshes,lines:{a:1},points:{},off:[1,1,1],cam,gl:{isContextLost:()=>lost},canvas:{width:800,height:600},districtSets:new Map([['',{get missing(){return missing}}]]),resize(){},matrices:()=>({VP:I,V:I}),draw(){seen=[this.meshes===meshes,...Object.values(this.meshes).map(m=>m.count)];return ok}};`);
 run(cut('function designPicture(key)','// Patrol: one ship flown'));const same=()=>assert.deepEqual([...run('[view.meshes===meshes,view.cam===cam,view.off[0],view.lines.a,...Object.values(meshes).map(m=>m.count)]')],[true,true,1,1,9,4,5,0]);
 assert.equal(run('designPicture()'),'data:image/webp');assert.deepEqual([...run('seen')],[true,9,0,0,0]);same();
 for(const [set,back,want] of [['missing=3','missing=0',null],['ok=false','ok=true',null],['lost=true','lost=false',null],['lit=0','lit=200','']]){run(set);assert.equal(run('designPicture()'),want,set);same();run(back);}
 assert.equal(run("designPicture('gone')"),null);
 run("var box;const union=xfUnion;xfUnion=b=>(box=b,union(b));view.fleetCache=new Map([['m',{meshes:{struct:{count:9,bb},trialTarget:{count:9,bb:[-40,-40,-40,40,40,40]}},center:[0,0,0]}]]);designPicture('m')");assert.equal(run('box.length'),1,'the target of the trial is no part of the ship');
});
test('a phone keeps its memory: a pause after each picture and after the preparation of other ships, and all of it ends the moment the list is left',async()=>{
 const {run,store,c}=setup();run("PIC.rest=500;Object.assign(designs,{a:{name:'A',fits:[],parts:[]},b:{name:'B',fits:[],parts:[]}});listedSaves=[{id:'a',savedAt:5,here:true},{id:'b',savedAt:4,here:true}];window.KSPreload={state:{phase:'preparing'},interrupt(){this.state.phase='waiting';this.cut=(this.cut||0)+1;}}");await run('designPics.load()');
 run('designPics.pump()');assert.equal(c.workers.length,0,'the Worker of the preparation has just ended');assert.equal(run('KSPreload.cut'),1);assert.equal(run('designPics.busy'),true,'nor does the preparation start again');run('clock=600');assert.equal(run('designPics.busy'),true,'not between the pause and the picture either');run('designPics.pump()');await until(()=>store.has('a')&&!run('designPics.job'));
 run('designPics.pump()');assert.equal(c.workers.length,1);run('clock=1200;delay=60;designPics.pump()');await until(()=>c.workers.length===2);run('designPics.stop()');assert.equal(c.workers[1].ended,true);assert.equal(run('designPics.due'),false);await until(()=>!run('designPics.job'));assert.equal(store.has('b'),false);run('clearTimeout(designPics.timer)');
 assert.deepEqual([...run("[[1e5,{surfaces:{}},90],[1e5,{surfaces:{}},600],[1e5,{fits:Array(40)},750],[1e5,{fits:Array(173)},4300],[210000,{},210],[210000,{surfaces:{}},20],[310000,{},9]].map(([n,d,l])=>designPics.heavy('x'.repeat(n),d,l))")],[false,true,false,true,true,false,true],'an armoured ship over 100 m takes a phone past what it has');
 assert.match(cut('function hideTitle(','\n}'),/designPics\.stop\(\)/);assert.match(cut('function closeSheet()','\n'),/designPics\.stop\(\)/);
});
