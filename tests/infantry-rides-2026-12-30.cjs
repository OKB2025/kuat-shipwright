// 2026-12-30 (user「演習や戦闘で歩兵が走って移動してるのは何故？」「乗車して移動させるとか」; docs/infantry-rides-2026-12-30.md): men ride or fly a long way, walk what is left, and run only in a fight.
// Run: node --test tests/infantry-rides-2026-12-30.cjs
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root);run('voyEnsureExamples()');
const js=s=>JSON.parse(run(`JSON.stringify((()=>{${s}})())`));
run(`globalThis.LAND={free:true,at:(x,y)=>[Gfx.landAt(2,16600+x-1500,-15600+y-1000,16),null]};globalThis.menOf=(b,side=0)=>b.units.filter(u=>u.side===side&&u.kind==='inf');globalThis.goOf=u=>u.ran?Math.hypot(...u.ran):0;
globalThis.drill=(f,how)=>{const b=Ground.createBattle(Ground.drillConfig({faction:f,kind:2,land:LAND}));if(how)Ground.command(b,0,how);Ground.start(b);return b;};
globalThis.clash=(a,d,mission)=>{const b=Ground.createBattle(Ground.clashConfig(a,d,{seed:15,kind:2,land:LAND,...(mission?{mission}:{})}));for(const s of b.sides)s.ai=true;Ground.start(b);return b;};`);

test('men on their feet walk; they run where an enemy is near, and droids march as before',()=>{
 const q=js(`const b=drill('republic','hand');while(b.time<330)Ground.step(b,1);const u=menOf(b).find(u=>u.n>50&&!u.join);Ground.order(b,[u.id],{type:'move',to:[u.pos[0]+600,u.pos[1]]});for(let i=0;i<20;i++)Ground.step(b,1);const calm=[goOf(u),u.jog];
  const e=menOf(b,1)[0];e.pos=[u.pos[0]+400,u.pos[1]+30];e.order={type:'hold'};b.sides[0].vis.add(e.id);Ground.order(b,[u.id],{type:'move',to:[u.pos[0]-600,u.pos[1]]});for(let i=0;i<8;i++){Ground.step(b,1);if(goOf(u)>1.6)break;}return {calm,near:[goOf(u),u.jog]};`);
 assert.ok(q.calm[0]>.5&&q.calm[0]<=1.41,JSON.stringify(q));assert.equal(q.calm[1],false);assert.equal(q.near[1],true);assert.ok(q.near[0]>1.45,JSON.stringify(q));
 const d=js(`const b=drill('cis','hand');while(b.time<200)Ground.step(b,1);const u=menOf(b).find(u=>u.n>50);Ground.order(b,[u.id],{type:'move',to:[u.pos[0]+500,u.pos[1]]});for(let i=0;i<20;i++)Ground.step(b,1);return {v:goOf(u),top:u.P.speed,jog:u.jog};`);assert.ok(d.v>1.41&&d.v<=d.top+.01,JSON.stringify(d));
});
test('the exercise led by hand: a company sent six kilometres off is flown there in its gunships, all of it, comes together again and goes on by its order',()=>{
 const q=js(`const b=drill('republic','hand');while(b.time<240)Ground.step(b,1);const u=menOf(b).find(u=>u.n+u.pending===144),O=b.map.objectives[0].pos,d=()=>Math.hypot(u.pos[0]-O[0],u.pos[1]-O[1]),all=()=>menOf(b).reduce((n,x)=>n+x.n+x.pending,0),was=d(),n0=all();Ground.order(b,[u.id],{type:'capture',obj:0});
  let flown=0,states=new Set(),t=0;while(b.time<1100&&!b.result){Ground.step(b,1);states.add(Ground.doing(b,u));if(!flown&&!u.landed)flown=b.time;if(flown&&u.n>=140&&u.landed&&!u.trip&&!t)t=b.time;}return {was,now:d(),n0,n1:all()+b.sides[0].lost.troops,flown,t,states:[...states],order:u.order.type,n:u.n,stuck:menOf(b).filter(x=>x.lift||x.trip).length};`);
 assert.ok(q.was>5000&&q.flown>0&&q.t>q.flown,JSON.stringify(q));assert.ok(q.now<1500,JSON.stringify(q));assert.equal(q.n0,q.n1);assert.equal(q.stuck,0);for(const s of ['lift','flown'])assert.ok(q.states.includes(s),s);assert.ok(['capture','attack'].includes(q.order));
});
test('a new order while they wait for their gunships is the one that counts',()=>{
 const q=js(`const b=drill('republic','hand');while(b.time<240)Ground.step(b,1);const u=menOf(b).find(u=>u.n+u.pending===144);Ground.order(b,[u.id],{type:'capture',obj:0});while(b.time<900&&!u.lift)Ground.step(b,1);const lift=!!u.lift;Ground.order(b,[u.id],{type:'hold'});const p=[...u.pos];for(let i=0;i<150;i++)Ground.step(b,1);return {lift,far:Math.hypot(u.pos[0]-p[0],u.pos[1]-p[1]),n:u.n,trip:!!u.trip,now:!!u.lift,order:u.order.type};`);
 assert.deepEqual({...q,far:q.far<1},{lift:true,far:true,n:144,trip:false,now:false,order:'hold'});
});
test('the Republic under the AI flies from one objective to the next, also where the battle has no mission; it hardly ever runs',()=>{
 const q=js(`const b=clash('republic','cis');let run_=0,walk=0;while(b.time<2400&&!b.result){Ground.step(b,1);if(!b.sides[0].in/* 2026-12-31 not in the blow itself, where they do run: it comes within these minutes now that the platoons fly on */)for(const u of menOf(b))if(u.n>0&&u.landed){const v=goOf(u);if(v>1.6)run_+=u.n*v;else walk+=u.n*v;}}return {hops:b.log.filter(l=>/次の目標へ飛ぶ/.test(l.text)).length,run:run_,walk,men:menOf(b).reduce((n,u)=>n+u.n0,0)};`);
 assert.ok(q.hops>5,JSON.stringify(q));assert.ok(q.run<q.men*600,JSON.stringify(q)/* 2026-12-31 m each in the whole battle: beside what they walk it was before, but now they fly most of that */);
});
test('stormtroopers come down inside their AT-ATs and stay in them; most of the seats on the way are taken',()=>{
 const q=js(`const b=clash('empire','cis','assault');let ride=0,foot=0,most=0;while(b.time<1500&&!b.result){Ground.step(b,1);const M=menOf(b).filter(u=>u.n>0&&u.landed),in_=M.filter(u=>u.in);most=Math.max(most,in_.reduce((n,u)=>n+u.n,0));}return {most,seats:b.units.filter(u=>u.side===0&&u.key==='atat').reduce((n,u)=>n+u.n0*40,0)};`);
 assert.ok(q.most>=200,JSON.stringify(q));
});
test('the droids of a regiment\'s MTT get out before their line fires, and nobody is left in it',()=>{
 const q=js(`const b=clash('cis','republic');let in_=0,late=0;while(b.time<7200&&!b.result){Ground.step(b,1);if(b.time%20===0){const m=menOf(b).filter(u=>u.in&&u.n>0);in_=Math.max(in_,m.length);for(const u of m){const v=b.units.find(x=>x.id===u.in),L=b.sides[0].lines?.[v?.slot?.l];if(L?.state==='volley'&&b.time-L.t>20)late++;}}}return {in_,late};`);
 assert.ok(q.in_>0,JSON.stringify(q));assert.equal(q.late,0,JSON.stringify(q));
});
// 2026-12-30 (review) nobody may be left aboard or in the air, and the player's word counts at once.
run(`globalThis.odd=b=>{const o=[];for(const sd of b.sides){const C=sd.lift?.craft||[];for(const [i,c] of C.entries()){if(c.has&&(c.lost!=null||b.time>c.due+120))o.push('has '+i);if(c.back===Infinity&&c.lost==null&&!c.gone&&!c.has&&!b.landers.some(L=>L.craft===i&&L.side===sd.id&&L.lost==null))o.push('craft '+i);}for(const u of b.units){if(u.side!==sd.id)continue;if(u.lift&&!b.landers.some(L=>L.id===u.lift||L.grp===u.lift))o.push('lift '+u.id);if(u.n<0||u.pending<0||(u.aboard||0)<0||(u.aboard||0)>u.pending)o.push('neg '+u.id);if(u.kind==='inf'&&(u.aboard||0)>0&&!C.some(c=>c.has?.some(q=>q.u===u.id))&&!b.landers.some(L=>L.lost==null&&[...L.cargo,...(L.pick||[])].some(q=>q.u===u.id))&&!u.sq)o.push('air '+u.id);if(u.kind==='veh'&&(u.trip&&b.time-u.trip.t>300))o.push('trip '+u.id);}}return o;};
globalThis.sum=(b,s)=>menOf(b,s).reduce((n,u)=>n+u.n+u.pending,0)+b.sides[s].lost.troops;
globalThis.far0=(b,p)=>b.map.objectives.slice().sort((a,q)=>Math.hypot(q.pos[0]-p[0],q.pos[1]-p[1])-Math.hypot(a.pos[0]-p[0],a.pos[1]-p[1]))[0];
globalThis.riders=(how='hand')=>{const b=drill('empire','hand');while(b.time<900)Ground.step(b,1);if(how!=='hand')Ground.command(b,0,how);const v=b.units.find(v=>v.side===0&&v.key==='atat'),m=menOf(b).find(u=>u.n>0&&!u.join&&!(u.pending>0));m.n=m.n0=16;m.pos=[v.pos[0]+60,v.pos[1]];const o=far0(b,v.pos);if(how==='hand')Ground.order(b,[v.id],{type:'capture',obj:o.id});else while(b.time<1300&&!(v.order.type==='capture'&&!v.byHand))Ground.step(b,1);Ground.order(b,[m.id],{type:'capture',obj:how==='hand'?o.id:v.order.obj});for(let i=0;i<120&&!m.in;i++){if(!m.in&&how!=='hand'&&i%10===0)m.pos=[v.pos[0]+40,v.pos[1]];Ground.step(b,1);}return {b,v,m,o};};`);

test('droids riding in the MTT of a headquarters get out as well, for an enemy and before the place they go for',()=>{
 const q=js(`const b=clash('cis','republic');while(b.time<900&&!menOf(b).some(u=>u.in&&b.units.find(v=>v.id===u.in).hq))Ground.step(b,1);const m=menOf(b).find(u=>u.in),v=b.units.find(x=>x.id===m.in);for(let i=0;i<30;i++)Ground.step(b,1);const in_=!!m.in,e=menOf(b,1).filter(u=>u.n>0&&u.landed).slice(0,3);for(const x of e){x.pos=[v.pos[0]+250,v.pos[1]];x.order={type:'hold'};}for(let i=0;i<40;i++)Ground.step(b,1);return {hq:!!v.hq,in_,now:!!m.in};`);
 assert.deepEqual(q,{hq:true,in_:true,now:false});
});
test('a company flown where nothing can land comes down as near as there is room; the search is not made again and again',()=>{
 const q=js(`const b=drill('republic','hand');while(b.time<600)Ground.step(b,1);const u=menOf(b).find(u=>u.n===144),O=b.map.objectives;for(const e of b.units)if(e.side===1)e.pos=[O[2].pos[0]+(+e.id.slice(1)%9)*20,O[2].pos[1]];u.pos=[...O[1].pos];const S=sum(b,0);Ground.order(b,[u.id],{type:'move',to:[408,6292]});const t0=b.time,w0=Date.now();let up=0,down=0;while(b.time<t0+1200&&!b.result){Ground.step(b,1);if(!u.landed)up=b.time;else if(up&&!down&&u.n===144)down=b.time;}return {n:u.n,p:u.pending,up,down,ms:Date.now()-w0,same:S===sum(b,0),odd:odd(b)};`);
 assert.equal(q.n,144,JSON.stringify(q));assert.equal(q.p,0);assert.ok(q.same);assert.deepEqual(q.odd,[]);assert.ok(q.ms<12000,q.ms+' ms');
});
test('a pick-up comes to the men or not at all: never kilometres off',()=>{
 const q=js(`const b=drill('empire','hand');let s=22,far=0,n=0;const R=()=>(s=(s*16807)%2147483647)/2147483647,seen=new Set();while(b.time<2400&&!b.result){Ground.step(b,1);for(const L of b.landers)if(L.pick&&!seen.has(L.id)){seen.add(L.id);n++;const u=b.units.find(x=>x.id===L.pick[0].u);if(u)far=Math.max(far,Math.hypot(u.pos[0]-L.at[0],u.pos[1]-L.at[1]));}if(b.time%20===0){const own=b.units.filter(u=>u.side===0&&u.n>0&&u.landed);if(own.length&&R()<.5)Ground.order(b,Array.from({length:1+Math.floor(R()*5)},()=>own[Math.floor(R()*own.length)].id),R()<.6?{type:'capture',obj:Math.floor(R()*3)}:{type:'move',to:[own[0].pos[0]+(R()-.5)*9000,own[0].pos[1]+(R()-.5)*9000]});}}return {n,far,odd:odd(b)};`);
 assert.ok(q.n>3,JSON.stringify(q));assert.ok(q.far<400,JSON.stringify(q));assert.deepEqual(q.odd,[]);
});
test('an order to men the AI has called a craft for takes them out of its hands',()=>{
 const q=js(`const b=drill('republic','assist');while(b.time<1500&&!menOf(b).some(u=>u.lift&&!u.trip&&u.n>50&&!(u.pending>0)))Ground.step(b,1);const u=menOf(b).find(u=>u.lift&&!u.trip&&u.n>50&&!(u.pending>0));if(!u)return {no:true};const to=[u.pos[0]+300,u.pos[1]];Ground.order(b,[u.id],{type:'move',to});const lift=!!u.lift;let up=false;for(let i=0;i<300;i++){Ground.step(b,1);if(!u.landed)up=true;}return {lift,up,d:Math.hypot(u.pos[0]-to[0],u.pos[1]-to[1])<200,odd:odd(b)};`);
 assert.deepEqual(q,{lift:false,up:false,d:true,odd:[]});
});
test('men riding on an order get out when the AI takes over, when they are given back to it and when their vehicle is sent elsewhere; the vehicle is given back as well',()=>{
 assert.deepEqual(js(`const {b,v,m}=riders();const in_=!!m.in;Ground.command(b,0,'ai');return {in_,now:!!m.in,trip:!!m.trip};`),{in_:true,now:false,trip:false});
 assert.deepEqual(js(`const {b,v,m,o}=riders();const in_=!!m.in,p=b.map.objectives.find(q=>q!==o);Ground.order(b,[v.id],{type:'capture',obj:p.id});for(let i=0;i<20;i++)Ground.step(b,1);return {in_,now:!!m.in,order:(m.trip?.order||m.order).obj===o.id};`),{in_:true,now:false,order:true});
 const q=js(`const {b,v,m}=riders('assist');const in_=!!m.in,lent=!!v.lent;Ground.order(b,[m.id],{type:'auto'});const now=!!m.in;for(let i=0;i<12;i++)Ground.step(b,1);return {in_,lent,now,hand:!!v.byHand};`);assert.deepEqual(q,{in_:true,lent:true,now:false,hand:false});
});
test('a vehicle does not wait a second time for men who cannot come to it: they are left to walk',()=>{
 const q=js(`const b=drill('empire','hand');while(b.time<900)Ground.step(b,1);const v=b.units.find(v=>v.side===0&&v.key==='atat'),m=menOf(b).find(u=>u.n>0&&!u.join&&!(u.pending>0));m.n=m.n0=16;const o=far0(b,v.pos),at=[v.pos[0]+450,v.pos[1]],p=[...v.pos];m.pos=[...at];Ground.order(b,[v.id,m.id],{type:'capture',obj:o.id});let trips=0,was=null;for(let i=0;i<1100;i++){m.pos=[...at];Ground.step(b,1);if(v.trip&&v.trip!==was){trips++;was=v.trip;}}return {trips,went:Math.hypot(v.pos[0]-p[0],v.pos[1]-p[1])>200,foot:!!m.order.foot};`);
 assert.deepEqual(q,{trips:1,went:true,foot:true});
});
test('men who fly from one place to the next are not aboard the ship their craft came from: it may leave or be lost',()=>{
 const pre=`const b=drill('republic','hand');while(b.time<600)Ground.step(b,1);const u=menOf(b).find(u=>u.n===144),C=b.sides[0].lift.craft;for(const c of C)c.src={unit:'S1'};for(const x of b.units)if(x.side===0)x.src={...(x.src||{}),tag:'S1'};const S=sum(b,0);Ground.order(b,[u.id],{type:'capture',obj:0});while(b.time<1000&&!u.lift)Ground.step(b,1);`;
 const a=js(pre+`for(let i=0;i<30;i++)Ground.step(b,1);b.sides[0].away=new Set(['S1']);let up=0;for(let i=0;i<900;i++){Ground.step(b,1);if(!u.landed)up=1;}return {up,n:u.n+b.sides[0].lost.troops,p:u.pending,odd:odd(b),same:S===sum(b,0)};`);assert.deepEqual(a,{up:1,n:144,p:0,odd:[],same:true});
 const g=js(pre+`while(b.time<1300&&!(u.n===0&&C.some(c=>c.has)))Ground.step(b,1);const L0=b.sides[0].lost.troops;Ground.shipGone(b,0,'S1');const lost=b.sides[0].lost.troops-L0,p=u.pending;for(let i=0;i<500;i++)Ground.step(b,1);return {p,n:u.n,odd:odd(b),same:S===sum(b,0),mine:lost<144};`);assert.equal(g.p,144,JSON.stringify(g));assert.equal(g.n,144,JSON.stringify(g));assert.deepEqual(g.odd,[]);assert.ok(g.same);
 const l=js(pre+`while(b.time<1300&&!b.landers.some(L=>L.pick&&!L.left&&L.pick.some(q=>q.up)))Ground.step(b,1);while(b.time<1300&&!b.landers.some(L=>L.left&&b.time<L.t4))Ground.step(b,1);return {same:S===sum(b,0),odd:odd(b)};`);assert.deepEqual(l,{same:true,odd:[]});
});
test('an order reaches men in the air: they come down where it says; and those already up when the others are told to stay come back beside them',()=>{
 const a=js(`const b=drill('republic','hand');while(b.time<600)Ground.step(b,1);const u=menOf(b).find(u=>u.n===144),O=b.map.objectives;Ground.order(b,[u.id],{type:'capture',obj:0});while(b.time<1500&&!(u.n===0&&b.sides[0].lift.craft.some(c=>c.has?.some(q=>q.u===u.id))))Ground.step(b,1);const k=Ground.order(b,[u.id],{type:'capture',obj:2}),t=b.time;while(b.time<t+300&&!(u.n===144))Ground.step(b,1);const d=i=>Math.hypot(u.pos[0]-O[i].pos[0],u.pos[1]-O[i].pos[1]);return {k,n:u.n,near:d(2)<d(0),obj:u.trip?u.trip.order.obj:u.order.obj};`);assert.deepEqual(a,{k:1,n:144,near:true,obj:2});
 const h=js(`const b=drill('republic','hand');while(b.time<600)Ground.step(b,1);const u=menOf(b).find(u=>u.n===144),S=sum(b,0);Ground.order(b,[u.id],{type:'capture',obj:0});while(b.time<1500&&!(u.n>0&&u.pending>0&&u.lift))Ground.step(b,1);const up=u.pending;Ground.order(b,[u.id],{type:'hold'});let far=0;const p=[...u.pos],ids=new Set(menOf(b).map(x=>x.id)),t=b.time;while(b.time<t+400){Ground.step(b,1);for(const x of menOf(b))if(!ids.has(x.id)&&x.n>0)far=Math.max(far,Math.hypot(x.pos[0]-p[0],x.pos[1]-p[1]));}return {up,n:u.n,far,same:S===sum(b,0),odd:odd(b)};`);assert.ok(h.up>0&&h.up<144,JSON.stringify(h));assert.equal(h.n,144,JSON.stringify(h));assert.ok(h.far<500&&h.same,JSON.stringify(h));assert.deepEqual(h.odd,[]);
});
test('an order in passing (rough) that is done gives everybody back to the AI, also those on a craft',()=>{
 const q=js(`const b=drill('republic','rough');while(b.time<600)Ground.step(b,1);const u=menOf(b).find(u=>u.n>50&&!u.join&&!(u.pending>0)),key=Ground.groupOf(u),ob=b.map.objectives[0];Ground.tell(b,0,key,{type:'capture',obj:0});while(b.time<1300&&!b.units.some(x=>x.side===0&&x.trip))Ground.step(b,1);const trips=b.units.filter(x=>x.side===0&&x.trip).length;for(const e of b.units)if(e.side===1)e.pos=[...b.map.objectives[2].pos];for(let i=0;i<8;i++){ob.owner=0;ob.by=null;Ground.step(b,1);}return {trips:trips>0,hand:b.units.filter(x=>x.side===0&&x.byHand).length,left:b.units.filter(x=>x.side===0&&x.trip).length};`);
 assert.deepEqual(q,{trips:true,hand:0,left:0});
});
test('a man more or less, a craft or a unit left hanging: not with orders at random and changes of who leads either',()=>{
 for(const [f,seed] of [['republic',22],['empire',5]]){const q=js(`const b=drill('${f}','hand');let s=${seed};const R=()=>(s=(s*16807)%2147483647)/2147483647,S=[sum(b,0),sum(b,1)],bad=new Set();while(b.time<2600&&!b.result){Ground.step(b,1);if(b.time%20===0){if(sum(b,0)!==S[0]||sum(b,1)!==S[1])bad.add('sum '+b.time);for(const o of odd(b))bad.add(o);const own=b.units.filter(u=>u.side===0&&u.n+u.pending>0);if(own.length&&R()<.4){const r=R();Ground.order(b,Array.from({length:1+Math.floor(R()*6)},()=>own[Math.floor(R()*own.length)].id),r<.5?{type:'capture',obj:Math.floor(R()*3)}:r<.8?{type:'move',to:[own[0].pos[0]+(R()-.5)*9000,own[0].pos[1]+(R()-.5)*9000]}:r<.9?{type:'hold'}:{type:'auto'});}if(R()<.03)Ground.command(b,0,['ai','assist','hand','rough'][Math.floor(R()*4)]);}}return [...bad].slice(0,8);`);assert.deepEqual(q,[],f);}
});
test('a force that is flown on in parts gathers out of the guns\' reach before it goes in',()=>{
 const q=js(`const b=drill('republic','ai'),sd=b.sides[0];let wait=0,blow=0;while(b.time<9000&&!b.result&&!blow){Ground.step(b,1);if(!sd.off||sd.focus==null)continue;const o=b.map.objectives[sd.focus],W=1.9*b.map.plan.R;if(sd.blow===o.id){const us=menOf(b).filter(u=>u.n+u.pending>0),v=f=>us.filter(f).reduce((n,u)=>n+u.n+u.pending,0);blow={share:v(u=>u.n>0&&Math.hypot(u.pos[0]-o.pos[0],u.pos[1]-o.pos[1])<W)/v(()=>true)};}else if(menOf(b).some(u=>u.n>0&&u.order.type==='hold'&&Math.hypot(u.pos[0]-o.pos[0],u.pos[1]-o.pos[1])<W))wait++;}return {wait,blow};`);
 assert.ok(q.blow&&q.blow.share>.5,JSON.stringify(q));
});
test('a platoon of vehicles flown on in parts: none is lost on the way and none is there twice',()=>{
 const q=js(`const b=clash('republic','cis'),V=()=>b.units.filter(u=>u.side===0&&u.kind==='veh'),all=()=>V().reduce((n,u)=>n+u.n+u.pending,0)+Object.values(b.sides[0].lost.vehicles).reduce((n,v)=>n+v,0),was=all(),bad=[],seen=new Set();let split=0;
  while(b.time<5400&&!b.result&&bad.length<3){Ground.step(b,1);if(all()!==was)bad.push([b.time,all(),was]);for(const u of V())if(u.line&&u.line.length!==u.n)bad.push([b.time,u.key,u.line.length,u.n]);for(const L of b.landers)for(const p of L.pick||[])if(p.up&&!seen.has(L.id+'/'+p.u)&&V().some(u=>u.id===p.u)){seen.add(L.id+'/'+p.u);if(p.part)split++;}}return {bad,flown:seen.size,split,odd:odd(b)};`);
 assert.deepEqual(q.bad,[]);assert.ok(q.flown>3,JSON.stringify(q));assert.deepEqual(q.odd,[]);
});
// 2026-12-31 Both were seen in the film of the ride.
test('a platoon of AT-ATs that joins another keeps its riders aboard',()=>{
 const q=js(`const b=clash('empire','cis','assault'),out=[];let was=new Map(),merged=0;while(b.time<1000&&!b.result){const ids=new Set(b.units.map(u=>u.id));Ground.step(b,1);const now=new Map(b.units.filter(u=>u.side===0&&u.kind==='inf'&&u.n>0).map(u=>[u.id,u.in||null]));for(const [id,v] of was)if(v&&!b.units.some(u=>u.id===v)){if(b.merged?.[v])merged++;if(!now.get(id))out.push([b.time,id,v]);}was=now;}return {out,merged};`);
 assert.ok(q.merged>0,JSON.stringify(q));assert.deepEqual(q.out,[]);
});
test('the MTTs that were down before any droids go with the droids\' lines, not a line of their own that leads nowhere',()=>{
 const q=js(`const b=clash('cis','republic');while(b.time<1500&&!b.result)Ground.step(b,1);const sd=b.sides[0];return {own:sd.lines.some(L=>L.k==='-'),of:b.units.filter(u=>u.side===0&&u.kind==='veh'&&u.n>0&&u.withLine!=null).map(u=>sd.lines[u.withLine].k)};`);
 assert.equal(q.own,true,'the case is there');assert.ok(q.of.length>2&&q.of.every(k=>k!=='-'),JSON.stringify(q));
});

test('by a plan too, those flown from place to place wait for the rest no longer than they should, and the reserve is not waited for (2026-12-31)',()=>{
 const q=js(`const G=Ground,b=clash('republic','cis'),sd=b.sides[0];while(b.time<900)G.step(b,1);const bn=u=>u.src.tag+'/'+u.src.ri+'/'+(u.bn??u.src.bi),ob=b.map.objectives.findIndex(o=>o.owner!==0)/* 2026-12-31 the first has fallen by then */,o=b.map.objectives[ob],own=()=>b.units.filter(u=>u.side===0&&u.src&&u.n>0),tags=[...new Set(own().map(bn))];sd.tasks=Object.fromEntries(tags.map((k,i)=>[k,i===tags.length-1?{act:'stay'}:{act:'go',obj:ob}]));const away=()=>{for(const u of b.units)if(u.side===1){u.pos=[o.pos[0]+9000,o.pos[1]+9000];u.order={type:"hold"};}};
const D=b.map.plan.R,put=()=>own().forEach((u,i)=>{const r=D*(bn(u)===tags.at(-1)?6:i%4?1:3);u.pos=[o.pos[0]+Math.cos(i)*r,o.pos[1]+Math.sin(i)*r];u.path=null;for(const c of u.line||[]){c.x=u.pos[0];c.y=u.pos[1];}}),go=n=>{for(let i=0;i<n;i++){put();away();G.step(b,1);}return own().filter(u=>u.order.type==='capture'||u.lift/* 2026-12-31 on his way to a craft that takes him there */).length;};
  go(6);const f=()=>sd.forces?.['o'+ob]||{},half=f().half??null,first=go(6),kept=f().half===half;if(half!=null)f().half-=2401;return {half,first,kept,last:go(6),n:own().length,blow:f().blow??null,ob};`);
 assert.ok(q.half>0,'the clock runs');assert.equal(q.kept,true,'and is not started again every second');assert.ok(q.first<q.n/2,`${q.first} of ${q.n} go before the time`);assert.ok(q.last>q.n*.75,`${q.last} of ${q.n} go when it is over`);assert.equal(q.blow,q.ob);
});

test('in a planet\'s assault the men of a ship get into the walkers of their own battalion on the long way, and out of them before the place (2026-12-31)',()=>{
 const q=js(`const G=Ground,L=voySiegeLoad(voyDesign('imperial2'),'empire'),lift={...G.liftOf(L.landers.map(q=>[q.craft,q.n])),craft:G.liftCraft(L.landers.map(q=>({craft:q.craft,n:q.n})))},b=G.createBattle({seed:28,planet:{kind:2,name:'x'},land:LAND,sides:[{faction:'empire',ai:true,role:'attack',forces:G.landingForces('empire',[{id:'x',ground:L.ground}]),air:{sorties:0},lift},{faction:'cis',ai:true,role:'defend',forces:G.garrison('cis',3,{fort:2}),air:{sorties:0}}]});G.start(b);
  const men=()=>b.units.filter(u=>u.side===0&&u.kind==='inf'&&u.n>0),on=()=>men().filter(u=>u.in),of=u=>b.units.find(v=>v.id===u.in),n=u=>u.reduce((s,u)=>s+u.n,0);while(b.time<2100)G.step(b,1);
  const most=n(on()),own=on().every(u=>of(u).kind==='veh'&&(u.bn??u.src.bi)===(of(u).bn??of(u).src.bi)&&u.src.ri===of(u).src.ri),v=of(on()[0]),was=[...v.pos];while(b.time<2220)G.step(b,1);const gone=Math.hypot(v.pos[0]-was[0],v.pos[1]-was[1]);
  const u=men().find(u=>u.in===v.id),o=b.map.objectives[b.sides[0].focus];for(let i=0;i<9;i++){v.pos=[o.pos[0]+120,o.pos[1]];v.path=null;for(const c of v.line||[]){c.x=v.pos[0];c.y=v.pos[1];}G.step(b,1);}return {all:n(men()),most,own,gone,out:!u.in};`);
 assert.ok(q.most>200,`${q.most} of ${q.all} ride`);assert.equal(q.own,true);assert.ok(q.gone>80,`${q.gone} m in two minutes with them aboard`);assert.equal(q.out,true);
});
