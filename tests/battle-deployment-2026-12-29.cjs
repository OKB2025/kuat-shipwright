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
 const a=world(undefined),b=world(null);assert.equal(at(a),at(b));assert.ok(!a.field);assert.notEqual(ships(a,0)[0].sys,ships(a,1)[0].sys,'a search begins far apart');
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
 const w=world({dist:200000}),out=[];let met=false;while(w.time<400&&!met&&!w.result){R.step(w,1);met=[...w.units.values()].some(u=>u.firingAt);for(const e of w.events)if(/撤退を開始|通商破壊/.test(e.text))out.push(e.text);}assert.ok(met);assert.deepEqual(out,[]);
});
test('they fight by themselves: guns open well inside ten minutes with nobody at the controls',()=>{
 const w=world({dist:200000}),d0=least(w);let t=null;while(w.time<600&&t==null&&!w.result){R.step(w,1);if([...w.units.values()].some(u=>u.firingAt))t=w.time;}assert.ok(t!=null&&t<600,`guns at ${t}`);assert.ok(least(w)<d0);
});
