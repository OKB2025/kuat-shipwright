// 2026-12-31 (user「艦隊戦メニューで惑星を選んだ瞬間落ちる事が多い」, docs/planet-pick-memory-2026-12-31.md) What a phone reads ahead when the preparations of a fleet battle open: one thing at a time, by Workers that are ended after it, and with the same answers.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),engine=read('js/engine.js'),app=read('js/app.js');
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return s.slice(i,j);},tick=(ms=0)=>new Promise(y=>setTimeout(y,ms)),plain=o=>JSON.parse(JSON.stringify(o));
// the page's side of the engine; answer(m, worker): what a Worker says to a message
const client=(answer,phone=true,refuse=()=>false)=>{
 const made=[],boot=()=>{if(refuse(made.length))return Promise.reject(new Error('worker timeout'));const w={n:made.length,sent:[],ended:false,terminate(){w.ended=true;},postMessage(m){assert.equal(w.ended,false,'nothing is asked of a Worker that is gone');w.sent.push(m);Promise.resolve(answer(m,w)).then(a=>{if(a&&!w.ended)w.onmessage({data:{id:m.id,...a}});});}};made.push(w);return Promise.resolve(w);};
 const cx=vm.createContext({console:{...console,warn(){}},setTimeout,clearTimeout,Worker:class{},Blob,URL,YardWire:{decoder:()=>({decode(){}})},YardEngine:{},KSBoot:{createBackgroundWorker:boot}});
 vm.runInContext(engine.slice(engine.indexOf('const YardEngineClient = (() => {'))+';this.Y=YardEngineClient;',cx);cx.Y.heavy(p=>phone?{rest:0}:null);return {Y:cx.Y,made,start:async()=>{await cx.Y.start(null,{workerReady:boot()});}};
};
test('a phone reads the figures of one ship at a time, by a new Worker after every four, and none is left after it',async()=>{
 let now=0,most=0;const q=client(async m=>{if(m.type!=='figures')return null;most=Math.max(most,++now);await tick(3);now--;return {type:'figures',profile:{key:m.key}};});await q.start();
 const keys=[...'abcdefghi'],r=await Promise.all(keys.map(key=>q.Y.request('figures',{key})));assert.deepEqual(plain(r.map(x=>x.profile.key)),keys);assert.equal(most,1);
 assert.deepEqual(q.made.slice(1).map(w=>w.sent.filter(m=>m.type==='figures').length),[4,4,1]);await tick(600);assert.ok(q.made.slice(1).every(w=>w.ended));assert.equal(q.made[0].ended,false,'the Worker of the design screen stays');
 assert.equal((await q.Y.request('figures',{key:'z'})).profile.key,'z','the next question starts another');
});
test('a figure that cannot be read holds nothing up',async()=>{
 const q=client(m=>m.type==='figures'?m.key==='bad'?{type:'error',message:'no file'}:{type:'figures',profile:{key:m.key}}:null);await q.start();const r=await Promise.allSettled(['a','bad','b'].map(key=>q.Y.request('figures',{key})));assert.deepEqual(r.map(x=>x.status),['fulfilled','rejected','fulfilled']);
});
test('a computer asks for all the figures at once, of one Worker that stays',async()=>{
 let now=0,most=0;const q=client(async m=>{most=Math.max(most,++now);await tick(2);now--;return {type:'figures',profile:{key:m.key}};},false);await q.start();await Promise.all([...'abcdef'].map(key=>q.Y.request('figures',{key})));assert.equal(most,6);await tick(500);assert.equal(q.made.length,2);assert.equal(q.made[1].ended,false);
});
test('a bundled ship on a phone: from the device where it is kept, else by a Worker of its own that is ended, one ship after another',async()=>{
 let now=0,most=0;const q=client(async(m,w)=>{if(m.type!=='fleet')return null;if(m.keptOnly)return m.key==='kept'?{type:'fleet',src:'kept'}:{type:'fleet',src:'none'};most=Math.max(most,++now);await tick(4);now--;return m.key==='broken'?{type:'error',message:'no such ship',code:'example-missing'}:{type:'fleet',src:'built',by:w.n};});await q.start();
 const ask=key=>q.Y.request('fleet',{key,lite:true}),r=await Promise.allSettled(['kept','a','broken','b'].map(ask));assert.deepEqual(r.map(x=>x.value?.src||x.reason?.code),['kept','built','example-missing','built']);assert.equal(most,1);
 const own=q.made.filter(w=>w.sent.some(m=>m.slim)),looks=q.made.slice(1).filter(w=>!own.includes(w));assert.equal(own.length,3);assert.ok(own.every(w=>w.ended&&w.sent.length===1));assert.ok(looks.every(w=>w.sent.every(m=>m.keptOnly)),'what the device has is looked for by the Worker that reads');assert.equal(q.made[0].sent.length,0,'the Worker that stays makes none');
 const n=q.made.length;for(const p of [{picture:true},{trial:true},{ground:true},{prepareOnly:true}])q.Y.request('fleet',{key:'a',...p}).catch(()=>{});await tick(20);assert.equal(q.made.length,n);assert.equal(q.made[0].sent.length,4,'these are answered as before');
});
test('a landing craft made ahead of a landing goes the same way; one that is waited for does not',async()=>{
 const q=client(m=>m.type!=='fleet'?null:m.keptOnly?{type:'fleet',src:'none'}:{type:'fleet',src:'built'});await q.start();const ahead=()=>{const a={};a.needed=new Promise(y=>{a.go=y;});return a;};await q.Y.request('fleet',{key:'a',picture:true,ahead:ahead()});assert.equal(q.made[0].sent.length,0);assert.ok(q.made.some(w=>w.ended&&w.sent[0]?.slim&&w.sent[0].picture));await q.Y.request('fleet',{key:'a',picture:true});assert.equal(q.made[0].sent.length,1);
 // behind a ship that takes long: it waits; when the landing begins it is asked for at once; when the battle is left it is not made
 let ship;const s=client(m=>m.type!=='fleet'?null:m.keptOnly?{type:'fleet',src:'none'}:m.key==='ship'?new Promise(y=>{ship=()=>y({type:'fleet',src:'built'});}):{type:'fleet',src:'built'});await s.start();const big=s.Y.request('fleet',{key:'ship',lite:true}),on=ahead(),off=ahead();await tick(20);
 let got=0;const p=['b','c'].map(key=>s.Y.request('fleet',{key,picture:true,ahead:on}).then(()=>got++));await tick(40);assert.equal(got,0);on.begun=true;on.go();await Promise.all(p);assert.equal(got,2);assert.deepEqual(s.made[0].sent.map(m=>m.key).sort(),['b','c']);
 const gone=s.Y.request('fleet',{key:'d',picture:true,ahead:off});gone.catch(()=>{});await tick(10);off.left=true;off.go();await assert.rejects(gone);assert.ok(s.made.every(w=>w.sent.every(m=>m.key!=='d')));ship();assert.equal((await big).src,'built');
 const pc=client(m=>m.type==='fleet'?{type:'fleet',src:'built'}:null,false);await pc.start();await pc.Y.request('fleet',{key:'a',picture:true,ahead:ahead()});assert.equal(pc.made.length,1);assert.equal(pc.made[0].sent[0].ahead,undefined);
});
test('where no other Worker starts, the one that stays makes the ship, and the next is not held up',async()=>{
 const q=client(m=>m.type!=='fleet'?null:m.keptOnly?{type:'fleet',src:'none'}:{type:'fleet',src:'built'},true,n=>n>0);await q.start();const r=await Promise.all(['a','b'].map(key=>q.Y.request('fleet',{key,lite:true})));assert.deepEqual(r.map(x=>x.src),['built','built']);assert.equal(q.made.length,1);
});
const own=()=>{const src=read('tests/fleet-own-design-2026-12-30.cjs'),kit=cut(src,'const root=','let kept=null;');return new Function('require','process','__dirname','fs','path','vm','assert',kit+';return {client,device,answer,design};')(require,process,__dirname,fs,path,vm,assert);};
test('a design whose figures were read from the device first: its model is still made by others, not by the Worker that stays',async()=>{
 const {client:real,device,answer,design}=own(),d=design(),copy=()=>structuredClone(d),store=device(),first=real(store);await first.start();await first.Y.request('fleet',{design:copy(),statsOnly:true});
 const q=real(store);await q.start();const s=await q.Y.request('fleet',{design:copy(),statsOnly:true});assert.equal(s.src,'disk');assert.equal(q.made.length,1);
 const r=await q.Y.request('fleet',{design:copy()});assert.equal(r.src,'made');assert.ok(q.made.length>1&&q.made.slice(1).every(w=>w.ended));assert.ok(q.made[0].sent.every(m=>m.keptOnly));
 const one=real(device(),{pace:()=>null});await one.start();const whole=await one.Y.request('fleet',{design:copy()});assert.deepEqual(answer(r),answer(whole));assert.deepEqual([s.stats,s.profile].map(x=>JSON.stringify(x)),[whole.stats,whole.profile].map(x=>JSON.stringify(x)));
 const again=await q.Y.request('fleet',{design:copy()});assert.notEqual(again.src,'made');assert.equal(again.geoCached,true);
});
test('what such a Worker makes is what the one that stays makes',async()=>{
 const {client:real,device,answer}=own();
 const one=real(device(),{pace:()=>null});await one.start();const whole=await one.Y.request('fleet',{key:'gozanti',lite:true});assert.equal(one.made.length,1);
 const q=real(device(),{pace:()=>({rest:0})});await q.start();const r=await q.Y.request('fleet',{key:'gozanti',lite:true});const by=q.made.filter(w=>w.sent.some(m=>m.slim));assert.equal(by.length,1);assert.equal(by[0].ended,true);assert.equal(q.made[0].sent.length,0);assert.deepEqual(answer(r),answer(whole));
});
test('the numbers that JSON has no word for are put back in place, as the reviver did',()=>{
 const {revive,parse}=new Function(cut(engine,'const PREPARED_NUMBERS=','function preparedReplacer(')+';return {revive:preparedReviver,parse:preparedParse};')();
 for(const o of [{a:{$num:'Infinity'},b:[1,{$num:'NaN'},[{$num:'-Infinity'},{c:{$num:'Infinity'}}]],c:{$num:'x'},d:{$num:'NaN',e:1},n:null,s:'"$num"'},{a:[null,{b:{$num:'NaN'}}],z:-0},{$num:'Infinity'},{plain:[1,2,{x:3}]}]){const t=JSON.stringify({o});assert.deepEqual(parse(t),JSON.parse(t,revive));}
 assert.doesNotMatch(cut(engine,'async function loadPreparedFigures(','\n}'),/JSON\.parse\([^;]*preparedReviver/);
});
test('on a phone no 3D model is made ahead of a battle',async()=>{
 const code=cut(app,'const voyPre = {','async function voyPrewarmRun('),run=phone=>{let n=0;const f=new Function('heavyPage','voyPrewarmRun',code+';return {voyPre,voyPrewarm};')(()=>phone,()=>{n++;});f.voyPrewarm('setup',[{k:'venator'}]);return [n,f.voyPre.list.length];};assert.deepEqual(run(true),[0,0]);assert.deepEqual(run(false),[1,1]);
});
test('on a phone a design of the player\'s own waits for the bundled figures and is asked for its figures alone',async()=>{
 const code=cut(app,'async function voyFiguresRead()','let voyBoardKept=null;'),said=[];let done;const asked=new Map([['venator',new Promise(y=>{done=y;}).then(()=>said.push('read'))]]),assets=new Map(),rec={id:'m',savedAt:7,data:'D'};
 const f=new Function('voyFiguresAsked','newestSave','fleet','fleetAsset','YardEngineClient','unpack',code+';return voySaveFigures;')(asked,s=>s==='save:m'?rec:null,{assets},async s=>'asset '+s,{request:async(t,p)=>{said.push([t,p].map(x=>JSON.stringify(x)).join());return {design:{name:'自作'},stats:{S:1},profile:{len:9}};}},async d=>({data:d}));
 const p=f('save:m');await tick(100);assert.deepEqual(said,[]);done();assert.deepEqual(await p,{key:'save:m-7',design:{name:'自作'},stats:{S:1},p:{len:9}});assert.deepEqual(said,['read','"fleet",{"design":{"data":"D"},"statsOnly":true}']);assert.equal(assets.size,0);
 assert.equal(await f('save:gone'),'asset save:gone');assets.set('save:m-7',{stats:{}});assert.equal(await f('save:m'),'asset save:m');
 assert.match(cut(app,'async function voyPrepare(','const voyShort ='),/heavyPage\(\)&&source\.startsWith\('save:'\)\?voySaveFigures:fleetAsset/);
});
