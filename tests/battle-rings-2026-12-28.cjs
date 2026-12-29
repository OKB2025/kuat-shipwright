// 2026-12-28 The rings on the player's ships in the watched battle (user, of a picture of the game: 「実際の位置とシールドがズレてる」): they were 36 by 24 pixels on every ship. Now a ring is the
// edge of the ship's shield (Core shieldShellSemi: where fire bursts) as the eye sees it. docs/battle-rings-2026-12-28.md. The real camera, the real ships' shapes, a small stand-in for the page.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),css=read('js/design-ui.css'),cx=vm.createContext({console,navigator:{language:'ja'},performance});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});
function fn(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
const line=a=>{const i=app.indexOf('\n'+a);assert.ok(i>=0,a);return app.slice(i+1,app.indexOf('\n',i+1));};
vm.runInContext(`
 const C=Core,W=874,H=402,rect={left:0,top:0,right:W,bottom:H,width:W,height:H};
 const el=()=>{const e={dataset:{},style:{setProperty(k,v){this[k]=v;}},className:'',hidden:false,kids:{},set innerHTML(v){for(const k of ['i','b','s','.sh'])this.kids[k]=el();},querySelector(q){return this.kids[q]||null;}};return e;};
 const box={list:[],append(e){this.list.push(e);},querySelector(q){const id=/"(.*)"/.exec(q)[1];return this.list.find(e=>e.dataset.tmark===id)||null;},querySelectorAll(){return this.list;}},hud={querySelector:q=>q==='.th-tmarks'?box:null,getBoundingClientRect:()=>rect};
 const $=()=>hud,document={createElement:el},esc=String,voy={w:{}},deck={edge:{l:10,r:70,t:60,b:60}},picked=[];
 const deckOn=()=>true,deckUnits=()=>picked,voy3DSeen=()=>true,voyContactPos=u=>u.pos,spaceWorldPos=p=>p,voyKnown=()=>true,shipTag=String,shipLossTag=()=>'',textWidthEst=(s,f)=>s.length*f,sourceText=e=>e.textContent,trialEnemyArrows=()=>{},patrolMarks=()=>{},trialSlingPose=()=>null;
 ${line('const tv=')}
 ${line('const trialCol=')}
 ${['trialApply','trialApplyT'].map(n=>{const m=new RegExp('\\n(?:const '+n+'=.*|function '+n+'\\(.*)').exec(app);assert.ok(m,n);return m[0];}).join('\n')}
 const spaceRot=(E,yaw)=>{const c=Math.cos(yaw),s=Math.sin(yaw);return [c,0,s,0,1,0,-s,0,c];},spaceRotU=(E,u)=>spaceRot(E,u.yaw||0);
 const units=[],trial={P:[0,0,0],targets:[],specCam:'fleet',battle:{rts:true,spectate:true,acc:0,O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],follow:null,followSq:null,b:{units}}};
 const Rd=Gfx.Renderer.prototype,view={off:[0,0,0],canvas:{width:W,height:H,getBoundingClientRect:()=>rect},cam:{th:0,ph:.8,r:12000,target:[0,0,0],fov:.72,far:4e5},eye:Rd.eye,matrices:Rd.matrices,project:Rd.project};
 ${['spaceWorld','spaceShellFrame','ellipsoidOutline','markRing','ringReach','trialHudRect'/* 2026-12-29 the box of the page, read once a frame (#465) */,'trialMarkers'].map(fn).join('\n')}
 ${line('const MARK_RING=')}
 globalThis.K={units,trial,view,box,picked,run:()=>trialMarkers(),ring:u=>markRing(u,view.matrices(),W,H),edge:u=>{const f=spaceShellFrame(u);return ellipsoidOutline(tv.sub(f.center,trial.P),f.R,f.semi,view.matrices(),W,H);},mark:u=>box.list.find(e=>e.dataset.tmark==='u'+u.id)};
`,cx,{filename:'rings'});
const K=cx.K,D=vm.runInContext('YardFleetData.designs',cx),C=vm.runInContext('Core',cx);
const ship=(id,key,pos,yaw=0,team=0)=>({id,name:id,team,p:D[key].p,pos,yaw,velocity:[0,0,0],shield:0,shieldMax:100});
const scene=us=>{K.units.length=0;K.box.list.length=0;K.picked.length=0;K.units.push(...us);return us;};
const look=(target,r,ph,th)=>{Object.assign(K.view.cam,{target,r,ph,th});};
// the ship's points in the view: turned by its heading and set at its place, by the renderer's own projection
const seen=(u,l)=>{const c=Math.cos(u.yaw),s=Math.sin(u.yaw),q=K.view.project([u.pos[0]+l[0]*c-l[2]*s,u.pos[1]+l[1],u.pos[2]+l[0]*s+l[2]*c]);return [q[0],q[1]];};
const at=(q,p)=>{const x=p[0]-q.x,y=p[1]-q.y;return (q.yy*x*x-2*q.xy*x*y+q.xx*y*y)/(q.xx*q.yy-q.xy*q.xy);};/* 1 on the ring, less inside */
const globe=s=>{const out=[];for(let i=0;i<=60;i++)for(let j=0;j<120;j++){const a=i/60*Math.PI,b=j/60*Math.PI;out.push([s[0]*Math.sin(a)*Math.cos(b),s[1]*Math.cos(a),s[2]*Math.sin(a)*Math.sin(b)]);}return out;};
// the outer faces of the hull as Core has them (hullShape's cells)
const hull=p=>{const h=C.hullShape(p),out=[];for(let i=0;i<h.nx;i++)for(let j=0;j<h.nz;j++){const k=i*h.nz+j;if(!(h.top[k]>=h.bot[k]))continue;for(const y of [h.top[k],h.bot[k]])out.push([-h.hx+(i+.5)/h.nx*2*h.hx,y,-h.hz+(j+.5)/h.nz*2*h.hz]);}assert.ok(out.length>50);return out;};
const VIEWS=[['near',1500,.9,2.1],['fleet',12000,.8,.4],['low, along the bow',4000,1.45,.1],['from above',6000,.05,1]];
for(const key of ['dreadnaught_vwing','golan_m3185','venator'])test('the ring is the edge of the shield, and the whole hull lies in it: '+key,()=>{
 const [u]=scene([ship('A',key,[300,40,-200],.6)]),shell=globe(C.shieldShellSemi(u.p)),body=hull(u.p),s=u.p.len/600;
 for(const [name,r,ph,th] of VIEWS){look([0,0,0],r*s,ph,th);const q=K.edge(u);assert.ok(q,name);assert.ok(Math.max(...body.map(p=>at(K.ring(u),seen(u,p))))<1);
  const v=shell.map(p=>at(q,seen(u,p))),most=Math.max(...v);assert.ok(most<1.0005&&most>.99,`${name}: the shield's farthest point stands at ${most} of the ring`);
  for(const [i,p] of [[0,[q.a,0]],[1,[0,q.b]]]){const c=Math.cos(q.turn),t=Math.sin(q.turn),e=[q.x+p[0]*c-p[1]*t,q.y+p[0]*t+p[1]*c],d=Math.min(...shell.map(l=>{const g=seen(u,l);return Math.hypot(g[0]-e[0],g[1]-e[1]);}));assert.ok(d<Math.max(1.5,q.a*.04),`${name}: axis ${i} ends ${d} px from the shield`);}
  assert.ok(Math.max(...body.map(p=>at(q,seen(u,p))))<1,name+': the hull is inside');
 }
});
test('the marks carry it: middle, size and turn follow the ship; near it is large, far away it stays as large as can be seen; an enemy keeps its diamond',()=>{
 const [a,b,e]=scene([ship('A','dreadnaught_vwing',[0,0,0],.3),ship('B','golan_m3185',[7000,0,2000],-2.8),ship('E','munificent',[0,0,3000],1,1)]);
 const box=u=>{const s=K.mark(u).kids.i.style.cssText,n=k=>+new RegExp(k+':(-?[\\d.]+)').exec(s)[1],t=/translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(K.mark(u).style.transform);return {w:n('width'),h:n('height'),x:+t[1]+n('left')+n('width')/2,y:+t[2]+n('top')+n('height')/2,turn:+/rotate\((-?[\d.]+)rad/.exec(s)[1]};};
 look([2000,0,500],13000,.8,4);K.run();for(const u of [a,b]){const q=K.ring(u),r=box(u);assert.ok(Math.hypot(r.x-q.x,r.y-q.y)<.6&&Math.abs(r.w-2*q.a)<.3&&Math.abs(r.h-2*q.b)<.3&&Math.abs(r.turn-q.turn)<.006);}
 assert.ok(box(b).w>1.8*box(a).w,'the station\'s ring is larger than a ship\'s');assert.equal(K.mark(e).kids.i.style.cssText,undefined);
 const far=box(a).w;look([0,0,0],2500,.8,4);K.run();assert.ok(box(a).w>4*far,'closer, larger');
 look([0,0,0],300000,.8,4);K.run();assert.ok(Math.abs(box(a).w-22)<.2&&Math.abs(box(a).h-14)<.2);
 look([0,0,0],200,.8,4);K.run();assert.match(K.mark(a).kids.i.style.cssText,/display:none/,'the eye inside the shield: no ring');look([0,0,0],2500,.8,4);K.run();assert.doesNotMatch(K.mark(a).kids.i.style.cssText,/display/);
});
test('a ship taken by the enemy lets go of its ring; one not yet out of hyperspace, or still coming in, has no mark',()=>{
 const [a,b]=scene([ship('A','dreadnaught_vwing',[0,0,0],.3),ship('B','dreadnaught_vwing',[2000,0,0],.3)]);look([0,0,0],6000,.8,4);K.run();assert.match(K.mark(a).kids.i.style.cssText,/width/);
 a.team=1;K.run();assert.equal(K.mark(a).kids.i.style.cssText,'','the enemy\'s lozenge as the style sheet has it');assert.match(K.mark(a).className,/foe/);
 b.warp={t:-1};K.run();assert.equal(K.mark(b).hidden,true);b.warp={t:.2};K.trial.battle.arrive=new Map([['B',{t:.2}]]);K.run();assert.equal(K.mark(b).hidden,true);K.trial.battle.arrive.get('B').t=1;K.run();assert.equal(K.mark(b).hidden,false);K.trial.battle.arrive=null;
});
test('a ship half out of the picture keeps its ring, without a name at the edge',()=>{
 const [a]=scene([ship('A','dreadnaught_vwing',[0,0,0],0)]);let was=null;
 for(let x=0;x<2500;x+=20){look([x,0,0],1500,.05,Math.PI/2);K.run();const q=K.view.project([0,0,0]),m=K.mark(a);if(q[0]<=0){was=m;const r=K.ring(a);assert.equal(m.hidden,!(r.x+Math.sqrt(r.xx)>0));if(!m.hidden)assert.match(m.className,/ nl/);if(m.hidden)return;}}assert.fail('it never left: '+!!was);
});
test('names stand beside the rings, the left ship\'s on the left',()=>{
 const [a,b]=scene([ship('Aquila','dreadnaught_vwing',[0,0,0],0),ship('Invicta','dreadnaught_vwing',[1100,0,0],0)]);look([500,0,0],6000,.05,-Math.PI/2);K.run();
 const xa=K.view.project([0,0,0])[0],xb=K.view.project([1100,0,0])[0],[l,r]=xa<xb?[a,b]:[b,a];
 assert.match(K.mark(l).className,/ lf/,'the left one\'s name goes left');assert.doesNotMatch(K.mark(r).className,/ lf| nl/);
 for(const u of [a,b])assert.ok(parseFloat(K.mark(u).style['--mk-r'])>K.ring(u).a*.8,'past the ring\'s end');
 assert.match(css,/\.th-tmark\.ally:not\(\.sq\):not\(\.lf\) :is\(b,s\)\{left:var\(--mk-r,22px\)\}/);assert.match(css,/\.th-tmark\.ally\.lf:not\(\.sq\) :is\(b,s\)\{right:var\(--mk-l,22px\)\}/);
 assert.match(css,/\.th-tmark\.ally:not\(\.sq\) i\{pointer-events:none\}/,'a ring as large as the ship takes no taps meant for another');
});
test('the user\'s own scene: four ships close together, the names do not cross over',()=>{
 const us=scene([ship('インヴィクタ','dreadnaught_vwing',[-28525,17,-9210],.313),ship('フォルティス','dreadnaught_vwing',[-28635,131,-8910],.313),ship('アクィラ','dreadnaught_vwing',[-28456,167,-9558],.313),ship('ウィクトリクス','dreadnaught_vwing',[-28743,-169,-8581],.313),ship('クワット軌道基地','golan_m3185',[-20945,17,-6757],-2.829)]),side=u=>/ nl/.test(K.mark(u).className)?0:/ lf/.test(K.mark(u).className)?-1:1;
 for(const at of [[-25488,-1976,-7448],[-26198,0,-9298],[-26198,-700,-9298],[-27200,0,-9000],[-24500,0,-7000]]){look(at,11500,.785,4.347);K.run();assert.equal(side(us[2]),-1,'アクィラ, farthest left');assert.equal(side(us[0]),1,'インヴィクタ, to the right of it');}
 look([-28456,167,-9558],1800,.9,3.9);K.run();assert.equal(side(us[2]),-1);assert.notEqual(side(us[0]),-1,'not over アクィラ');
});
test('the campaign\'s folded line stands above the deck\'s panels, whichever is there; open, the hint under it waits; without the deck it is where it was',()=>{
 const src=fn('deckTalk'),c=vm.createContext({});vm.runInContext(`const cls=()=>({s:new Set(),toggle(k,on){on?this.s.add(k):this.s.delete(k);},contains(k){return this.s.has(k);}}),R=(l,t,r,b)=>({left:l,top:t,right:r,bottom:b,width:r-l,height:b-t});
  const panel={'.dk-sel':null,'.dk-cmd':null,'.dk-map':R(62,286,196,392)},talk={hidden:false,classList:cls(),style:{bottom:''},getBoundingClientRect(){const b=402-(parseFloat(this.style.bottom)||33);return R(341,b-36,533,b);}};
  const hud={classList:cls(),querySelector:s=>panel[s]&&{hidden:false,getBoundingClientRect:()=>panel[s]}},view={canvas:{getBoundingClientRect:()=>R(0,0,874,402)}};let on=true;const deckOn=()=>on,guide={hidden:true,classList:cls(),getBoundingClientRect:()=>R(300,238,560,274)},$=s=>s==='#campBox'?talk:s==='#vtut'?guide:hud;${src}`,c);
 const go=s=>vm.runInContext(s+';deckTalk();talk.style.bottom',c),clear=()=>vm.runInContext(`{const a=talk.getBoundingClientRect();Object.values(panel).every(r=>!r||a.right<=r.left||a.left>=r.right||a.bottom<=r.top)}`,c);
 go(`talk.classList.toggle('min',true);panel['.dk-sel']=R(204,358,420,392)`);assert.ok(clear(),'above the hint');go(`panel['.dk-sel']=R(204,300,610,392)`);assert.ok(clear(),'above a selection');const y=go('0');assert.equal(go('0'),y,'it stands still');
 go(`guide.hidden=false;guide.classList.toggle('vt-b',true)`);assert.ok(vm.runInContext('talk.getBoundingClientRect().bottom<=238',c),'above the guide, when it stands down there');go('guide.hidden=true');
 assert.equal(go(`panel['.dk-sel']=null`),'','nothing under it: its own place');
 go(`panel['.dk-sel']=R(204,358,420,392);talk.classList.toggle('min',false)`);assert.equal(vm.runInContext(`hud.classList.contains('dk-talk')`,c),true);assert.match(css,/\.dk-talk \.dk-sel:has\(>\.dk-hint:only-child\)\{visibility:hidden\}/);
 assert.equal(go(`talk.classList.toggle('min',true);on=false`),'');assert.match(fn('voyStop3D'),/deckTalk\(\)/,'and when the view is left');assert.equal(vm.runInContext(`hud.classList.contains('dk-talk')`,c),false);
});
