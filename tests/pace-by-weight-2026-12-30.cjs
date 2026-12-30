// 2026-12-30 (user「自作設計の計算中に落ちる現象がやはり起きるので重さに合わせて読み込み速度を下げる形にできない？」, docs/pace-by-weight-2026-12-30.md) How long one Worker works on a phone goes by the weight of the design,
// and a design in whose making the page was ended is worked out more carefully from then on.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(__dirname,'..'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
const store=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>{m.set(k,String(v));},removeItem:k=>{m.delete(k);}};};
const page=({phone=true,version='abcdef0123',kept=store(),tab=store(),ship=null}={})=>{const cx={window:{sessionStorage:tab,KS_FILES:{hashes:{'js/app.js':version}}},localStorage:kept,ship,heavyPage:()=>phone,esc:s=>String(s),addEventListener(){},C:{clamp:(v,a,b)=>Math.min(b,Math.max(a,v))}};
 return {kept,tab,...vm.runInNewContext('(()=>{'+cut('const PACE_PEAK=','function onEngineWorked(')+cut("const PAGE_STAGE='yard.pageStage'",'// While a design opens,')+';return {pace:designPace,care:designCare,set:careSet,names:careNames,stage:pageStage,read:pageStageRead,list:careList};})()',cx)};};
test('the heavier the design, the shorter one Worker works; the bounds hold',()=>{
 const {pace}=page(),mc=pace(1.6e6,60),guns=pace(1.4e6,952),small=pace(3e5,4),huge=pace(9e6,3000);
 assert.ok(small.ms>=mc.ms&&mc.ms>guns.ms&&guns.ms>huge.ms,[small.ms,mc.ms,guns.ms,huge.ms].join());assert.ok(small.ms<=16000&&huge.ms>=4000*.6);
 for(const [text,n] of [[1.6e6,60],[1.4e6,952],[2.5e6,1087]]){const p=pace(text,n);assert.ok(p.held+p.ms*.06<=2000+1,'up to the peak that is meant');const a=pace(text,n,1),b=pace(text,n,2);assert.ok(p.ms>a.ms&&a.ms>b.ms&&p.rest<a.rest&&a.rest<b.rest);}
});
test('a design whose making ended the page is worked out carefully from then on, by its number or its name, on phones',()=>{
 const kept=store(),tab=store(),own={saveId:'s1',name:'自作'};const a=page({kept,tab,ship:own});assert.equal(a.care(own),0);a.stage('edit');
 const b=page({kept,tab});assert.match(b.read(),/自作.*次からゆっくり慎重に計算します/);assert.equal(b.care(own),2);assert.equal(b.care({name:'自作'}),2,'brought in again as a file');assert.equal(b.care({saveId:'s2',name:'別の艦'}),0);assert.equal(page({kept,phone:false}).care(own),0);
 b.set(b.names(own),1);assert.equal(b.care(own),1,'opened well');assert.equal(page({kept,version:'999999'}).care(own),0,'another version of the game begins anew');
});
test('an ordinary leave marks nothing; the list stays short and a broken one is none',()=>{
 const kept=store(),tab=store(),a=page({kept,tab,ship:{name:'x'}});a.stage('open');a.stage(null);assert.equal(page({kept,tab}).read(),'');assert.equal(a.care({name:'x'}),0);
 for(let i=0;i<90;i++)a.set(['='+i],2);assert.ok(Object.keys(a.list().of).length<=60);assert.equal(a.care({name:'89'}),2);kept.setItem('yard.careful','{nonsense');assert.equal(a.care({name:'89'}),0);
});
