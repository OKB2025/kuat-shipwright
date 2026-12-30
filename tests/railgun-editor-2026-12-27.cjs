'use strict';
// 2026-12-27 (user「レールガンもレーザー砲同様に編集可能にして」; docs/railgun-editor-2026-12-27.md): a railcannon or a howitzer is set like a laser, before it is placed and after: bore and barrel, then charge, time between shots, shell and rounds.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);},rel=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e*Math.abs(b),`${a} is not ${b}`);
const gun=(boreM,barrelM,fire)=>C.fitSpec({k:'claser',a:2,boreM,barrelM,fire:C.normalizeFire('claser',fire)});
// The panel's own code with a page that holds only what it writes to.
function panel(ship={fits:[],parts:[]},sel=null){
 const nodes={},x=vm.createContext({C,ship,structuredClone,S:null,document:{querySelector:s=>nodes[s]||null},num:(v,d=0)=>Number(v).toLocaleString('en-US',{maximumFractionDigits:d}),esc:String,T:s=>s,fW:v=>v.toPrecision(3)+' W',craftIonBoxText:String,craftIonSummary:String,st:{tab:sel?'edit':'new',sel:sel?{list:'fits',id:sel.id}:null,fit:'claser',craftLaser:{}},selItem:()=>sel,curFit:()=>'claser',log:[]});
 vm.runInContext(`const beginDrag=n=>log.push(n),endDrag=()=>log.push('end'),touch=()=>{},scheduleStats=()=>{},renderPanel=()=>log.push('render'),requestDraw=()=>{},editSel=fn=>{fn(selItem());};st.listPreset=null;st.gunPlain=null;`+cut('function listPresetSet(','function listPresetPick(')+cut('function craftLaserOptions(','// 2026-11-26 A launcher\'s magazine')+cut('function craftLaserHTML(','function applyFitTemplate('),x);
 return {x,nodes,html:()=>vm.runInContext("craftLaserHTML(st.tab==='edit'?selItem():{k:'claser'})",x),change:(k,v)=>vm.runInContext(`changeCraftLaser(${JSON.stringify(k)},${JSON.stringify(v)})`,x),next:()=>plain(vm.runInContext("({k:'claser',...craftLaserOptions('claser')})",x)),pick:id=>vm.runInContext(`listPresetSet(${JSON.stringify(id)})`,x)};
}
const keys=h=>[...h.matchAll(/data-claser="([^"]+)"/g)].map(m=>m[1]);

test('every railcannon and howitzer of the list is set before it is placed, bore and barrel first as a laser\'s',()=>{
 const shells=C.LIST_PRESETS.filter(q=>['rail','howitzer'].includes(q.type));assert.ok(shells.length>=7);assert.ok(shells.some(q=>q.id==='gunRailgunHeavy'));
 for(const q of shells){const p=panel();p.pick(q.id);const h=p.html();assert.deepEqual(keys(h),['boreM','barrelM','fireCharge','fireEvery','fireSlug','fireRounds'],q.id);assert.doesNotMatch(h,/レーザー/);
  p.change('boreM',.4);p.change('barrelM',12);p.change('fireEvery',9);p.change('fireCharge',.5);p.change('fireSlug',1.5);p.change('fireRounds',7);p.change('fireShell','solid');
  const f=p.next(),r=C.fitSpec(f).gunRule;assert.equal(r.mode,q.type);assert.deepEqual([r.boreM,r.barrelM,r.rail.everyS,r.rail.charge,r.rail.slugK,r.rail.shell.kind,C.shellRoundsOwn(f)],[.4,12,9,.5,1.5,'solid',7],q.id);assert.equal(f.fire.recoil,true,'what was set stays');
 }
 // The laser keeps its own panel, and its settings come back after a railcannon was picked.
 const p=panel();p.change('boreM',.2);p.pick('gunRail');assert.match(p.html(),/砲身と砲弾/);p.pick(null);assert.equal(p.next().boreM,.2);assert.match(p.html(),/レーザー砲身/);assert.deepEqual(keys(p.html()),['boreM','barrelM','ionBoxM3']);
});

test('a placed one is set the same way, and what follows is told as it moves',()=>{
 const f={id:5,k:'claser',a:2,boreM:.28,barrelM:8,fire:{mode:'rail',shell:'proton',group:2}},p=panel({fits:[f],parts:[]},f);assert.deepEqual(keys(p.html()),['boreM','barrelM','fireCharge','fireEvery','fireSlug','fireRounds']);
 for(const k of keys(p.html()))p.nodes[`[data-claser-out="${k}"]`]={};p.nodes['[data-claser-facts]']={};const facts=()=>p.nodes['[data-claser-facts]'].innerHTML;
 p.change('boreM',.3);assert.equal(p.nodes['[data-claser-out="fireSlug"]'].textContent,'1.2 m','a wider bore makes the shell longer');const a=facts();p.change('barrelM',16);assert.notEqual(facts(),a);p.change('fireCharge',.4);assert.match(p.nodes['[data-claser-out="fireCharge"]'].textContent,/^40%/);
 assert.deepEqual(plain(f.fire),{group:2,mode:'rail',shell:'proton',charge:.4});for(const word of ['威力','弾の重さ','初速','射程','使う電力','発熱','反動','砲の重さ','砲の大きさ','値段'])assert.ok(facts().includes(word),word);
 p.change('fireCharge',1);assert.equal(f.fire.charge,undefined,'the standard is not written');p.change('fireCharge',9);assert.equal(f.fire.charge,undefined,'a railcannon has no more than its barrel takes');
 // A gun that is no shell gun takes none of it.
 const l={id:6,k:'claser',a:2,boreM:.2,barrelM:3},q=panel({fits:[l],parts:[]},l);q.change('fireCharge',.5);assert.equal(l.fire,undefined);
});

test('the figures follow from the settings',()=>{
 const base=gun(.28,8,{mode:'rail'}),q=base.gunRule.rail,kg=q.shell.kg;
 {const d=gun(.56,8,{mode:'rail'}),r=d.gunRule.rail;rel(r.shell.kg,8*kg);assert.ok(d.gunRule.shotKt>7*base.gunRule.shotKt&&r.kgms>q.kgms&&r.mps<q.mps&&d.mass>base.mass&&d.hm>base.hm&&C.fitBuildCost({k:'claser'},d)>C.fitBuildCost({k:'claser'},base),'a wider bore');}
 {const d=gun(.28,16,{mode:'rail'}),r=d.gunRule.rail;assert.equal(r.shell.kg,kg);assert.ok(r.mps>q.mps&&d.gunRule.rangeM>base.gunRule.rangeM&&r.kgms>q.kgms&&r.eff<q.eff&&d.power>base.power&&d.fm===16,'a longer barrel');rel(d.mass,2*base.mass,1e-6);}
 {const d=gun(.28,8,{mode:'rail',charge:.25}),r=d.gunRule.rail;assert.equal(r.shell.kg,kg);assert.ok(r.mps<q.mps&&d.gunRule.rangeM<base.gunRule.rangeM&&r.kgms<q.kgms&&r.eff>q.eff&&d.power<base.power/3,'a smaller charge');rel(d.mass,base.mass);}
 {const d=gun(.28,8,{mode:'rail',everyS:3});rel(d.power,2*base.power);assert.equal(gun(.28,8,{mode:'rail',everyS:.5}).gunRule.rail.everyS,.5);}
 // A howitzer throws far with more, near with less; the shell is the same.
 const h=k=>gun(.3,6.6,{mode:'howitzer',charge:k}).gunRule.rail;assert.ok(h(4).lob.rangeM>2.5*h(1).lob.rangeM&&h(.25).lob.rangeM<.6*h(1).lob.rangeM);/* 2026-12-30 through the air, over a round world (docs/railgun-reach-2026-12-30.md) */assert.equal(h(4).shell.kg,h(1).shell.kg);
});

test('the charge is kept with the design and in the records of the battles; a gun without it is what it was',()=>{
 const f={k:'claser',fire:{mode:'rail',charge:.5}},n=C.normalizeFire('claser',f.fire);assert.equal(n.charge,.5);assert.deepEqual(plain(C.normalizeFire('claser',n)),plain(n));assert.equal(C.normalizeFire('claser',{mode:'rail',charge:0}).charge,undefined);assert.equal(C.normalizeFire('claser',{hz:2,charge:.5}).charge,undefined);
 assert.equal(C.normalizeFire('claser',{mode:'howitzer',charge:9}).charge,4);assert.equal(gun(.28,8,{mode:'rail'}).gunRule.rail.charge,undefined);
 const s=C.newShip({L:60,W:30,H:20,assembly:true},'t');s.parts=[{id:1,k:'struct',form:'box',c:[0,0,0],s:[40,20,12]}];s.fits=[{id:2,k:'claser',a:2,p:[10,6,0],n:[0,1,0],boreM:.4,barrelM:9,fire:{mode:'rail',shell:'proton',charge:.5}}];s.nextId=3;const back=C.deserialize(plain(C.serialize(s))).fits[0];assert.equal(back.fire.charge,.5);assert.deepEqual([back.boreM,back.barrelM],[.4,9]);
 const rows=C.craftGunMounts(s);assert.ok(JSON.stringify(rows).includes('"charge":0.5'),JSON.stringify(rows).slice(0,300));
});

test('its model goes by its bore and its barrel',()=>{
 const x=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});const [K,G]=vm.runInContext('[Core,Gfx]',x);
 const box=(boreM,barrelM)=>{const f={id:1,k:'claser',a:2,p:[0,0,0],n:[0,1,0],boreM,barrelM,ped:0,base:0,low:0,fire:K.normalizeFire('claser',{mode:'rail'})},lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9],seen=new Set(),walk=v=>{if(!v||typeof v!=='object'||seen.has(v))return;seen.add(v);if(v.pos&&ArrayBuffer.isView(v.pos)){const n=(v.n||0)*3||v.pos.length;for(let i=0;i<n;i++){lo[i%3]=Math.min(lo[i%3],v.pos[i]);hi[i%3]=Math.max(hi[i%3],v.pos[i]);}return;}if(ArrayBuffer.isView(v))return;for(const k of Object.keys(v))walk(v[k]);};walk(G.meshFits({fits:[f],parts:[]},null,null,[f]));return hi.map((h,i)=>h-lo[i]).sort((a,b)=>b-a);};
 const a=box(.28,8),long=box(.28,16),wide=box(.56,8);rel(long[0],2*a[0],.05);rel(long[1],a[1],.05);rel(wide[1],2*a[1],.05);rel(wide[0],a[0],.05);
});

test('every new text reads in English',()=>{
 const x=vm.createContext({console,navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});const jp=/[぀-ヿ㐀-鿿]/,ok=s=>{const o=x.KSI18n.t(s);assert.doesNotMatch(o,jp,s+' => '+o);};
 for(const [boreM,barrelM,fire,mass]of [[.28,8,{mode:'rail'}],[1.2,40,{mode:'howitzer',slugK:3,charge:2},8e4],[.05,1,{mode:'rail',shell:'solid'}],[.75,14.5,{mode:'rail'},580]]){const f={id:5,k:'claser',a:2,boreM,barrelM,fire},p=panel({fits:[f],parts:[]},f);if(mass)p.x.S={mass};for(const t of p.html().split(/<[^>]*>/))if(t.trim())ok(t.trim());}
 ok('砲身と砲弾を調整');ok('撃ち方の細かい設定（照射の長さ、照射の間隔）は、設置した砲を選んで「撃ち方」で変えられます。');
});
