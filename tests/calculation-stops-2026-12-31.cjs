// 2026-12-31 (user「ベラトールは開けたが計算が終わらない」, docs/calculation-stops-2026-12-31.md) The page says how long a calculation has gone on, and when it has stopped: failed (after a change of Worker too), ended with its Worker, or without a sign for long;
// it can then be begun anew. On a phone a design that has ended three Workers is not worked out on the page itself.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),engine=read('js/engine.js'),core=read('js/core.js');
const tick=()=>new Promise(r=>setTimeout(r,0)),between=(s,a,b)=>{const i=s.indexOf(a);assert.ok(i>=0,a);const j=s.indexOf(b,i);assert.ok(j>i,b);return s.slice(i,j);};
class FakeWorker{constructor(n){this.n=n;this.sent=[];}postMessage(m){this.sent.push(m);}terminate(){this.terminated=true;}}
async function client(){
 const made=[],first=new FakeWorker(0),KSBoot={createBackgroundWorker(){const w=new FakeWorker(made.length+1);made.push(w);return Promise.resolve(w);}},cx=vm.createContext({Core:{},Gfx:{},console:{log(){},warn(){},error(){}},setTimeout,clearTimeout,structuredClone,Worker:FakeWorker,Blob,URL,KSBoot});
 vm.runInContext(engine,cx);const c=vm.runInContext('YardEngineClient',cx);await c.start(['src'],{workerReady:Promise.resolve(first)});const settle=async()=>{for(let i=0;i<4;i++)await tick();};return {c,made,first,settle,crash:w=>w.onerror({message:'out of memory',preventDefault(){}})};
}
test('a third crash: where the page says that it could not bear the work itself, a fresh Worker stands ready and nothing is sent again',async()=>{
 const {c,made,first,settle,crash}=await client(),how=[];let lost=0;c.on('restart',h=>how.push(h));c.on('lost',()=>{lost++;return true;});
 crash(first);await settle();crash(made[0]);await settle();assert.deepEqual(how,['ended','ended']);assert.equal(lost,0);
 crash(made[1]);await settle();assert.equal(lost,1);assert.equal(c.mode,'worker');assert.equal(made.length,3);assert.equal(how.length,2,'the page is not asked for the design again');
 crash(made[2]);await settle();assert.equal(how.length,3,'and the count begins anew');assert.equal(c.mode,'worker');
});
test('a third crash elsewhere: the inline engine takes over, as before',async()=>{
 const {c,made,first,settle,crash}=await client();c.on('lost',()=>false);crash(first);await settle();crash(made[0]);await settle();crash(made[1]);await settle();assert.equal(c.mode,'inline');
});
test('begun anew at the player\'s word: another Worker, and the page sends its design',async()=>{
 const {c,made,first,settle}=await client(),how=[];c.on('restart',h=>how.push(h));assert.equal(c.again(),true);await settle();assert.ok(first.terminated);assert.equal(made.length,1);assert.deepEqual(how,['asked']);
 const before=c.heard;await new Promise(r=>setTimeout(r,5));made[0].onmessage({data:{type:'beat',gen:1}});assert.ok(c.heard>before,'any answer is a sign');
});
test('the Worker gives a sign during long work, at most every two seconds, and only to a page that takes its answers in pieces',async()=>{
 const code=between(engine,'const SIGN_MS','async function inSteps'),run=wire=>{const posts=[];let t=1e4;const f=new Function('posts','now','view','inlineHost','post','stateGen',code+'return sign;')(posts,()=>t,{wire},false,m=>posts.push(m),7);for(let i=0;i<100;i++){f();t+=100;}return posts;};
 const p=run(true);assert.equal(p.length,5);assert.deepEqual(p[0],{type:'beat',gen:7});assert.equal(run(false).length,0);
});
function page({heavy=true}={}){
 const el={hidden:true,html:'',cls:new Set(),time:{textContent:''},btn:null,classList:{toggle(k,on){on?el.cls.add(k):el.cls.delete(k);}},set textContent(v){el.html=v;},get textContent(){return el.html.replace(/<[^>]*>/g,'')+el.time.textContent;},set innerHTML(v){el.html=v;el.time={textContent:''};el.btn=/data-engine-again/.test(v)?{}:null;},get innerHTML(){return el.html;},querySelector(s){return s==='.engine-time'?el.time:s==='[data-engine-again]'?el.btn:null;}};
 const cx=vm.createContext({el,console:{error(){},warn(){}},heavy,clock:{t:1e6}});
 vm.runInContext(`const Date={now:()=>clock.t},said=[],posts=[],eng={gen:1,sentGen:1,geoGen:1,adoptedGen:1,statsGen:0,designGen:1,ready:true,what:new Set(),error:null},fleet={mode:'design'},trial={on:false,busy:false},document={hidden:false},st={tab:'x'},designUI={};
  let ship={name:'Bellator',saveId:'b',fits:[]},dragSnap=null,S=null,pageStageNow=null,kicks=0,again=0,limits=0;const setInterval=()=>1,clearInterval=()=>{},esc=String,toast=m=>said.push(m),$=s=>s==='#engineStatus'?el:null,heavyPage=()=>heavy,kickEngine=()=>{kicks++;},hideBusyOverlay=()=>{},refreshZoneList=()=>{},renderPanel=()=>{},loadOpening=()=>false,
  limitBroken=()=>{limits++;},paceLoad=()=>1500,careSet=()=>{},careNames=()=>[],YardEngineClient={heard:clock.t,busy:false,mode:'worker',on(k,f){this['on_'+k]=f;},again(){again++;return true;}};`,cx);
 vm.runInContext(between(app,'function engineStatus()','function uploadStored()')+between(app,'function onEngineError(','// Panels that show derived values')+between(app,"  YardEngineClient.on('lost'",'  kickEngine(); engineStatus();\n}'),cx);
 return {el,run:s=>vm.runInContext(s,cx),pass:ms=>vm.runInContext(`clock.t+=${ms};engineStatus()`,cx)};
}
test('how long it has gone on is said from ten seconds on, in minutes from a minute on',()=>{
 const p=page();p.run('engineStatus()');assert.equal(p.el.hidden,false);assert.equal(p.el.textContent,'性能を計算中…');p.pass(4000);assert.equal(p.el.textContent,'性能を計算中…');p.run('YardEngineClient.heard=clock.t');p.pass(38000);assert.equal(p.el.textContent,'性能を計算中…42秒');
 p.run('YardEngineClient.heard=clock.t');p.pass(83000);assert.equal(p.el.textContent,'性能を計算中…2分 5秒');p.run('eng.statsGen=1;engineStatus()');assert.equal(p.el.hidden,true);
});
test('no sign for a minute and a half: said, with a way to begin anew; a sign takes it back; time in another tab or in a trial does not count',()=>{
 const p=page();p.run('engineStatus()');p.pass(91000);assert.match(p.el.textContent,/計算から返事がありません。もう一度計算する/);assert.ok(p.el.cls.has('stopped'));
 p.run('YardEngineClient.heard=clock.t;engineStatus()');assert.match(p.el.textContent,/^性能を計算中…/);assert.ok(!p.el.cls.has('stopped'));
 for(const at of ['document.hidden','trial.on','YardEngineClient.busy']){p.run(at+'=true');p.pass(200000);assert.ok(!p.el.cls.has('stopped'),at);p.run(at+'=false');p.pass(1000);assert.ok(!p.el.cls.has('stopped'),at+' over');}
 p.pass(95000);p.el.btn.onclick();assert.equal(p.run('again'),1);assert.equal(p.run('eng.gen'),2);assert.equal(p.run('eng.reset'),true);assert.ok(!p.el.cls.has('stopped'));
});
test('a failure after a change of Worker (goOn) is a failure of the calculation: said, and it stays on the screen',()=>{
 const p=page();p.run("onEngineError({job:'goOn',gen:1,message:'Out of memory'})");assert.equal(p.run('eng.error'),'Out of memory');assert.equal(p.run('eng.statsGen'),1);assert.match(p.run('said.join()'),/計算できませんでした：Out of memory/);assert.equal(p.el.hidden,false);assert.match(p.el.textContent,/計算が止まりました。もう一度計算する/);
 const q=page();q.run("eng.gen=2;eng.sentGen=2;onEngineError({job:'goOn',gen:1,message:'x'})");assert.equal(q.run('eng.error'),null,'of an edit that is past: nothing');
});
test('the Worker ended in the middle: the player is told that it begins anew, and the device\'s limit learns from it; after the third time a phone stops',()=>{
 const p=page();p.run("YardEngineClient.on_restart('ended')");assert.match(p.run('said.join()'),/はじめからやり直しています/);assert.equal(p.run('limits'),1);assert.equal(p.run('eng.sentGen'),0);assert.equal(p.run('kicks'),1);
 assert.equal(p.run('YardEngineClient.on_lost()'),true);assert.match(p.el.textContent,/計算が止まりました。/);assert.equal(page({heavy:false}).run('YardEngineClient.on_lost()'),false,'elsewhere the page takes it on');
});
test('the bodies asked for a point are those of the whole list whose box holds it, in the list\'s order',()=>{
 const f=new Function('NO_BOXES',between(core,'function boxFinder(','const BOX_FINDERS')+'return boxFinder;')([]);let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647;
 for(const pad of [0,.01]){const rows=Array.from({length:300},(_,i)=>{const c=[r()*900,r()*200,r()*400],h=[r()*(i%9?20:300),r()*30,r()*40];return {i,b:[...c.map((v,k)=>v-h[k]),...c.map((v,k)=>v+h[k])]};}),find=f(rows,pad),holds=(q,b)=>[0,1,2].every(k=>q[k]>=b[k]-pad&&q[k]<=b[k+3]+pad);
  for(let n=0;n<4000;n++){const at=rows[n%300].b,q=n%4?[r()*1000-50,r()*260-30,r()*460-30]:[at[n%2?0:3],at[1]+r()*(at[4]-at[1]),at[5]];/* on a face as well */assert.deepEqual(find(q).filter(e=>holds(q,e.b)).map(e=>e.i),rows.filter(e=>holds(q,e.b)).map(e=>e.i));}}
 assert.equal(f([{b:[0,0,0,1,1,1]}])([5,5,5]).length,1,'a short list is given whole');
});
