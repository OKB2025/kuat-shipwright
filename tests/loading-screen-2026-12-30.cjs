'use strict';
// The loading screen: pictures taken by the game, tips, the share done (docs/loading-screen-2026-12-30.md).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),html=read('index.html');
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);},code=cut("const LOAD_LAST=",'// Expensive shadow-map passes wait for an idle');
// Elements enough for it: what it hangs up, what it says, its timers in the test's hand.
function page({decode=()=>Promise.resolve()}={}){
 const made=[],node=(tag='div')=>{const cls=new Set(),e={tag,children:[],hidden:false,textContent:'',innerHTML:'',src:null,style:{setProperty(k,v){this[k]=v;}},attrs:{},parentElement:null,classList:{add:(...c)=>c.forEach(x=>cls.add(x)),remove:(...c)=>c.forEach(x=>cls.delete(x)),toggle:(c,on)=>on?cls.add(c):cls.delete(c),contains:c=>cls.has(c)},
  append(...x){for(const c of x){c.parentElement=e;e.children.push(c);}},remove(){const p=e.parentElement;if(p)p.children.splice(p.children.indexOf(e),1);e.parentElement=null;},setAttribute(k,v){e.attrs[k]=v;},removeAttribute(k){if(k==='src')e.src=null;delete e.attrs[k];},querySelector:q=>e.children.find(c=>c.tag===q)||null,decode:()=>decode(e),get firstElementChild(){return e.children[0]||null;},get lastElementChild(){return e.children.at(-1)||null;},get offsetWidth(){return 1;}};made.push(e);return e;};
 const els={};for(const id of ['loadScreen','lsPics','lsHead','lsTip','lsTitle','lsText','lsPct','lsBar','lsOut','busy'])els['#'+id]=node();const plate=node();els['#lsTip'].parentElement=plate;els['#loadScreen'].hidden=true;
 let at=0,n=0;const timers=new Map(),store={};
 const cx=vm.createContext({Math,JSON,Number,String,Promise,console,document:{hidden:false,createElement:node},Image:function(){return node('img');},$:q=>els[q]||null,LS:{get:k=>store[k]??null,set:(k,v)=>{store[k]=v;}},C:{clamp:(v,a,b)=>Math.min(b,Math.max(a,v))},esc:s=>String(s),
  hideBusyOverlay(){els['#busy'].hidden=true;cx.end?.();},requestAnimationFrame:f=>cx.setTimeout(f,16),setTimeout:(f,ms=0)=>{timers.set(++n,{f,at:at+ms});return n;},clearTimeout:i=>timers.delete(i),setInterval:(f,ms)=>{timers.set(++n,{f,at:at+ms,every:ms});return n;},clearInterval:i=>timers.delete(i)});
 vm.runInContext(code+';globalThis.end=loadWaitEnd;Object.assign(globalThis,{loadShow,loadHide,loadHideSoon,loadShare,loadNext,loadWait,loadWaitEnd,loadOut,loadKindOf,loadDeal,load,LOAD_PICS,LOAD_TIPS,LOAD_TIP_GROUPS,LOAD_AT});',cx);
 const pass=async ms=>{const to=at+ms;for(;;){const q=[...timers].filter(([,t])=>t.at<=to).sort((a,b)=>a[1].at-b[1].at)[0];if(!q)break;at=q[1].at;if(q[1].every)q[1].at+=q[1].every;else timers.delete(q[0]);q[1].f();for(let i=0;i<6;i++)await null;}at=to;for(let i=0;i<6;i++)await null;};
 return {cx,els,pass,store,pics:()=>els['#lsPics'].children,kept:()=>made.filter(e=>e.tag==='img'&&e.src).length};
}
test('every picture is there, wide and small; every tip has its heading; the kinds have a picture and tips of their own',()=>{
 const {cx}=page(),keys=cx.LOAD_PICS.map(q=>q[0]);assert.equal(new Set(keys).size,keys.length);let sum=0;
 for(const k of keys){const b=fs.readFileSync(path.join(root,'data/loading',k+'.webp'));sum+=b.length;assert.equal(b.toString('latin1',8,12),'WEBP',k);assert.ok(b.length<130e3,`${k} ${b.length}`);}
 assert.ok(sum<1.6e6,`all of them ${sum}`);assert.deepEqual(fs.readdirSync(path.join(root,'data/loading')).filter(f=>/webp$/.test(f)).map(f=>f.slice(0,-5)).sort(),[...keys].sort(),'no picture lies about unused');
 assert.equal(cx.LOAD_TIP_GROUPS.reduce((n,g)=>n+g[2],0),cx.LOAD_TIPS.length);assert.equal(new Set(cx.LOAD_TIPS).size,cx.LOAD_TIPS.length);
 for(const kind of ['space','design','battle','ground']){assert.ok(cx.LOAD_PICS.some(q=>q[1].split(' ').includes(kind)),kind);assert.ok(cx.LOAD_TIP_GROUPS.some(q=>q[1].split(' ').includes(kind)),kind);}
});
test('a wait under a second shows no picture and loads none',async()=>{
 const p=page();p.cx.loadShow('準備中','公試');await p.pass(500);assert.equal(p.pics().length,0);assert.equal(p.kept(),0);assert.ok(!p.els['#loadScreen'].classList.contains('late'));p.cx.loadHide();await p.pass(9000);assert.equal(p.pics().length,0);assert.equal(p.kept(),0);assert.equal(p.els['#loadScreen'].hidden,true);
});
test('one picture stands at a time, two while they change over, also when tapped quickly; all are let go at the end',async()=>{
 const p=page();p.cx.loadShow('準備中','地上戦','ground');await p.pass(800);assert.equal(p.pics().length,1);const first=p.pics()[0].children[0].src;assert.ok(p.cx.LOAD_PICS.find(q=>first.includes('/'+q[0]+'.'))[1].split(' ').includes('ground'),'one that suits it comes first');
 for(let i=0;i<9;i++){p.cx.loadNext();await p.pass(30);assert.ok(p.pics().length<=2);assert.ok(p.kept()<=3,'two up and at most the one that comes');}
 await p.pass(1200);assert.equal(p.pics().length,1);assert.equal(p.kept(),1);p.cx.loadHide();await p.pass(400);assert.equal(p.pics().length,0);assert.equal(p.kept(),0);await p.pass(60000);assert.equal(p.kept(),0,'nothing goes on');
});
test('a picture that cannot be read holds nothing up, and one that comes after the end is let go',async()=>{
 const p=page({decode:()=>Promise.reject(Error('no'))});p.cx.loadShow('準備中','公試');await p.pass(800);assert.equal(p.pics().length,0);assert.notEqual(p.els['#lsTip'].textContent,'');p.cx.loadHide();await p.pass(400);assert.equal(p.els['#loadScreen'].hidden,true);
 let go;const q=page({decode:()=>new Promise(r=>go=r)});q.cx.loadShow('準備中','公試');await q.pass(800);q.cx.loadHide();await q.pass(400);go();await q.pass(10);assert.equal(q.pics().length,0);assert.equal(q.kept(),0);
});
test('the picture seen last does not come first again',async()=>{
 for(let i=0;i<12;i++){const p=page(),key='jakku';p.store['yard.loadPic']=key;p.cx.loadShow('x','公試','space');await p.pass(800);assert.ok(!p.pics()[0].children[0].src.includes(key));}
});
test('the share only grows; not known, the bar says only that it goes on',()=>{
 const p=page(),bar=p.els['#lsBar'];p.cx.loadShow('x','公試');assert.ok(bar.classList.contains('any'));p.cx.loadShare(.4);assert.ok(!bar.classList.contains('any'));p.cx.loadShare(.3);assert.equal(p.els['#lsPct'].textContent,'40%');p.cx.loadShare(7);assert.equal(p.els['#lsPct'].textContent,'100%');p.cx.loadShare(null);assert.equal(p.els['#lsPct'].textContent,'');
});
test('a small card gives way to the screen after a second, and the screen goes with the wait',async()=>{
 const p=page();assert.equal(p.cx.loadWait('設計を展開中…','design'),false);await p.pass(900);p.cx.loadWaitEnd();await p.pass(5000);assert.equal(p.els['#loadScreen'].hidden,true,'a short wait keeps the card');
 p.cx.loadWait('設計を展開中…','design');await p.pass(1100);assert.equal(p.els['#loadScreen'].hidden,false);assert.equal(p.pics().length,1);assert.equal(p.cx.loadWait('次','design'),true,'the next word goes on the screen');assert.equal(p.els['#lsText'].textContent,'次');p.cx.loadWaitEnd();await p.pass(600);assert.equal(p.els['#loadScreen'].hidden,true);assert.equal(p.kept(),0);
 // a flight that starts meanwhile keeps the screen until its own end
 p.cx.loadWait('x','design');await p.pass(1100);p.cx.loadShow('公試の準備中','公試');p.cx.loadWaitEnd();await p.pass(900);assert.equal(p.els['#loadScreen'].hidden,false);p.cx.loadHide();await p.pass(400);assert.equal(p.els['#loadScreen'].hidden,true);
});
test('a wait right after another keeps the screen, and a flight that starts then is not closed by the one before',async()=>{
 const p=page(),on=()=>!p.els['#loadScreen'].hidden;p.cx.loadWait('一','battle');await p.pass(1100);p.cx.loadWaitEnd();await p.pass(20);assert.equal(p.cx.loadWait('二','battle'),true);await p.pass(900);assert.ok(on(),'it goes on');assert.equal(p.els['#lsText'].textContent,'二');p.cx.loadWaitEnd();await p.pass(500);assert.ok(!on());
 p.cx.loadWait('一','battle');await p.pass(1100);p.cx.loadWaitEnd();await p.pass(20);p.cx.loadShow('公試の準備中','公試');await p.pass(900);assert.ok(on());p.cx.loadHideSoon();await p.pass(500);assert.ok(!on());
});
test('what can be used while it is worked out is covered only while a design opens, and with a way out',async()=>{
 const p=page(),on=()=>!p.els['#loadScreen'].hidden;p.cx.loadWait('x','design',()=>false);await p.pass(3000);assert.ok(!on(),'a lesson, a fleet, an error: the card');
 p.cx.loadWait('x','design',()=>true);await p.pass(1100);assert.ok(on());assert.equal(p.els['#lsOut'].hidden,false);
 p.cx.eng={error:null,adoptedGen:1,gen:2};p.cx.loadOut();await p.pass(500);assert.ok(!on());assert.equal(p.els['#busy'].hidden,false,'the card says that it goes on');p.els['#busy'].hidden=true;
 // from the reading of the design to the working out: the same screen, or none where it may not stay
 p.cx.loadWait('読む','design');await p.pass(1100);assert.equal(p.els['#lsOut'].hidden,true);assert.equal(p.cx.loadWait('計算','design',()=>true),true);assert.equal(p.els['#lsOut'].hidden,false);p.cx.loadWaitEnd();await p.pass(500);assert.ok(!on());
 p.cx.loadWait('読む','design');await p.pass(1100);assert.equal(p.cx.loadWait('計算','design',()=>false),false);await p.pass(500);assert.ok(!on());
 let there=true;p.cx.loadWait('車両','ground',null,()=>there);there=false;await p.pass(3000);assert.ok(!on(),'gone elsewhere meanwhile');
});
test('no card and no screen for a design that is not being worked out',()=>{assert.match(app,/background && \(eng\.failed \|\| eng\.error\)/);assert.match(app,/eng\.failed = true; hideBusyOverlay\(\);/);assert.match(app,/opening: true\}\); autosave\(\);/,'an example');assert.match(app,/opening: !converted\}\); closeSheet/,'a save: a notice about the design is not covered');assert.match(app,/opening: !saveConverted\(s\)\}\); closeSheet/,'a file');});
test('the screen has its places and moves only what costs nothing to move',()=>{
 for(const id of ['loadScreen','lsPics','lsHead','lsTip','lsTitle','lsText','lsPct','lsBar','lsOut'])assert.ok(html.includes(`id="${id}"`),id);
 const css=[...html.matchAll(/@keyframes (ls[\w-]*)\{([\s\S]*?\})\s*\}/g)];assert.ok(css.length);for(const [,name,body] of css)for(const [,prop] of body.matchAll(/[{;]\s*([a-z-]+)\s*:/g))assert.ok(['opacity','transform'].includes(prop),`${name}: ${prop}`);
});
test('the English screen has every word of it',()=>{
 const cx=vm.createContext({console,localStorage:{getItem:()=>'en',setItem(){}},navigator:{language:'en'}});cx.window=cx;cx.globalThis=cx;vm.runInContext(read('js/lang-en.js'),cx);const M=cx.KS_EN,{cx:p}=page();
 for(const s of [...p.LOAD_PICS.map(q=>q[4]),...p.LOAD_TIP_GROUPS.map(g=>g[0]),'読み込みの進み具合','待たずに編集する',...p.LOAD_TIPS]){const e=M.messages[s]||M.terms[s];assert.ok(e&&!/[\u3040-\u30ff\u3400-\u9fff]/.test(e),s);}
});
test('nothing is left that names the captures taken out',()=>assert.doesNotMatch(app,/\bshot(?:Soon|Tick|Capture|Caption)\b|\bhide: loadHide, shots\b|LS_SHOTS/));
