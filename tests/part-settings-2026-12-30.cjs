'use strict';
// 2026-12-30 設定 and 形 of the opened part, on the shelf (docs/part-settings-2026-12-30.md). The table of places is taken out of app.js and run against the controls the old window really draws.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const app=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../js/design-ui.css'),'utf8'),en=fs.readFileSync(path.join(__dirname,'../js/lang-en.js'),'utf8');
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
const BLOCK=cut('// ---------- 設定 and 形 on the shelf','// ---------- joints, traverse mounts and triggers in the design screen'),TABLES=cut('const DSET_AT=','Object.assign(DS_ICON');
const plain=x=>JSON.parse(JSON.stringify(x)),tables=()=>plain(vm.runInNewContext(`${TABLES};({at:DSET_AT,sl:DSET_SL,order:DSET_ORDER,names:DSET_NAMES})`));
const el=(dataset,o={})=>({dataset,id:o.id||'',closest:s=>o.in===s?{}:null});
const place=(e,cls)=>{const x=vm.createContext({e,cls});vm.runInContext(TABLES+cut('function dsetPlace(','const dsetText='),x);return plain(vm.runInContext('dsetPlace(e,cls)',x));};
const S={struct:'struct',hull:'hull',gun:'gun',wing:'wing',joint:'joint',room:'room'};

test('every control the window draws has a place: its own, or 「そのほか」',()=>{
 assert.deepEqual(place(el({structureFaceArmor:'top'}),S.struct),['set','装甲']);assert.deepEqual(place(el({sl:'fireHz'}),S.gun),['set','撃ち方']);assert.deepEqual(place(el({station:'1',axis:'1'}),S.hull),['form','断面']);
 assert.deepEqual(place(el({yardfaction:'x'}),S.hull),['ship','陣営']);assert.deepEqual(place(el({sl:'mo-0-a'}),S.joint),['set','動き']);assert.deepEqual(place(el({},{id:'btnClear'}),S.hull),['set','付け方']);
 assert.deepEqual(place(el({somethingNew:'1'}),S.room),['set','そのほか']);assert.deepEqual(place(el({sl:'somethingNew'}),S.room),['set','そのほか']);assert.equal(place(el({ed:'dup'}),S.room),null);assert.equal(place(el({sl:'ex'}),S.room),null);
});
test('the same control stands under a name that fits the kind of part',()=>{
 assert.deepEqual(place(el({partpaint:''}),S.struct),['set','外板と色']);assert.deepEqual(place(el({partpaint:''}),S.wing),['set','色']);assert.deepEqual(place(el({partpaint:''}),S.room),['set','名前と色']);
 assert.deepEqual(place(el({replacement:''}),S.struct),['set','働き']);assert.deepEqual(place(el({replacement:''}),S.room),['set','種類']);assert.deepEqual(place(el({designAction:'x'}),S.room),['set','収め方']);assert.deepEqual(place(el({designAction:'x'}),S.gun),['set','付け方']);
});
test('what changes the shape is under 形, never under 設定; what belongs to the whole ship is under 艦の設定',()=>{
 const {at,sl}=tables();for(const k of ['editform','sec','loft','addloft','station','outline','addvertex','chamfer','aeropreset','hullshapetool','meshconvert','roomoutline'])assert.match(at[k],/^form:/,k);for(const k of ['deckSlope','aftWidth','corner','deckWidth','eangle0','ridge'])assert.match(sl[k],/^form:/,k);
 for(const k of ['yardfaction','yarddoc','yardpaint','yardlights','yardengine'])assert.match(at[k],/^ship:/,k);for(const k of Object.keys(at))if(!/^(yard|facedit)/.test(k))assert.doesNotMatch(at[k],/^ship:/,k);
});
test('every group has its place in the row of names',()=>{
 const {at,sl,order}=tables(),kinds=Object.values(S);for(const [k,v] of [...Object.entries(at).map(([k,v])=>[{[k]:'1'},v]),...Object.entries(sl).map(([k,v])=>[{sl:k},v])])if(v)for(const cls of kinds){if(k.dsetTool)continue;const p=place(el(k),cls);if(['set','form','ship'].includes(p[0]))assert.ok(order[p[0]].includes(p[1]),`${JSON.stringify(k)} ${p}`);else assert.ok(['turn','size'].includes(p[0]));}
});
test('the tools with lists of their own, and choosing several, have a way in',()=>{
 for(const [k,at] of [['shiparmor','set,装甲'],['paint','set,外板と色'],['battery','set,働き'],['carve','form,削る'],['hull','form,削る']])assert.equal(String(place(el({dsetTool:k}),S.hull)),at,k);assert.equal(String(place(el({dsetMulti:''}),S.room)),'set,付け方');
 const open=cut('function designUIContextOpen(','\n}');for(const k of ['shiparmor','paint','battery','carve','hull'])assert.ok(open.includes(`'${k}'`),k);
});
test('other screens that lead to a part\'s settings open the shelf, not the long window',()=>{
 for(const f of ['function designUIInfoEdit(','function motionOpen(','function zoneGuide(','function openLayoutTarget(','function campPick('])assert.match(cut(f,'\n}'),/dsEditShelf\(/,f);
});
test('names and groups are in English too',()=>{
 const {order,names}=tables(),miss=[...new Set([...Object.values(order).flat(),...Object.values(names),'設定','形','艦の設定','まとめる','見る','戻す','そろえる','操作','切替','説明と数値'])].filter(w=>!en.includes(`"${w}":`));assert.deepEqual(miss,[]);
});
test('a press goes to the window\'s own control, which keeps the rules; nothing is changed past it',()=>{
 assert.doesNotMatch(BLOCK,/mutate\(/);assert.match(BLOCK,/el\.click\(\);dsetAfter\(\);/);assert.match(BLOCK,/dispatchEvent\(new Event\('change'/);
});
test('all faces at once are one step back, whatever stood in the stack before',()=>{
 for(const before of [[],['a'],['a','b']]){const stack=[...before],faces=['top','bottom','fore'].map(k=>({dataset:{structureFaceArmor:k}}));let n=0;const x=vm.createContext({undoStack:stack,updateUndo(){},dset:{face:'all'},$:()=>({querySelectorAll:()=>faces}),dsetPut:()=>stack.push('state'+n++),el:faces[0]});
  vm.runInContext(cut('function dsetWrite(','function dsetInput(')+';dsetWrite(el,1,true)',x);assert.deepEqual(stack,[...before,'state0']);assert.equal(n,3);}
});
test('the shelf opens 設定 and 形 in its own place: the long window has no way in from it',()=>{
 const item=cut('function dsItemHTML(','\n}\n');assert.match(item,/b\('set','set','設定'\)/);assert.match(item,/b\('shape','shape','形'\)/);assert.doesNotMatch(item,/編集/);const press=cut('function dsPress(','\n}\n');assert.match(press,/k==='set'\)dsetOpen\('set'\)/);
 assert.match(css,/ds-item\.ds-set \.main\{--ds-h:284px\}/);
});
test('Esc and the gamepad\'s back go one level back before the part is let go',()=>{const e=cut('function dsEscape(','\n}');assert.ok(e.indexOf('dsetBack()')>0&&e.indexOf('dsetBack()')<e.indexOf("dsPress('deselect')"));});
