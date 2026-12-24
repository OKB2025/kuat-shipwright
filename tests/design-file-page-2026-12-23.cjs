// 2026-12-23 #198: the page's side of design files: what a file can write into the page, the wait while one is written, and one opened from the title.
// The functions are the page's own (js/app.js); the page around them is a stub, the clock is moved by hand and the Worker answers when the test says so.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),html=read('index.html');
function fn(name){const m=new RegExp('^(?:async )?function '+name+'\\s*\\(','m').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const code=app.slice(m.index,i+1);try{new vm.Script(code);return code;}catch{}}assert.fail(name);}
const part=(from,to)=>{const a=app.indexOf(from),b=app.indexOf(to,a+from.length);assert.ok(a>=0&&b>a,from);return app.slice(a,b);};
const settle=async()=>{for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));};
function page(){
 const timers=[],written=[],asked=[],nodes=new Map(),texts=[],cx=vm.createContext({console:{error(){},warn(){}},Blob,TextDecoder,CompressionStream:class{},window:{},written,asked,
  URL:{createObjectURL:b=>(written.push({blob:b}),'blob:'),revokeObjectURL(){}},clearTimeout:t=>{const i=timers.indexOf(t);if(i>=0)timers.splice(i,1);}});
 let now=0;const P={now:()=>now,run:s=>vm.runInContext(s,cx),written,asked,texts,cx,
  after:async ms=>{const end=now+ms;for(;;){await settle();const t=timers.filter(t=>t.at<=end).sort((a,b)=>a.at-b.at)[0];if(!t)break;timers.splice(timers.indexOf(t),1);now=t.at;t.f();}now=end;await settle();}};
 cx.setTimeout=(f,ms=0)=>{const t={f,at:now+ms};timers.push(t);return t;};
 const node=id=>{const classes=new Set();return {id,hidden:true,disabled:false,textContent:'',dataset:{},classes,classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k),add:k=>classes.add(k),remove:(...k)=>k.forEach(q=>classes.delete(q)),contains:k=>classes.has(k)},querySelector:()=>null,setAttribute(){},click(){}};};
 // Only what the page has: a node that index.html does not hold is not there.
 cx.$=q=>{const id=q.slice(1);if(!nodes.has(q))nodes.set(q,new RegExp('id="'+id+'"').test(html)?node(id):null);return nodes.get(q);};
 let shown='';Object.defineProperty(cx.$('#toast'),'innerHTML',{get:()=>shown,set:v=>{shown=v;texts.push(v);}});
 const body=node('body');body.appendChild=()=>{};cx.document={body,createElement:()=>({click(){written.at(-1).name=this.download;},remove(){}})};
 cx.YardEngineClient={request:(type,p)=>{asked.push(type);return new Promise((ok,no)=>{P.answer=ok;P.refuse=no;});}};
 cx.settled=true;P.run(`const C={serialize:s=>JSON.parse(JSON.stringify(s)),placementDraftStatus:()=>({ready:settled,ok:settled,pending:[],failed:[]}),shipZoning:()=>'decks',deserialize:d=>{if(!Array.isArray(d?.parts))throw Error('形式');return d;}};
  let ship={name:'試験艦',parts:[],fits:[]},S=null,prevS=null,view=null,dragSnap=null,toastT=0;const fleet={mode:'design'},st={multi:{}},eng={gen:0},meshStore={},undoStack=[],redoStack=[],titleCam={},titleState={mode:'design',panel:'load'},drawn=[],none=()=>{};
  const T=x=>x,newSaveId=()=>'id',snap=()=>'',fleetSetMode=none,clearPreview=none,resetSolidCutter=none,selectInitialHull=none,touch=none,previewDraft=none,requestDraw=none,hideInspect=none,updateName=none,renderPanel=none,scheduleStats=none,updateUndo=none,autosave=none,syncHud=none,closeSheet=none,fitCamera=none,renderSpecTargets=none,titleShipView=none,renderTitle=()=>drawn.push(titleState.panel);`);
 P.run(part('const esc = ','\n')+'\n'+part('let busyT = 0','// ---------- loading screen')+['titleVisible','showTitle','hideTitle','toast','consolidationNotice','setShip','importText','openDesignFile','exportDesign'].map(fn).join('\n'));
 P.card=()=>{const el=cx.$('#busy'),b=cx.$('#busyButton');return el.hidden?null:{text:cx.$('#busyText').textContent,button:b&&!b.hidden?b.textContent:null,background:el.classes.has('background')};};
 P.press=()=>cx.$('#busyButton').onclick();return P;
}

test('the notices of a load write numbers into the page, whatever the design holds in their place',async()=>{
 const P=page(),mark='<img src=x onerror=alert(1)>',flags=/const SAVE_CONVERSION_FLAGS = \[([^\]]*)\]/.exec(app)[1].split(',').map(k=>k.trim().slice(1,-1));assert.equal(flags.length,10);
 const counts=['crewZones','heatZones','crewBoxes','heatBoxes','fills'],put=v=>({name:'試験艦',parts:[],fits:[],...Object.fromEntries(flags.map(k=>[k,v])),consolidatedParts:{aux:v,pump:v},deckMigration:Object.fromEntries(counts.map(k=>[k,v]))});
 P.cx.s=put(3);P.run('setShip(s)');await P.after(3000);const told=P.texts.splice(0);assert.equal(told.length,10,'one notice for each, as before');assert.ok(told.filter(t=>/ 3 /.test(t)).length>=7);assert.equal(told.filter(t=>t.includes('乗員区画 3 区画')).length,1);
 P.cx.s=put(mark);P.run('setShip(s)');await P.after(3000);assert.ok(P.texts.length>=9);for(const t of P.texts)assert.ok(!t.includes('<'),t.slice(0,120));
 for(const k of flags)assert.ok(!(k in P.cx.s),k);
});

test('a design whose parts are not settled is written as JSON at once, without asking the Worker',async()=>{
 const P=page();P.cx.settled=false;const done=P.run('exportDesign()');await P.after(200);assert.deepEqual(P.asked,[]);assert.equal(P.written.length,1);await done;
 assert.equal(P.written[0].name,'試験艦.json');assert.equal(JSON.parse(await P.written[0].blob.text()).name,'試験艦');assert.equal(P.texts.at(-1),'設計図を JSON だけで書き出しました（3Dデータと性能表を付けられませんでした）');assert.equal(P.card(),null);assert.equal(P.cx.$('#btnExport').disabled,false);
});

test('while the Worker makes the file a note stays, other waits come and go before it, and it ends with the file',async()=>{
 const P=page(),note={text:'書き出し中…',button:'JSON だけ書き出す',background:true},done=P.run('exportDesign()');
 await P.after(100);assert.equal(P.card(),null,'a file that is there at once shows no card');await P.after(100);assert.deepEqual(P.card(),note);await P.after(80000);assert.equal(P.cx.$('#toast').hidden,true);assert.deepEqual(P.card(),note,'after 80 s');assert.equal(P.written.length,0);
 P.run("showBusyOverlay('設計図を読み込み中…')");await P.after(200);assert.deepEqual(P.card(),{text:'設計図を読み込み中…',button:null,background:false},'another wait has the card for itself');
 P.run('hideBusyOverlay()');await P.after(200);assert.deepEqual(P.card(),note,'and the note is back');
 P.run('showTitle()');await P.after(200);P.run('ship._geoProxy={};hideTitle()');await P.after(200);assert.deepEqual(P.card(),note,'and after the title');
 P.answer({file:new Uint8Array([31,139]).buffer});await done;await P.after(200);assert.deepEqual(P.written.map(w=>w.name),['試験艦.kuat']);assert.equal(P.card(),null);assert.equal(P.cx.$('#btnExport').disabled,false);assert.equal(P.texts.at(-1),'設計図を書き出しました（3Dデータと性能表つき）');
 // The Worker gives up: as before, the JSON alone, and no note is left.
 const again=P.run('exportDesign()');await P.after(500);assert.deepEqual(P.card(),note);P.refuse(Error('engine restarted'));await again;await P.after(200);assert.equal(P.written[1].name,'試験艦.json');assert.equal(P.card(),null);assert.equal(P.texts.at(-1),'設計図を JSON だけで書き出しました（3Dデータと性能表を付けられませんでした）');
});

test('the button of the note writes the JSON at once; the Worker\'s answer afterwards writes nothing and leaves the other waits alone',async()=>{
 const P=page(),done=P.run('exportDesign()');await P.after(5000);const late=P.answer;P.run("ship.name='後の名前'");P.press();await done;await P.after(200);
 assert.deepEqual(P.written.map(w=>w.name),['試験艦.json']);assert.equal(JSON.parse(await P.written[0].blob.text()).name,'試験艦','the design as it was when the export was asked for');assert.equal(P.texts.at(-1),'設計図を JSON だけで書き出しました');assert.equal(P.card(),null);assert.equal(P.cx.$('#btnExport').disabled,false);
 P.run("showBusyOverlay('設計を展開中…',true)");await P.after(200);late({file:new Uint8Array([31,139]).buffer});await P.after(200);assert.equal(P.written.length,1);assert.deepEqual(P.card(),{text:'設計を展開中…',button:null,background:true});
 // Another export can be asked for; a wait shown over its note when the file comes stays.
 const second=P.run('exportDesign()');await P.after(200);assert.equal(P.card().button,'JSON だけ書き出す');P.run("showBusyOverlay('設計を展開中…',true)");P.answer({file:new Uint8Array([31,139]).buffer});await second;await P.after(200);assert.equal(P.written[1].name,'後の名前.kuat');assert.deepEqual(P.card(),{text:'設計を展開中…',button:null,background:true});P.run('hideBusyOverlay()');assert.equal(P.card(),null);
});

test('the note stands in the wait card of the page, can be pressed there, is not shown over the title, and has its English texts',()=>{
 assert.match(html,/<div class="busy" id="busy" hidden><div class="busy-card"[^>]*>(?:(?!<\/div>).)*<button type="button" class="btn sm" id="busyButton" hidden><\/button><\/div><\/div>/);
 assert.match(html,/\.busy\.background\s*\{[^}]*pointer-events:\s*none/);assert.match(html,/\.busy-card \.btn\s*\{[^}]*pointer-events:\s*auto/);assert.match(html,/body\.title-open\.title-ship \.busy,[^{}]*\{ display: none !important; \}/);
 const cx=vm.createContext({});vm.runInContext(read('js/lang-en.js'),cx);const en=vm.runInContext('KS_EN.messages',cx);for(const t of ['書き出し中…','JSON だけ書き出す','設計図を JSON だけで書き出しました','編集画面を閉じるか、取消してから書き出してください']){assert.ok(app.includes("'"+t+"'"),t);assert.ok(en[t]&&!/[぀-ヿ一-鿿]/.test(en[t]),t);}
});

test('a design file chosen on the title closes the title at once and shows the wait; the title comes back when the file cannot be opened',async()=>{
 const pick=async file=>{const P=page(),on={};P.run('showTitle("load")');P.cx.t={addEventListener:(k,f)=>{on[k]=f;}};P.run(part("t.addEventListener('change', e => {\n    const x = e.target;\n    if ('titleFile'","\n  t.addEventListener('keydown'"));
  P.title=()=>P.run('titleVisible()');assert.equal(P.title(),true);const x={dataset:{titleFile:''},files:[file],value:'C:\\file'};on.change({target:x});assert.equal(x.value,'');await P.after(200);return P;};
 const packed=new Blob([new Uint8Array([31,139,8,0])]);
 let P=await pick(packed);assert.equal(P.title(),false,'the title is closed while the file is read');assert.deepEqual(P.card(),{text:'設計図を読み込み中…',button:null,background:false});assert.deepEqual(P.asked,['build']);
 P.answer({state:JSON.stringify({name:'開いた艦',parts:[],fits:[]})});await P.after(300);assert.equal(P.title(),false);assert.equal(P.run('ship.name'),'開いた艦');assert.equal(P.texts.at(-1),'「開いた艦」を読み込みました');
 P=await pick(packed);P.refuse(Error('設計図のファイルを読めません'));await P.after(300);assert.equal(P.title(),true);assert.equal(P.run('titleState.panel'),'load');assert.equal(P.card(),null);assert.equal(P.run('ship.name'),'試験艦');
 P=await pick(new Blob(['{"a":1}']));assert.equal(P.title(),true,'a JSON file that is no design');assert.equal(P.run('titleState.panel'),'load');assert.deepEqual(P.asked,[]);
 P=await pick(new Blob([JSON.stringify({name:'JSON の艦',parts:[],fits:[]})]));assert.equal(P.title(),false,'and one that is');assert.equal(P.run('ship.name'),'JSON の艦');
});
