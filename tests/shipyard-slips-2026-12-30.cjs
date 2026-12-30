'use strict';
// 2026-12-30: docs/shipyard-slips-2026-12-30.md. A shipyard world works for the side that holds it: a base of its supply line, and slips in which a damaged ship is made whole, lost sections too.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const designs=ks=>[...new Set(ks)].map(k=>{const d=J(data.designs[k]);d.key=k;return d;});
function world(o={}){
 const own=o.ships||['raider_ii'],foe=o.foe||['raider_ii'];
 return R.createWorld({region:o.region||'fondor',seed:13,designs:designs([...own,...foe]),sides:[{faction:o.a||'empire',ai:false},{faction:o.b||'rebel',ai:false}],...(o.opts||{}),fleets:[{ctgs:[{name:'a',tgs:[{name:'a1',deploy:{sys:o.at??0},ships:own.map(design=>({design}))}]}]},{ctgs:[{name:'b',tgs:[{name:'b1',deploy:{sys:o.foeAt??8},ships:foe.map(design=>({design}))}]}]}]});
}
const run=(w,T)=>{for(let i=0;i<T*4;i++)R.tick(w,.25);},of=(w,s)=>[...w.units.values()].filter(u=>u.side===s),hurt=u=>{u.secLost=[0];u.sec[0].s=0;u.sec[1].s*=.3;const i=u.p.modules.findIndex((m,i)=>m.k!=='hull'&&u.secOf[i]===2);if(i>=0)u.mods[i]=0;return u;};
const said=(w,re,side)=>w.events.filter(e=>re.test(e.text)&&(side==null||e.side===side)).length;

test('a shipyard belongs at first to the power it belongs to in that era, and is a base of its line; without that power to nobody',()=>{
 const w=world();assert.deepEqual(J(R.yardWorlds(w)),[0]);assert.equal(R.yardOwner(w,0),0);assert.ok(w.sides[0].supply.lines.get(0).home);assert.ok(!w.sides[1].supply.lines.get(0)?.home);
 const e=world({a:'republic',b:'cis'});assert.equal(R.yardOwner(e,0),0);
});
test('a battle at one place, a siege and a campaign have no shipyard to hold',()=>{const w=world({opts:{field:{}}});if(w.field)assert.deepEqual(J(R.yardWorlds(w)),[]);w.siege={};assert.deepEqual(J(R.yardWorlds(w)),[]);});
test('a damaged ship goes into a slip by itself and comes out whole, a lost section too',()=>{
 const w=world({ships:['raider_ii','raider_ii']}),[a,b]=of(w,0);hurt(a);run(w,4);assert.ok(a.slip&&!b.slip);const all=a.slip.left,s0=a.sec[1].s;assert.ok(all>R.SLIP.base&&all<=R.SLIP.base+R.SLIP.span);
 a.slip.left=300;run(w,120);assert.ok(a.sec[1].s>s0*1.2,'it is mended little by little');assert.deepEqual(J(a.secLost),[0]);
 run(w,200);assert.ok(!a.slip);assert.deepEqual(J(a.secLost),[]);assert.ok(a.sec.every(x=>x.s>=x.max*.999)&&a.mods.every(v=>v===1));assert.equal(said(w,/^.+ が修理を終えて.+のドックを出た$/,0),1);assert.equal(said(w,/入渠/,1),0);assert.equal(said(w,/シールド消失/,0),0);
});
test('no more go in at a time than it has slips for, those that cannot fight and the worst hurt first',()=>{
 const w=world({ships:Array(3).fill('raider_ii')}),us=of(w,0),was=w.sector.systems[0].pop;w.sector.systems[0].pop=1;assert.equal(R.yardSlips(w,0),R.SLIP.per);us[0].sec[0].s*=.7;hurt(us[1]);us[2].sec[0].s*=.4;run(w,4);
 assert.deepEqual(us.map(u=>!!u.slip),[false,true,true]);w.sector.systems[0].pop=was;assert.equal(R.yardSlips(w,0),was*R.SLIP.per);
});
test('an enemy at hand breaks it off',()=>{
 const w=world({ships:['raider_ii']}),u=hurt(of(w,0)[0]);run(w,4);assert.ok(u.slip);const e=of(w,1)[0];w.groups.get(e.group).sys=0;e.sys=0;e.pos=C.add(u.pos,[9000,0,0]);R.slipTick(w,w.sides[0],1);
 if(R.engaged(w,0,0)||!u.slip)assert.ok(!u.slip);else{run(w,20);assert.ok(!u.slip);}assert.equal(said(w,/敵の接近で修理を中断し、ドックを出た$/,0),1);
});
test('the side whose ships alone stand there long enough takes the yard, and both hear of it',()=>{
 const w=world({at:1,foeAt:0});assert.equal(R.yardOwner(w,0),0);for(let t=0;t<R.SLIP.take-5;t+=5)R.yardsTick(w,5);assert.equal(R.yardOwner(w,0),0);R.yardsTick(w,5);assert.equal(R.yardOwner(w,0),1);
 assert.equal(said(w,/^フォンドアの造船所を確保。/,1),1);assert.equal(said(w,/^フォンドアの造船所を敵に奪われた$/,0),1);R.supplyLines(w);assert.ok(w.sides[1].supply.lines.get(0).home);assert.ok(!w.sides[0].supply.lines.get(0)?.home);
});
test('a unit whose cranes mend ships does the same work for those at its berths, by what its cranes make up',()=>{
 const w=world({ships:['raider_ii','raider_ii','raider_ii'],at:20}),[h,a,b]=of(w,0),sd=w.sides[0];assert.equal(R.yardOwner(w,20),null);hurt(a);hurt(b);R.slipTick(w,sd,1);assert.ok(!a.slip&&!b.slip,'no yard, no cranes');
 h.p={...h.p,slipRate:.5};a.moored={host:h.id,i:0,phase:'held'};R.slipTick(w,sd,1);assert.equal(a.slip.host,h.id);assert.ok(!b.slip);const all=a.slip.left;R.slipTick(w,sd,100);assert.ok(Math.abs(all-a.slip.left-50)<1e-6);
 b.moored={host:h.id,i:1,phase:'held'};R.slipTick(w,sd,1);const at=a.slip.left;R.slipTick(w,sd,100);assert.ok(Math.abs(at-a.slip.left-25)<1e-6,'two share its cranes');
 delete a.moored;R.slipTick(w,sd,1);assert.ok(!a.slip);assert.equal(said(w,/に入渠（修理完了まで約 \d+ 分）$/,0),2);b.slip.left=.1;R.slipTick(w,sd,1);assert.ok(!b.slip&&!b.secLost.length);assert.equal(said(w,/を離れられる$/,0),1);
});
test('the map and its cards say whose a yard is and what lies in its slips, in both languages',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),fn=n=>{const i=app.indexOf(`function ${n}(`);assert.ok(i>=0,n);return app.slice(i,app.indexOf('\n}',i)+2);},line=n=>{const i=app.indexOf(`function ${n}(`);return app.slice(i,app.indexOf('\n',i));};
 const cx={console,TextEncoder,TextDecoder,URL,setTimeout,clearTimeout};cx.window=cx.self=cx.globalThis=cx;vm.createContext(cx);for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),cx,{filename:f});
 const w=world({ships:['raider_ii','raider_ii']}),u=hurt(of(w,0)[0]),voy={w},U=vm.runInNewContext(`${fn('voyYardHTML')}\n${fn('voyNeedText')}\n${line('voySupplyLine')}\n({voyYardHTML,voyNeedText,voySupplyLine})`,{R,voy,esc:x=>String(x),num:x=>String(x),Math});run(w,4);
 const S=w.sector.systems,said=[];said.push(U.voyYardHTML(S[0]));assert.match(said[0],/造船所：自軍 · 入渠 1 \/ 8 隻/);assert.equal(U.voyYardHTML(S[5]),'');said.push(U.voyNeedText(u));assert.match(said[1],/^入渠中：修理完了まで約 \d+ 分$/);said.push(U.voySupplyLine(0));assert.equal(said[2],'造船所（入渠できます）');
 w.sides[0].yards.delete(0);said.push(U.voyYardHTML(S[0]));assert.match(said[3],/どちらの軍でもない/);w.sides[1].yards.add(0);said.push(U.voyYardHTML(S[0]));assert.match(said[4],/が 5 分いると/);said.push(...w.events.map(e=>e.text).filter(t=>/入渠|造船所|ドック/.test(t)));
 for(const h of said)for(const t of h.split(/<[^>]+>/).filter(x=>x.trim())){const e=cx.KSI18n.english(t);assert.ok(!/[\u3041-\u30fa\u4e00-\u9fff]/.test(e),`${t} → ${e}`);}
});
test('the computer sends a ship no train can make whole to its yard, and takes it back whole',()=>{
 const w=R.createWorld({region:'fondor',seed:13,designs:designs(['raider_ii']),sides:[{faction:'empire',ai:true},{faction:'rebel',ai:false}],fleets:[{ctgs:[{name:'a',tgs:[{name:'a1',role:'line',ships:Array(4).fill({design:'raider_ii'})}]}]},{ctgs:[{name:'b',tgs:[{name:'b1',ships:[{design:'raider_ii'}]}]}]}]});
 run(w,40);const A=w.sides[0].brain;assert.ok(A?.own);const u=of(w,0)[1],n=of(w,0).length,was=u.group;hurt(u);for(const g of w.groups.values())if(g.side===0&&g.units.includes(u.id))R.cancelJump(w,g.id);R.aiYards(w,0,A);assert.equal(A.yard.size,1);const g=w.groups.get(u.group);assert.ok(!A.main.includes(g.id)&&!A.det.includes(g.id));assert.ok(g.id===was||!w.groups.get(was).units.includes(u.id));assert.ok(g.spool||g.waitJump||g.transit);
 R.cancelJump(w,g.id);g.sys=0;u.sys=0;u.jump=null;R.supplyLines(w);R.slipTick(w,w.sides[0],1);assert.ok(u.slip);R.aiYards(w,0,A);assert.equal(A.yard.size,1);u.slip.left=.1;R.slipTick(w,w.sides[0],1);assert.ok(!u.slip&&!u.secLost.length);R.aiYards(w,0,A);assert.equal(A.yard.size,0);assert.ok(A.det.includes(g.id));assert.equal(of(w,0).length,n);
});
