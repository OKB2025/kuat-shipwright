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
 run('camp.folded=true;campHush()');run(`campGuide('K',[{title:'題',text:'文',done:()=>false,last:true}])`);assert.equal(run('vtut.min'),true);
 run(`campSay([['副官','一']]);campHush();campGuide('K',[{title:'題',text:'文',done:()=>false,last:true}])`);assert.equal(run('vtut.min'),false);run('vtut.on=false');
});
test('a countdown in the box changes its words in place: the button under the finger is not taken away',()=>{
 run(`globalThis.n=9;open([{title:'題',text:'文',done:()=>false,last:true,focus:()=>({wait:'あと '+n})}]);helpOperate(at(null));globalThis.b0=boxes['#vtut'].sets;n=8;vtut.last='';vtutTick()`);
 assert.equal(run(`boxes['#vtut'].sets`),run('b0'));assert.equal(run(`boxes['#vtut'].words`),'あと 8');
 run('vtut.min=false;vtutRender();b0=boxes["#vtut"].sets;n=7;vtutTick()');assert.equal(run(`boxes['#vtut'].sets`),run('b0'));assert.equal(run(`boxes['#vtut'].words`),'あと 7');run('vtut.on=false');
});
test('touch, wheel, keys and the pad are all listened to, before the screens\' own handlers',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(app,/for \(const k of \['pointerdown', 'wheel'\]\) document\.addEventListener\(k, e => helpOperate\(e\.target\), \{capture: true, passive: true\}\);/);
 assert.match(app,/document\.addEventListener\('keydown', e => \{[^\n]*helpOperate\(e\.target\); \}, true\);/);assert.match(app,/press\(a, ctx, P, repeat\) \{\n    if \(ctx !== 'title'\) helpOperate\(document\.activeElement\);/);
});
