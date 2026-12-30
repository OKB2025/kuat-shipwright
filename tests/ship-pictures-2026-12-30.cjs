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
 run(`var full=false,shots=0,delay=5,listedSaves=[],voy={saves:[]},ship=null,undoStack=[],dirty={},live={},trial={},now=1;const window=globalThis,meshStore={bounds:[0,0,0,1,1,1]},renderHealth={mode:'webgl'},esc=s=>String(s),exampleOf=k=>k==='alpha'?{key:'alpha'}:undefined,requestDraw=()=>{},previewInputBusy=()=>false,motionShown=()=>false,xfUnion=()=>null,
  eng={gen:3,geoGen:3,statsGen:3,adoptedGen:3},C={},titleState={panel:'examples'},titleVisible=()=>true,unpack=async s=>JSON.parse(s),view={fleetCache:new Map(),loadFleet(k,g){this.fleetCache.set(k,g);},pruneFleet(keep){for(const k of [...this.fleetCache.keys()])if(!keep.has(k))this.fleetCache.delete(k);}},
  document={hidden:false,querySelectorAll:()=>[]},sessionStorage={getItem:k=>tab.get(k)??null,setItem:(k,v)=>tab.set(k,v),removeItem:k=>tab.delete(k)},Store={local:'idb',db:null},LocalDB={get:async(s,id)=>listedSaves.find(r=>r.id===id)&&{id,data:JSON.stringify(designs[id])}},designs={};
  window.KSBoot={createBackgroundWorker:async()=>{const w={ended:false,terminate(){this.ended=true;},postMessage(m){posted.push(m.design.name);setTimeout(()=>this.ended||this.onmessage({data:{type:'fleet',id:m.id,geometry:{of:m.design.name}}}),delay);}};workers.push(w);return w;}};
  const indexedDB={open(){const q={};setTimeout(()=>{q.result={transaction:(_,mode)=>{const t={objectStore:()=>({getAll:()=>({result:[...store.values()]}),put(r){if(full)throw Object.assign(new Error('full'),{name:'QuotaExceededError'});store.set(r.id,JSON.parse(JSON.stringify(r)));return {};},delete(id){store.delete(id);return {};}})};setTimeout(()=>t.oncomplete?.());return t;}};q.onsuccess();});return q;}};`);
 run(cut('const shipPic = (key','const galState ='));run('designPicture=k=>{shots++;return "data:image/webp;base64,"+(k||"view");}');return {run,c,store};
}
const until=async f=>{for(let i=0;i<200&&!f();i++)await new Promise(r=>setTimeout(r,10));assert.ok(f());};
test('a save is taken from the view as it stands, once, and given up when the design is edited first',async()=>{
 const {run,store}=setup();run("ship={saveId:'a',_geoProxy:true};undoStack.push('one');designPics.ask('a',7);eng.geoGen=2;designPics.step()");assert.equal(run('shots'),0,'the shape is still being worked out');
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
 run('designPics.pump()');assert.equal(c.workers.length,0,'what is kept is read first');await run('designPics.load()');run('designPics.pump()');await until(()=>!run('designPics.busy'));assert.equal(c.workers.length,0,'heavy');
 run('designPics.pump()');assert.equal(run('designPics.busy'),true);run('designPics.pump()');await until(()=>store.has('a')&&!run('designPics.busy'));assert.equal(c.workers.length,1);assert.equal(c.workers[0].ended,true);assert.equal(run('view.fleetCache.size'),0,'its model does not stay');assert.equal(c.tab.size,0);
 run('designPics.pump()');await until(()=>store.has('b')&&!run('designPics.busy'));run('designPics.pump()');assert.equal(run('designPics.busy'),false,'nothing is left to do');assert.deepEqual([...c.posted],['A','B']);
 run("delay=60;store.clear();designPics.map.clear();designPics.tried.clear();listedSaves=listedSaves.slice(1,2);designPics.pump()");await until(()=>c.workers.length===3);run('titleState.panel=null;designPics.pump()');await until(()=>!run('designPics.busy'));assert.equal(c.workers[2].ended,true,'left: its Worker ends');assert.equal(store.size,0);
 run("titleState.panel='examples';designPics.pump()");await until(()=>store.has('a'));run('clearTimeout(designPics.timer);titleState.panel=null');await until(()=>!run('designPics.busy'));run('clearTimeout(designPics.timer)');
});
test('a page that was ended while a picture was being made does not try that design again',async()=>{
 const {run,c}=setup();c.tab.set('yard.picture',JSON.stringify({id:'a',at:5}));await run('designPics.load()');run("designs.a={name:'A'};listedSaves=[{id:'a',savedAt:5,here:true}];designPics.pump()");assert.equal(run('designPics.busy'),false);assert.equal(run("designPics.has('a')"),false);run('clearTimeout(designPics.timer)');
 const again=setup(c.store);await again.run('designPics.load()');assert.equal(again.run("designPics.fresh('a',5)"),true,'nor on a later visit, until it is saved again');
});
