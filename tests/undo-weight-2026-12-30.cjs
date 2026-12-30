// 2026-12-30 (docs/undo-weight-2026-12-30.md) The steps of 元に戻す and やり直し are held as what each changed, not as sixty whole designs.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(__dirname,'..'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
const code=cut('const STEP_WHOLE =','function updateUndo() {');
const make=()=>vm.runInNewContext('(()=>{const undoStack=[];'+code+'return {stepText,stepsPack,stepFind,undoStack};})()',{TextEncoder,TextDecoder});
const design=(n=900,name='駆逐艦')=>({name,parts:Array.from({length:n},(_,i)=>({id:i,k:'box',name:'区画'+i,c:[i*1.25,i%7,0],s:[1,2,3],note:i%50?undefined:'🚀印'}))});
const weight=s=>{const seen=new Set();let n=0;const add=q=>{if(seen.has(q))return;seen.add(q);if(typeof q==='string'){n+=q.length*2;return;}n+=q.own.byteLength;if(q.to)add(q.to);};s.forEach(add);return n;};
test('sixty steps of a large design weigh little, and each is the text it was, whichever way it is come to',()=>{
 const {stepText,stepsPack,undoStack:s}=make(),d=design(),was=[];for(let i=0;i<90;i++){const t=JSON.stringify(d);was.push(t);s.push(t);if(s.length>60){s.shift();was.shift();}stepsPack(s);const p=d.parts[(i*37)%900];p.c[0]+=.5;if(i%5===0)p.name='🚀🛰'[i%2?0:1]+i;if(i%11===0)d.parts.push({id:1000+i,k:'gun',c:[i,0,0]});if(i===50)d.name='名前を変えた🛰';}
 assert.equal(s.length,60);assert.ok(was[0].length>50000);assert.ok(weight(s)<was.reduce((n,t)=>n+t.length*2,0)/6,'a sixth at most: '+weight(s));assert.equal(typeof s.at(-1),'string');assert.equal(typeof s.at(-2),'string');
 for(const i of [0,7,31,58,59,30,1])assert.equal(stepText(s[i]),was[i]);while(s.length){assert.equal(stepText(s.pop()),was.pop());stepsPack(s);}
});
test('half a letter is never cut off: two rockets that differ in their second half',()=>{
 const {stepText,stepsPack,undoStack:s}=make(),long='x'.repeat(60000),all=['🚀','🚁','🛰','','🚀🚁'].map(q=>long+q+long);for(const t of [...all,...all])s.push(t);stepsPack(s);assert.deepEqual([...s].map(stepText),[...all,...all]);assert.ok(typeof s[0]==='object');
 const half=long+'\ud83d'+long,o=make();o.undoStack.push(half,half,half);o.stepsPack(o.undoStack);assert.equal(o.stepText(o.undoStack[0]),half,'what is no whole letter is kept as it is');
});
test('a small design\'s steps, and the step before another design was opened, stay what they were',()=>{
 const {stepText,stepsPack,undoStack:s}=make();for(let i=0;i<9;i++)s.push(JSON.stringify(design(20,'小'+i)));stepsPack(s);assert.ok(s.every(q=>typeof q==='string'));
 const a=JSON.stringify(design(900,'甲')),b=JSON.stringify({z:1,...design(1200,'乙'),parts:design(1200).parts.map(p=>({...p,k:'tube',c:[p.id,p.id,p.id]}))}),o=make();o.undoStack.push(a,b,a,b,a);o.stepsPack(o.undoStack);assert.deepEqual([...o.undoStack].map(o.stepText),[a,b,a,b,a]);
});
test('a step that somebody kept hold of is found after it was put by: 取消 in 区画 goes back to where the page was opened, and all faces at once stay one step',()=>{
 const o=make(),{stepFind,stepsPack,undoStack:s}=o,d=design(),step=i=>{d.parts[i].c[0]+=.5;return JSON.stringify(d);};for(let i=0;i<5;i++){s.push(step(i));stepsPack(s);}
 const held=s.at(-1);for(let i=5;i<12;i++){s.push(step(i));stepsPack(s);}assert.equal(typeof s[4],'object','it was put by');assert.equal(s.lastIndexOf(held),-1);assert.equal(stepFind(s,held),4);assert.equal(stepFind(s,s[4]),4);assert.equal(stepFind(s,step(20)),-1);
 const x=vm.createContext({TextEncoder,TextDecoder,o,ship:{},dsPages:{zones:{mark:null}},done:[],endDrag:()=>{},dragSnap:null,renderPanel:()=>{},refreshZoneOverlay:()=>{}});
 vm.runInContext('const {stepFind,undoStack}=o;const undo=()=>done.push(o.stepText(undoStack.pop()));'+cut('function dszMark(','const dszEnds='),x);
 s.length=0;const opened=[];for(let i=0;i<4;i++){const t=step(30+i);opened.push(t);s.push(t);stepsPack(s);}vm.runInContext('dszMark()',x);for(let i=0;i<6;i++){s.push(step(40+i));stepsPack(s);assert.equal(vm.runInContext('dszMark().at',x),4);}
 const first=o.stepText(s[4]);vm.runInContext('dszEnd(false)',x);assert.deepEqual([...x.done],[first],'one undo, to the design as it was when the page was opened');assert.deepEqual([...s].map(o.stepText),opened,'the steps before it stay');
});
