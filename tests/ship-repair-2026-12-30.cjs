'use strict';
// 2026-12-30 (user「せいぜい数日で応急処置ができるくらいが関の山では？」): docs/ship-repair-2026-12-30.md. Nobody mends a ship in the hours of a battle; first aid takes days, the work on a slip weeks to months.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v)),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const designs=ks=>[...new Set(ks)].map(k=>{const d=J(data.designs[k]);d.key=k;return d;}),DAY=86400,unit=k=>C.fleetUnit('x',k,J(data.designs[k]).p,0);
function world(o={}){
 const own=o.ships||['raider_ii'],foe=['raider_ii'];
 return R.createWorld({region:o.region||'fondor',seed:13,designs:designs([...own.map(x=>x.design||x),...foe]),sides:[{faction:o.a||'empire',ai:false},{faction:o.b||'rebel',ai:false}],...(o.opts||{}),fleets:[{ctgs:[{name:'a',tgs:[{name:'a1',deploy:{sys:o.at??0},ships:own.map(x=>x.design?x:{design:x})}]}]},{ctgs:[{name:'b',tgs:[{name:'b1',deploy:{sys:o.foeAt??7},ships:foe.map(design=>({design}))}]}]}]});
}
const run=(w,T)=>{for(let i=0;i<T*4;i++)R.tick(w,.25);},of=(w,s)=>[...w.units.values()].filter(u=>u.side===s);
const hurt=u=>{u.secLost=[0];u.sec[0].s=0;u.sec[1].s*=.3;const i=u.p.modules.findIndex((m,i)=>m.k!=='hull'&&u.secOf[i]===2);if(i>=0)u.mods[i]=0;return u;};

test('a shipyard world is a base of the line of the power it belongs to in that era; without that power it is nobody’s',()=>{
 const w=world();assert.deepEqual(J(R.yardWorlds(w)),[0]);assert.equal(R.yardOwner(w,0),0);assert.ok(w.sides[0].supply.lines.get(0).home);assert.ok(!w.sides[1].supply.lines.get(0)?.home);assert.equal(R.yardOwner(world({a:'republic',b:'cis'}),0),0);w.siege={};assert.deepEqual(J(R.yardWorlds(w)),[]);
});
test('in a battle nothing mends a ship’s hull, sections or machines, at a yard or in the field; rounds and crew come',()=>{
 const w=world({ships:['raider_ii','raider_ii']}),[a]=of(w,0);hurt(a);const i=a.p.modules.findIndex(m=>m.k==='launcher');a.ammo[i]=0;a.crew*=.5;const s=J(a.sec),m=[...a.mods],c=a.crew;run(w,900);
 assert.deepEqual(J(a.sec),s);assert.deepEqual([...a.mods],m);assert.deepEqual(J(a.secLost),[0]);assert.ok(a.crew>c);if(m[i]>0)assert.ok(a.ammo[i]>0);
});
test('a berth or a carrier’s deck supplies a ship and mends only craft',()=>{
 const u=hurt(unit('raider_ii')),s=u.sec[1].s;u.energy=0;C.dockResupplyStep(u,600);assert.equal(u.sec[1].s,s);assert.ok(u.energy>0||!(u.p.wCap>0));assert.ok(C.dockNeed({...u,out:null})<=C.DOCK.full,'it is not kept there for its hull');
});
test('a wreck sent to the rear is saved but out of this battle',()=>{
 const w=world({ships:['raider_ii','raider_ii']}),[a]=of(w,0);a.out='電源喪失';const r=R.orderRecover(w,a.id);assert.ok(r.ok,r.why);run(w,5400);assert.equal(a.status,'rear');assert.ok(!a.dead);
});
test('first aid: days, never more than MEND.first.most; the work on a slip: weeks to months, longer for bigger ships and worse damage, faster in a larger yard',()=>{
 for(const len of [150,300,1600,19000]){let f=0,g=0;for(const d of [.05,.1,.3,.7,1.2]){const a=R.mendFirst(d,len),b=R.mendFull(d,len);assert.ok(a>=f&&b>g&&a>0&&a<=5*DAY);f=a;g=b;}}
 assert.ok(R.mendFull(.7,1600)>30*DAY&&R.mendFull(.7,1600)<90*DAY);assert.ok(R.mendFull(.5,1600)>R.mendFull(.5,300)&&Math.abs(R.mendFull(.5,1600,.5)-2*R.mendFull(.5,1600,1))<=1);assert.equal(R.mendFirst(.01,1600),0);
});
test('first aid closes holes and connects what stands: it sails, worse than whole; lost sections stay lost',()=>{
 for(const k of ['raider_ii','imperial2']){const u=unit(k),whole=R.unitStrength(u),L=u.p.modules,bow=u.sec.length-1;u.secLost=[bow];u.sec[bow].s=0;u.sec[1].s*=.3;for(let i=0;i<L.length;i++)if(['engine','reactor','bridge','fuelFeed'].includes(L[i].k))u.mods[i]=0;const guns=L.findIndex((m,i)=>m.k==='weapon'&&u.secOf[i]<bow);u.mods[guns]=0;const d=R.mendDamage(u);
  assert.equal(R.mendPatch(u),true);assert.deepEqual(J(u.secLost),[bow]);assert.equal(u.sec[bow].s,0);assert.ok(u.sec[1].s>=u.sec[1].max*.599);assert.equal(u.mods[guns],0);assert.ok(L.every((m,i)=>m.k!=='reactor'||u.secOf[i]===bow||u.mods[i]>0));assert.ok(R.mendDamage(u)<d);const s=R.unitStrength(u);assert.ok(s>0&&s<whole);
 }
 const u=unit('raider_ii');u.secLost=u.sec.map((x,i)=>i);u.sec.forEach(x=>{x.s=0;});u.mods=u.mods.map(()=>0);assert.equal(R.mendPatch(u),false,'nothing left to sail with');
});
test('the damage goes with the ship into the next battle, and a changed design keeps the structure’s part',()=>{
 const u=hurt(unit('raider_ii'));R.mendPatch(u);const rec=J(R.mendRecord(u)),v=R.mendApply(unit('raider_ii'),rec);assert.ok(Math.abs(R.mendDamage(v)-R.mendDamage(u))<.02);assert.deepEqual(J(v.secLost),[0]);assert.equal(R.mendRecord(unit('raider_ii')),null);
 const w=world({ships:[{design:'raider_ii',hurt:rec},'raider_ii']}),[a,b]=of(w,0);assert.deepEqual(J(a.secLost),[0]);assert.deepEqual(J(b.secLost),[]);assert.ok(R.unitStrength(a)<R.unitStrength(b));
 const x=R.mendApply(unit('raider_ii'),{...rec,sec:[1,1],n:3});assert.ok(x.sec.every(q=>q.s<q.max)&&x.mods.every(q=>q===1));
});
test('a power’s yards: its home port and the shipyard worlds that are its own; ships queue for the slips',()=>{
 const Y=R.mendYards('empire','gcw','coruscant');assert.ok(Y.some(y=>y.key==='fondor'&&y.slips===8&&y.rate===1)&&Y.some(y=>y.key==='coruscant'));assert.deepEqual(J(R.mendYards('cis','cw','saleucami').find(y=>y.key==='saleucami')),{key:'saleucami',...J(R.MEND.home)});
 const one=[{key:'a',slips:1,rate:1}],p=R.mendBook(one,[],0,.5,1000),q=R.mendBook(one,[{at:'a',until:p.until}],0,.5,1000);assert.equal(q.from,p.until);assert.equal(q.until,2*p.until);assert.equal(R.mendBook([...one,{key:'b',slips:1,rate:.75}],[{at:'a',until:p.until}],0,.5,1000).at,'b');
});
// The mission's side (js/app.js): the ship as it comes home, the slips, the clock.
function mission(){
 const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};const ctx=vm.createContext({console,Math,JSON,C,R,spawned:0});
 vm.runInContext(`const st={faction:'empire',era:'gcw',home:'coruscant',t:0,started:true,nextFoe:3600,foes:[],log:[],ob:{ctgs:[{tgs:[{id:'t',ships:[]}]}]}};const voyObShips=ob=>ob.ctgs.flatMap(c=>c.tgs.flatMap(t=>t.ships)),voyShipDesign=sh=>sh.d,msSysName=k=>k,esc=s=>String(s),msFoeName=f=>f.id,num=String,msSeg=h=>h;const MS_RULES={foeMax:4,foeEvery:[6*3600,14*3600],foeStay:[36*3600,72*3600]};
  function msLog(st,text,t=st.t){st.log.unshift({t,text});}const msRand=([a,b])=>a+Math.random()*(b-a),MS_DOCK={};function msDockText(){return '';}const msSizeK=l=>R.mendFull?Math.min(2.5,Math.max(.5,Math.sqrt(l/1000))):1;
  function msSpawnFoe(st){spawned++;st.foes.push({id:'f'+spawned,sys:'x',until:st.t+msRand(MS_RULES.foeStay)});}function msFindShip(st,id){for(const c of st.ob.ctgs)for(const t of c.tgs)for(const sh of t.ships)if(sh.id===id)return {c,t,sh};return null;}`,ctx);
 vm.runInContext(cut('function msDur(','function msClock('),ctx);
 vm.runInContext(cut('// ---------- damage and repair','// ---------- enemy fleets')+cut('// The clock runs on: repairs finish',"// ---------- the title's 任務 menu"),ctx);
 return {ctx,go:c=>vm.runInContext(c,ctx),add(id,k){const d={info:{len:data.designs[k].p.len}};ctx.sh={id,name:id,d};vm.runInContext("st.ob.ctgs[0].tgs[0].ships.push(sh)",ctx);return ctx.sh;}};
}
test('a mission: days of first aid, then it sails with its damage; the slip only on the player’s word, and then it is whole',()=>{
 const m=mission(),sh=m.add('A','imperial2');m.ctx.u=hurt(unit('imperial2'));assert.match(m.go('msMend(st,sh,u)'),/応急処置/);assert.equal(sh.dock.why,'first');assert.ok(sh.dock.until<=5*DAY);assert.ok(sh.hurt.d>.1);
 m.go('msAdvance(st,5*86400)');assert.ok(!sh.dock&&sh.hurt);assert.match(m.go('msHurtHTML(st)'),/data-msn="slip:A"/);
 m.ctx.v=R.mendApply(unit('imperial2'),J(sh.hurt));assert.equal(m.go('msMend(st,sh,v)'),null,'no new damage, no new first aid');assert.ok(!sh.dock);
 assert.equal(m.go("msToSlip(st,['A'])"),1);assert.equal(sh.dock.why,'repair');assert.ok(sh.dock.until-m.go('st.t')>14*DAY);assert.equal(m.go("msToSlip(st,['A'])"),0);m.go('msAdvance(st,sh.dock.until-st.t)');assert.ok(!sh.dock&&!sh.hurt);
});
test('a scratch is put right at once, and a wreck that cannot sail goes straight to a slip',()=>{
 const m=mission(),a=m.add('A','raider_ii'),b=m.add('B','raider_ii');m.ctx.u=unit('raider_ii');m.ctx.u.sec[1].s*=.8;m.ctx.sh=a;assert.match(m.go('msMend(st,sh,u)'),/本修理/);assert.ok(a.dock.until<=2*DAY);
 const x=m.ctx.u=unit('raider_ii');x.secLost=[0,1,2,3];x.sec.forEach((q,i)=>{if(i<4)q.s=0;});x.mods=x.mods.map((v,i)=>x.secOf[i]<4?0:v);x.mods=x.p.modules.map((q,i)=>q.k==='engine'||q.k==='reactor'?x.secOf[i]=0:x.mods[i]);x.out='電源喪失';m.ctx.sh=b;assert.match(m.go('msMend(st,sh,u)'),/本修理/);assert.equal(b.dock.why,'repair');
});
test('weeks of waiting stay light, and leave no enemy fleet behind that has gone',()=>{
 const m=mission();m.go('msAdvance(st,120*86400)');assert.ok(m.ctx.spawned<=14,String(m.ctx.spawned));assert.ok(m.go('st.foes.length>=1&&st.foes.length<=4&&st.foes.every(f=>f.until>st.t)'));assert.equal(m.go('st.t'),120*DAY);
});
test('what the screens say of it is there in English too',()=>{
 const read=f=>fs.readFileSync(path.join(root,f),'utf8'),line=n=>{const i=app.indexOf(`function ${n}(`);assert.ok(i>=0,n);return app.slice(i,app.indexOf('\n}',i)+2);},one=n=>{const i=app.indexOf(`function ${n}(`);return app.slice(i,app.indexOf('\n',i));};
 const cx={console,TextEncoder,TextDecoder,URL,setTimeout,clearTimeout};cx.window=cx.self=cx.globalThis=cx;vm.createContext(cx);for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),cx,{filename:f});
 const w=world({ships:['raider_ii','raider_ii']}),[a]=of(w,0),U=vm.runInNewContext(`${line('voyYardHTML')}\n${one('voySupplyLine')}\n({voyYardHTML,voySupplyLine})`,{R,voy:{w},esc:x=>String(x),num:String,Math}),S=w.sector.systems,said=[U.voyYardHTML(S[0]),U.voySupplyLine(0)];
 assert.match(said[0],/造船所：/);assert.equal(U.voyYardHTML(S[5]),'');w.sides[0].yards.delete(0);said.push(U.voyYardHTML(S[0]));a.out='電源喪失';R.orderRecover(w,a.id);said.push(...w.events.map(e=>e.text).filter(t=>/後方へ回収/.test(t)));assert.ok(said.length>=4);
 const m=mission(),A=m.add('A','imperial2');m.add('B','raider_ii');m.ctx.u=hurt(unit('imperial2'));m.ctx.sh=A;said.push(m.go('msMend(st,sh,u)'),m.go('msHurtHTML(st)'));m.go('msAdvance(st,6*86400)');said.push(m.go('msHurtHTML(st)'));m.go("msToSlip(st,['A'])");m.go('msAdvance(st,400*86400)');said.push(...m.go('st.log.map(x=>x.text)'));
 for(const h of said)for(const t of String(h).split(/<[^>]+>/).flatMap(x=>x.split(' · ')).filter(x=>x.trim())){const e=cx.KSI18n.english(t);assert.ok(!/[\u3041-\u30fa\u4e00-\u9fff]/.test(e),`${t} → ${e}`);}
});
