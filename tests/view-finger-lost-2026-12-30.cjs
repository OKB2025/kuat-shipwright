// 2026-12-30 (user「たまに視点移動が固まって指を動かしても拡大縮小しかできなくなることがある」「造船中も含めて」): a finger whose end never reaches the view it began on must not stay there. If it does, the next finger is taken for the
// second of two and every drag is a pinch. Each view is tried with every way an end was seen to go missing, and with what must stay as it was: two real fingers, one of two lifted, a thumb held elsewhere, the mouse.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{x,run}=require('./helpers/trial-page.cjs')(root),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
// ---- a page small enough to see through: what listens on the window (capture), on a box around a view, and on the view
const win={},page={},timers=[];x.setTimeout=f=>(timers.push(f),timers.length);const flush=()=>{while(timers.length)timers.shift()();};
const el=(tag,box=null)=>{const l={},e={tagName:tag,l,box,isConnected:true,addEventListener:(k,f,o)=>(l[k]||=[]).push(f),setPointerCapture(){},focus(){},getBoundingClientRect:()=>({left:0,top:0,width:800,height:600,right:800,bottom:600}),clientWidth:800,clientHeight:600,
 contains:q=>{for(let n=q;n;n=n.box)if(n===e)return true;return false;},closest:()=>null,querySelector:()=>null,querySelectorAll:()=>[],classList:{add(){},remove(){},toggle(){},contains:()=>false},dataset:{},style:{}};return e;};
x.addEventListener=(k,f)=>(win[k]||=[]).push(f);run('document').addEventListener=(k,f)=>(page[k]||=[]).push(f);
// the page's own listeners once more, now that they are heard (the helper has none); nothing before the fix
{const a=app.indexOf('function attachControls('),i=app.lastIndexOf('\n{\n',a);if(app.includes('const FINGERS = new Map();'))run(app.slice(i+1,a));}
Object.defineProperty(x,'__hides',{value:false,writable:true});{run('document=new Proxy(document,{get:(t,k)=>k==="hidden"?window.__hides:t[k],set:(t,k,v)=>{t[k]=v;return true;}})');}
const down=new Map();let next=10,second=false;
const send=(type,target,id,X,Y,o={})=>{const e={type,pointerId:id,pointerType:'touch',isPrimary:false,button:type==='pointermove'?-1:0,clientX:X,clientY:Y,pageX:X,pageY:Y,target,preventDefault(){},stopPropagation(){},stopImmediatePropagation(){this.stopped=true;},...o};
 if(!o.unheardByWindow)for(const f of win[type]||[])f(e);if(!o.unheard)for(let n=target,first=[];n;n=n.box)for(const f of n.l[type]||[]){if(e.stopped)return;f(e);}};
const touches=()=>[...down.values()].map(q=>({target:q.target,clientX:q.x,clientY:q.y,pageX:q.x,pageY:q.y})),touch=type=>{for(const f of win[type]||[])f({type,touches:touches()});};
const press=(target,X,Y)=>{const id=next++,primary=!down.size&&!second;down.set(id,{target,x:X,y:Y});send('pointerdown',target,id,X,Y,{isPrimary:primary});touch('touchstart');flush();return id;};
const move=(id,X,Y)=>{const q=down.get(id);q.x=X;q.y=Y;send('pointermove',q.target,id,X,Y);flush();};
const lift=(id,how='pointerup',o={})=>{const q=down.get(id);down.delete(id);send(how,q.target,id,q.x,q.y,o);touch(how==='pointercancel'?'touchcancel':'touchend');flush();};
const drag=(target)=>{const id=press(target,300,300);for(let i=1;i<=5;i++)move(id,300+i*14,300+i*4);lift(id);};
const LOSS={
 'nothing comes at all':id=>{down.delete(id);},
 'the end goes to another element':id=>{lift(id,'pointerup',{unheard:true});},
 'only the touch says that it ended':id=>{down.delete(id);touch('touchend');flush();},
 'its capture is lost and no more comes':(id,t)=>{down.delete(id);send('lostpointercapture',t.captor||t,id,0,0);flush();},
 'the window loses the screen':id=>{down.delete(id);for(const f of win.blur||[])f({type:'blur'});},
 'the page is put away':id=>{down.delete(id);x.__hides=true;for(const f of page.visibilitychange||[])f({type:'visibilitychange'});x.__hides=false;},
};
// ---- the views: at() is where it looks, zoom() how near
run(`requestDraw=()=>{};view={canvas:null,cam:{r:1000,th:1,ph:1,fov:.7,target:[0,0,0]},matrices:()=>({V:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}),ray:()=>null,eye:()=>[0,0,0]};`);
for(const f of ['onHover','clearHover','onTap','veDragStart','cutterDragStart','zoneDragStart','shpDragStart','dragItemStart','cancelQueuedHover','trialZoomMax','deckTap','trialSkyTap','deckPan'])run(`${f}=${f==='trialZoomMax'?'()=>1e9':f==='onTap'||f==='deckTap'||f==='trialSkyTap'?`(...a)=>{(window.__taps||=[]).push(a);}`:f==='deckPan'?'(a,b,c,d)=>{view.cam.th+=(c-a)*.01;}':'()=>false'}`);
const cam=()=>({at:JSON.stringify([run('view.cam.th'),run('view.cam.ph'),run('view.cam.target.join()')]),zoom:run('view.cam.r')});
const VIEWS={},as=(k,e,f)=>{const d=run('document'),was=d.querySelector;d.querySelector=s=>s===k?e:was(s);try{f();}finally{d.querySelector=was;}};
{const cv=el('CANVAS');x.__cv=cv;run('view.canvas=__cv;attachControls(__cv)');const state=s=>()=>run(`trial.on=${s!=='design'};trial.spectate=${s==='battle'};trial.specCam='chase';trial.rts=null;shot.on=false`);
 VIEWS['設計画面']={t:cv,before:state('design'),look:cam,turns:true};VIEWS['公試']={t:cv,before:state('trial'),look:cam,turns:true};VIEWS['艦隊戦の3D']={t:cv,before:state('battle'),look:cam,turns:true};}
{const box=el('DIV'),cv=el('CANVAS',box);cv.captor=box;x.__box=box;run('gsBind(__box);gdTap=()=>{}');VIEWS['地上戦の3D']={t:cv,before:()=>run(`gs.on=true;gs.focus=[1500,1000]`),after:()=>run('gs.on=false'),look:()=>({at:run('gs.focus.join()'),zoom:run('view.cam.r')}),turns:true};}
{const c=el('CANVAS');as('#voyMap',c,()=>run(`voyFedBind=()=>{};try{voyBindMap();}catch(e){}voyMapTap=()=>{};`));assert.ok(c.l.pointerdown,'the operational map is bound');
 VIEWS['作戦図']={t:c,before:()=>run(`voy.screen='tac';voy.tac={c:[0,0],mpp:500,auto:false}`),look:()=>({at:run('voy.tac.c.join()'),zoom:run('voy.tac.mpp')})};}
{const c=el('CANVAS');as('#fleetMap',c,()=>run('bindFleetMap()'));run(`fleetMapSize=()=>({left:0,top:0,width:800,height:600});fleetMapZoom=k=>{fleetMap.metresPerPixel*=k;};fleetMapClamp=()=>{};fleetMapTap=()=>{};`);
 VIEWS['艦隊の状況図']={t:c,before:()=>run(`fleet.mode='tactical';fleetMap.center=[0,0];fleetMap.metresPerPixel=10`),after:()=>run(`fleet.mode='design'`),look:()=>({at:run('fleetMap.center.join()'),zoom:run('fleetMap.metresPerPixel')})};}
{const svg=el('svg'),r=el('DIV');r.querySelector=s=>s==='.gm-svg'?svg:null;x.__gm=r;x.requestAnimationFrame=f=>{f();return 0;};run(`GMAP.test={z:2,cx:500,cy:500,s:1,cw:800,ch:600,vb:[0,0]};gmApply=()=>{};gmBind('test',__gm)`);
 VIEWS['星図']={t:svg,before:()=>run('Object.assign(GMAP.test,{z:2,cx:500,cy:500})'),look:()=>({at:run('GMAP.test.cx+","+GMAP.test.cy'),zoom:run('GMAP.test.z')})};}
{const box=el('DIV'),cv=el('CANVAS',box);cv.captor=box;x.__flat=box;run(`gdBindMap(__flat);gdView=()=>({w:(x,y)=>[x,y],p:(x,y)=>[x,y]})`);VIEWS['地上戦の平面図']={t:cv,before:()=>run(`GV.v={};GV.ctx={canvas:null};GV.z=2;GV.pan=[0,0]`),look:()=>({at:run('GV.pan.join()'),zoom:run('GV.z')})};}
const with_=(v,f)=>{down.clear();v.before?.();try{f();}finally{for(const id of [...down.keys()])lift(id,'pointercancel');v.after?.();}};
const oneFinger=(v,t)=>{const a=v.look();drag(v.t);const b=v.look();assert.equal(b.zoom,a.zoom,t+': one finger does not zoom');assert.notEqual(b.at,a.at,t+': one finger moves the view');};

for(const [name,v] of Object.entries(VIEWS)){
 test(`${name}: a finger whose end is lost does not make the next one the second of two`,()=>{
  with_(v,()=>oneFinger(v,'to begin with'));
  for(const [why,lose] of Object.entries(LOSS))with_(v,()=>{const id=press(v.t,120,120);move(id,125,125);lose(id,v.t);
   second=why!=='nothing comes at all';/* all but the first are known at once, not only from the next first finger */try{oneFinger(v,why);}finally{second=false;}oneFinger(v,why+', once more');});
 });
 test(`${name}: with a thumb held on the stick a lost finger is found by the page's own list of touches`,()=>{const stick=el('DIV');
  with_(v,()=>{press(stick,700,500);const id=press(v.t,120,120);move(id,130,125);down.delete(id);const n=press(v.t,300,300);move(n,310,304);const a=v.look();for(let i=1;i<5;i++)move(n,310+i*14,304+i*4);const b=v.look();assert.equal(b.zoom,a.zoom,'it does not zoom');if(v.turns)assert.notEqual(b.at,a.at,'it moves the view');lift(n);if(!v.turns)oneFinger(v,'the next');});
 });
 test(`${name}: two real fingers still draw it nearer, and one that is left moves it`,()=>{
  with_(v,()=>{const p=press(v.t,300,300),q=press(v.t,400,300);const a=v.look();for(let i=1;i<6;i++)move(q,400+i*15,300);const b=v.look();assert.notEqual(b.zoom,a.zoom,'two fingers zoom');if(name==='地上戦の平面図')return;
   for(const how of ['pointerup']){lift(q,how);const c=v.look();for(let i=1;i<6;i++)move(p,300+i*15,300+i*4);const d=v.look();assert.equal(d.zoom,c.zoom,'one is left: no zoom');assert.notEqual(d.at,c.at,'one is left: it moves the view');}});
  with_(v,()=>{const p=press(v.t,300,300),q=press(v.t,400,300);move(q,410,300);lift(q,'pointercancel');if(name==='地上戦の平面図')return;const c=v.look();for(let i=1;i<6;i++)move(p,300+i*15,300+i*4);const d=v.look();assert.equal(d.zoom,c.zoom);assert.notEqual(d.at,c.at,'the system took one of two: the other still moves the view');});
 });
}
test('a thumb on the stick and two fingers on the view are three real ones: none is dropped',()=>{const v=VIEWS['公試'],stick=el('DIV');with_(v,()=>{press(stick,700,500);const p=press(v.t,300,300);let a=v.look();move(p,340,310);move(p,360,310);assert.notEqual(v.look().at,a.at,'the right hand looks about');const q=press(v.t,400,300);a=v.look();move(q,460,300);assert.notEqual(v.look().zoom,a.zoom,'and zooms');});});
test('the design screen: a lost finger lets go of what it held as a cancel does, a mouse drag is never cut short, a tap is one tap',()=>{const v=VIEWS['設計画面'];x.__ends=[];
 with_(v,()=>{run('dragItemStart=()=>true;dragItemMove=()=>{};dragItemEnd=c=>{__ends.push(c);}');const id=press(v.t,120,120);move(id,150,150);down.delete(id);for(const f of win.blur||[])f({type:'blur'});run('dragItemStart=()=>false');assert.deepEqual([...x.__ends],[true]);oneFinger(v,'after it');});
 with_(v,()=>{x.__ends=[];run('dragItemStart=()=>true');const m={pointerType:'mouse',isPrimary:true};send('pointerdown',v.t,1,100,100,m);send('pointermove',v.t,1,130,130,m);const t=press(el('DIV'),5,5);for(const f of win.blur||[])f({type:'blur'});flush();assert.deepEqual([...x.__ends],[],'neither a touch elsewhere nor the window losing focus ends it');send('pointerup',v.t,1,130,130,m);flush();assert.deepEqual([...x.__ends],[false]);run('dragItemStart=()=>false');lift(t);});
 with_(v,()=>{x.__taps=[];const id=press(v.t,200,200);lift(id);assert.equal(x.__taps.length,1);const c=press(v.t,200,200);lift(c,'pointercancel');assert.equal(x.__taps.length,1,'a cancel is no tap');});
});
test('the button that keeps the view on the target and the one that turns it aside let go of a lost finger',()=>{
 const hud=el('DIV'),look=el('BUTTON'),tgt=el('BUTTON');hud.querySelector=s=>s==='[data-th-look]'?look:s==='[data-th-target]'?tgt:null;x.__hud=hud;x.__watch=[];run(`trialOwnShow=trialKeysBegin=()=>{};trialWatch=on=>{__watch.push(on);};trialFreeLook=on=>{__watch.push('free '+on);};trialBindThumbs(__hud)`);
 const other=el('DIV');let id=press(tgt,10,10);assert.equal(x.__watch.at(-1),true,'held: the view stays on it');down.delete(id);id=press(other,500,300);assert.equal(x.__watch.at(-1),false);lift(id);
 id=press(look,10,10);move(id,60,10);assert.equal(x.__watch.at(-1),'free true');down.delete(id);id=press(other,500,300);assert.equal(x.__watch.at(-1),'free false');lift(id);
});
