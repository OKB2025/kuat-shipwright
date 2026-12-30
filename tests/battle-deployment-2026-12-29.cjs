// 2026-12-29 Fleet battles that begin drawn up and facing each other (user「先に双方任意の陣形で展開して相対してる状態から始めるのはどうか」): docs/battle-deployment-2026-12-29.md. Real worlds of js/core.js, and the page's own functions.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),css=read('js/design-ui.css'),cx=vm.createContext({console,structuredClone,performance,navigator:{language:'en-US'}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,D,KSI18n}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs,KSI18n})',cx),plain=x=>JSON.parse(JSON.stringify(x));
const KEYS=['procursator','munificent'],DES=KEYS.map(k=>({key:k,name:k,faction:D[k].faction,p:C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p,k)),info:D[k].info}));
// Side 0: three task groups in one fleet; side 1: two.
function world(field,o={}){const ship=(d,n)=>({design:d,name:n,air:[],ground:[],troops:0,landers:[]}),tg=(id,d,n,x={})=>({tag:id,name:id,ships:Array.from({length:n},(_,i)=>ship(d,id+i)),...x});
 return R.createWorld({region:o.region||'kuat',seed:o.seed||7,designs:DES,...(field===undefined?{}:{field}),...(o.siege?{siege:o.siege}:{}),sides:['empire','cis'].map((faction,i)=>({faction,ai:!!i,staff:true})),fleets:[{ctgs:[{name:'甲',tgs:[tg('a1','procursator',3),tg('a2','procursator',2),tg('a3','procursator',1,o.a3)]}]},{ctgs:[{name:'乙',tgs:[tg('b1','munificent',2),tg('b2','munificent',1)]}]}]});}
const ships=(w,s)=>[...w.units.values()].filter(u=>u.side===s&&R.alive(u)),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],FORMS=Object.keys(R.FIELD_FORMS);
const least=w=>{let m=Infinity;for(const a of ships(w,0))for(const b of ships(w,1))m=Math.min(m,Math.hypot(...a.pos.map((v,i)=>v-b.pos[i])));return m;};
// Every ship's system, place (m) and heading of the world above with no field, written down from the code before this change (fc370a82).
const print=w=>[...w.units.values()].map(u=>[u.sys,...u.pos.map(v=>Math.round(v)),Math.round(u.yaw*1000)].join()).join(' '),OLD='1,-28530,-38,-9211,313 1,-28879,329,-8277,313 1,-28245,239,-10158,313 1,-26381,20,-15865,313 1,-26729,183,-14951,313 1,-30678,22,-2596,313 6,28081,23,-10654,2779 6,27807,189,-11330,2779 6,30533,37,-4091,2779';
const clear=(a,b)=>Math.hypot(a.pos[0]-b.pos[0],a.pos[2]-b.pos[2])>((a.p.len||100)+(b.p.len||100))/2||Math.abs(a.pos[1]-b.pos[1])>((a.p.height||a.p.len*.25)+(b.p.height||b.p.len*.25))/2+100;
test('both fleets stand in one system, the asked way apart, bows to each other, in every form',()=>{
 for(const form of FORMS)for(const dist of [80000,200000,300000]){const w=world({dist,sides:[{form},{form}]}),all=[...ships(w,0),...ships(w,1)];assert.equal(new Set(all.map(u=>u.sys)).size,1);assert.equal(all[0].sys,w.field.sys);
  const [A,B]=[0,1].map(s=>{const l=ships(w,s);return [0,1,2].map(i=>l.reduce((n,u)=>n+u.pos[i],0)/l.length);}),n=B.map((v,i)=>v-A[i]),L=Math.hypot(...n);
  for(const u of all){const to=dot([Math.cos(u.yaw),0,Math.sin(u.yaw)],n)/L;assert.ok(u.side?to<-.9:to>.9,`${form} ${u.name} looks at the enemy`);}
  assert.ok(least(w)>dist-16000&&least(w)<dist+90000,`${form} ${dist}: ${Math.round(least(w))}`);}
});
test('no two ships of a fleet begin in one another, whatever the form',()=>{
 for(const form of FORMS){const w=world({sides:[{form},{form}]});for(const s of [0,1]){const l=ships(w,s);l.forEach((a,i)=>l.slice(i+1).forEach(b=>assert.ok(clear(a,b),`${form}: ${a.name} ${b.name}`)));}}
 const w=world({});for(const id of ['a1','a2','a3']){const g=[...w.groups.values()].find(g=>g.tag===id);assert.ok(R.setField(w,0,{gid:g.id,at:[-5000,0]}).ok);}const l=ships(w,0);l.forEach((a,i)=>l.slice(i+1).forEach(b=>assert.ok(clear(a,b),'three groups put on one place stand one above another')));
});
test('the same choice gives the same places on every machine, and a world without it is as it was',()=>{
 const f={dist:200000,sides:[{form:'crane',at:{a2:[-9000,30000]}},{form:'wedge'}]},at=w=>JSON.stringify([...w.units.values()].map(u=>[u.pos,u.yaw]));assert.equal(at(world(f)),at(world(plain(f))));
 const a=world(undefined),b=world(null);assert.equal(at(a),at(b));assert.equal(print(a),OLD,'as it was before this change');assert.ok(!a.field);assert.notEqual(ships(a,0)[0].sys,ships(a,1)[0].sys,'a search begins far apart');
});
test('each has found the other at the start, and the strike craft go before the guns',()=>{
 const w=world({});for(const s of [0,1])for(const u of ships(w,1-s))assert.ok(R.contactStage(w,s,u)>=4,u.name);
 const near=world({dist:80000});assert.ok(least(near)<110000);assert.ok(least(w)>110000,'outside the way at which the staff goes straight to the guns');
});
test('a player places a group behind the own front line, picks its formation and the distance; nothing moves once the clock runs',()=>{
 const w=world({}),g=[...w.groups.values()].find(g=>g.tag==='a2'),d0=least(w);assert.ok(R.setField(w,0,{gid:g.id,at:[50000,999999]}).ok);assert.deepEqual(plain(w.field.sides[0].at.a2),[0,R.FIELD.half]);assert.ok(least(w)>=d0-1,'never nearer than the distance');
 assert.ok(R.setField(w,0,{gid:g.id,formation:'wedge'}).ok);assert.equal(g.formation,'wedge');assert.ok(!R.setField(w,0,{gid:g.id,formation:'nope'}).ok);assert.ok(R.setField(w,0,{dist:300000}).ok);assert.ok(least(w)>285000);
 const foe=[...w.groups.values()].find(g=>g.tag==='b1');assert.ok(!R.setField(w,0,{gid:foe.id,at:[0,0]}).ok,'not his');assert.ok(R.setField(w,1,{gid:foe.id,at:[-4000,8000]}).ok);
 const s=R.fieldState(w),v=world(s);assert.equal(JSON.stringify([...v.units.values()].map(u=>u.pos.map(Math.round))),JSON.stringify([...w.units.values()].map(u=>u.pos.map(Math.round))),'saved and made again');
 assert.ok(R.setField(w,0,{form:'column'}).ok);assert.deepEqual(plain(w.field.sides[0].at),{},'a form lays all of them out again');R.step(w,.5);assert.ok(!R.setField(w,0,{form:'ring'}).ok);
});
test('what a file holds is read with care: no such form, no such place, a siege has none, a group sent elsewhere stays there',()=>{
 const n=plain(R.normalizeField({dist:1e9,sides:[{form:'zzz',at:{a1:[1,'x'],'<b>':[0,0],a2:[9e9,-9e9]},kinds:{a1:'nope',a2:'wedge'}}]}));assert.equal(n.dist,R.FIELD.max);assert.equal(n.sides[0].form,'staff');assert.deepEqual(n.sides[0].at,{a2:[0,-R.FIELD.half]});assert.deepEqual(n.sides[0].kinds,{a2:'wedge'});assert.equal(R.normalizeField(null),null);assert.equal(R.normalizeField('x'),null);
 assert.ok(!world({},{siege:{attacker:0,fort:1}}).field);
 const w=world({},{a3:{deploy:{sys:0}}});const g=[...w.groups.values()].find(g=>g.tag==='a3');assert.equal(g.sys,0);
});
test('a fleet of one group takes the form with its ships; a crane has its wings ahead of its middle',()=>{
 const one=form=>{const w=R.createWorld({region:'kuat',seed:3,designs:DES,field:{sides:[{form},{}]},sides:['empire','cis'].map((faction,i)=>({faction,ai:!!i,staff:true})),fleets:[{ctgs:[{name:'甲',tgs:[{tag:'x',name:'x',ships:Array.from({length:5},(_,i)=>({design:'procursator',name:'s'+i,air:[],ground:[],troops:0,landers:[]}))}]}]},{ctgs:[{name:'乙',tgs:[{tag:'y',name:'y',ships:[{design:'munificent',name:'m',air:[],ground:[],troops:0,landers:[]}]}]}]}]}),g=[...w.groups.values()].find(g=>g.tag==='x');return {w,g,s:R.fieldPlaces(w,0)[0].room.ships};};
 const at=new Map(FORMS.map(f=>[f,one(f)]));assert.ok(new Set([...at.values()].map(e=>JSON.stringify(e.s.map(q=>q.slice(0,2).map(Math.round))))).size>=6,'each form looks its own');
 const c=at.get('crane').s.slice().sort((a,b)=>a[1]-b[1]);assert.ok(Math.min(c[0][0],c[4][0])>c[2][0],'wings ahead');const v=at.get('wedge').s.slice().sort((a,b)=>a[1]-b[1]);assert.ok(Math.max(v[0][0],v[4][0])<v[2][0]);
 const e=at.get('column');assert.equal(e.g.formation,'column');assert.ok(R.setField(e.w,0,{form:'staff'}).ok);assert.notEqual(e.g.formation,'column','back to its own');
});
test('the weaker side does not turn away before the first guns speak',()=>{
 const w=world({dist:200000}),out=[];let met=false;while(w.time<400&&!met&&!w.result){R.step(w,1);met=[...w.units.values()].some(u=>u.firingAt);for(const e of w.events)if(/撤退を開始|通商破壊|ロックされ(離脱|退避)/.test(e.text))out.push(e.text);}assert.ok(met);assert.deepEqual(out,[]);
});
test('scouts and raiders stand too until the guns speak, and may go afterwards',()=>{
 const w=world({dist:80000}),g=[...w.groups.values()].filter(g=>g.side===1);for(const x of g)x.role='recon';const out=[];let met=null;while(w.time<900&&!w.result){R.step(w,1);if(met==null&&[...w.units.values()].some(u=>u.firingAt))met=w.time;for(const e of w.events)if(/撤退を開始|離脱|退避/.test(e.text))out.push(e.time??w.time);}
 assert.ok(met!=null);assert.ok(out.every(t=>t>=met-1),`${out[0]} before ${met}`);
});
test('all of a side sent elsewhere by a scenario: a search, as before; a group sent to this very system is drawn up with the rest',()=>{
 const ship=n=>({design:'procursator',name:n,air:[],ground:[],troops:0,landers:[]}),make=sys=>R.createWorld({region:'kuat',seed:7,designs:DES,field:{},sides:['empire','cis'].map((faction,i)=>({faction,ai:!!i,staff:true})),fleets:[{ctgs:[{name:'甲',tgs:[{tag:'a',name:'a',deploy:{sys},ships:[ship('s')]}]}]},{ctgs:[{name:'乙',tgs:[{tag:'b',name:'b',ships:[{...ship('m'),design:'munificent'}]}]}]}]}),w=make(0);
 const at=world({}).field.sys,o=make(at);assert.ok(o.field);assert.equal(R.fieldPlaces(o,0).length,1);assert.ok(least(o)>195000);
 const far=o.sector.systems.find(s=>s.id!==at).id,e=make(far);assert.equal(e.field,null);assert.equal([...e.sides[0].tc?.values()||[]].filter(c=>c.st>=4).length,0);void w;
});
test('a joint formation of the order of battle does not draw a chosen form apart again',()=>{
 const w=world({sides:[{form:'crane'},{}]});for(const g of w.groups.values())assert.ok(!g.ctgFollow);
});
test('ids that are words of the language do no harm',()=>{const w=world({sides:[{form:'staff'},{}]},{a3:{tag:'constructor'}});for(const u of w.units.values())assert.ok(u.pos.every(Number.isFinite));});
// ---- the page: the whole app in a made-up page ----
const {run}=require(root+'/tests/helpers/trial-page.cjs')(root);
run(`voy.store[CADRE_KEY]={version:1,list:[]};voyStoreSave=(k,o)=>{voy.store[k]=JSON.parse(JSON.stringify(R.storedDesignsOut(o)));return Promise.resolve(true);};voyStoreLoad=async k=>k in voy.store?R.storedDesignsIn(JSON.parse(JSON.stringify(voy.store[k]))):null;voyEnsureExamples();
 voy.orbat={version:1,factions:{}};voy.msn=null;voy.w=null;voy.setup=voySetupFix({own:'rebel',foe:'empire',foeMode:'match',scale:'standard',region:'kuat',tab:'sortie',sel:{},editing:null,sheetTab:'air',seed:5});
 globalThis.TW=(s=voy.setup)=>{const sc=voyScenarioOf(s);voyEnsureDesigns(voySideOb(s,0));voyEnsureDesigns(voySideOb(s,1));return R.scenarioWorld(sc,[...new Set(voy.designs.values())].filter(d=>d.p).map(d=>({key:d.key,name:d.name,p:d.p,info:d.info})),voyShipDesign,{formations:voyFormStore(),staff:[null,null]});};1`);
test('the setup begins face to face, the older start is one press away, a siege has its own',()=>{
 assert.ok(run('!!voy.setup.field'));assert.match(run('voyCondBaseHTML(voy.setup)')/* 2026-12-30 the choice stands under 条件 (docs/battle-prep-2026-12-30.md) */,/data-voy="begin:face" aria-pressed="true"[\s\S]*data-voy="begin:search" aria-pressed="false"/);assert.ok(run('!!voyScenarioOf(voy.setup).field'));
 assert.equal(run('(()=>{const s={...voy.setup,siege:{attacker:0,fort:1,shield:false}};return voyScenarioOf(s).field||null;})()'),null);assert.equal(run('(()=>{const s={...voy.setup,field:null};return voyScenarioOf(s).field||null;})()'),null);
});
test('on the page a press picks a form, a group, its formation, the distance and who draws up the enemy; undo brings back what the page says too',()=>{
 run(`globalThis.PW=TW();oprOpen(PW)`);assert.equal(run('OPR.open'),true);assert.equal(run('OPR.tab'),'field');const html=()=>run('oprFieldHTML()');
 for(const k of FORMS)assert.ok(html().includes(`data-opr="dform:${k}"`));run(`oprPress('dform:crane')`);assert.equal(run('PW.field.sides[0].form'),'crane');run(`oprPress('dist:2000000')`);assert.equal(run('PW.field.dist'),2000000);run(`oprPress('undo')`);assert.equal(run('PW.field.dist'),1000000)/* 2026-12-30 (docs/field-distance-2026-12-30.md) was 300 and 200 km */;
 const gid=run('R.fieldPlaces(PW,0)[1].gid');run(`oprPress('dgrp:${gid}')`);assert.match(html(),/この任務群の陣形/);run(`oprPress('dkind:wedge')`);assert.equal(run(`PW.groups.get('${gid}').formation`),'wedge');run(`oprPress('dgrp:${gid}')`);
 assert.doesNotMatch(html(),/敵軍を並べる/);run(`oprPress('dfoe:own');oprPress('dform:wedge')`);assert.equal(run('PW.field.sides[1].form'),'wedge');run(`oprPress('dfoe:auto')`);assert.equal(run('PW.field.sides[1].form'),'staff');assert.equal(run('OPR.foeOwn'),false);
 run(`oprPress('undo')`);assert.equal(run('PW.field.sides[1].form'),'wedge');assert.equal(run('OPR.foeOwn'),true,'what is in force is what the page shows');
 run(`oprLeave('back')`);
});
test('a place chosen for one fleet does not fall on another; a formation of ones own travels in the file; the way of beginning outlives a siege',async()=>{
 run(`{const s=voy.setup,t=voyObTgs(voySideOb(s,0))[1];s.field.sides[0].at={[t.id]:[-3000,4000],zz:[0,0]};voyScenarioOf(s);globalThis.TID=t.id;}`);assert.deepEqual(Object.keys(plain(run('voy.setup.field.sides[0].at'))),[run('TID')]);
 run(`{const s=voy.setup;s.own='empire';s.foe='rebel';voyScenarioOf(s);}`);assert.deepEqual(plain(run('voy.setup.field.sides[0].at')),{});
 run(`{const s=voy.setup;s.foe='empire';s.own='rebel';const t=voyObTgs(voySideOb(s,0))[0];voyFormStore=()=>[R.normalizeFormation({id:'mine1',name:'自作',slots:[{x:0,y:0,z:0,role:'flag'},{x:-1,y:0,z:1},{x:-1,y:0,z:-1}]})];voyScenarioOf(s);s.field.sides[0].kinds={[t.id]:'tpl:mine1'};}`);assert.ok(run(`voyScenarioOf(voy.setup).formations.some(t=>t.id==='mine1')`));
 run(`voy.setup.field.dist=300000;voy.setup.siege={attacker:0,fort:1,shield:false};voyDraftSave()`);const s=await run('voyDraftLoad().then(s=>{globalThis.DL=s;return s&&s.field&&s.field.dist;})');assert.equal(s,300000);
 run(`voy.setup.field=null;voy.setup.siege=null;voyDraftSave()`);assert.equal(await run('voyDraftLoad().then(s=>s.field)'),null);
});
test('every word of the page has an English form',()=>{
 const jp=/[\u3040-\u30ff\u4e00-\u9fff]/,words=new Set(['作戦','展開','並びは始まると','見えます','向かい合って始める','敵を探して始める','始まり方','配置図で任務群をドラッグすると、配置を変えられます。','3個の任務群を手で置いています。陣形を選ぶと並べ直します。','鶴翼陣（並べ直す）','両軍の配置図 — 任務群を押して選び、ドラッグして動かします','作戦開始：クワット。銀河帝国の艦隊が1,000 km先に展開しています。','近い 500 km','標準 1,000 km','遠い 2,000 km','陣形を決められるのは、「向かい合って始める」を選んだ時だけです','戦いはもう始まっています','艦隊の配置を読み込めません','距離を選んでください','その陣形はありません','その任務群は動かせません','置く所を選んでください']);
 run(`voy.setup=voySetupFix({own:'rebel',foe:'empire',foeMode:'match',scale:'standard',region:'kuat',tab:'sortie',sel:{},editing:null,sheetTab:'air',seed:5});globalThis.PW=TW();oprOpen(PW);oprPress('dfoe:own')`);const eat=h=>{for(const m of h.matchAll(/>([^<>]+)</g))words.add(m[1].trim());for(const m of h.matchAll(/aria-label="([^"]+)"/g))words.add(m[1]);};eat(run('oprFieldHTML()'));run(`oprPress('dside:0');oprPress('dgrp:'+R.fieldPlaces(PW,0)[0].gid)`);eat(run('oprFieldHTML()'));run(`oprLeave('back')`);
 const own=new Set(plain(run('[...PW.groups.values()].map(g=>g.name)')));assert.deepEqual([...words].filter(t=>jp.test(t)&&!own.has(t)).map(t=>[t,KSI18n.english(t)]).filter(([,e])=>jp.test(e)),[]);
 assert.match(css,/\.opr-dp canvas\{touch-action:none/);assert.match(app,/data-voy="begin:search"/);
});
test('they meet and open fire by themselves, with nobody at the controls',()=>{
 const w=world({dist:200000}),d0=least(w);let t=null;while(w.time<600&&t==null&&!w.result){R.step(w,1);if([...w.units.values()].some(u=>u.firingAt))t=w.time;}assert.ok(t!=null,'the guns spoke');assert.ok(least(w)<d0);
});
// The line of battle (user 2026-12-30「陣形が崩れてめちゃくちゃになりすぎでは」): n groups of two against one ship.
const line=(n,field={dist:80000,sides:[{form:'crane'},{form:'staff'}]})=>{const tg=(id,d,k)=>({tag:id,name:id,ships:Array.from({length:k},(_,i)=>({design:d,name:id+i,air:[],ground:[],troops:0,landers:[]}))});
 return R.createWorld({region:'kuat',seed:7,designs:DES,...(field?{field}:{}),sides:['empire','cis'].map(faction=>({faction,ai:false,staff:true})),fleets:[{ctgs:[{name:'甲',tgs:Array.from({length:n},(_,i)=>tg('a'+i,'procursator',2))}]},{ctgs:[{name:'乙',tgs:[tg('b1','munificent',1)]}]}]});};
const middles=w=>Object.fromEntries([...w.groups.values()].filter(g=>g.side===0).map(g=>{const u=g.units.map(i=>w.units.get(i)).filter(R.alive);return [g.id,[0,2].map(j=>u.reduce((n,x)=>n+x.pos[j],0)/u.length)];}));
const breadth=c=>{const v=Object.values(c),m=[0,1].map(j=>v.reduce((n,x)=>n+x[j],0)/v.length);return Math.sqrt(v.reduce((n,x)=>n+(x[0]-m[0])**2+(x[1]-m[1])**2,0)/v.length);};
test('the fleet keeps its form into the gun fight: the groups do not run together round one enemy',()=>{
 const w=line(8),b0=breadth(middles(w));let fired=false,near=Infinity;while(w.time<80/* 2026-12-30 60 before: the one ship no longer comes to meet them, it stands off (docs/long-battles-2026-12-30.md) */&&!w.result){R.step(w,.5);near=Math.min(near,least(w));if(ships(w,0).some(u=>u.firingAt))fired=true;const b=breadth(middles(w))/b0;assert.ok(b>.85&&b<1.4,`${w.time} s: ${b.toFixed(2)} of the breadth it began with`);}
 assert.ok(fired&&near<20000,'and it did close and fire');const was=w.sides[0].line.was;assert.ok(Object.keys(was).length>=5);
 for(const g of w.groups.values())if(was[g.id]){const u=g.tf.ref,p=was[g.id];assert.ok(Math.hypot(u[0]-p[0],u[2]-p[2])<4000,`${g.name} is in its place`);}
});
test('a group under the players own order leaves the line, and the second rank closes the gap',()=>{
 const w=line(8),L=w.sides[0].line;for(let i=0;i<8;i++)R.step(w,.5);const first=Object.keys(L.slot).filter(id=>L.slot[id][0]>-R.FIELD.rank*.6),second=Object.keys(L.slot).filter(id=>!first.includes(id));assert.ok(first.length&&second.length,'two ranks');
 const g=w.groups.get(first[0]),place=plain(L.slot[g.id]);g.order={type:'hold'};R.step(w,.5);assert.ok(!(g.id in L.was),'not held');while(w.time<30&&!w.result)R.step(w,.5);
 const taker=Object.keys(L.slot).find(id=>JSON.stringify(plain(L.slot[id]))===JSON.stringify(place));assert.ok(second.includes(taker),'the nearest of the second rank stands there');
});
test('the line is the same on every run, and there is none in a battle that begins with a search',()=>{
 const run=()=>{const w=line(5);while(w.time<40&&!w.result)R.step(w,.5);return JSON.stringify([...w.units.values()].map(u=>[u.pos,u.yaw]));};assert.equal(run(),run());assert.ok(!line(5,null).sides[0].line);
});
test('the line does not carry off a group on the players own mission, nor wait for one that cannot move, nor run into the enemys front rank',()=>{
 const w=line(5),L=w.sides[0].line;for(let i=0;i<6;i++)R.step(w,1);const gs=[...w.groups.values()].filter(g=>g.side===0),[a,b]=gs.filter(g=>g.id in L.was);assert.ok(a&&b);
 const p=a.tf.ref,to=[p[0]+8000,0,p[2]+30000],d0=Math.hypot(to[0]-p[0],to[2]-p[2]);assert.ok(R.orderMission(w,a.id,{kind:'keep',to:{point:to}}).ok);for(const id of b.units){const u=w.units.get(id);u.p={...u.p,maxSpeed:0};}
 const front=()=>L.ref[0]*Math.cos(L.hdg)+L.ref[2]*Math.sin(L.hdg),f0=front();while(w.time<40&&!w.result)R.step(w,1);
 assert.ok(!(a.id in L.was),'on its own');assert.ok(Math.hypot(to[0]-a.tf.ref[0],to[2]-a.tf.ref[2])<d0-1500,'it goes where the player sent it, not with the line');assert.ok(front()>f0+8000,'the others go on');
 const foe=ships(w,1)[0];if(foe)for(const id in L.was){const q=L.was[id];assert.ok(Math.hypot(q[0]-foe.pos[0],q[2]-foe.pos[2])>700,'no place inside him');}
});
