const {test}=require('node:test'),assert=require('node:assert/strict'),{createPreloader}=require('../js/asset-cache.js');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function setup(keys){const events=new Map(),workers=[],states=[],scope={document:{hidden:false,addEventListener(){},removeEventListener(){}},addEventListener(k,f){events.set(k,f);},removeEventListener(k){events.delete(k);}},createWorker=async()=>{const w={jobs:[],terminated:false,postMessage(j){this.jobs.push(j);},terminate(){this.terminated=true;},reply(message={}){this.onmessage({data:{type:'fleet',id:this.jobs.at(-1).id,cacheSaved:true,...message}});}};workers.push(w);return w;};return {events,workers,states,scope,pre:createPreloader({keys,scope,createWorker,idleMs:1,onProgress:s=>states.push(s)})};}
test('startup prepares both complete model variants and persists before advancing, one worker at a time',async()=>{
 const s=setup(['imperial','imperial','cr90']);try{await wait(300);assert.equal(s.workers.length,1);const w=s.workers[0];assert.equal(w.jobs[0].key,'imperial');assert.equal(w.jobs[0].prepareOnly,true);assert.equal(w.jobs[0].silent,true);assert.equal(w.jobs[0].trial,false);w.reply();assert.equal(w.jobs[1].trial,true);assert.equal(s.pre.state.ready,0);w.reply();assert.equal(s.pre.state.ready,1);assert.equal(w.terminated,true);await wait(300);assert.equal(s.workers[1].jobs[0].key,'cr90');s.workers[1].reply();s.workers[1].reply();assert.equal(s.pre.state.phase,'complete');assert.equal(s.pre.state.ready,2);}finally{s.pre.stop();}
});
test('foreground work interrupts preparation without dropping that example or accepting a late result',async()=>{
 const s=setup(['executor']);try{await wait(300);const w=s.workers[0];s.events.get('ks-engine-foreground')();assert.equal(w.terminated,true);w.reply();assert.equal(s.pre.state.ready,0);await wait(300);assert.equal(s.workers[1].jobs[0].key,'executor');assert.equal(s.workers[1].jobs[0].trial,false);}finally{s.pre.stop();}
});
test('unavailable persistent storage stops work; one failed example does not stop later examples',async()=>{
 const a=setup(['imperial','cr90']);try{await wait(300);a.workers[0].reply({cacheSaved:false});await wait(300);assert.equal(a.workers.length,1);assert.equal(a.pre.state.phase,'unavailable');}finally{a.pre.stop();}
 const b=setup(['bad','cr90']);try{await wait(300);b.workers[0].reply({type:'error'});await wait(300);assert.equal(b.pre.state.failed,1);assert.equal(b.workers[1].jobs[0].key,'cr90');}finally{b.pre.stop();}
});
// 2026-12-22 #183 (user「設計が残ってるなら何故裏の準備をスマホでも続ける必要があるのか」「作例は計算済み状態で入れ込んで」): the start no longer downloads every bundled
// design nor prepares them; each file holds what was worked out of it and is fetched when used (it tested the download of all of them: preloadAssets, removed).
test('the start neither downloads all the bundled designs nor prepares them: only the saved designs are',()=>{
 const fs=require('node:fs'),path=require('node:path'),app=fs.readFileSync(path.join(process.env.KS_TEST_ROOT||path.join(__dirname,'..'),'js/app.js'),'utf8'),body=app.slice(app.indexOf('engineStart.then('),app.indexOf('// ---------- title screen ----------'));
 assert.equal(require('../js/asset-cache.js').preloadAssets,undefined);assert.match(body,/createPreloader\(\{keys:savedItems,/);assert.doesNotMatch(body,/EXAMPLES|blueprints/);
});
// User decision 2026-11-21: saved designs are prepared in the background like the examples ({key, load} items send the design itself).
test('a saved design item sends its design for both variants; a design that cannot be read is skipped',async()=>{
 let loads=0;const design={name:'Saved',parts:[],fits:[]};
 const s=setup([{key:'save:a-1',load:async()=>{loads++;return design;}},{key:'save:b-2',load:async()=>null},'cr90']);
 try{await wait(300);const w=s.workers[0];await wait(10);assert.equal(w.jobs[0].key,undefined);assert.deepEqual(w.jobs[0].design,design);assert.equal(w.jobs[0].prepareOnly,true);assert.equal(w.jobs[0].trial,false);
  w.reply();await wait(10);assert.equal(w.jobs[1].trial,true);assert.deepEqual(w.jobs[1].design,design);assert.equal(loads,1,'read once for both variants');w.reply();assert.equal(s.pre.state.ready,1);
  await wait(300);assert.equal(s.pre.state.failed,1,'an unreadable save is skipped');await wait(300);const last=s.workers.at(-1);assert.equal(last.jobs[0].key,'cr90');}finally{s.pre.stop();}
});
test('a saved design whose result could not be kept is skipped and the examples behind it are still prepared (regression review 2026-11-21)',async()=>{
 const design={name:'Saved',parts:[],fits:[]},s=setup([{key:'save:a-1',load:async()=>design},'cr90']);
 try{await wait(300);await wait(10);s.workers[0].reply({cacheSaved:false});assert.equal(s.pre.state.failed,1);assert.notEqual(s.pre.state.phase,'unavailable');await wait(300);const w=s.workers[1];assert.equal(w.jobs[0].key,'cr90');w.reply();w.reply();assert.equal(s.pre.state.ready,1);assert.equal(s.pre.state.phase,'complete');
  const t=setup([{key:'save:b-2',load:async()=>design},'cr90']);try{await wait(310);t.workers[0].reply({src:'unavailable'});assert.equal(t.pre.state.phase,'unavailable');}finally{t.pre.stop();}}finally{s.pre.stop();}
});
// 2026-12-22 (user「あとタイトル画面から動かなくなったので確認」): on a device whose Worker takes longer to start than the idle wait, one touch while it started let a second
// start run beside the first; each made the other stale, and Workers were started one after another without end (20 in 40 s in a browser, nothing prepared).
function slow(keys,bootMs,idleMs){const events=new Map(),workers=[],states=[];let booting=0,most=0;const scope={document:{hidden:false,addEventListener(){},removeEventListener(){}},addEventListener(k,f){events.set(k,f);},removeEventListener(){}},
 createWorker=async()=>{most=Math.max(most,++booting);const w={jobs:[],terminated:false,postMessage(j){this.jobs.push(j);},terminate(){this.terminated=true;}};workers.push(w);await wait(bootMs);booting--;return w;};
 return {events,workers,states,scope,most:()=>most,pre:createPreloader({keys,scope,createWorker,idleMs,onProgress:s=>states.push(s.phase)})};}
test('a touch while the Worker starts does not start another: the one that comes up is used once the quiet time is over',async()=>{
 const s=slow(['imperial','cr90'],700,100);try{await wait(300);assert.equal(s.workers.length,1,'starting');s.events.get('pointerdown')();await wait(1100);
  assert.equal(s.workers.length,1,'the same Worker');assert.equal(s.most(),1);assert.equal(s.workers[0].terminated,false);assert.equal(s.workers[0].jobs[0].key,'imperial','and it is at work');assert.equal(s.pre.state.phase,'preparing');
 }finally{s.pre.stop();}
});
test('touches that go on past the start: still one start at a time, and work begins when they end',async()=>{
 const s=slow(['imperial'],200,300);try{await wait(300);for(let i=0;i<8;i++){s.events.get('pointerdown')();await wait(100);}assert.equal(s.workers.length,1);assert.equal(s.workers[0].jobs.length,0,'nothing is asked during the quiet time');await wait(600);
  assert.equal(s.workers.length,1);assert.equal(s.workers[0].jobs.length,1);assert.equal(s.most(),1);}finally{s.pre.stop();}
});
test('hidden while the Worker starts: that Worker is let go, and a fresh one is started when the page is seen again',async()=>{
 const s=slow(['imperial'],300,1);try{await wait(300);s.scope.document.hidden=true;await wait(700);assert.equal(s.workers.length,1);assert.equal(s.workers[0].terminated,true);assert.equal(s.workers[0].jobs.length,0);
  s.scope.document.hidden=false;await wait(900);assert.equal(s.workers.length,2);assert.equal(s.workers[1].jobs[0].key,'imperial');assert.equal(s.most(),1);}finally{s.pre.stop();}
});
test('stopped while the Worker starts: it is terminated and nothing is reported after that',async()=>{
 const s=slow(['imperial'],300,1);await wait(300);s.pre.stop();const n=s.states.length;await wait(500);assert.equal(s.workers[0].terminated,true);assert.equal(s.states.length,n);assert.equal(s.states.at(-1),'stopped');
});
test('a touch after everything is prepared, or after preparation was given up, does not put it back to waiting',async()=>{
 const s=setup(['imperial']);try{await wait(300);s.workers[0].reply();s.workers[0].reply();assert.equal(s.pre.state.phase,'complete');s.events.get('pointerdown')();await wait(300);assert.equal(s.pre.state.phase,'complete');assert.equal(s.workers.length,1);}finally{s.pre.stop();}
 const t=setup(['imperial']);try{await wait(300);t.workers[0].reply({src:'unavailable'});t.events.get('pointerdown')();await wait(300);assert.equal(t.pre.state.phase,'unavailable');}finally{t.pre.stop();}
});
test('a Worker that cannot be started twice in a row ends the preparation instead of being tried once for each design; one failure does not',async()=>{
 const events=new Map(),scope={document:{hidden:false,addEventListener(){},removeEventListener(){}},addEventListener(k,f){events.set(k,f);},removeEventListener(){}};let tries=0;
 const pre=createPreloader({keys:['a','b','c'],scope,idleMs:1,createWorker:async()=>{tries++;throw Error('source snapshot unavailable');}});try{await wait(1200);assert.equal(tries,2);assert.equal(pre.state.phase,'unavailable');assert.equal(pre.state.failed,0);}finally{pre.stop();}
 const s=slow(['imperial'],1,1),start=s.workers;let first=true;const again=createPreloader({keys:['a'],scope,idleMs:1,createWorker:async()=>{if(first){first=false;throw Error('out of memory');}const w={postMessage(){},terminate(){this.terminated=true;}};start.push(w);return w;}});try{await wait(1200);assert.equal(again.state.phase,'preparing');assert.equal(first,false);}finally{again.stop();s.pre.stop();}
});
