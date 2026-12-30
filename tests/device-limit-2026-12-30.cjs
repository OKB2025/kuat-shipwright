// 2026-12-30 (user「落ちるメモリ量を計測してから端末によって変えるということはできない？」, docs/device-limit-2026-12-30.md) How high the work on a design may go is learned on each device, from the works that went well and those in which the browser ended the page.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(__dirname,'..'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
const code='(()=>{'+cut('const PACE_PEAK=','function onEngineWorked(')+cut("const PAGE_STAGE='yard.pageStage'",'// While a design opens,')+';return {pace:designPace,load:paceLoad,anew:paceAnew,passed:limitPassed,broken:limitBroken,limit:limitRead,stage:pageStage,read:pageStageRead,care:designCare};})()';
const store=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>{m.set(k,String(v));},removeItem:k=>{m.delete(k);}};};
const DAY=864e5,TEXT=1.5e6,own={saveId:'s1',name:'自作'};
// one device: its stores and its clock outlive the page
const device=({memory,phone=true}={})=>{const d={t:1.8e12,kept:store(),tab:store()};d.page=()=>{
 const on={},beats=new Map();let n=0;const eng={},doc={hidden:false,addEventListener:(k,f)=>{on[k]=f;}},cx={window:{sessionStorage:d.tab,KS_FILES:{hashes:{'js/app.js':'abcdef0123'}}},localStorage:d.kept,ship:own,eng,document:doc,navigator:memory?{deviceMemory:memory}:{},performance:{timeOrigin:d.t},Date:{now:()=>d.t},heavyPage:()=>phone,esc:s=>String(s),addEventListener:(k,f)=>{on[k]=f;},setInterval:(f,ms)=>{beats.set(++n,{f,ms,at:d.t+ms});return n;},clearInterval:k=>beats.delete(k),C:{clamp:(v,a,b)=>Math.min(b,Math.max(a,v))}};
 const q=vm.runInNewContext(code,cx);return {...q,eng,on,see:v=>{doc.hidden=!v;on.visibilitychange?.();},wait(ms){const to=d.t+ms;for(;;){const b=[...beats.values()].filter(b=>b.at<=to).sort((a,b)=>a.at-b.at)[0];if(!b)break;d.t=b.at;b.at+=b.ms;b.f();}d.t=to;},
  // a design is worked out: stretches of a Worker, as long as the pace says
  begin(stage='open',text=TEXT,care=q.care(own)){eng.pace=q.pace(text,60,care);q.stage(stage);},work(ms){this.wait(ms);},change(){q.anew();},done(){q.passed(q.load());q.stage(null);}};};return d;};
const whole=(p,n=3)=>{p.begin('open',TEXT,0);/* another design, as heavy */for(let i=0;i<n;i++){p.work(p.eng.pace.ms+500);p.change();}p.done();};
test('a device of which nothing is known begins carefully; what the browser says of its memory is a first hint only',()=>{
 const p=device().page();assert.equal(p.limit().limit,1800);assert.equal(device({memory:4}).page().limit().limit,1200);assert.equal(device({memory:32}).page().limit().limit,1800);
 const d=device();d.kept.setItem('yard.pageLimit','{nonsense');assert.equal(d.page().limit().limit,1800);d.kept.setItem('yard.pageLimit','{"limit":90000}');assert.equal(d.page().limit().limit,2000,'never above what is meant for any device');
});
test('the browser ends the page: the limit goes well below that place, the next work is cut shorter, and it goes up again by small steps but never near to it',()=>{
 const d=device(),a=d.page();a.begin();const before=a.eng.pace.ms;a.work(9000);const at=Math.round(a.eng.pace.held+8000*.06);d.t+=2500;/* the browser puts the page up again */
 const b=d.page();assert.match(b.read(),/設計の形を作っている時に/);const q=b.limit();assert.equal(q.bad,at,'by the last beat');assert.equal(q.stage,'open');assert.equal(q.limit,Math.round(at*.85));assert.ok(b.pace(TEXT,60).ms<before*.6);
 let was=q.limit;for(let i=0;i<40;i++){whole(b);const l=b.limit().limit;assert.ok(l>=was&&l<=was*1.05+1);was=l;}assert.ok(was<=at*.9+1&&was>at*.89,'up to '+was);
 d.t+=8*DAY;for(let i=0;i<30;i++)whole(b);assert.equal(b.limit().limit,2000,'after a week it is tried again');
});
test('it is remembered longer when it happens again',()=>{
 const d=device();for(let i=0;i<2;i++){const p=d.page();p.begin();p.work(9000);d.t+=2000;d.page().read();}d.t+=8*DAY;assert.ok(d.page().limit().bad>0);d.t+=8*DAY;assert.equal(d.page().limit().bad,0);
});
test('a page that the user left is no crash: closed, swiped away, or ended out of sight',()=>{
 for(const leave of [(d,p)=>p.on.pagehide(),(d,p)=>{p.see(false);d.t+=3000;},(d,p)=>{d.t+=60000;}]){const d=device(),p=d.page();p.read();p.begin();p.work(9000);leave(d,p);const n=d.page();assert.equal(n.read(),'');assert.equal(n.care(own),0);assert.equal(n.limit().limit,1800);assert.equal(d.kept.getItem('yard.pageLimit'),null);}
 const d=device(),p=d.page();p.begin();p.see(false);p.work(4000);p.see(true);p.work(9000);d.t+=2000;assert.notEqual(d.page().read(),'','back in sight, and then ended');
});
test('light designs and trials teach nothing about the limit',()=>{
 const d=device(),p=d.page();for(let i=0;i<20;i++){p.begin('edit',2e5);p.work(700);p.done();}assert.equal(p.limit().limit,1800);
 p.begin();p.stage('model');p.work(9000);d.t+=2000;const n=d.page();assert.match(n.read(),/公試用の3Dモデル/);assert.equal(n.limit().limit,1800);assert.equal(n.care(own),2);
});
test('a page ended where far more has gone well lowers the limit only a little',()=>{
 const d=device(),p=d.page();whole(p);p.begin();p.work(2100);d.t+=2000;const n=d.page();n.read();assert.equal(n.limit().limit,1620);assert.equal(n.limit().bad,0);
});
test('a computer learns nothing',()=>{const d=device({phone:false}),p=d.page();p.begin();p.work(9000);d.t+=2000;const n=d.page();assert.equal(n.read(),'');assert.equal(d.kept.getItem('yard.pageLimit'),null);});
