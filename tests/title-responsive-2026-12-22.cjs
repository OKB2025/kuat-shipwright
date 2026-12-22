// 2026-12-22 (user「あとタイトル画面から動かなくなったので確認」): what the interface thread must not do when a ship is opened from the title, and the mark that holds
// the background preparation back after the browser ended the page during it.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
test('the preview draws an R24 launcher without measuring which rounds the ship holds; the Worker\'s mesh draws them',()=>{
 const T=80,s=C.newShip({L:200,W:120,H:T*2,assembly:true},'p');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};
 C.placePart(s,'struct',[100,0,0],[200,120,T],{form:'box'},false);const r=C.placeFit(s,'mslBelly58',[100,T/2,0],[0,1,0],0,false);assert.ok(!r.err,r.err);
 const keep=C.assetLauncherCarriedRounds;let asked=0;C.assetLauncherCarriedRounds=(...a)=>{asked++;return keep(...a);};
 try{
  const preview=G.meshPreview(s,[],[r.fit],{});assert.equal(asked,0,'the preview asks for no rounds');
  const without=preview.previewFits.ni,full=G.meshFits(s,null,null,[r.fit]).ni;assert.ok(asked>0,'the full mesh does');assert.ok(full>without,`rounds are drawn: ${full} > ${without}`);
  assert.ok(preview.previewFits.ni+preview.previewRefFits.ni>0,'the launcher itself is in the preview');
 }finally{C.assetLauncherCarriedRounds=keep;}
});
test('a draft that was not opened shows no 「設計を展開中…」 card when the title is left for a fleet or a mission',()=>{
 const fn=app.slice(app.indexOf('function hideTitle() {'),app.indexOf('\n}',app.indexOf('function hideTitle() {'))+2);
 const run=ship=>{let shown=0;const el={hidden:false},c=vm.createContext({$:()=>el,document:{body:{classList:{remove(){}}}},titleCam:{},view:null,ship,showBusyOverlay(){shown++;},requestDraw(){},renderSpecTargets(){},fitCamera(){}});vm.runInContext(fn+';hideTitle()',c);return shown;};
 assert.equal(run({_deferredPreparation:true}),0);assert.equal(run({}),1,'a ship that is being worked out still shows it');assert.equal(run({_geoProxy:{}}),0);
});
test('the preparation of the title leaves a mark in the tab while it works, takes it away when it rests or the page is left, and is held when it finds one',()=>{
 const at=app.indexOf('const tab=(()=>{try{return window.sessionStorage;}'),block=app.slice(app.lastIndexOf('\n',at)+1,app.indexOf('window.KSPreload=',at));assert.ok(at>0);
 assert.match(block,/if\(mode==='worker'&&!ended&&boot\?\.createBackgroundWorker/,'held when the mark is found');
 const run=(stored,phases)=>{const store=new Map(stored?[['yard.preparing','1']]:[]),on={};const c=vm.createContext({window:{sessionStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}},preparation:null,preparationStatus(){},store,phases});
  vm.runInContext(block.slice(0,block.indexOf('if(mode===')).replace(/const tab=/,'var tab=').replace(/,mark=on/,',mark=globalThis.mark=on').replace('let ended','var ended'),c);const seen=[];for(const p of phases){c.mark(p==='preparing');seen.push(store.has('yard.preparing'));}return {ended:c.ended,phase:c.preparation?.phase,seen};};
 assert.deepEqual(run(false,['preparing','waiting','preparing','complete']).seen,[true,false,true,false]);assert.equal(run(false,[]).ended,false);
 const held=run(true,[]);assert.equal(held.ended,true);assert.equal(held.phase,'held');
 assert.match(app,/addEventListener\('pagehide',\(\)=>mark\(false\)\)/);assert.match(app,/mark\(s\.phase==='preparing'\)/);
});
