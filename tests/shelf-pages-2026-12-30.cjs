// The shelf's pages: 設置一覧 and 性能 in the shelf's place (2026-12-30): docs/shelf-pages-2026-12-30.md
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path');
const {setup,C,fn,plain}=require('./helpers/immediate-design-ui.cjs');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),css=fs.readFileSync(path.join(root,'js/design-ui.css'),'utf8');
const block=app.slice(app.indexOf('const DS_ZONED='),app.indexOf('// ---- 性能: the hexagon'));
function stage(){
 const r=setup();r.context.StrictCore=C;for(const [n,v] of Object.entries({esc:"x=>String(x)",num:"v=>String(v)",CMD_LABEL:"'指揮'",dsOn:'()=>true',dsIcon:"()=>'<svg></svg>'",palIcon:"()=>'<i></i>'",log:'[]',toast:'t=>log.push(t)',armorListHTML:`()=>designUI.space==='exterior'?'<div class="pgroup" id="armor-list">外</div>':''`,syncHud:'()=>{}',refreshOverlay:'()=>{}',requestDraw:'()=>{}',renderPanel:'()=>{}',edName:'g=>g.name',xfCache:'null',voy:'{open:false}',T:'x=>x',xfReset:'()=>{}'}))if(r.run(`typeof ${n}`)==='undefined')r.run(`var ${n}=${v};`);r.run(`
 st.xf={preview:null,d:[0,0,0]};Object.assign(designUI,{layout:'list',drawer:true,armed:false,space:'exterior'});
 ship.parts=[{id:1,k:'struct',form:'box',c:[0,0,0],s:[100,100,100]},{id:2,k:'cargo',c:[-20,0,0],room:[4,4,4],d:4},{id:3,k:'cargo',c:[20,0,0],room:[4,4,4],d:4},{id:4,k:'battery',c:[0,0,0],d:2},{id:5,k:'struct',form:'box',c:[60,0,0],s:[10,10,10],tw:6},{id:6,k:'struct',form:'box',c:[60,0,9],s:[10,10,10],tw:5}];
 ship.fits=[{id:11,k:'pd',p:[0,50,0]},{id:12,k:'pd',p:[9,50,0]}];ship.hatches=[];ship.nextId=20;ship.groups=[{id:8,name:'砲郭',parts:[5,6],fits:[12],groups:[]}];
 st.edOpen={};st.sel=null;st.multi={parts:new Set(),fits:new Set()};st.mirror=true;st.vmirror=false;st.editTool='select';
 var dshelf={thumbs:new Map()};var selClr=()=>{st.multi={parts:new Set(),fits:new Set()};st.sel=null;};designUIOpen=k=>{log.push('open '+k);};designUISpace=s=>{designUI.space=s;selClr();log.push('space '+s);};`);
 for(const n of ['designEntityEditable','designCapability','edGroups','edGroup','edParent','edLeaves','edCategory','edRowShown','selN','selClear','selFind','multiLinked','selExpand','selHasAll','selSync'])if(!r.run(`typeof ${n}==='function'`))r.run(n==='selHasAll'?app.split('\n').find(l=>l.startsWith('const selHasAll=')):fn(n));
 r.run(block.replaceAll('selClear(','selClr('));return {r,run:s=>{const v=r.run(s);return v===undefined?v:plain(v);}};
}
const names=(run,e='dslView().rows')=>run(`${e}.map(e=>[e.key,e.n])`);
test('one picture for each kind of both spaces, those in a group counted too, then the groups',()=>{
 const {run}=stage(),rows=names(run);assert.deepEqual(rows.map(q=>q[1]).slice(0,1),[2]);const by=Object.fromEntries(rows);
 assert.equal(by['k:exterior:fits:pd:'],2);assert.equal(by['k:exterior:parts:struct:'],3);assert.equal(by['k:interior:parts:cargo:'],2);assert.equal(by['g:8'],3);assert.equal(rows[rows.length-1][0],'g:8');assert.equal(run('designUI.space'),'exterior','looking does not switch the space');
});
test('a press selects all of the kind and goes in; a press there selects the one (with its twin)',()=>{
 const {run}=stage();run("dslPress('k:exterior:parts:struct:')");assert.deepEqual(run('[...st.multi.parts].sort()'),[1,5,6]);assert.deepEqual(names(run),[['i:parts:1',1],['i:parts:5',2]],'a pair is one picture');
 run("dslPress('i:parts:5')");assert.deepEqual(run('[...st.multi.parts].sort()'),[5,6]);run("dslDo('up')");assert.equal(run('selN()'),0);assert.equal(run('dsPages.list.path.length'),0);
});
test('a kind with one of it stays in the list; one of the other space takes that space first',()=>{
 const {run}=stage();run("dslPress('k:interior:parts:battery:')");assert.equal(run('designUI.space'),'interior');assert.deepEqual(run('[...st.multi.parts]'),[4]);assert.equal(run('dsPages.list.path.length'),0);
});
test('several: presses add and take away, and do not go in',()=>{
 const {run}=stage();run("dslDo('multi');dslPress('k:exterior:fits:pd:');dslPress('g:8')");assert.equal(run('dsPages.list.path.length'),0);assert.deepEqual(run('[[...st.multi.parts].sort(),[...st.multi.fits].sort()]'),[[5,6],[11,12]]);
 run("dslPress('k:exterior:fits:pd:')");assert.deepEqual(run('[...st.multi.fits]'),[]);
});
test('the search finds a kind by its name and one by its number; the four tools stand there once something is selected',()=>{
 const {run}=stage();run("dsPages.list.find=true;dsPages.list.q='#12'");assert.deepEqual(names(run),[['i:fits:12',1]]);run("dsPages.list.find=false");assert.doesNotMatch(run('dslHTML()'),/data-dsl-do="del"/);
 run("dslPress('g:8')");const h=run('dslHTML()');for(const k of ['move','set','copy','del','up','multi'])assert.ok(h.includes(`data-dsl-do="${k}"`),k);
});
test('a picture is drawn again once the thing has changed, and only so many are kept',()=>{
 const {run}=stage(),a=run("dslPicKey(dslFindIn(dslAll(),'i:parts:1'))");assert.equal(run("dslPicKey(dslFindIn(dslAll(),'i:parts:1'))"),a);run('ship.parts[0].s=[90,100,100]');assert.notEqual(run("dslPicKey(dslFindIn(dslAll(),'i:parts:1'))"),a);
 run("for(let i=0;i<300;i++)dshelf.thumbs.set('own:x'+i,'');dshelf.thumbs.set('fit:pd','keep')");const m=run(`dslPicItem(dslPicKey(dslFindIn(dslAll(),'g:8')))`);assert.equal(m.model.parts.length+m.model.fits.length,3);assert.equal(run('dshelf.thumbs.size'),241);
});
test('the plates of both spaces stand under one heading each, without a second id',()=>{
 const {run}=stage();run("dsPages.list.cat='plates'");const h=run('dslHTML()');assert.match(h,/data-dsl-space="exterior"/);assert.doesNotMatch(h,/id="armor-list"/);
});
test('the pages take the shelf\'s own place and size',()=>{
 assert.match(css,/\.ds-page \.main\{--ds-h:222px\}/);assert.match(css,/\.ds-drawer\.ds-page \.main\{--ds-h:0px;--ds-w:clamp\(226px,26cqw,336px\)\}/);assert.match(css,/html body\.designer-ui\.ds-on:is\(\.ds-on,\.ds-item\) \.main\{--ds-w:clamp\(226px,26cqw,336px\)/,'the shelf\'s own width');
 assert.match(app,/if\(typeof dsPaged==='function'&&dsPaged\(\)\)\{dsPageDraw\(panel\);return;\}/);
});
