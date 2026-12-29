// 2026-12-28 (docs/kept-hit-maps-2026-12-28.md) The hit map of a ship's model is kept on the device beside the model, and the pictures of the waiting screen are shown as they were painted.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),engine=read('js/engine.js'),app=read('js/app.js');
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return s.slice(i,j);};
function store(){
 const cx=vm.createContext({Map,JSON});vm.runInContext(`const disk=new Map();let made=0;const diskGet=async id=>disk.get(id)||null,diskPut=async r=>{disk.set(r.id,r);return true;},geometryRadial=(g,len)=>{made++;return g.none?null:{nLon:2,nLat:1,R:len,r:[g.a,len]};};`
  +cut(engine,'const designHash = ','// Restore completed')+cut(engine,'async function keptRadial(','function geoOut('),cx);
 return s=>vm.runInContext(s,cx);
}
test('the map is made once for a design and read after that',async()=>{
 const run=store(),a=await run("keptRadial('g|k:x|m','design',{a:1},900,true)");assert.deepEqual([...run('disk').keys()],['h|g|k:x|m']);
 const b=await run("keptRadial('g|k:x|m','design',{a:1},900,true)");assert.equal(b,a);assert.equal(run('made'),1);
 await run("keptRadial('g|k:x|m','another design',{a:2},900,true)");assert.equal(run('made'),2,'another design under the same name');
 await run("keptRadial('g|k:x|m','another design',{a:2},901,true)");assert.equal(run('made'),3,'another length');
});
test('nothing is kept where the figures may not be, nor an empty map',async()=>{
 const run=store();await run("keptRadial('g|a|m','d',{a:1},900,false)");assert.equal(run('disk.size'),0);assert.equal(await run("keptRadial('g|b|m','d',{none:1},900,true)"),null);assert.equal(run('disk.size'),0);
});
test('the maps of the bundled ships stay as long as their models do',()=>{
 const re=/if\((\/\^\(\?:h.*?\/)\.test\(m\.id\)\)continue;/.exec(engine);assert.ok(re);const stays=vm.runInNewContext(re[1]);
 for(const id of ['k:venator','g|k:venator|m','h|g|k:venator|m'])assert.ok(stays.test(id),id);for(const id of ['d:1:2','g|d:1:2|m','h|g|d:1:2|m'])assert.ok(!stays.test(id),id);
});
test('a painted still is shown without being turned into a picture file, and none is painted when the player has pictures enough',()=>{
 const src=cut(app,'function loadFrame(','function loadPlace(');let painted=0,drawn=[];
 const node=tag=>({tag,children:[],append(...x){this.children.push(...x);},getContext:()=>({drawImage:c=>drawn.push(c)}),toDataURL(){assert.fail('encoded');}});
 const strip={innerHTML:'',children:[],append(x){this.children.push(x);}},still={cv:{width:480,height:270},cap:'a'};
 const cx=vm.createContext({document:{createElement:node},Image:function(){return node('img');},$:()=>strip,Math,load:{},shots:{list:[]},paintedStills:()=>{painted++;return [still];},loadPlace(){}});
 vm.runInContext(src+';loadFill();',cx);assert.equal(strip.children.length,7);assert.ok(strip.children.every(f=>f.children[0].tag==='canvas'&&f.children[0].width===480));assert.ok(drawn.every(c=>c===still.cv)&&drawn.length===7);
 cx.shots.list=[1,2,3,4].map(i=>({u:'data:'+i,c:''}));painted=0;strip.children=[];vm.runInContext('loadFill();',cx);assert.equal(painted,0);assert.ok(strip.children.every(f=>f.children[0].tag==='img'));
});
