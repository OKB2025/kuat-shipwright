// 2026-12-27 (user「操作する時にヘルプの窓が閉じて見やすくなるようにして」) The help windows fold to one line as the player operates: the app's own functions, run whole (tests/helpers/trial-page.cjs).
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root),plain=v=>JSON.parse(JSON.stringify(v));
run(`globalThis.mk=()=>{const c=new Set(),b={hidden:true,style:{},html:'',sets:0,words:null,classList:{add:k=>c.add(k),remove:k=>c.delete(k),contains:k=>c.has(k),toggle:(k,on)=>{(on??!c.has(k))?c.add(k):c.delete(k);}},
  get innerHTML(){return b.html;},set innerHTML(v){b.html=v;b.sets++;b.words=null;},querySelector:()=>({set textContent(v){b.words=v;}}),getBoundingClientRect:()=>({left:62,top:64,right:300,bottom:100,width:238,height:36})};return b;};
 globalThis.boxes={'#vtut':mk(),'#tut':mk(),'#campBox':mk()};document.querySelector=s=>boxes[s]??null;document.querySelectorAll=()=>[];
 globalThis.at=sel=>({closest:q=>sel&&q.split(',').includes(sel)?{}:null});
 globalThis.open=(steps,i=0)=>{Object.assign(vtut,{on:true,steps,kicker:'K',min:false,i,advAt:0,last:''});voy.w={units:new Map(),campaign:{field:0}};vtutRender();};`);

test('the first touch outside the box folds it to the step and what to press now; a touch inside does not',()=>{
 run(`open([{title:'題',text:'長い説明',done:()=>false,adv:true,focus:()=>({hint:'「攻撃」を押す'})},{title:'次',text:'二',done:()=>false,last:true}]);helpOperate(at('#vtut'))`);
 assert.equal(run('vtut.min'),false);assert.match(run(`boxes['#vtut'].html`),/長い説明/);
 run('helpOperate(at(null))');assert.equal(run('vtut.min'),true);const h=run(`boxes['#vtut'].html`);assert.match(h,/data-vtut="max"/);assert.match(h,/1\/2/);assert.match(h,/題/);assert.match(h,/「攻撃」を押す/);assert.doesNotMatch(h,/長い説明/);assert.doesNotMatch(h,/data-vtut="next"/,'a step still to be done has no 次へ');
});
test('a new step does not open the box over the field: its line flashes, and pressing the line opens it',()=>{
 run('vtutGo(1)');assert.equal(run('vtut.min'),true);assert.match(run(`boxes['#vtut'].html`),/2\/2/);assert.match(run(`boxes['#vtut'].html`),/--new:/);
 run('vtut.min=false;vtutRender()');assert.match(run(`boxes['#vtut'].html`),/tut-text/);run('helpOperate()');assert.equal(run('vtut.min'),true,'a pad has no place on the screen');
});
test('nothing a step needs is lost while folded: every step of the three guides can be gone on from',()=>{
 for(const l of ['VTUT_STEPS',"CAMP_HELM_STEPS('トーロン','M10-325')",'CAMP_MOCK_STEPS']){
  const r=plain(run(`${l}.map((s,i,all)=>{Object.assign(vtut,{on:true,min:true,i,steps:all.map(q=>({...q,focus:null,done:()=>true})),kicker:'',advAt:0});vtutRender();return [!!s.last,!!s.adv,boxes['#vtut'].html.includes('data-vtut="next"')];})`));
  for(const [i,[last,,next]] of r.entries())assert.equal(next,!last,`${l} ${i+1}`);
 }
 run('vtut.on=false');
});
test('the design tutorial: the extra button and 次へ stand beside the line, and what to press stays marked',()=>{
 run(`tut.on=true;tut.min=false;tut.i=1;globalThis.t0=TUT_STEPS[1];globalThis.keep={...t0};ship={_geoProxy:{}};t0.extra={label:'中を指揮区画にする',show:()=>true};t0.done=()=>false;tutRender();helpOperate(at(null))`);
 assert.equal(run('tut.min'),true);let h=run(`boxes['#tut'].html`);assert.match(h,/data-tut="max"/);assert.match(h,/data-tut="extra"[^>]*>中を指揮区画にする/);assert.doesNotMatch(h,/data-tut="next"/);
 run(`t0.done=()=>true;t0.extra=null;tutRender()`);h=run(`boxes['#tut'].html`);assert.match(h,/data-tut="next"/);
 run(`globalThis.marked=[];document.querySelectorAll=s=>s==='.tut-focus'?[]:[{classList:{add:()=>marked.push(s)}}];tutDecorate();document.querySelectorAll=()=>[]`);assert.ok(run('marked.length')>0,'marked while folded');
 run('Object.assign(t0,keep);tut.on=false;tut.min=false;ship=null');
});
test('the captions fold too, but not in the ride, where nothing is operated; the guide after folded captions begins folded',()=>{
 run(`camp.fly={};campSay([['副官','一'],['副官','二']]);helpOperate(at(null))`);assert.equal(run('!!camp.talk.min'),false);
 run(`camp.fly=null;helpOperate(at('#campBox'))`);assert.equal(run('!!camp.talk.min'),false);run('helpOperate(at(null))');assert.equal(run('camp.talk.min'),true);
 const h=run(`boxes['#campBox'].html`);assert.match(h,/data-camp-act="talk"/);assert.match(h,/data-camp-act="next"/);assert.doesNotMatch(h,/一/);
 run(`globalThis.told=[];camp.talk.at=i=>told.push(i);camp.talk.told=0;camp.talk.min=false;campTalkShow()`);assert.deepEqual(plain(run('told')),[],'opening it again tells the view of no new line');
 run('helpOperate(at(null));campTalkNext()');assert.equal(run('camp.talk.min||camp.folded'),false,'the next line is shown whole');
 run('helpOperate(at(null));campTalkNext()');assert.equal(run('camp.talk'),null);run(`campGuide('K',[{title:'題',text:'文',done:()=>false,last:true}])`);assert.equal(run('vtut.min'),true);
 run(`campSay([['副官','一']]);campHush();campGuide('K',[{title:'題',text:'文',done:()=>false,last:true}])`);assert.equal(run('vtut.min'),false);run('vtut.on=false');
});
test('a countdown in the box changes its words in place: the button under the finger is not taken away',()=>{
 run(`globalThis.n=9;open([{title:'題',text:'文',done:()=>false,last:true,focus:()=>({wait:'あと '+n})}]);helpOperate(at(null));globalThis.b0=boxes['#vtut'].sets;n=8;vtut.last='';vtutTick()`);
 assert.equal(run(`boxes['#vtut'].sets`),run('b0'));assert.equal(run(`boxes['#vtut'].words`),'あと 8');
 run('vtut.min=false;vtutRender();b0=boxes["#vtut"].sets;n=7;vtutTick()');assert.equal(run(`boxes['#vtut'].sets`),run('b0'));assert.equal(run(`boxes['#vtut'].words`),'あと 7');run('vtut.on=false');
});
test('a touch while the view is still loading does not fold a help that has not been seen',()=>{
 run(`open([{title:'題',text:'文',done:()=>false,last:true}]);voy.loading=true;helpOperate(at(null))`);assert.equal(run('vtut.min'),false);run('voy.loading=false;helpOperate(at(null))');assert.equal(run('vtut.min'),true);run('vtut.on=false');
});
test('the clock pressed while the folded captions hold it: they are opened, so that the player sees what it waits for',()=>{
 run(`voy.camp=camp;camp.stage='mock';camp.ready=true;campSay([['副官','一'],['副官','二']]);helpOperate(at(null));voy.w={units:new Map(),campaign:{field:0}};voy.speed=0;campTick()`);assert.equal(run('camp.talk.min'),true);
 run('voy.speed=1;campTick()');assert.equal(run('camp.talk.min'),false);assert.equal(run('voy.speed'),0);run('campHush();voy.camp=null;camp.stage=null;camp.ready=false');
});
test('the ground exercise: its list of steps folds to the step at hand and opens again',()=>{
 run(`globalThis.huds=0;globalThis.h0=gdHud;gdHud=()=>{huds++;};GV.drill=true;GV.drillMin=false;GV.b={};helpOperate(at('.gnd-drill'))`);assert.equal(run('GV.drillMin'),false);
 run('helpOperate(at(null));helpOperate(at(null))');assert.equal(run('GV.drillMin'),true);assert.equal(run('huds'),1,'drawn once');run('gdHud=h0;GV.drill=false;GV.b=null');
 const line=run(`helpPill('gv','2/6','部隊を移動させる','',false)`);assert.match(line,/data-gv="max"/);assert.match(line,/2\/6/);
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(app,/if \(a === 'max'\) \{ GV\.drillMin = false; gdHud\(\); return; \}/);assert.match(app,/GV\.drill = !!opt\.drill;GV\.drillMin = false;/);
});
test('a pad folds it by flying and looking about, not by moving its cursor to the help',()=>{
 const go=(ctx,ax)=>run(`tut.on=true;tut.min=false;tut.i=0;globalThis.c0=padContext;padContext=()=>${JSON.stringify(ctx)};try{PAD_HOST.analog({moveX:0,moveY:0,lookX:0,lookY:0,...${JSON.stringify(ax)}},{},.016,${JSON.stringify(ctx)},{})}catch(e){};padContext=c0;tut.min`);
 assert.equal(go('design',{moveX:1}),false);assert.equal(go('design',{lookX:1}),true);assert.equal(go('pilot',{moveX:1}),true);assert.equal(go('title',{lookX:1}),false);run('tut.on=false;tut.min=false');
});
test('touch, wheel, keys and the pad are all listened to, before the screens\' own handlers',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(app,/for \(const k of \['pointerdown', 'wheel'\]\) document\.addEventListener\(k, e => helpOperate\(e\.target\), \{capture: true, passive: true\}\);/);
 assert.match(app,/document\.addEventListener\('keydown', e => \{[^\n]*helpOperate\(e\.target\); \}, true\);/);assert.match(app,/if \(\(ctx === 'pilot' \|\| ctx === 'spectate'\) && typeof helpOperate === 'function'\) helpOperate\(P\.cursorOver\(\) \|\| document\.activeElement\);/);
});
test('the design tutorial has a row of its own when folded and lies over the readouts when open',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),css=fs.readFileSync(path.join(root,'js/design-ui.css'),'utf8');
 assert.match(app,/document\.body\.classList\.toggle\('tut-min',!!tut\.min\)/);assert.match(app,/classList\.remove\('tut-on','tut-min'\)/);
 const z=q=>+css.match(new RegExp(q+'\\{[^}]*z-index:(\\d+)'))[1];assert.ok(z('#tut')>z('\\.design-readouts')&&z('#tut')>z('#designInfoWindow')&&z('#tut')<z('#dock'));
 assert.match(css,/body\.designer-ui\.tut-min #designInfoWindow\{top:9\dpx/);assert.match(css,/body\.designer-ui\.tut-min \.design-readouts\{top:92px/);
});
test('with the orders window over the view the line keeps clear of the ship\'s card; a map in place of the view does not hold it there',()=>{
 const place=(orders,over3d,opsWin)=>run(`(()=>{const el={hidden:false,style:{top:''},classList:{contains:()=>false},getBoundingClientRect:()=>({left:60,right:300,height:36})},bar={left:60,right:400,top:6,bottom:84,width:340,height:78},q0=document.querySelector;try{document.querySelector=s=>s==='#vtut'?el:/th-bar/.test(s)?{getBoundingClientRect:()=>bar}:null;vtut.min=true;trial.on=true;Object.assign(voy,{orders:${orders},over3d:${over3d},opsWin:${opsWin}});helpPlace();}finally{document.querySelector=q0;vtut.min=trial.on=voy.orders=voy.over3d=voy.opsWin=false;}return el.style.top;})()`);
 assert.equal(place(false,false,false),'90px');assert.equal(place(true,true,false),'90px');assert.equal(place(true,true,true),'');assert.equal(place(true,false,false),'');
});
test('a long line of what to do now takes a second row in the pill: its end is the countdown',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');assert.match(html,/\.tut-pill em\{[^}]*white-space:normal[^}]*-webkit-line-clamp:2/);
});
