// 2026-12-28 The operation plan before the battle (user「最初に艦隊の動きを含めて大きな作戦図を作る」): docs/battle-plan-before-2026-12-28.md. The page's functions run on a real siege of js/core.js.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),css=read('js/design-ui.css'),cx=vm.createContext({console,structuredClone,performance,navigator:{language:'en-US'}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,G,D,KSI18n}=vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs,KSI18n})',cx),plain=x=>JSON.parse(JSON.stringify(x));
const source=(a0,b0)=>{const a=app.indexOf(a0),b=app.indexOf(b0,a+a0.length);assert.ok(a>=0&&b>a,a0);return app.slice(a,b);},line=a0=>source(a0,'\n')+'\n';
const SRC=source("// ---------- the plan's map",'// ---------- flying a ship of a battle ----------'),WLC=R.exampleCraftKeys.walker_landing_craft,design=k=>({key:k,name:k,faction:D[k].faction,p:C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p,k)),info:D[k].info});
function siege({attacker=0,shield=false,regiments=1}={}){
 const ship=(key,name,o={})=>({design:key,name,air:o.air||[],ground:o.ground||[],troops:0,landers:[]}),fleet=(l,n)=>({ctgs:[{name:n,tgs:[{name:n+'群',ships:l}]}]}),come=[ship('procursator','P',{ground:Array.from({length:regiments},(_,i)=>R.makeRegiment('empire',`第${i+1}連隊`)),air:[{craft:WLC,n:6}]})],hold=[ship('munificent','M')],f=['empire','cis'],l=[fleet(come,'甲'),fleet(hold,'乙')];if(attacker){f.reverse();l.reverse();}
 const w=R.createWorld({region:'kuat',seed:7,designs:['procursator','munificent'].map(design),siege:{attacker,fort:1,shield},sides:f.map((faction,i)=>({faction,ai:i>0})),fleets:l});for(const u of w.units.values())delete u.warp;
 const c=vm.createContext({console,C,R,GD:G,performance:{now:()=>c.now},now:1000,w,sys:w.siege.sys,calls:[]});
 vm.runInContext(`const esc=String,num=String,T=t=>t,toast=t=>calls.push(['toast',t]),cls=new Set(),room={hidden:true,innerHTML:'',contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[],appendChild(){}},$=s=>s==='#opRoom'||s==='#opRoom .opr-in'?room:null,document={activeElement:null,body:{classList:{add:k=>cls.add(k),remove:k=>cls.delete(k)}},addEventListener(){}},window={addEventListener(){}},gdStyle=()=>{},I18N=null;
  const voy={w,orders:false,speed:4,last:0},trial={on:true,spectate:true,rts:{w,sys},battle:{spectate:true}},GV={sel:new Set(),mode:null,near:new Map()},deck={pop:null},deckOn=()=>true,deckRender=()=>{},deckPart=()=>{},deckIcon=k=>'<svg data-i="'+k+'"></svg>',deckPct=v=>v,deckBar=()=>'',view=null;`,c);
 for(const s of [line('const voyLandingMine = '),line('const gdT = '),line('const gdArms = '),line('const gdShare = '),line('const GD_DOING = '),line('const gdDoes = '),line('const gdHold = '),line('const gdFires = '),line('const gdAirReady = '),SRC])vm.runInContext(s,c);
 const run=code=>vm.runInContext(code,c),s={w,c,run,P:()=>plain(run('OPR.P')),press:k=>run(`oprPress(${JSON.stringify(k)})`),html:()=>run('room.innerHTML'),open:(live=false)=>{run(`calls.got=undefined;oprOpen(w,${live}).then(v=>{calls.got=v;})`);return s;},got:async()=>{await new Promise(r=>setImmediate(r));return c.calls.got;},step:f=>run('OPR.P').steps.find(f),chain:()=>s.P().steps.map(q=>[q.id,q.after])};return s;
}
test('before a siege of ours the draft lies open and the clock stands; it begins by the plan, without one, or not at all',async()=>{
 const s=siege().open();assert.equal(s.run('OPR.open'),true);assert.equal(s.run('voy.speed'),0);assert.equal(s.run('room.hidden'),false);const n=s.P().steps.length;assert.ok(n>=5);assert.equal((s.html().match(/data-opr="step:/g)||[]).length,n);assert.match(s.html(),/副官の下書き/);
 s.press('start');assert.equal(await s.got(),true);assert.equal(s.run('voy.speed'),4,'the clock goes on as it went');assert.ok(s.run('room.hidden'));assert.equal(G.planOf(s.w,0).steps.length,n);assert.equal(G.planOf(s.w,0).over,false);
 const z=siege().open();z.press('none');assert.equal(await z.got(),true);assert.ok(!G.planOf(z.w,0),'no plan: as it was before');
 const b=siege().open();b.press('back');assert.equal(await b.got(),false);assert.ok(!G.planOf(b.w,0));
 const d=siege({attacker:1}).open();assert.equal(await d.got(),true);assert.equal(d.run('OPR.open'),false,'a garrison has none');
});
test('a step of the ground: another goal, other battalions, never nobody; each change can be taken back',()=>{
 const s=siege().open(),q=s.step(q=>q.act==='advance'),was=JSON.stringify(s.P());s.press('step:'+q.id);assert.match(s.html(),/行き先/);const to=(q.to.obj+1)%3;s.press('obj:'+to);assert.equal(s.step(e=>e.id===q.id).to.obj,to);assert.match(s.html(),/変更あり/);
 const rows=plain(s.run('OPR.rows')),fight=rows.filter(r=>!s.run(`oprBack(${JSON.stringify(r.key)})`));for(const r of fight)s.press('who:'+r.key);assert.equal(s.step(e=>e.id===q.id).who.length,1,'the last one stays');assert.match(s.c.calls.at(-1)[1],/1つは残して/);
 for(let i=0;i<60&&s.run('OPR.past.length');i++)s.press('undo');assert.equal(JSON.stringify(s.P()),was);assert.match(s.html(),/副官の下書き/);
});
test('who fights and who is kept back: a press takes a battalion across; whoever is kept back leaves the steps, and one always fights',()=>{
 const s=siege().open();s.press('tab:roles');const rows=plain(s.run('OPR.rows')),fight=()=>rows.filter(r=>!s.run(`oprBack(${JSON.stringify(r.key)})`));const r=fight()[0],n=fight().length;s.press('role:'+r.key);assert.equal(fight().length,n-1);assert.ok(s.P().roles.some(e=>e.role==='reserve'&&e.who.some(q=>`${q.ship}/${q.ri}/${q.bi}`===r.key)));
 assert.ok(s.P().steps.filter(q=>q.act==='advance').every(q=>q.who.length&&!q.who.some(e=>`${e.ship}/${e.ri}/${e.bi}`===r.key)));s.press('role:'+r.key);assert.equal(fight().length,n);assert.ok(s.P().steps.filter(q=>q.act==='advance').every(q=>q.who.some(e=>`${e.ship}/${e.ri}/${e.bi}`===r.key)));
 for(const e of fight())s.press('role:'+e.key);assert.equal(fight().length,1);assert.match(s.c.calls.at(-1)[1],/1つは要ります/);assert.ok(G.planSet(s.w,0,s.P()));
});
test('the order: steps change places only where that can be, two can go at once, one can be added and dropped; what comes out is a plan the battle takes',()=>{
 const s=siege().open(),adv=()=>s.P().steps.filter(q=>q.act==='advance').map(q=>q.id),[a,b,c]=adv();s.press('step:'+a);assert.match(s.html(),/data-opr="move:-1"[^>]* disabled/,'not before the landing');s.press('move:-1');assert.deepEqual(adv(),[a,b,c]);s.press('move:1');assert.deepEqual(adv(),[b,a,c]);
 s.press('step:'+c);s.press('with:');let l=new Map(s.chain());assert.deepEqual(l.get(c),l.get(a),'they go together');assert.deepEqual(l.get(a),[b]);s.press('with:');l=new Map(s.chain());assert.deepEqual(l.get(c),[a]);
 s.press('plus');assert.match(s.html(),/段を足す/);s.press('add:bombard');const p=s.P().steps,i=p.findIndex(q=>q.id==='p1');assert.ok(i>=0&&i<p.findIndex(q=>q.act==='land'),'the ships fire before anybody goes down');s.press('obj:1');s.press('yield:1');s.press('long:300');assert.deepEqual([s.P().steps[i].to.obj,s.P().steps[i].yield,s.P().steps[i].s],[1,1,300]);s.press('drop:');assert.ok(!s.P().steps.some(q=>q.id==='p1'));
 s.press('plus');s.press('add:hold');assert.equal(s.P().steps.at(-1).act,'hold');for(const id of adv())s.press('step:'+id),s.press('drop:');assert.ok(s.P().steps.some(q=>['advance','hold'].includes(q.act)),'one step on the ground stays');
 const ids=s.P().steps.map(q=>q.id);s.P().steps.forEach((q,k)=>assert.ok(q.after.every(id=>ids.indexOf(id)<k)));s.press('start');assert.deepEqual(plain(G.planOf(s.w,0).steps.map(q=>q.id)),ids);
});
test('the shield and its generator come in their order, each on its own field',()=>{
 const s=siege({shield:true}).open(),acts=s.P().steps.map(q=>q.act+(q.to?.site||''));assert.ok(acts.includes('shield'));if(!acts.includes('landgenerator'))return;assert.equal(s.run('OPR.site'),'generator');assert.match(s.html(),/data-opr="site:fort"/);
 const f=s.step(q=>q.act==='land'&&q.to.site==='fort');s.press('step:'+f.id);assert.equal(s.run('OPR.site'),'fort');for(let i=0;i<9;i++)s.press('move:-1');const l=s.P().steps,at=l.findIndex(q=>q.id===f.id);assert.ok(l.slice(0,at).some(q=>q.act==='advance'&&q.to.site==='generator'),'the generator is first');
 const F=s.run('oprField("generator")');assert.equal(F.map.objectives.length,1);assert.equal(F.site,'shield');assert.ok(F.map.W>0);assert.equal(s.run('oprField("generator")')===F,true,'made once');
});
test('in the battle: the steps over the fleet are the plan’s; a press opens the sheet again, what is done stays as it was, what is to come can be changed',async()=>{
 const s=siege().open();s.press('start');await s.got();assert.equal(s.run('planOn(w)'),true);let l=plain(s.run('planSteps(w,null)'));assert.ok(l.length>=2&&l.length<=5);assert.match(s.run('planStripHTML()'),/data-plan="room"/);
 const P=s.w.plans[0];P.steps[0].state='done';s.run('planPress("room")');assert.equal(s.run('OPR.open&&OPR.run'),true);assert.match(s.html(),/この作戦に変える/);s.press('step:'+P.steps[0].id);assert.match(s.html(),/済み/);assert.doesNotMatch(s.html(),/data-opr="drop:"/);
 const a=s.P().steps.filter(q=>q.act==='advance').at(-1);s.press('step:'+a.id);s.press('obj:0');s.press('start');assert.equal(s.w.plans[0].steps.find(q=>q.id===a.id).to.obj,0);assert.equal(s.w.plans[0].steps[0].state,'done');s.run('planPress("room")');s.press('none');assert.equal(s.w.plans[0],null);assert.equal(s.run('planOn(w)'),false);
 P.steps=[];
});
test('the enemy is not told of before he is seen; every word has an English form; the page is there',()=>{
 const s=siege().open();assert.match(s.html(),/敵の守りは不明/);assert.match(SRC,/敵艦隊（数は不明）/);assert.doesNotMatch(source('function oprField(','function oprMap('),/forts/);
 const jp=/[\u3040-\u30ff\u4e00-\u9fff]/,words=new Set();s.press('plus');const eat=()=>{for(const m of s.html().matchAll(/>([^<>]+)</g))words.add(m[1]);for(const m of s.html().matchAll(/aria-label="([^"]+)"/g))words.add(m[1]);};eat();for(const q of s.P().steps){s.press('step:'+q.id);eat();}s.press('tab:roles');eat();for(const m of source('// ---------- the operation plan before the battle','// ---- the page ----').matchAll(/T\((?:how === 'start' \? )?'([^']+)'(?: : '([^']+)')?/g)){words.add(m[1]);if(m[2])words.add(m[2]);}for(const t of ['敵艦隊（数は不明）','敵艦隊','惑星の上空','予備','済み','失敗','進行中','前と同時','守る','P群 2隻','ほか2個','この作戦に変える','作戦図をやめる','時間は止まっています','変更あり','変えずに戦闘へ戻る','作戦図を開いて、これからの段を直す','計画','3分遅れ','2個大隊','2個任務群','第1、第2大隊','要塞・3分','発生装置・3分','A・5分'])words.add(t);
 const bad=[...words].map(t=>t.trim()).filter(t=>jp.test(t)&&!/^(甲群|第\d+大隊|連隊直轄|P群)/.test(t)).map(t=>[t,KSI18n.english(t)]).filter(([,e])=>jp.test(e));assert.deepEqual(bad,[]);
 assert.match(read('index.html'),/id="opRoom"[^>]*role="dialog"/);assert.match(css,/\.opr\{position:fixed/);assert.match(app,/voy\.w\.siege\?\.attacker === 0 && !\(await oprOpen\(voy\.w\)\)/);
});
